// Gemeinsame Hilfen der Komponenten-Tests: angemeldeter User, gemocktes fetch, Datum und Tabellenzeilen
import {vi} from "vitest";
import {screen} from "@testing-library/react";

export const TEST_USER = {
    id: "275f12fb-e116-4857-9f12-fbe116b857fb",
    name: "Test",
    email: "test@example.com",
    avatarUrl: null,
    roleIds: [] as string[],
};

/** Pfad unter dem Test-User, z. B. `userPath("vacations")` */
export const userPath = (rest: string) => `/api/users/${TEST_USER.id}/${rest}`;

/** Was eine Funktion in `mockFetch` über den Request erfährt. `params` enthält die Platzhalter wie `:id`. */
export type MockRequest = {
    method: string;
    path: string;
    params: Record<string, string>;
    body: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- JSON aus dem Test, jeder Test kennt seine Form
};

/**
 * Antwort eines Pfads in `mockFetch`:
 * - Daten: Antwort auf GET als JSON, andere Methoden gelten als nicht gemockt
 * - Funktion: liefert eine Response, Daten (als JSON) oder `undefined` (nicht gemockt). Ein Promise, das nie
 *   erfüllt wird, lässt den Request offen.
 */
export type MockRoute = unknown;

/** Was fast jede Seite lädt: angemeldeter User, Liste der User, Einstellungen mit Defaults, leere Listen */
const defaultRoutes = (): Record<string, MockRoute> => ({
    "/api/auth/me": TEST_USER,
    "/api/users": [TEST_USER],
    "/api/projects": [],
    [userPath("settings")]: {settings: [], values: []},
    [userPath("time-entries")]: [],
    [userPath("vacations")]: [],
    [userPath("holidays")]: [],
    [userPath("sick-leaves")]: [],
});

function matcher(key: string) {
    const names = [...key.matchAll(/:(\w+)/g)].map((m) => m[1]);
    const regex = new RegExp(`^${key.replace(/:\w+/g, "([^/]+)")}$`);
    return (path: string) => {
        const match = regex.exec(path);
        return match && Object.fromEntries(names.map((name, i) => [name, match[i + 1]]));
    };
}

const parseBody = (body: BodyInit | null | undefined) => (typeof body === "string" ? JSON.parse(body) : body);

/**
 * Mockt fetch mit den Pfaden aus `routes` (z. B. `"/api/projects"` oder `"/api/projects/:id"`), dazu den
 * Defaults oben. Ein Pfad in `routes` ersetzt den Default. Alles andere antwortet mit 404 und nennt Methode und Pfad.
 */
export function mockFetch(routes: Record<string, MockRoute> = {}) {
    const entries = Object.entries({...defaultRoutes(), ...routes}).map(([key, route]) => ({
        key,
        route,
        match: matcher(key),
    }));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        const path = new URL(raw, "http://localhost").pathname;
        const method = init?.method ?? "GET";
        // Ein fester Pfad geht einem Pfad mit Platzhalter vor
        const found = entries.find((e) => e.key === path) ?? entries.find((e) => e.match(path));
        if (found) {
            const {route} = found;
            if (typeof route === "function") {
                const params = found.match(path) ?? {};
                const result = await route({method, path, params, body: parseBody(init?.body)});
                if (result instanceof Response) return result;
                if (result !== undefined) return Response.json(result);
            } else if (method === "GET") {
                return Response.json(route);
            }
        }
        return Response.json({error: `Nicht gemockt: ${method} ${path}`}, {status: 404});
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

/** Gesendete Requests mit `method`, wahlweise nur an `path`, mit dem Body als JSON */
export function calls(fetchMock: ReturnType<typeof mockFetch>, method: string, path?: string) {
    return fetchMock.mock.calls
        .map(([input, init]) => ({
            method: init?.method ?? "GET",
            path: new URL(String(input), "http://localhost").pathname,
            body: parseBody(init?.body),
        }))
        .filter((c) => c.method === method && (path === undefined || c.path === path))
        .map(({path, body}) => ({path, body}));
}

/** Fälscht nur Date, Timer laufen normal weiter (tanstack-query, findBy*) */
export function fakeToday(dateTime: string) {
    vi.useFakeTimers({toFake: ["Date"]});
    vi.setSystemTime(new Date(dateTime));
}

/** Die Tabellenzeile, deren Text `text` enthält */
export const rowOf = (text: string) => screen.getByRole("row", {name: (name) => name.includes(text)});
export const findRowOf = (text: string) => screen.findByRole("row", {name: (name) => name.includes(text)});
