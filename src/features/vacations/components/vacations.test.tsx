// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {screen} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch, TEST_USER as USER, userPath} from "@/tests/test-utils";

function mockApi(vacations: unknown[], holidays: unknown[] = [], sickLeaves: unknown[] = []) {
    mockFetch({
        [userPath("vacations")]: vacations,
        [userPath("holidays")]: holidays,
        [userPath("sick-leaves")]: sickLeaves,
    });
}

const renderPage = () => renderApp("/user/vacations");

beforeEach(() => fakeToday("2026-06-10T12:00:00"));

describe("Urlaubsseite", () => {
    it("zeigt Datum, Kalendertage und Arbeitstage", async () => {
        mockApi([
            {id: "a", userId: USER.id, startDate: "2026-06-08", endDate: "2026-06-14"}, // Mo bis So
        ]);
        renderPage();

        await screen.findByText("08.06.2026");
        expect(screen.getByText("14.06.2026")).toBeTruthy();
        expect(screen.getByText("7")).toBeTruthy(); // Kalendertage
        expect(screen.getByText("5")).toBeTruthy(); // Arbeitstage
        expect(screen.getByRole("button", {name: "Bearbeiten"})).toBeTruthy();
        expect(screen.getByRole("button", {name: "Löschen"})).toBeTruthy();
    });

    it("zeigt einen Hinweis ohne Einträge", async () => {
        mockApi([]);
        renderPage();
        await screen.findByText("Für 2026 ist kein Urlaub eingetragen.");
    });

    it("zeigt genommene, geplante und ungeplante Urlaubstage des Jahres", async () => {
        mockApi([
            {id: "a", userId: USER.id, startDate: "2026-03-02", endDate: "2026-03-06"}, // vorbei: 5
            {id: "b", userId: USER.id, startDate: "2026-06-08", endDate: "2026-06-12"}, // 3 genommen, 2 geplant
            {id: "c", userId: USER.id, startDate: "2025-08-04", endDate: "2025-08-08"}, // anderes Jahr
        ]);
        renderPage();

        await screen.findByText("Genommen");
        expect(screen.getByText("8 Tage")).toBeTruthy();
        expect(screen.getByText("2 Tage")).toBeTruthy();
        expect(screen.getByText("20 Tage")).toBeTruthy();
        expect(screen.getByText("verfällt am 31.12.2026")).toBeTruthy();
        expect(screen.queryByText("04.08.2025")).toBeNull(); // Tabelle zeigt nur das gewählte Jahr
    });

    it("weist zu viel eingetragenen Urlaub aus", async () => {
        mockApi([
            {id: "a", userId: USER.id, startDate: "2026-07-06", endDate: "2026-08-21"}, // 35 Arbeitstage
        ]);
        renderPage();

        await screen.findByText("5 Tage über dem Jahresurlaub");
        expect(screen.getByText("35 Tage")).toBeTruthy(); // geplant
        expect(screen.getAllByText("0 Tage")).toHaveLength(2); // genommen und ungeplant
    });

    // Die Regel prüft vacation-rules.test.ts, hier nur, dass die Seite Feiertage und Krankmeldungen mitgibt
    it("rechnet Feiertage und Krankheitstage im Urlaub nicht als Urlaubstage", async () => {
        mockApi(
            [{id: "a", userId: USER.id, startDate: "2026-10-12", endDate: "2026-10-23"}], // 10 Arbeitstage
            [{id: "h", userId: null, date: "2026-10-20", name: "Feiertag"}], // Dienstag
            [{id: "k", userId: USER.id, startDate: "2026-10-14", endDate: "2026-10-16", note: null}], // Mi bis Fr
        );
        renderPage();

        await screen.findByText("Genommen");
        expect(screen.getByText("6")).toBeTruthy(); // Urlaubstage in der Tabelle
        expect(screen.getByText("6 Tage")).toBeTruthy(); // geplant
        expect(screen.getByText("24 Tage")).toBeTruthy(); // ungeplant
    });
});
