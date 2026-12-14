// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest";
import {fireEvent, screen, within} from "@testing-library/react";
import {ADMIN_ROLE_ID, USER_ROLE_ID} from "@shared/role";
import {SHOW_ACTION_BAR_SETTING_ID} from "@shared/user-setting";
import {renderApp} from "@/tests/render-app";
import {calls, fakeToday, mockFetch, TEST_USER, userPath, type MockRequest} from "@/tests/test-utils";

const USER = {...TEST_USER, roleIds: [USER_ROLE_ID]};

const BAR_SETTING = {
    id: SHOW_ACTION_BAR_SETTING_ID,
    name: "Action Bar",
    description: "Zeige die Action-Bar an",
    type: "boolean",
    unit: null,
    defaultValue: "true",
    validFromUnit: "immediately",
};

const barValue = (value: string | null) => ({
    id: "bar",
    userId: USER.id,
    settingId: SHOW_ACTION_BAR_SETTING_ID,
    value,
    validFrom: "2026-10-14",
});

// settings: Antwort von GET /api/users/:id/settings; Promise: die Antwort kommt erst später
const mockApi = (settings: unknown) =>
    mockFetch({
        "/api/auth/me": USER,
        "/api/auth/logout": () => new Response(null, {status: 204}),
        [userPath("settings")]: () => settings,
    });

const renderPage = (path = "/dashboard") => renderApp(path);

const calledPaths = () =>
    vi.mocked(fetch).mock.calls.map(([input]) => new URL(String(input), "http://localhost").pathname);

const findBar = () => screen.findByRole("navigation", {name: "Aktionen"});
const queryBar = () => screen.queryByRole("navigation", {name: "Aktionen"});

describe("Action-Bar", () => {
    it("ist ohne eigenen Wert sichtbar, mit Heute, Woche, Einstellungen und Abmelden", async () => {
        mockApi({settings: [BAR_SETTING], values: []});
        renderPage();

        const bar = await findBar();
        const links = within(bar).getAllByRole("link");
        expect(links.map((l) => [l.getAttribute("aria-label"), l.getAttribute("href")])).toEqual([
            ["Heute", "/user/reports/daily"],
            ["Woche", "/user/reports/weekly"],
            ["Einstellungen", "/user/settings"],
        ]);
        expect(within(bar).getByRole("button", {name: "Abmelden"}).getAttribute("title")).toBe("Abmelden");
    });

    it("ist mit Action Bar = false nicht zu sehen", async () => {
        mockApi({settings: [BAR_SETTING], values: [barValue("false")]});
        renderPage();

        await screen.findByRole("link", {name: "Zum Tagesbericht"});
        await vi.waitFor(() => expect(calledPaths()).toContain(`/api/users/${USER.id}/settings`));
        await new Promise((r) => setTimeout(r, 0));
        expect(queryBar()).toBeNull();
    });

    it("erscheint erst, wenn die Einstellungen geladen sind", async () => {
        let resolve: (data: unknown) => void = () => {};
        mockApi(new Promise((r) => (resolve = r)));
        renderPage();

        await screen.findByRole("link", {name: "Zum Tagesbericht"});
        expect(queryBar()).toBeNull();
        resolve({settings: [BAR_SETTING], values: [barValue(null)]});
        expect(await findBar()).toBeTruthy();
    });

    it("ein Klick auf Woche öffnet den Wochenbericht", async () => {
        mockApi({settings: [BAR_SETTING], values: []});
        const router = renderPage();

        fireEvent.click(within(await findBar()).getByRole("link", {name: "Woche"}));
        await vi.waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/weekly"));
    });

    it("markiert den Button der aktuellen Seite", async () => {
        mockApi({settings: [BAR_SETTING], values: []});
        const router = renderPage("/user/reports/daily");

        const bar = await findBar();
        const current = () =>
            within(bar)
                .getAllByRole("link")
                .filter((l) => l.getAttribute("aria-current") === "page")
                .map((l) => l.getAttribute("aria-label"));
        await vi.waitFor(() => expect(current()).toEqual(["Heute"]));

        fireEvent.click(within(bar).getByRole("link", {name: "Woche"}));
        await vi.waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/weekly"));
        await vi.waitFor(() => expect(current()).toEqual(["Woche"]));
    });

    it("meldet erst nach der Bestätigung ab", async () => {
        mockApi({settings: [BAR_SETTING], values: []});
        renderPage();

        fireEvent.click(within(await findBar()).getByRole("button", {name: "Abmelden"}));
        const dialog = await screen.findByRole("alertdialog");
        expect(within(dialog).getByText("Abmelden?")).toBeTruthy();
        expect(calledPaths()).not.toContain("/api/auth/logout");

        fireEvent.click(within(dialog).getByRole("button", {name: "Abmelden"}));
        await vi.waitFor(() => expect(calledPaths()).toContain("/api/auth/logout"));
    });
});

/** Auswahl, wie sie die Einstellungsseite im localStorage speichert */
const storeSelection = (ids: string[]) =>
    localStorage.setItem(`time-manager:action-bar:${USER.id}`, JSON.stringify(ids));
