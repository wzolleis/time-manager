// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen, waitFor} from "@testing-library/react";
import {renderApp} from "@/tests/render-app";
import {SKIP_WEEKEND_SETTING_ID} from "@shared/user-setting";
import {calls, fakeToday, mockFetch, type MockRequest, TEST_USER as USER, userPath} from "@/tests/test-utils";

const renderPage = (path = "/user/reports/daily") => renderApp(path);

beforeEach(() => {
    fakeToday("2026-10-14T12:00:00");
    mockFetch();
});

describe("Heute", () => {
    it("zeigt die Stempelkarte und die Karten des Tages", async () => {
        renderPage();
        await screen.findByRole("button", {name: "Kommen"});
        expect(screen.getByText("Arbeitszeit")).toBeTruthy();
        expect(screen.getByText("Soll")).toBeTruthy();
        expect(screen.getByRole("button", {name: "Buchung nachtragen"})).toBeTruthy();
    });

    it("zeigt die Stempelkarte nur am heutigen Tag", async () => {
        renderPage();
        await screen.findByRole("button", {name: "Kommen"});
        fireEvent.click(screen.getByRole("button", {name: "Vorheriger Tag"}));
        await screen.findByText("An diesem Tag keine Buchungen.");
        expect(screen.queryByRole("button", {name: "Kommen"})).toBeNull();
    });

    it("„Nächster Tag“ ändert die Adresse", async () => {
        const router = renderPage();
        await screen.findByRole("button", {name: "Kommen"});
        fireEvent.click(screen.getByRole("button", {name: "Nächster Tag"}));
        await waitFor(() => expect(router.state.location.pathname).toBe("/user/reports/daily/2026-10-15"));
        await screen.findByText("An diesem Tag keine Buchungen.");
    });

    describe("Wochenende überspringen", () => {
        // Freitag 2026-10-16, Samstag 17, Montag 19
        const kommen = (bookedAt: string) => ({id: "k", userId: USER.id, type: "kommen", bookedAt, projectId: null});
        const skipWeekend = (value: string) => ({
            settings: [],
            values: [{id: "s", userId: USER.id, settingId: SKIP_WEEKEND_SETTING_ID, value, validFrom: "2026-10-01"}],
        });

        const clickNext = async (router: ReturnType<typeof renderPage>, expected: string) => {
            await screen.findByLabelText("Tag wählen");
            await waitFor(() => expect(screen.queryByText("Laden")).toBeNull());
            fireEvent.click(screen.getByRole("button", {name: "Nächster Tag"}));
            await waitFor(() => expect(router.state.location.pathname).toBe(`/user/reports/daily/${expected}`));
        };

        it("führt ohne eigenen Wert vom Freitag auf den Montag", async () => {
            await clickNext(renderPage("/user/reports/daily/2026-10-16"), "2026-10-19");
        });

        it("führt vom Freitag auf einen gebuchten Samstag", async () => {
            mockFetch({[userPath("time-entries")]: [kommen("2026-10-17T08:00:00.000Z")]});
            await clickNext(renderPage("/user/reports/daily/2026-10-16"), "2026-10-17");
        });

        it("führt mit dem Wert „Nein“ vom Freitag auf den Samstag", async () => {
            mockFetch({[userPath("settings")]: skipWeekend("false")});
            await clickNext(renderPage("/user/reports/daily/2026-10-16"), "2026-10-17");
        });
    });

    it("zeigt den Tag aus der Adresse", async () => {
        renderPage("/user/reports/daily/2026-10-21");
        await screen.findByText("An diesem Tag keine Buchungen.");
        expect(screen.queryByRole("button", {name: "Kommen"})).toBeNull();
        expect((screen.getByLabelText("Tag wählen") as HTMLInputElement).value).toBe("2026-10-21");
    });

    it("meldet einen ungültigen Tag mit Link auf heute", async () => {
        renderPage("/user/reports/daily/2026-02-30");
        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("link", {name: "Zum heutigen Tag"})).toBeTruthy();
    });
});

