// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch, TEST_USER as USER, userPath} from "@/tests/test-utils";

function mockApi(sickLeaves: unknown[], timeEntries: unknown[] = []) {
    mockFetch({[userPath("sick-leaves")]: sickLeaves, [userPath("time-entries")]: timeEntries});
}

const renderPage = () => renderApp("/user/sick-leaves");

beforeEach(() => fakeToday("2026-10-14T12:00:00"));

describe("Krankmeldungen", () => {
    it("zeigt ohne Einträge die leere Tabelle mit Hinweis", async () => {
        mockApi([]);
        renderPage();
        await screen.findByText("Keine Krankheitstage");
        expect(screen.getByText("0 Tage")).toBeTruthy();
    });

    it("zeigt Zeitraum, Kalendertage, Krankheitstage und Notiz", async () => {
        mockApi([{id: "a", userId: USER.id, startDate: "2026-10-14", endDate: "2026-10-20", note: "Attest liegt vor"}]);
        renderPage();

        await screen.findByText("14.10.2026");
        expect(screen.getByText("20.10.2026")).toBeTruthy();
        expect(screen.getByText("7")).toBeTruthy(); // Kalendertage
        expect(screen.getByText("5")).toBeTruthy(); // Krankheitstage ohne Sa und So
        expect(screen.getByText("5 Tage")).toBeTruthy(); // Summe des Jahres
        expect(screen.getByText("Attest liegt vor")).toBeTruthy();
    });

    it("weist im Dialog auf Buchungen im Zeitraum hin, Speichern bleibt möglich", async () => {
        mockApi(
            [],
            [
                {id: "1", userId: USER.id, type: "kommen", bookedAt: "2026-10-14T06:00:00.000Z", projectId: null},
                {id: "2", userId: USER.id, type: "gehen", bookedAt: "2026-10-14T10:00:00.000Z", projectId: null},
            ],
        );
        renderPage();

        await screen.findByText("Keine Krankheitstage");
        fireEvent.click(screen.getByRole("button", {name: "Krankmeldung eintragen"}));

        await screen.findByText("Im Zeitraum gibt es 2 Buchungen. Sie zählen nicht zur Arbeitszeit.");
        expect(screen.getByText("1 Krankheitstag")).toBeTruthy();
        expect(screen.getByRole("button", {name: "Speichern"}).hasAttribute("disabled")).toBe(false);
    });
});