const labelsIn = (bar: HTMLElement) =>
    [...bar.querySelectorAll("a, button")].map((el) => el.getAttribute("aria-label"));

describe("Action-Bar mit eigener Auswahl", () => {
    it("zeigt die gewählten Aktionen in ihrer Reihenfolge", async () => {
        storeSelection(["reports-monthly", "industrial-time", "reports-daily"]);
        mockApi({settings: [BAR_SETTING], values: []});
        renderPage();

        expect(labelsIn(await findBar())).toEqual(["Monat", "Industriezeit", "Heute"]);
    });

    it("zeigt Aktionen der Administration nur mit der Rolle", async () => {
        storeSelection(["backups", "reports-daily"]);
        mockApi({settings: [BAR_SETTING], values: []});
        renderPage();

        expect(labelsIn(await findBar())).toEqual(["Heute"]);
    });

    it("zeigt mit der Rolle Administrator auch die Aktionen der Administration", async () => {
        storeSelection(["backups", "reports-daily"]);
        mockFetch({
            "/api/auth/me": {...USER, roleIds: [USER_ROLE_ID, ADMIN_ROLE_ID]},
            [userPath("settings")]: {settings: [BAR_SETTING], values: []},
        });
        renderPage();

        expect(labelsIn(await findBar())).toEqual(["Backups", "Heute"]);
    });

    it("legt, was nicht in die Breite passt, ins Menü „Weitere Aktionen“", async () => {
        vi.stubGlobal("innerWidth", 320); // 6 Buttons
        storeSelection([
            "reports-daily",
            "reports-weekly",
            "reports-monthly",
            "reports-yearly",
            "vacations",
            "projects",
            "version",
        ]);
        mockApi({settings: [BAR_SETTING], values: []});
        renderPage();

        const bar = await findBar();
        expect(labelsIn(bar)).toEqual(["Heute", "Woche", "Monat", "Jahr", "Urlaube", "Weitere Aktionen"]);

        fireEvent.keyDown(within(bar).getByRole("button", {name: "Weitere Aktionen"}), {key: "Enter"});
        const menu = await screen.findByRole("menu");
        expect(
            within(menu)
                .getAllByRole("menuitem")
                .map((item) => item.textContent?.trim()),
        ).toEqual(["Projekte", "Version"]);
    });

    it("schaltet die Industriezeit ohne Nachfrage um", async () => {
        storeSelection(["industrial-time"]);
        mockApi({settings: [BAR_SETTING], values: []});
        renderPage();

        const toggle = within(await findBar()).getByRole("button", {name: "Industriezeit"});
        expect(toggle.getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(toggle);
        expect(toggle.getAttribute("aria-pressed")).toBe("true");
    });
});

describe("Stempeln in der Action-Bar", () => {
    const kommen = (bookedAt: string) => ({id: "k", userId: USER.id, type: "kommen", bookedAt, projectId: null});

    // Gestempelte Buchungen bleiben in entries, damit sie nach dem Neuladen noch da sind
    const mockStamping = (entries: unknown[]) =>
        mockFetch({
            "/api/auth/me": USER,
            [userPath("settings")]: {settings: [BAR_SETTING], values: []},
            [userPath("time-entries")]: ({method, body}: MockRequest) => {
                if (method !== "POST") return entries;
                const saved = {id: `neu-${entries.length}`, userId: USER.id, projectId: null, ...body};
                entries.push(saved);
                return Response.json(saved, {status: 201});
            },
        });

    it("fragt vor dem Kommen nach und stempelt erst nach der Bestätigung", async () => {
        fakeToday("2026-10-14T08:12:00");
        storeSelection(["stamp"]);
        const fetchMock = mockStamping([]);
        renderPage();

        fireEvent.click(await within(await findBar()).findByRole("button", {name: "Kommen"}));
        const dialog = await screen.findByRole("alertdialog");
        expect(within(dialog).getByText("Kommen um 08:12?")).toBeTruthy();
        expect(within(dialog).getByRole("combobox", {name: "Projekt wählen"})).toBeTruthy();
        expect(calls(fetchMock, "POST")).toHaveLength(0);

        fireEvent.click(within(dialog).getByRole("button", {name: "Kommen"}));
        await vi.waitFor(() => expect(calls(fetchMock, "POST")[0]?.body).toMatchObject({type: "kommen"}));
        expect(await within(await findBar()).findByRole("button", {name: "Gehen"})).toBeTruthy();
    });

    it("führt zum Tagesbericht, wenn das Gehen eines früheren Tages fehlt", async () => {
        fakeToday("2026-10-14T08:12:00");
        storeSelection(["stamp"]);
        mockStamping([kommen("2026-10-13T06:00:00.000Z")]);
        renderPage();

        const link = await within(await findBar()).findByRole("link", {name: "Gehen nachtragen"});
        expect(link.getAttribute("href")).toBe("/user/reports/daily");
    });
});