describe("Optimistic Write", () => {
    const ENTRIES_PATH = userPath("time-entries");
    const KOMMEN = {id: "k1", userId: USER.id, type: "kommen", bookedAt: "2026-10-14T06:00:00.000Z", projectId: null};
    const GEHEN = {id: "g1", userId: USER.id, type: "gehen", bookedAt: "2026-10-14T08:00:00.000Z", projectId: null};

    /** Buchungen liefern (read), schreibende Requests an write geben; alles andere wie in mockFetch */
    function mockTimeEntries(
        entries: object[],
        write: () => Promise<Response>,
        read = async () => Response.json(entries),
    ) {
        const route = ({method}: MockRequest) => (method === "GET" ? read() : write());
        mockFetch({[ENTRIES_PATH]: route, [`${ENTRIES_PATH}/:id`]: route});
    }

    const never = () => new Promise<Response>(() => {});

    /** Kommen stempeln, sobald der Button frei ist */
    async function stampKommen() {
        const button = await screen.findByRole("button", {name: "Kommen"});
        await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(button);
    }
    const reject422 = async () => Response.json({error: "Abgelehnt vom Server"}, {status: 422});

    it("zeigt das Kommen, bevor der Server antwortet", async () => {
        mockTimeEntries([], never);
        renderPage();
        await stampKommen();

        expect(await screen.findByText(/Eingestempelt seit 12:00 Uhr/)).toBeTruthy();
        expect(screen.getByRole("button", {name: "Gehen"})).toBeTruthy();
        // Die vorläufige Buchung kennt der Server noch nicht
        expect((screen.getByRole("button", {name: "Bearbeiten"}) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole("button", {name: "Löschen"}) as HTMLButtonElement).disabled).toBe(true);
    });

    it("nimmt das Kommen bei Ablehnung zurück und zeigt den Fehler", async () => {
        mockTimeEntries([], reject422);
        renderPage();
        await stampKommen();

        expect(await screen.findByText("12:00 Uhr: Abgelehnt vom Server")).toBeTruthy();
        await screen.findByRole("button", {name: "Kommen"});
        expect(screen.queryByText(/Eingestempelt/)).toBeNull();
    });

    it("stempelt Kommen, bevor die Buchungen geladen sind", async () => {
        mockTimeEntries([], never, never);
        renderPage();
        await screen.findByText("Lade Status…");
        await stampKommen();

        expect(await screen.findByText(/Eingestempelt seit 12:00 Uhr/)).toBeTruthy();
        expect(screen.getByRole("button", {name: "Gehen"})).toBeTruthy();
    });

    it("nimmt ein Kommen vor dem Laden bei Ablehnung zurück und zeigt die geladenen Buchungen", async () => {
        // Der User war schon eingestempelt, die Buchungen kommen erst nach der Ablehnung
        let rejected = false;
        const read = async () => (rejected ? Response.json([KOMMEN]) : never());
        const write = async () => {
            rejected = true;
            return Response.json({error: "Schon eingestempelt"}, {status: 422});
        };
        mockTimeEntries([], write, read);
        renderPage();
        await screen.findByText("Lade Status…");
        await stampKommen();

        expect(await screen.findByText("12:00 Uhr: Schon eingestempelt")).toBeTruthy();
        expect(await screen.findByText(/Eingestempelt seit 08:00 Uhr/)).toBeTruthy();
        expect(screen.getByRole("button", {name: "Gehen"})).toBeTruthy();
    });

    it("entfernt eine gelöschte Buchung sofort und stellt sie bei Ablehnung wieder her", async () => {
        let answer!: (res: Response) => void;
        mockTimeEntries([KOMMEN, GEHEN], () => new Promise((resolve) => (answer = resolve)));
        renderPage();
        expect(await screen.findAllByRole("button", {name: "Löschen"})).toHaveLength(2);

        fireEvent.click(screen.getAllByRole("button", {name: "Löschen"})[0]);
        fireEvent.click(await screen.findByRole("button", {name: "Mit Gegenstück"}));
        await screen.findByText("Heute noch keine Buchungen.");

        answer(Response.json({error: "Abgelehnt vom Server"}, {status: 422}));
        expect(await screen.findByText("12:00 Uhr: Abgelehnt vom Server")).toBeTruthy();
        expect(await screen.findAllByRole("button", {name: "Löschen"})).toHaveLength(2);
    });
});

