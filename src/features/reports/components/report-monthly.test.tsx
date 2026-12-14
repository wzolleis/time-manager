// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen, waitFor} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {fakeToday, mockFetch} from "@/tests/test-utils";

const renderPage = (path = "/user/reports/monthly") => renderApp(path);

beforeEach(() => {
    fakeToday("2026-10-14T12:00:00");
    mockFetch();
});

describe("Monatsbericht", () => {
    // Rendert die ganze App mit Router, bei parallelen Testläufen reicht die Standardwartezeit von 1 s nicht immer
    it("öffnet mit einem Klick auf die Woche den Wochenbericht dieser Woche", {timeout: 10_000}, async () => {
        const slow = {timeout: 3000};
        const router = renderPage("/user/reports/monthly/2026-10");
        fireEvent.click(await screen.findByRole("link", {name: /KW 43\/2026/}, slow));
        await waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/weekly/2026-W43"), slow);
        expect(await screen.findByRole("heading", {level: 1, name: "Wochenbericht"}, slow)).toBeTruthy();
    });

    it("blättert über die Adresse", async () => {
        const router = renderPage("/user/reports/monthly/2026-12");
        await screen.findByRole("link", {name: /KW 49\/2026/});
        fireEvent.click(screen.getByRole("button", {name: "Nächster Monat"}));
        await waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/monthly/2027-01"));
    });

    it("meldet einen ungültigen Monat mit Link auf den aktuellen", async () => {
        renderPage("/user/reports/monthly/2026-13");
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("link", {name: "Zum aktuellen Monat"})).toBeTruthy();
    });
});
