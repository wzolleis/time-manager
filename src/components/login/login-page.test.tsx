// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from "vitest";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {UserProvider} from "@/components/login/user-provider";
import {useCurrentUser} from "@/lib/user-context";
import {calls, mockFetch, type MockRequest, TEST_USER as USER} from "@/tests/test-utils";

// jsdom kann kein WebAuthn: der Dialog des Browsers ist gemockt, fetch läuft wie sonst
const browser = vi.hoisted(() => ({startAuthentication: vi.fn()}));
vi.mock("@simplewebauthn/browser", () => ({
    browserSupportsWebAuthn: () => true,
    startAuthentication: browser.startAuthentication,
}));

const PASSWORD = "richtiges-passwort";
const OPTIONS = {challenge: "challenge-vom-server", rpId: "localhost"};
const ASSERTION = {id: "cred-1", rawId: "cred-1", type: "public-key", response: {clientDataJSON: "x"}};

// Ohne Session liefert /me 401, der Login setzt die Session
function mockApi() {
    let loggedIn = false;
    return mockFetch({
        "/api/auth/me": () => (loggedIn ? USER : Response.json({error: "Anmeldung erforderlich"}, {status: 401})),
        "/api/auth/login": ({body}: MockRequest) => {
            if (body.email === USER.email && body.password === PASSWORD) {
                loggedIn = true;
                return USER;
            }
            return Response.json({error: "E-Mail oder Passwort ist falsch"}, {status: 401});
        },
        "/api/auth/passkey-login-options": () => OPTIONS,
        "/api/auth/passkey-login": () => {
            loggedIn = true;
            return USER;
        },
    });
}

function Greeting() {
    const {currentUser} = useCurrentUser();
    return <p>Angemeldet als {currentUser.name}</p>;
}

function renderApp() {
    const queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}});
    render(
        <QueryClientProvider client={queryClient}>
            <UserProvider>
                <Greeting />
            </UserProvider>
        </QueryClientProvider>,
    );
}

afterEach(() => browser.startAuthentication.mockReset());

async function submitLogin(email: string, password: string) {
    fireEvent.change(await screen.findByLabelText("E-Mail"), {target: {value: email}});
    fireEvent.change(screen.getByLabelText("Passwort"), {target: {value: password}});
    fireEvent.click(screen.getByRole("button", {name: "Anmelden"}));
}

describe("Anmeldung", () => {
    it("zeigt ohne Session die Login-Seite statt der Anwendung", async () => {
        mockApi();
        renderApp();
        expect(await screen.findByRole("heading", {name: "Anmelden"})).toBeTruthy();
        expect(screen.queryByText(/Angemeldet als/)).toBeNull();
    });

    it("zeigt bei falschem Passwort die Meldung des Servers", async () => {
        mockApi();
        renderApp();
        await submitLogin(USER.email, "falsch");
        expect((await screen.findByRole("alert")).textContent).toBe("E-Mail oder Passwort ist falsch");
        expect(screen.queryByText(/Angemeldet als/)).toBeNull();
    });

    it("zeigt nach erfolgreichem Login die Anwendung mit dem angemeldeten User", async () => {
        mockApi();
        renderApp();
        await submitLogin(USER.email, PASSWORD);
        expect(await screen.findByText("Angemeldet als Test")).toBeTruthy();
    });

    it("zeigt mit gültiger Session direkt die Anwendung", async () => {
        const fetchMock = mockApi();
        renderApp();
        await submitLogin(USER.email, PASSWORD);
        await screen.findByText("Angemeldet als Test");
        cleanup();

        renderApp();
        expect(await screen.findByText("Angemeldet als Test")).toBeTruthy();
        expect(calls(fetchMock, "POST", "/api/auth/login")).toHaveLength(1);
    });

    it("meldet mit Passkey an und schickt dem Server die Antwort des Browsers", async () => {
        const fetchMock = mockApi();
        browser.startAuthentication.mockResolvedValue(ASSERTION);
        renderApp();

        fireEvent.click(await screen.findByRole("button", {name: "Mit Passkey anmelden"}));

        expect(await screen.findByText("Angemeldet als Test")).toBeTruthy();
        expect(browser.startAuthentication).toHaveBeenCalledWith({optionsJSON: OPTIONS});
        expect(calls(fetchMock, "POST", "/api/auth/passkey-login")[0].body).toEqual({response: ASSERTION});
    });

    it("meldet einen abgebrochenen Dialog des Browsers", async () => {
        const fetchMock = mockApi();
        browser.startAuthentication.mockRejectedValue(Object.assign(new Error("denied"), {name: "NotAllowedError"}));
        renderApp();

        fireEvent.click(await screen.findByRole("button", {name: "Mit Passkey anmelden"}));

        expect((await screen.findByRole("alert")).textContent).toBe("Anmeldung mit Passkey abgebrochen");
        expect(calls(fetchMock, "POST", "/api/auth/passkey-login")).toEqual([]);
    });
});
