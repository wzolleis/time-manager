// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen, waitFor} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {calls, fakeToday, mockFetch, TEST_USER as USER, userPath} from "@/tests/test-utils";

const OVERTIME = userPath("overtime");

// Mo 12.10. bis Mi 14.10.2026 je 9 Stunden (08:00–17:00, Sommerzeit)
const ENTRIES = ["12", "13", "14"].flatMap((d) => [
    {id: `${d}k`, userId: USER.id, type: "kommen", bookedAt: `2026-10-${d}T06:00:00.000Z`, projectId: null},
    {id: `${d}g`, userId: USER.id, type: "gehen", bookedAt: `2026-10-${d}T15:00:00.000Z`, projectId: null},
]);

// Korrektur am Mo 12.10.2026 um 09:00 auf +3:30
const CORRECTION = {userId: USER.id, offset: 210, created: "2026-10-12T07:00:00.000Z"};

function mockApi(overtime: typeof CORRECTION | null, put?: () => Response) {
    return mockFetch({
        [userPath("time-entries")]: ENTRIES,
        [OVERTIME]: ({method}: {method: string}) => (method === "PUT" ? (put?.() ?? CORRECTION) : overtime),
    });
}

const renderPage = () => renderApp("/user/reports/overtime");

beforeEach(() => fakeToday("2026-10-15T05:00:00Z")); // Do 15.10.2026, 07:00

describe("Überstunden", () => {
    it("zeigt den Saldo ab dem Tag der Korrektur und die Korrektur", async () => {
        mockApi(CORRECTION);
        renderPage();
        // 3:30 + 3 × 1:00, heute zählt vor dem ersten Gehen noch nicht
        expect(await screen.findByText("+6:30 h")).toBeTruthy();
        expect(screen.getByText("Korrektur am 12.10.2026: +3:30 h")).toBeTruthy();
    });

    it("rechnet ohne Korrektur ab Beginn der Zeiterfassung", async () => {
        mockApi(null);
        renderPage();
        expect(await screen.findByText("+3:00 h")).toBeTruthy();
        expect(screen.getByText("Keine Korrektur")).toBeTruthy();
    });

    it("speichert den vorbelegten Korrekturwert absolut", async () => {
        const fetchMock = mockApi(CORRECTION);
        renderPage();
        fireEvent.click(await screen.findByRole("button", {name: "Bearbeiten"}));
        expect(screen.getByLabelText("Stunden").textContent).toBe("3");
        expect(screen.getByLabelText("Minuten").textContent).toBe("30");
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(calls(fetchMock, "PUT")).toEqual([{path: OVERTIME, body: {offset: 210}}]);
    });

    it("zeigt die Meldung des Servers im Dialog", async () => {
        mockApi(null, () => Response.json({error: "Dir fehlen die notwendigen Rechte"}, {status: 403}));
        renderPage();
        fireEvent.click(await screen.findByRole("button", {name: "Bearbeiten"}));
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));
        expect((await screen.findByRole("alert")).textContent).toBe("Dir fehlen die notwendigen Rechte");
    });
});
