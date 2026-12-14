// @vitest-environment jsdom
import {beforeEach, describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen, within} from "@testing-library/react";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {UserContext} from "@/lib/user-context";
import {ApiTokensPage} from "@features/api-tokens/components/api-tokens-page";
import {calls, fakeToday, findRowOf, mockFetch, type MockRequest, TEST_USER as USER} from "@/tests/test-utils";

const LAPTOP = {
    id: "a1",
    userId: USER.id,
    name: "Laptop",
    createdAt: "2026-06-01T06:00:00.000Z",
    lastUsedAt: null,
    expiresAt: "2026-06-05T06:00:00.000Z", // vor dem 10.06.: abgelaufen
};
const SERVER = {...LAPTOP, id: "a2", name: "Server", expiresAt: null};
const TOKEN = "tm_geheim-nur-einmal-sichtbar";

function mockApi() {
    return mockFetch({
        "/api/api-tokens": ({method, body}: MockRequest) => {
            if (method === "GET") return [LAPTOP, SERVER];
            if (method === "POST")
                return Response.json({...SERVER, id: "a3", name: body.name, token: TOKEN}, {status: 201});
        },
        "/api/api-tokens/a2": ({method}: MockRequest) =>
            method === "DELETE" ? new Response(null, {status: 204}) : undefined,
    });
}

function renderPage() {
    const queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}});
    render(
        <QueryClientProvider client={queryClient}>
            <UserContext.Provider value={{currentUser: USER}}>
                <ApiTokensPage />
            </UserContext.Provider>
        </QueryClientProvider>,
    );
}

beforeEach(() => fakeToday("2026-06-10T12:00:00"));

describe("ApiTokensPage", () => {
    it("markiert abgelaufene Tokens und zeigt Tokens ohne Ablauf", async () => {
        mockApi();
        renderPage();

        const laptop = await findRowOf("Laptop");
        expect(within(laptop).getByText(/abgelaufen/)).toBeTruthy();
        const server = await findRowOf("Server");
        expect(within(server).getByText("kein Ablauf")).toBeTruthy();
    });

    it("zeigt das Token nach dem Erzeugen einmal an, beim nächsten Öffnen nicht mehr", async () => {
        const fetchMock = mockApi();
        renderPage();
        await screen.findByText("Laptop");

        fireEvent.click(screen.getByRole("button", {name: "Token erzeugen"}));
        fireEvent.change(screen.getByLabelText("Name"), {target: {value: "  Claude Code  "}});
        fireEvent.click(screen.getByRole("button", {name: "Erzeugen"}));

        expect(await screen.findByDisplayValue(TOKEN)).toBeTruthy();
        expect(calls(fetchMock, "POST")[0].body).toEqual({name: "Claude Code", expiresInDays: 90});

        fireEvent.click(screen.getByRole("button", {name: "Fertig"}));
        fireEvent.click(screen.getByRole("button", {name: "Token erzeugen"}));
        expect(screen.queryByDisplayValue(TOKEN)).toBeNull();
    });

    it("widerruft ein Token erst nach der Rückfrage", async () => {
        const fetchMock = mockApi();
        renderPage();

        const server = await findRowOf("Server");
        fireEvent.click(within(server).getByRole("button", {name: "Widerrufen"}));
        expect(calls(fetchMock, "DELETE")).toHaveLength(0);

        const dialog = await screen.findByRole("alertdialog");
        fireEvent.click(within(dialog).getByRole("button", {name: "Widerrufen"}));
        await vi.waitFor(() => expect(calls(fetchMock, "DELETE")).toHaveLength(1));
        expect(calls(fetchMock, "DELETE")[0].path).toBe("/api/api-tokens/a2");
    });
});
