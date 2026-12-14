// @vitest-environment jsdom
import {describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {UserRolesDialog} from "./user-roles-dialog";
import {ADMIN_ROLE_ID, USER_ROLE_ID} from "@shared/role";
import {calls, mockFetch, type MockRequest} from "@/tests/test-utils";

const ADMIN = {id: ADMIN_ROLE_ID, name: "Administrator"};
const USER_ROLE = {id: USER_ROLE_ID, name: "User"};
const USER = {id: "275f12fb-e116-4857-9f12-fbe116b857fb", name: "Bob", email: "bob@example.com", avatarUrl: null};

function mockApi(putResponse: () => Response) {
    return mockFetch({
        "/api/roles": [ADMIN, USER_ROLE],
        [`/api/users/${USER.id}/roles`]: ({method}: MockRequest) => (method === "PUT" ? putResponse() : [USER_ROLE]),
    });
}

function renderDialog() {
    const queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}});
    render(
        <QueryClientProvider client={queryClient}>
            <UserRolesDialog user={USER} />
        </QueryClientProvider>,
    );
}

describe("UserRolesDialog", () => {
    it("zeigt die Rollen des Users und speichert die Auswahl", async () => {
        const fetchMock = mockApi(() => Response.json([ADMIN, USER_ROLE]));
        renderDialog();
        fireEvent.click(screen.getByRole("button", {name: "Rollen"}));

        const admin = (await screen.findByLabelText("Administrator")) as HTMLInputElement;
        expect(admin.checked).toBe(false);
        expect((screen.getByLabelText("User") as HTMLInputElement).checked).toBe(true);

        fireEvent.click(admin);
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(calls(fetchMock, "PUT")[0].body).toEqual({roleIds: [USER_ROLE_ID, ADMIN_ROLE_ID]});
    });

    it("zeigt die Meldung des Servers, wenn der letzte Administrator entfernt würde", async () => {
        mockApi(() => Response.json({error: "Es muss mindestens ein Administrator bleiben"}, {status: 409}));
        renderDialog();
        fireEvent.click(screen.getByRole("button", {name: "Rollen"}));
        fireEvent.click(await screen.findByLabelText("User"));
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        expect((await screen.findByRole("alert")).textContent).toBe("Es muss mindestens ein Administrator bleiben");
    });

    it("zeigt ohne Rechte die Meldung des Servers", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(async () =>
                Response.json({error: "Dir fehlen die notwendigen Rechte für diese Aktion"}, {status: 403}),
            ),
        );
        renderDialog();
        fireEvent.click(screen.getByRole("button", {name: "Rollen"}));

        expect((await screen.findByRole("alert")).textContent).toBe(
            "Dir fehlen die notwendigen Rechte für diese Aktion",
        );
    });
});
