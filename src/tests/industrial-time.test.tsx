// @vitest-environment jsdom
// Use Case features/use-case/industriezeit.md: Umschalten im Benutzermenü
import {beforeEach, describe, expect, it} from "vitest";
import {cleanup, fireEvent, screen} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch, TEST_USER as USER, userPath} from "@/tests/test-utils";

// Mo 02.03.2026: 8 Std 30 Min Arbeitszeit, Soll 8 Std
const ENTRIES = [
    {id: "1", userId: USER.id, type: "kommen", bookedAt: "2026-03-02T07:00:00.000Z", projectId: null},
    {id: "2", userId: USER.id, type: "gehen", bookedAt: "2026-03-02T15:30:00.000Z", projectId: null},
];

beforeEach(() => {
    fakeToday("2026-10-14T12:00:00");
    mockFetch({[userPath("time-entries")]: ENTRIES});
});

const DAY = "/user/reports/daily/2026-03-02";

// Öffnet das Benutzermenü (Radix öffnet in jsdom über die Tastatur) und liefert den Eintrag Industriezeit
async function openIndustrialTimeItem() {
    fireEvent.keyDown(await screen.findByRole("button", {name: "Benutzermenü"}), {key: "Enter"});
    return screen.findByRole("menuitemcheckbox", {name: "Industriezeit"});
}

async function toggle() {
    fireEvent.click(await openIndustrialTimeItem());
}

describe("Industriezeit", () => {
    it("zeigt ohne Einstellung Stunden und Minuten, im Benutzermenü ist Industriezeit nicht angehakt", async () => {
        renderApp(DAY);
        expect(await screen.findByText("8 Std 30 Min")).toBeTruthy();
        expect(screen.getByText("+30 Min")).toBeTruthy();
        expect((await openIndustrialTimeItem()).getAttribute("aria-checked")).toBe("false");
    });

    it("schaltet im Benutzermenü hin und zurück, das Häkchen zeigt den aktuellen Zustand", async () => {
        renderApp(DAY);
        await screen.findByText("8 Std 30 Min");
        await toggle();
        expect(await screen.findByText("8,50 h")).toBeTruthy();
        expect(screen.getByText("+0,50 h")).toBeTruthy();
        expect(screen.getByText("8,00 h")).toBeTruthy(); // Soll
        expect((await openIndustrialTimeItem()).getAttribute("aria-checked")).toBe("true");

        fireEvent.click(screen.getByRole("menuitemcheckbox", {name: "Industriezeit"}));
        expect(await screen.findByText("8 Std 30 Min")).toBeTruthy();
    });

    it("bleibt nach erneutem Rendern aktiv, pro User", async () => {
        renderApp(DAY);
        await screen.findByText("8 Std 30 Min");
        await toggle();
        await screen.findByText("8,50 h");
        cleanup();

        renderApp(DAY);
        expect(await screen.findByText("8,50 h")).toBeTruthy();
        expect(localStorage.getItem(`time-manager:industriezeit:${USER.id}`)).toBe("1");
    });
});
