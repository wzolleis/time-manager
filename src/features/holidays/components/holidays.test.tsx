// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {screen, within} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch, rowOf, TEST_USER as USER, userPath} from "@/tests/test-utils";

const GLOBAL = {id: "g", userId: null, date: "2026-10-03", name: "Tag der Deutschen Einheit"};
const OWN = {id: "o", userId: USER.id, date: "2026-11-01", name: "Allerheiligen"};

// Der Server liefert unter /api/holidays nur die globalen, unter /api/users/:userId/holidays auch die eigenen
const mockApi = () => mockFetch({"/api/holidays": [GLOBAL], [userPath("holidays")]: [GLOBAL, OWN]});

beforeEach(() => fakeToday("2026-06-10T12:00:00"));

describe("Feiertage im User-Bereich", () => {
    it("zeigt globale und eigene, nur die eigenen sind änderbar", async () => {
        mockApi();
        renderApp("/user/holidays");

        await screen.findByText("Allerheiligen");
        const global = rowOf("Tag der Deutschen Einheit");
        expect(within(global).getByText("alle")).toBeTruthy();
        expect(within(global).getByText(/Wochenende/)).toBeTruthy(); // 03.10.2026 ist ein Samstag
        expect(within(global).queryByRole("button", {name: "Bearbeiten"})).toBeNull();

        const own = rowOf("Allerheiligen");
        expect(within(own).getByText("nur mich")).toBeTruthy();
        expect(within(own).getByRole("button", {name: "Bearbeiten"})).toBeTruthy();
        expect(within(own).getByRole("button", {name: "Löschen"})).toBeTruthy();
    });
});

describe("Feiertage im Admin-Bereich", () => {
    it("lädt nur die globalen und lässt sie ändern", async () => {
        const fetchMock = mockApi();
        renderApp("/admin/holidays");

        await screen.findByText("Tag der Deutschen Einheit");
        expect(screen.queryByText("Allerheiligen")).toBeNull();
        expect(within(rowOf("Tag der Deutschen Einheit")).getByRole("button", {name: "Bearbeiten"})).toBeTruthy();

        const holidayCalls = fetchMock.mock.calls
            .map(([input]) => String(input))
            .filter((u) => u.includes("/api/holidays"));
        expect(holidayCalls).toEqual(["/api/holidays"]);
    });
});
