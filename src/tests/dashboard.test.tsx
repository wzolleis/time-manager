// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest";
import {fireEvent, screen, within} from "@testing-library/react";
import {ADMIN_ROLE_ID, USER_ROLE_ID} from "@shared/role";
import {renderApp} from "@/tests/render-app";
import {mockFetch, TEST_USER, userPath} from "@/tests/test-utils";

const USER = {...TEST_USER, roleIds: [USER_ROLE_ID]};
const ADMIN = {...USER, roleIds: [USER_ROLE_ID, ADMIN_ROLE_ID]};

// Die Einstellungen sind nicht gemockt: Ohne sie bleibt die Action Bar aus, die auch einen Button „Abmelden“ hat
const mockApi = (me: typeof USER) =>
    mockFetch({
        "/api/auth/me": me,
        "/api/auth/logout": () => new Response(null, {status: 204}),
        [userPath("settings")]: () => undefined,
    });

describe("Dashboard", () => {
    it("zeigt die Karten des User Dashboards", async () => {
        mockApi(USER);
        renderApp("/dashboard");

        const link = await screen.findByRole("link", {name: "Zum Tagesbericht"});
        expect(link.getAttribute("href")).toBe("/user/reports/daily");
        expect(screen.getByRole("button", {name: "Abmelden"})).toBeTruthy();
    });

    it("zeigt auch dem Administrator keine Karten zu den Dashboards", async () => {
        mockApi(ADMIN);
        renderApp("/dashboard");

        await screen.findByRole("link", {name: "Zum Tagesbericht"});
        expect(screen.queryByRole("link", {name: "Zum User Dashboard"})).toBeNull();
        expect(screen.queryByRole("link", {name: "Zum Administrator Dashboard"})).toBeNull();
    });
});

describe("Administrator Dashboard", () => {
    it("zeigt die Karten zu den Einträgen des Administrator-Menüs", async () => {
        mockApi(ADMIN);
        renderApp("/admin");

        const links = {
            "Zu den Einstellungen": "/admin/settings",
            "Zur Benutzerverwaltung": "/admin/users",
            "Zu den Feiertagen": "/admin/holidays",
            "Zu den Agent-Zugängen": "/admin/api-tokens",
        };
        await screen.findByRole("link", {name: "Zu den Einstellungen"});
        for (const [name, href] of Object.entries(links)) {
            expect(screen.getByRole("link", {name}).getAttribute("href")).toBe(href);
        }
    });
});

describe("User Dashboard", () => {
    const calledPaths = () =>
        vi.mocked(fetch).mock.calls.map(([input]) => new URL(String(input), "http://localhost").pathname);

    it("zeigt die Karten Heute, Woche, Einstellungen und Abmelden in dieser Reihenfolge", async () => {
        mockApi(USER);
        renderApp("/user");

        await screen.findByRole("link", {name: "Zum Tagesbericht"});
        const titles = ["Heute", "Woche", "Einstellungen", "Abmelden"];
        const main = screen.getByRole("main");
        const shown = within(main)
            .getAllByText((_, el) => el?.getAttribute("data-slot") === "card-title")
            .map((el) => el.textContent);
        expect(shown).toEqual(titles);

        expect(screen.getByRole("link", {name: "Zum Tagesbericht"}).getAttribute("href")).toBe("/user/reports/daily");
        expect(screen.getByRole("link", {name: "Zum Wochenbericht"}).getAttribute("href")).toBe("/user/reports/weekly");
        expect(screen.getByRole("link", {name: "Zu den Einstellungen"}).getAttribute("href")).toBe("/user/settings");
    });

    it("meldet erst nach der Bestätigung ab", async () => {
        mockApi(USER);
        renderApp("/user");

        fireEvent.click(await screen.findByRole("button", {name: "Abmelden"}));
        const dialog = await screen.findByRole("alertdialog");
        expect(within(dialog).getByText("Abmelden?")).toBeTruthy();

        fireEvent.click(within(dialog).getByRole("button", {name: "Abbrechen"}));
        expect(calledPaths()).not.toContain("/api/auth/logout");

        fireEvent.click(screen.getByRole("button", {name: "Abmelden"}));
        fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", {name: "Abmelden"}));
        await vi.waitFor(() => expect(calledPaths()).toContain("/api/auth/logout"));
    });
});
