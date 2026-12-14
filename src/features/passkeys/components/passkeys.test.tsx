// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen, within} from "@testing-library/react";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {UserContext} from "@/lib/user-context";
import {PasskeysPage} from "@features/passkeys/components/passkeys-page";
import {calls, findRowOf, mockFetch, type MockRequest, TEST_USER as USER} from "@/tests/test-utils";

// jsdom kann kein WebAuthn: der Dialog des Browsers ist gemockt, fetch läuft wie sonst
const browser = vi.hoisted(() => ({startRegistration: vi.fn()}));
vi.mock("@simplewebauthn/browser", () => ({startRegistration: browser.startRegistration}));

const MACBOOK = {
    id: "p1",
    userId: USER.id,
    name: "MacBook",
    backedUp: true,
    createdAt: "2026-06-01T06:00:00.000Z",
    lastUsedAt: null,
};
const OPTIONS = {challenge: "challenge-vom-server", rp: {name: "Time Manager", id: "localhost"}};
const ATTESTATION = {id: "cred-2", rawId: "cred-2", type: "public-key", response: {clientDataJSON: "x"}};

function mockApi() {
    return mockFetch({
        "/api/passkeys": ({method}: MockRequest) => (method === "GET" ? [MACBOOK] : undefined),
        "/api/auth/passkey-register-options": ({method}: MockRequest) => (method === "POST" ? OPTIONS : undefined),
        "/api/auth/passkey-register": ({method, body}: MockRequest) =>
            method === "POST" ? Response.json({...MACBOOK, id: "p2", name: body.name}, {status: 201}) : undefined,
        "/api/passkeys/p1": ({method}: MockRequest) =>
            method === "DELETE" ? new Response(null, {status: 204}) : undefined,
    });
}

function renderPage() {
    const queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}});
    render(
        <QueryClientProvider client={queryClient}>
            <UserContext.Provider value={{currentUser: USER}}>
                <PasskeysPage />
            </UserContext.Provider>
        </QueryClientProvider>,
    );
}

async function addPasskey(name: string) {
    fireEvent.click(screen.getByRole("button", {name: "Passkey hinzufügen"}));
    fireEvent.change(await screen.findByLabelText("Name"), {target: {value: name}});
    fireEvent.click(screen.getByRole("button", {name: "Weiter"}));
}

afterEach(() => browser.startRegistration.mockReset());

describe("PasskeysPage", () => {
    it("zeigt die Passkeys mit Synchronisierung und letzter Nutzung", async () => {
        mockApi();
        renderPage();

        const row = await findRowOf("MacBook");
        expect(within(row).getByText("ja")).toBeTruthy();
        expect(within(row).getByText("nie")).toBeTruthy();
    });

    it("trägt einen Passkey mit Namen und der Antwort des Browsers ein", async () => {
        const fetchMock = mockApi();
        browser.startRegistration.mockResolvedValue(ATTESTATION);
        renderPage();
        await screen.findByText("MacBook");

        await addPasskey("  iPhone ");

        await vi.waitFor(() => expect(calls(fetchMock, "POST", "/api/auth/passkey-register")).toHaveLength(1));
        expect(browser.startRegistration).toHaveBeenCalledWith({optionsJSON: OPTIONS});
        expect(calls(fetchMock, "POST", "/api/auth/passkey-register")[0].body).toEqual({
            name: "iPhone",
            response: ATTESTATION,
        });
    });

    it("meldet, wenn das Gerät schon einen Passkey hat, und speichert nichts", async () => {
        const fetchMock = mockApi();
        browser.startRegistration.mockRejectedValue(
            Object.assign(new Error("previously registered"), {
                name: "InvalidStateError",
                code: "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED",
            }),
        );
        renderPage();
        await screen.findByText("MacBook");

        await addPasskey("iPhone");

        expect((await screen.findByRole("alert")).textContent).toBe(
            "Auf diesem Gerät ist schon ein Passkey für dich eingetragen",
        );
        expect(calls(fetchMock, "POST", "/api/auth/passkey-register")).toHaveLength(0);
    });

    it("löscht einen Passkey erst nach der Rückfrage", async () => {
        const fetchMock = mockApi();
        renderPage();

        const row = await findRowOf("MacBook");
        fireEvent.click(within(row).getByRole("button", {name: "Löschen"}));
        expect(calls(fetchMock, "DELETE", "/api/passkeys/p1")).toHaveLength(0);

        const dialog = await screen.findByRole("alertdialog");
        fireEvent.click(within(dialog).getByRole("button", {name: "Löschen"}));

        await vi.waitFor(() => expect(calls(fetchMock, "DELETE", "/api/passkeys/p1")).toHaveLength(1));
    });
});
