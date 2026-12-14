// @vitest-environment jsdom
import {describe, expect, it} from "vitest";
import {cleanup, fireEvent, screen, waitFor, within} from "@testing-library/react";
import {ADMIN_ROLE_ID, USER_ROLE_ID} from "@shared/role";
import {renderApp} from "@/tests/render-app";
import {mockFetch, TEST_USER} from "@/tests/test-utils";

const USER = {...TEST_USER, roleIds: [USER_ROLE_ID]};
const ADMIN = {...USER, roleIds: [USER_ROLE_ID, ADMIN_ROLE_ID]};

const mockApi = (me: typeof USER) => mockFetch({"/api/auth/me": me});

describe("Navigation", () => {
    it("zeigt dem User die Einträge ohne die Ebene User und ohne Administration", async () => {
        mockApi(USER);
        renderApp("/dashboard");

        const nav = await screen.findByRole("navigation", {name: "Navigation"});
        expect(within(nav).getByRole("link", {name: "Urlaube"}).getAttribute("href")).toBe("/user/vacations");
        expect(within(nav).getByRole("link", {name: "Woche"}).getAttribute("href")).toBe("/user/reports/weekly");
        expect(within(nav).queryByRole("link", {name: "User"})).toBeNull();
        expect(within(nav).queryByRole("link", {name: "Administration"})).toBeNull();
        expect(within(nav).queryByRole("link", {name: "Einstellungen"})).toBeNull();
    });

    it("zeigt das Administrator-Menü nur mit der Rolle Administrator", async () => {
        mockApi(USER);
        renderApp("/dashboard");
        await screen.findByRole("heading", {level: 1, name: "Dashboard"});
        expect(screen.queryByRole("button", {name: "Administration"})).toBeNull();

        cleanup();
        mockApi(ADMIN);
        renderApp("/dashboard");
        expect(await screen.findByRole("button", {name: "Administration"})).toBeTruthy();
    });

    it("zeigt in der Breadcrumb keinen Eintrag User", async () => {
        mockApi(USER);
        renderApp("/user/reports/weekly");

        const breadcrumb = await screen.findByRole("navigation", {name: "Breadcrumb"});
        expect(breadcrumb.textContent).toBe("ReportWoche");
    });

    it("wechselt über das Dropdown in der Breadcrumb zu einer anderen Unterseite", async () => {
        mockApi(USER);
        const router = renderApp("/user/reports/daily");

        const breadcrumb = await screen.findByRole("navigation", {name: "Breadcrumb"});
        // Radix öffnet ein Dropdown in jsdom über die Tastatur
        fireEvent.keyDown(within(breadcrumb).getByRole("button", {name: "Unterseiten von Report"}), {key: "Enter"});

        const menu = await screen.findByRole("menu");
        expect(
            within(menu)
                .getAllByRole("menuitem")
                .map((item) => item.textContent),
        ).toEqual(["Heute", "Woche", "Monat", "Jahr", "Überstunden"]);
        expect(within(menu).getByRole("menuitem", {name: "Heute"}).getAttribute("aria-current")).toBe("page");

        fireEvent.click(within(menu).getByRole("menuitem", {name: "Woche"}));
        await waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/weekly"));
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it("zeigt in der Breadcrumb ein Dropdown nur bei Gliedern mit Unterseiten", async () => {
        mockApi(USER);
        renderApp("/user/vacations");

        const breadcrumb = await screen.findByRole("navigation", {name: "Breadcrumb"});
        expect(breadcrumb.textContent).toBe("Urlaube");
        expect(within(breadcrumb).queryByRole("button")).toBeNull();
    });
});
