// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {screen, waitFor} from "@testing-library/react";
import {ADMIN_ROLE_ID} from "@shared/role";
import {createTestRouter, renderApp} from "@/tests/render-app";
import {mockFetch, TEST_USER, userPath} from "@/tests/test-utils";

// Pro Route die Überschrift (h1), an der man die Seite erkennt.
// Neue Route anlegen = hier eintragen, sonst schlägt der Test unten fehl.
const HEADINGS: Record<string, string> = {
    "/": "Dashboard",
    "/dashboard": "Dashboard",
    "/admin": "Administrator Dashboard",
    "/admin/users": "Benutzerverwaltung",
    "/admin/settings": "Einstellungen",
    "/admin/holidays": "Feiertage für alle",
    "/admin/api-tokens": "Agent-Zugänge",
    "/admin/backups": "Backups",
    "/user": "User Dashboard",
    "/user/reports": "Report",
    "/user/reports/daily": "Heute",
    "/user/reports/weekly": "Wochenbericht",
    "/user/reports/monthly": "Monatsbericht",
    "/user/reports/yearly": "Jahresbericht",
    "/user/reports/overtime": "Überstunden",
    "/user/vacations": "Urlaub",
    "/user/sick-leaves": "Krankmeldungen",
    "/user/settings": "Einstellungen",
    "/user/projects": "Projekte",
    "/user/holidays": "Feiertage",
    "/user/api-tokens": "Agent-Zugang",
    "/user/passkeys": "Passkeys",
};

// Routen mit Parametern ($id) oder Platzhaltern (*) brauchen konkrete Werte und bleiben außen vor
const paths = Object.keys(createTestRouter("/").routesByPath).filter((p) => !p.includes("$") && !p.includes("*"));

// Routen mit Parametern: je Route eine konkrete Adresse und ihre Überschrift
const PARAM_HEADINGS: Record<string, [string, string]> = {
    "/user/reports/daily/$day": ["/user/reports/daily/2026-10-21", "Heute"],
    "/user/reports/weekly/$week": ["/user/reports/weekly/2026-W43", "Wochenbericht"],
    "/user/reports/monthly/$month": ["/user/reports/monthly/2026-10", "Monatsbericht"],
    "/user/reports/yearly/$year": ["/user/reports/yearly/2026", "Jahresbericht"],
};
const paramRoutes = Object.keys(createTestRouter("/").routesByPath).filter((p) => p.includes("$"));

// Auch das Administrator-Menü wird gerendert
const ADMIN = {...TEST_USER, roleIds: [ADMIN_ROLE_ID]};

// Was die Seiten über die Defaults von mockFetch hinaus laden
beforeEach(() => {
    mockFetch({
        "/api/auth/me": ADMIN,
        "/api/users": [ADMIN],
        [userPath("overtime")]: null,
        "/api/holidays": [],
        "/api/api-tokens": [],
        "/api/admin/api-tokens": [],
        "/api/passkeys": [],
        "/api/backups": {runs: [], lastCopiedAt: null, configured: true},
    });
});

describe("Routen", () => {
    it("jede Route des Routers hat einen Eintrag im Test (und umgekehrt)", () => {
        expect([...paths].sort()).toEqual(Object.keys(HEADINGS).sort());
    });

    it("jede Route mit Parametern hat eine Adresse im Test (und umgekehrt)", () => {
        expect([...paramRoutes].sort()).toEqual(Object.keys(PARAM_HEADINGS).sort());
    });

    const addresses = [...paths.map((path) => [path, HEADINGS[path]]), ...Object.values(PARAM_HEADINGS)] as [
        string,
        string | undefined,
    ][];

    describe.each(addresses)("%s", (path, heading) => {
        it("wird angezeigt", async () => {
            expect(heading, `Für ${path} fehlt die Überschrift in HEADINGS`).toBeDefined();

            const router = renderApp(path);

            // Die Seite zeigt ihre Überschrift (wirft, wenn sie nicht erscheint)
            await screen.findByRole("heading", {level: 1, name: heading!});

            // Keine Weiterleitung, kein Fehler, keine Not-Found-Seite
            await waitFor(() => expect(router.state.status).toBe("idle"));
            expect(router.state.location.pathname).toBe(path);
            expect(router.state.matches.at(-1)?.status).toBe("success");
            // vorher: expect(screen.queryByText(/not found/i)).toBeNull();
            expect(screen.queryByRole("heading", {name: "Seite nicht gefunden"})).toBeNull();
        });
    });

    it("eine unbekannte URL zeigt die Not-Found-Seite", async () => {
        renderApp("/gibt-es-nicht");

        await screen.findByRole("heading", {level: 1, name: "Seite nicht gefunden"});
        expect(screen.getByText("/gibt-es-nicht")).toBeTruthy();
        expect(screen.getByRole("link", {name: "Zur Startseite"}).getAttribute("href")).toBe("/");
    });
});
