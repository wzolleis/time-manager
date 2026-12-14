// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch, TEST_USER as USER, userPath} from "@/tests/test-utils";

// Die Zeiterfassung beginnt am Mo 02.03.2026
const ENTRIES = [
    {id: "1", userId: USER.id, type: "kommen", bookedAt: "2026-03-02T07:00:00.000Z", projectId: null},
    {id: "2", userId: USER.id, type: "gehen", bookedAt: "2026-03-02T15:00:00.000Z", projectId: null},
];

beforeEach(() => {
    fakeToday("2026-10-14T12:00:00");
    mockFetch({[userPath("time-entries")]: ENTRIES});
});

describe("Jahresbericht", () => {
    it("zeigt ohne Jahr in der Adresse das laufende Jahr mit zwölf Monaten", async () => {
        renderApp("/user/reports/yearly");
        expect(await screen.findByText("Januar")).toBeTruthy();
        expect(screen.getByText("Dezember")).toBeTruthy();
        expect(screen.getByText("Test · 2026")).toBeTruthy();
        expect(screen.getAllByRole("row")).toHaveLength(13); // Kopfzeile und zwölf Monate
    });

    it("öffnet mit einem Klick auf den Monat den Monatsbericht", async () => {
        renderApp("/user/reports/yearly/2026");
        fireEvent.click(await screen.findByRole("link", {name: "Oktober"}));
        expect(await screen.findByRole("heading", {level: 1, name: "Monatsbericht"})).toBeTruthy();
        expect(screen.getByText("Test · Oktober 2026")).toBeTruthy();
    });

    it("blättert über die Adresse und nicht vor das Jahr der ersten Buchung", async () => {
        renderApp("/user/reports/yearly/2026");
        await screen.findByText("Januar");
        expect(screen.getByRole("button", {name: "Vorheriges Jahr"}).hasAttribute("disabled")).toBe(true);
        fireEvent.click(screen.getByRole("button", {name: "Nächstes Jahr"}));
        expect(await screen.findByText("Test · 2027")).toBeTruthy();
    });

    it("verweist bei einem Jahr vor der ersten Buchung auf das erste Jahr", async () => {
        renderApp("/user/reports/yearly/2025");
        expect(await screen.findByText(/Die Zeiterfassung beginnt 2026/)).toBeTruthy();
        expect(screen.getByRole("link", {name: "Jahresbericht 2026"})).toBeTruthy();
    });

    it("meldet ein ungültiges Jahr mit Link auf das laufende", async () => {
        renderApp("/user/reports/yearly/26x");
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("link", {name: "Zum laufenden Jahr"})).toBeTruthy();
    });
});
