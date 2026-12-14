// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest";
import {fireEvent, screen, within} from "@testing-library/react";
import {USER_ROLE_ID} from "@shared/role";
import {SHOW_ACTION_BAR_SETTING_ID} from "@shared/user-setting";
import {renderApp} from "@/tests/render-app";
import {mockFetch, TEST_USER, userPath} from "@/tests/test-utils";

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