describe("Zeitraum nachtragen", () => {
    // 08:00–10:00 Berlin am Mittwoch, 2026-10-14
    const ENTRIES = [
        {id: "k1", userId: USER.id, type: "kommen", bookedAt: "2026-10-14T06:00:00.000Z", projectId: null},
        {id: "g1", userId: USER.id, type: "gehen", bookedAt: "2026-10-14T08:00:00.000Z", projectId: null},
    ];

    async function openPeriod(entries: object[]) {
        mockFetch({[userPath("time-entries")]: entries});
        renderPage();
        await screen.findByRole("button", {name: "Kommen"});
        fireEvent.click(screen.getByRole("button", {name: "Buchung nachtragen"}));
        fireEvent.click(await screen.findByLabelText("Nachtragen"));
        fireEvent.click(await screen.findByRole("option", {name: "Zeitraum"}));
        return (await screen.findByLabelText("Arbeitszeit")) as HTMLInputElement;
    }

    it("belegt am leeren Tag das Soll vor", async () => {
        const workTime = await openPeriod([]);
        await waitFor(() => expect(workTime.value).toBe("08:00"));
    });

    it("belegt an einem Tag mit Buchungen den Rest zum Soll vor", async () => {
        const workTime = await openPeriod(ENTRIES);
        await waitFor(() => expect(workTime.value).toBe("06:00"));
    });

    // Wann eine Pause nötig ist und wie früh der Beginn sein darf, prüft earliestStart in time-rules.test.ts
    it("passt den Beginn an die Arbeitszeit an, ein eigener Beginn bleibt stehen", async () => {
        const workTime = await openPeriod(ENTRIES);
        const start = screen.getByLabelText("Beginn") as HTMLInputElement;
        await waitFor(() => expect(start.value).not.toBe(""));
        // Frühester Beginn nach dem Gehen um 10:00
        fireEvent.change(workTime, {target: {value: "01:00"}});
        expect(start.value).toBe("10:01");
        // Ein eigener Beginn bleibt stehen
        fireEvent.change(start, {target: {value: "11:00"}});
        fireEvent.change(workTime, {target: {value: "06:00"}});
        expect(start.value).toBe("11:00");
    });
});

describe("Zusammenfassen", () => {
    const ENTRIES_PATH = userPath("time-entries");
    // 08:00–10:00, 10:15–12:00, 12:30–15:00 Berlin am Mittwoch, 2026-10-14 (Sommerzeit, UTC+2)
    const entry = (id: string, type: string, utc: string) => ({
        id,
        userId: USER.id,
        type,
        bookedAt: `2026-10-14T${utc}:00.000Z`,
        projectId: null,
    });
    const TWO_PAIRS = [entry("k1", "kommen", "06:00"), entry("g1", "gehen", "08:00")].concat([
        entry("k2", "kommen", "08:15"),
        entry("g2", "gehen", "10:00"),
    ]);
    const THREE_PAIRS = [...TWO_PAIRS, entry("k3", "kommen", "10:30"), entry("g3", "gehen", "13:00")];

    /** Schreibende Requests bleiben offen, die Liste zeigt die optimistische Änderung */
    const mockEntries = (entries: object[]) =>
        mockFetch({[ENTRIES_PATH]: ({method}: MockRequest) => (method === "GET" ? entries : new Promise(() => {}))});

    it("bietet das Zusammenfassen erst ab drei Buchungspaaren an", async () => {
        mockEntries(TWO_PAIRS);
        renderPage();
        expect(await screen.findAllByRole("button", {name: "Löschen"})).toHaveLength(4);
        expect(screen.queryByRole("button", {name: "Zusammenfassen"})).toBeNull();
    });

    it("zeigt die Vorschau und fasst den Tag sofort zusammen", async () => {
        const fetch = mockEntries(THREE_PAIRS);
        renderPage();
        fireEvent.click(await screen.findByRole("button", {name: "Zusammenfassen"}));
        expect(await screen.findByText("Vorher: 08:00–10:00, 10:15–12:00, 12:30–15:00")).toBeTruthy();
        expect(screen.getByText("Nachher: 08:00–11:45, 12:30–15:00")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", {name: "Zusammenfassen"}));
        await waitFor(() => expect(screen.getAllByRole("button", {name: "Löschen"})).toHaveLength(4));
        expect(screen.getByText("11:45 Uhr")).toBeTruthy();
        expect(calls(fetch, "POST")).toEqual([{path: ENTRIES_PATH, body: {mergeDay: "2026-10-14"}}]);
    });
});
