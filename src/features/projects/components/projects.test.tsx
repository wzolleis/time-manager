// @vitest-environment jsdom
import {describe, expect, it} from "vitest";
import {fireEvent, screen, waitFor, within} from "@testing-library/react";
import type {Project} from "@shared/project";
import {renderApp} from "@/tests/render-app";
import {calls, mockFetch, type MockRequest, rowOf} from "@/tests/test-utils";

const PROJECTS: Project[] = [
    {id: "p1", name: "Website"},
    {id: "p2", name: "Akquise"},
    {id: "p3", name: "Migration"},
];

// Kleiner Server im Speicher: Löschen und Ändern wirken sich auf das nächste Laden der Liste aus
function mockApi({deleteError}: {deleteError?: string} = {}) {
    let projects = [...PROJECTS];
    return mockFetch({
        "/api/projects": () => projects,
        "/api/projects/:id": ({method, params, body}: MockRequest) => {
            if (method === "DELETE") {
                if (deleteError) return Response.json({error: deleteError}, {status: 409});
                projects = projects.filter((p) => p.id !== params.id);
                return new Response(null, {status: 204});
            }
            if (method === "PATCH") {
                projects = projects.map((p) => (p.id === params.id ? {...p, ...(body as Partial<Project>)} : p));
                return projects.find((p) => p.id === params.id);
            }
        },
    });
}

const renderPage = (path = "/user/projects") => renderApp(path);

const names = () =>
    screen
        .getAllByRole("row")
        .slice(1) // Kopfzeile
        .map((row) => within(row).getAllByRole("cell")[0].textContent);

describe("Projekte", () => {
    it("zeigt die Projekte und sortiert sie nach Name", async () => {
        mockApi();
        renderPage();

        await screen.findByText("Website");
        expect(names()).toEqual(["Website", "Akquise", "Migration"]);

        fireEvent.click(screen.getByRole("button", {name: "Name"}));
        expect(names()).toEqual(["Akquise", "Migration", "Website"]);

        fireEvent.click(screen.getByRole("button", {name: /Name/}));
        expect(names()).toEqual(["Website", "Migration", "Akquise"]);
    });

    it("zeigt eine leere Liste in der Tabelle", async () => {
        mockFetch(); // ohne Projekte
        renderPage();

        expect(await screen.findByRole("cell", {name: "Keine Projekte vorhanden."})).toBeTruthy();
    });

    it("löscht ein Projekt erst nach Bestätigung", async () => {
        const fetchMock = mockApi();
        renderPage();

        await screen.findByText("Akquise");
        fireEvent.click(within(rowOf("Akquise")).getByRole("button", {name: "Löschen"}));

        const dialog = await screen.findByRole("alertdialog");
        expect(within(dialog).getByText("Akquise löschen?")).toBeTruthy();
        expect(calls(fetchMock, "DELETE")).toEqual([]);

        fireEvent.click(within(dialog).getByRole("button", {name: "Löschen"}));
        await waitFor(() => expect(screen.queryByText("Akquise")).toBeNull());
        expect(calls(fetchMock, "DELETE").map((c) => c.path)).toEqual(["/api/projects/p2"]);
        expect(names()).toEqual(["Website", "Migration"]);
    });

    it("zeigt einen Fehler beim Löschen in der Zeile des Projekts", async () => {
        mockApi({deleteError: "Das Projekt hat noch Buchungen"});
        renderPage();

        await screen.findByText("Akquise");
        fireEvent.click(within(rowOf("Akquise")).getByRole("button", {name: "Löschen"}));
        fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", {name: "Löschen"}));

        const alert = await within(rowOf("Akquise")).findByRole("alert");
        expect(alert.textContent).toBe("Das Projekt hat noch Buchungen");
        expect(within(rowOf("Website")).queryByRole("alert")).toBeNull();
    });

    it("benennt ein Projekt um", async () => {
        const fetchMock = mockApi();
        renderPage();

        await screen.findByText("Migration");
        fireEvent.click(within(rowOf("Migration")).getByRole("button", {name: "Bearbeiten"}));

        const dialog = await screen.findByRole("dialog");
        const name = within(dialog).getByLabelText("Name") as HTMLInputElement;
        expect(name.value).toBe("Migration");
        fireEvent.change(name, {target: {value: "Migration 2027"}});
        fireEvent.click(within(dialog).getByRole("button", {name: "Speichern"}));

        await screen.findByText("Migration 2027");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(calls(fetchMock, "PATCH")).toEqual([{path: "/api/projects/p3", body: {name: "Migration 2027"}}]);
    });

    it("schließt den Dialog ohne Anfrage, wenn sich nichts geändert hat", async () => {
        const fetchMock = mockApi();
        renderPage();

        await screen.findByText("Website");
        fireEvent.click(within(rowOf("Website")).getByRole("button", {name: "Bearbeiten"}));
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", {name: "Speichern"}));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(calls(fetchMock, "PATCH")).toEqual([]);
    });
});
