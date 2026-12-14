// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen, waitFor} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch, TEST_USER as USER, userPath} from "@/tests/test-utils";

// Die Zeiterfassung beginnt vor der Woche, sonst wären die Tage "vor Beginn der Zeiterfassung"
const ENTRIES = [
    {id: "1", userId: USER.id, type: "kommen", bookedAt: "2026-10-01T06:00:00.000Z", projectId: null},
    {id: "2", userId: USER.id, type: "gehen", bookedAt: "2026-10-01T14:00:00.000Z", projectId: null},
];
// Montag und Dienstag der KW 42/2026
const SICK = {id: "s", userId: USER.id, startDate: "2026-10-12", endDate: "2026-10-13", note: null};

function mockApi(data: {holidays?: unknown[]} = {}) {
    mockFetch({
        [userPath("time-entries")]: ENTRIES,
        [userPath("sick-leaves")]: [SICK],
        [userPath("holidays")]: data.holidays ?? [],
    });
}

const renderPage = (path = "/user/reports/weekly") => renderApp(path);

beforeEach(() => fakeToday("2026-10-14T12:00:00")); // Mittwoch, KW 42/2026

describe("Wochenbericht", () => {
    it("zeigt an Krankheitstagen „krank“ und zählt sie beim Soll", async () => {
        mockApi();
        renderPage();
        expect(await screen.findAllByText("krank")).toHaveLength(2);
        expect(screen.getByText(/2 Krankheitstage/)).toBeTruthy();
    });

    it("zeigt an einem Feiertag in der Krankmeldung den Feiertag", async () => {
        mockApi({holidays: [{id: "h", userId: USER.id, date: "2026-10-13", name: "Testfeiertag"}]});
        renderPage();
        expect(await screen.findByText("Feiertag: Testfeiertag")).toBeTruthy();
        expect(screen.getAllByText("krank")).toHaveLength(1);
        expect(screen.getByText(/1 Feiertag · 1 Krankheitstag(?!e)/)).toBeTruthy();
    });

    it("öffnet mit einem Klick auf den Tag den Tagesbericht dieses Tags", async () => {
        mockApi();
        const router = renderPage();
        fireEvent.click(await screen.findByRole("link", {name: /15\.10\./}));
        await waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/daily/2026-10-15"));
        expect(await screen.findByRole("heading", {level: 1, name: "Heute"})).toBeTruthy();
    });

    it("zeigt die Woche aus der Adresse und blättert über die Adresse", async () => {
        mockApi();
        const router = renderPage("/user/reports/weekly/2026-W53");
        expect(await screen.findByText(/KW 53\/2026/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", {name: "Nächste Woche"}));
        await waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/weekly/2027-W01"));
    });

    it("meldet eine ungültige Woche mit Link auf die aktuelle", async () => {
        mockApi();
        renderPage("/user/reports/weekly/2026-W54");
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("link", {name: "Zur aktuellen Woche"})).toBeTruthy();
    });
});
