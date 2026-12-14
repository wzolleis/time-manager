// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from "vitest";
import {fireEvent, screen, waitFor, within} from "@testing-library/react";
import {
    SHOW_ACTION_BAR_SETTING_ID,
    SKIP_WEEKEND_SETTING_ID,
    SOLL_SETTING_ID,
    VACATION_DAYS_SETTING_ID,
} from "@shared/user-setting";
import {renderApp} from "@/tests/render-app";
import {
    calls,
    fakeToday,
    findRowOf,
    mockFetch,
    type MockRequest,
    rowOf,
    TEST_USER as USER,
    userPath,
} from "@/tests/test-utils";

const SETTINGS = [
    {
        id: SOLL_SETTING_ID,
        name: "Soll",
        description: "Die Anzahl der Stunden, die pro Tag gearbeitet wird. Das heißt auch Soll.",
        type: "number",
        unit: "hour",
        defaultValue: "8",
        validFromUnit: "day",
    },
    {
        id: VACATION_DAYS_SETTING_ID,
        name: "Urlaubstage",
        description: "Die Anzahl der Urlaubstage pro Jahr",
        type: "number",
        unit: "day",
        defaultValue: "30",
        validFromUnit: "year",
    },
    {
        id: SHOW_ACTION_BAR_SETTING_ID,
        name: "Action Bar",
        description: "Zeige die Action-Bar an",
        type: "boolean",
        unit: null,
        defaultValue: "true",
        validFromUnit: "immediately",
    },
    {
        id: SKIP_WEEKEND_SETTING_ID,
        name: "Wochenende überspringen",
        description:
            "Samstage und Sonntage ohne Buchungen beim Blättern im Tagesbericht und im Wochenbericht überspringen",
        type: "boolean",
        unit: null,
        defaultValue: "true",
        validFromUnit: "immediately",
    },
];

const value = (id: string, v: string | null, validFrom: string) => ({
    id,
    userId: USER.id,
    settingId: SOLL_SETTING_ID,
    value: v,
    validFrom,
});

// Einstellung ohne Historie: der Server überschreibt den Wert und setzt heute als gültig ab
const immediateValue = (settingId: string, v: string | null) => ({...value(settingId, v, "2026-10-14"), settingId});
const actionBarValue = (v: string | null) => immediateValue(SHOW_ACTION_BAR_SETTING_ID, v);
const IMMEDIATE = [SHOW_ACTION_BAR_SETTING_ID, SKIP_WEEKEND_SETTING_ID];

function mockApi(values: ReturnType<typeof value>[]) {
    return mockFetch({
        [userPath("settings")]: ({method, body}: MockRequest) => {
            if (method !== "POST") return {settings: SETTINGS, values};
            if (!IMMEDIATE.includes(body.settingId)) {
                return Response.json(value("neu", "6", "2026-10-15"), {status: 201});
            }
            const saved = immediateValue(body.settingId, body.value);
            values.splice(0, values.length, ...values.filter((v) => v.settingId !== body.settingId), saved);
            return Response.json(saved, {status: 201});
        },
    });
}

const renderPage = () => renderApp("/user/settings");

beforeEach(() => fakeToday("2026-10-14T12:00:00"));

/** Body des ersten POST an die API */
const postedBody = (fetchMock: ReturnType<typeof mockApi>) => calls(fetchMock, "POST")[0]?.body;

/** Die Tabelle im Abschnitt mit der Überschrift title */
const sectionOf = (title: string) => screen.getByRole("region", {name: title});

describe("Einstellungen", () => {
    it("zeigt „Allgemein“ und je Einstellung mit Historie eine eigene Tabelle", async () => {
        mockApi([value("a", "6", "2026-03-01")]);
        renderPage();

        await screen.findByText("6 Stunden");
        const headings = screen.getAllByRole("heading", {level: 2}).map((h) => h.textContent);
        expect(headings).toEqual(["Allgemein", "Soll", "Urlaubstage", "Action-Bar"]);

        const general = sectionOf("Allgemein");
        expect(within(general).getByText("Action Bar")).toBeTruthy();
        expect(within(general).queryByRole("columnheader", {name: "Status"})).toBeNull();
        expect(within(general).queryByRole("columnheader", {name: "gültig ab"})).toBeNull();

        const soll = sectionOf("Soll");
        expect(within(soll).getByText("6 Stunden")).toBeTruthy();
        expect(within(soll).getByText("8 Stunden")).toBeTruthy();
        expect(within(soll).queryByText("30 Tage")).toBeNull();
        expect(within(soll).queryByRole("columnheader", {name: "Name"})).toBeNull();
        expect(screen.getAllByText(SETTINGS[0].description)).toHaveLength(1);

        expect(within(sectionOf("Urlaubstage")).getByText("30 Tage")).toBeTruthy();
    });

    it("zeigt ohne eigene Werte die Defaults als aktuell", async () => {
        mockApi([]);
        renderPage();

        await screen.findByText("8 Stunden");
        const soll = rowOf("8 Stunden");
        expect(within(soll).getByText("aktuell")).toBeTruthy();
        expect(within(soll).getByText("–")).toBeTruthy(); // ohne gültig ab
        expect(within(rowOf("30 Tage")).getByText("aktuell")).toBeTruthy();
    });

    it("zeigt abgelaufene, aktuelle und geplante Werte mit den passenden Aktionen", async () => {
        mockApi([value("a", "6", "2026-03-01"), value("b", "7", "2026-11-01")]);
        renderPage();

        await screen.findByText("6 Stunden");
        expect(within(rowOf("8 Stunden")).getByText("abgelaufen")).toBeTruthy();
        expect(within(rowOf("8 Stunden")).queryByRole("button")).toBeNull();

        const current = rowOf("6 Stunden");
        expect(within(current).getByText("aktuell")).toBeTruthy();
        expect(within(current).getByText("01.03.2026")).toBeTruthy();
        expect(within(current).getByRole("button", {name: "Ändern"})).toBeTruthy();
        expect(within(current).queryByRole("button", {name: "Löschen"})).toBeNull();

        const planned = rowOf("7 Stunden");
        expect(within(planned).getByText("geplant")).toBeTruthy();
        expect(within(planned).getByRole("button", {name: "Bearbeiten"})).toBeTruthy();
        expect(within(planned).getByRole("button", {name: "Löschen"})).toBeTruthy();
    });

    it("lehnt mit eigenem Wert ein rückwirkendes gültig ab im Dialog ab", async () => {
        mockApi([value("a", "6", "2026-03-01")]);
        renderPage();

        await screen.findByText("6 Stunden");
        fireEvent.click(within(rowOf("6 Stunden")).getByRole("button", {name: "Ändern"}));

        const from = await screen.findByLabelText("gültig ab");
        expect((from as HTMLInputElement).value).toBe("2026-10-15"); // morgen
        fireEvent.change(from, {target: {value: "2026-10-01"}});
        expect(screen.getByText(/muss in der Zukunft liegen/)).toBeTruthy();
        expect(screen.getByRole("button", {name: "Speichern"}).hasAttribute("disabled")).toBe(true);
    });

    it("speichert einen neuen Wert ab morgen", async () => {
        const fetchMock = mockApi([]);
        renderPage();

        await screen.findByText("8 Stunden");
        fireEvent.click(within(rowOf("8 Stunden")).getByRole("button", {name: "Ändern"}));
        fireEvent.change(await screen.findByLabelText("Wert"), {target: {value: "6"}});
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        await waitFor(() => {
            expect(postedBody(fetchMock)).toEqual({
                settingId: SOLL_SETTING_ID,
                value: "6",
                validFrom: "2026-10-15",
            });
        });
    });

    it("setzt das Soll ab morgen auf den Default zurück", async () => {
        const fetchMock = mockApi([value("a", "6", "2026-03-01")]);
        renderPage();

        await screen.findByText("6 Stunden");
        fireEvent.click(within(rowOf("6 Stunden")).getByRole("button", {name: "Auf Default zurücksetzen"}));
        expect(((await screen.findByLabelText("gültig ab")) as HTMLInputElement).value).toBe("2026-10-15");
        expect(screen.queryByLabelText("Wert")).toBeNull(); // „Default“ hat keine Zahl
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        await waitFor(() => {
            expect(postedBody(fetchMock)).toEqual({
                settingId: SOLL_SETTING_ID,
                value: null,
                validFrom: "2026-10-15",
            });
        });
    });

    it("zeigt einen geplanten „Default“ mit dem aktuellen Default", async () => {
        mockApi([value("a", "6", "2026-03-01"), value("d", null, "2026-10-15")]);
        renderPage();

        const planned = await findRowOf("Default (8 Stunden)");
        expect(within(planned).getByText("geplant")).toBeTruthy();
        expect(within(planned).getByText("15.10.2026")).toBeTruthy();
        expect(within(planned).getByRole("button", {name: "Löschen"})).toBeTruthy();
    });

    it("sperrt das Zurücksetzen, solange der Default gilt", async () => {
        mockApi([]);
        renderPage();

        await screen.findByText("8 Stunden");
        const button = within(rowOf("8 Stunden")).getByRole("button", {name: "Auf Default zurücksetzen"});
        expect(button.hasAttribute("disabled")).toBe(true);
    });
});

describe("Einstellung Action Bar ohne Historie", () => {
    it("zeigt eine Zeile mit „Ja“, ohne Status und ohne gültig ab", async () => {
        mockApi([]);
        renderPage();

        const row = await findRowOf("Action Bar");
        expect(within(row).getByText("Ja")).toBeTruthy();
        expect(within(row).queryByText("aktuell")).toBeNull();
        expect(within(row).queryByText("–")).toBeNull();
        expect(within(row).getByRole("button", {name: "Auf Default zurücksetzen"}).hasAttribute("disabled")).toBe(true);
        expect(screen.getAllByText("Action Bar")).toHaveLength(1);
    });

    it("ändert auf „Nein“ ohne gültig ab, die Zeile zeigt sofort „Nein“", async () => {
        const fetchMock = mockApi([]);
        renderPage();

        const row = await findRowOf("Action Bar");
        fireEvent.click(within(row).getByRole("button", {name: "Ändern"}));
        await screen.findByLabelText("Wert");
        expect(screen.queryByLabelText("gültig ab")).toBeNull();
        expect(screen.queryByLabelText("Art")).toBeNull();

        // Auswahl „Nein“ im Select von Radix
        fireEvent.click(screen.getByLabelText("Wert"));
        fireEvent.click(await screen.findByRole("option", {name: "Nein"}));
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        await waitFor(() => {
            expect(postedBody(fetchMock)).toEqual({
                settingId: SHOW_ACTION_BAR_SETTING_ID,
                value: "false",
            });
        });
        const updated = await findRowOf("Nein");
        expect(within(updated).getByText("Action Bar")).toBeTruthy();
        expect(screen.getAllByText("Action Bar")).toHaveLength(1);
    });

    it("setzt sofort auf den Default zurück", async () => {
        const fetchMock = mockApi([actionBarValue("false")]);
        renderPage();

        const row = await findRowOf("Nein");
        fireEvent.click(within(row).getByRole("button", {name: "Auf Default zurücksetzen"}));

        await screen.findByText("Default (Ja)");
        expect(postedBody(fetchMock)).toEqual({settingId: SHOW_ACTION_BAR_SETTING_ID, value: null});
    });
});

describe("Einstellung Wochenende überspringen", () => {
    it("zeigt „Ja“ und ändert auf „Nein“", async () => {
        const fetchMock = mockApi([]);
        renderPage();

        const row = await findRowOf("Wochenende überspringen");
        expect(within(row).getByText("Ja")).toBeTruthy();
        fireEvent.click(within(row).getByRole("button", {name: "Ändern"}));
        fireEvent.click(await screen.findByLabelText("Wert"));
        fireEvent.click(await screen.findByRole("option", {name: "Nein"}));
        fireEvent.click(screen.getByRole("button", {name: "Speichern"}));

        await waitFor(() =>
            expect(postedBody(fetchMock)).toEqual({settingId: SKIP_WEEKEND_SETTING_ID, value: "false"}),
        );
        expect(within(await findRowOf("Nein")).getByText("Wochenende überspringen")).toBeTruthy();
    });
});

describe("Action-Bar einrichten", () => {
    const section = () => screen.findByRole("region", {name: "Action-Bar"});
    const chosen = () => screen.getByRole("list", {name: "Gewählte Aktionen"});
    const chosenLabels = () =>
        within(chosen())
            .getAllByRole("listitem")
            .map((li) => li.getAttribute("aria-label"));
    const barLabels = () =>
        [...screen.getByRole("navigation", {name: "Aktionen"}).querySelectorAll("a, button")].map((el) =>
            el.getAttribute("aria-label"),
        );
    const rowIn = (list: HTMLElement, label: string) => within(list).getByRole("listitem", {name: label});
    const click = (name: string) => fireEvent.click(screen.getByRole("button", {name}));

    it("fügt hinzu, verschiebt und entfernt, die Leiste zeigt jede Änderung sofort", async () => {
        mockApi([]);
        renderPage();
        await section();
        expect(chosenLabels()).toEqual(["Heute", "Woche", "Einstellungen", "Abmelden"]);

        const reports = screen.getByRole("list", {name: "Reports"});
        fireEvent.click(within(rowIn(reports, "Monat")).getByRole("button", {name: "Hinzufügen"}));
        fireEvent.click(within(rowIn(chosen(), "Monat")).getByRole("button", {name: "Nach oben"}));
        fireEvent.click(within(rowIn(chosen(), "Woche")).getByRole("button", {name: "Entfernen"}));

        expect(chosenLabels()).toEqual(["Heute", "Einstellungen", "Monat", "Abmelden"]);
        await waitFor(() => expect(barLabels()).toEqual(["Heute", "Einstellungen", "Monat", "Abmelden"]));
    });

    it("lässt die letzte Aktion nicht entfernen", async () => {
        localStorage.setItem(`time-manager:action-bar:${USER.id}`, JSON.stringify(["reports-daily"]));
        mockApi([]);
        renderPage();
        await section();

        expect(within(rowIn(chosen(), "Heute")).getByRole("button", {name: "Entfernen"})).toHaveProperty(
            "disabled",
            true,
        );
    });

    it("setzt auf die Standard-Auswahl zurück und stellt mit Rückgängig den Zustand beim Öffnen her", async () => {
        localStorage.setItem(`time-manager:action-bar:${USER.id}`, JSON.stringify(["stamp", "reports-yearly"]));
        mockApi([]);
        renderPage();
        await section();
        expect(screen.getByRole("button", {name: "Rückgängig"})).toHaveProperty("disabled", true);

        click("Zurücksetzen");
        expect(chosenLabels()).toEqual(["Heute", "Woche", "Einstellungen", "Abmelden"]);
        click("Rückgängig");
        expect(chosenLabels()).toEqual(["Stempeln", "Jahr"]);
        expect(screen.getByRole("button", {name: "Rückgängig"})).toHaveProperty("disabled", true);
    });

    it("schaltet eine ausgeschaltete Action-Bar bei der ersten Änderung ein, Rückgängig schaltet sie wieder aus", async () => {
        const fetchMock = mockApi([actionBarValue("false")]);
        renderPage();
        expect(await screen.findByText(/Die Action-Bar ist ausgeschaltet/)).toBeTruthy();

        fireEvent.click(within(rowIn(chosen(), "Woche")).getByRole("button", {name: "Entfernen"}));
        await waitFor(() =>
            expect(postedBody(fetchMock)).toMatchObject({settingId: SHOW_ACTION_BAR_SETTING_ID, value: "true"}),
        );
        expect(await screen.findByRole("navigation", {name: "Aktionen"})).toBeTruthy();
        expect(screen.queryByText(/Die Action-Bar ist ausgeschaltet/)).toBeNull();

        click("Rückgängig");
        await waitFor(() => expect(calls(fetchMock, "POST")[1]?.body).toMatchObject({value: "false"}));
        await waitFor(() => expect(screen.queryByRole("navigation", {name: "Aktionen"})).toBeNull());
        expect(chosenLabels()).toEqual(["Heute", "Woche", "Einstellungen", "Abmelden"]);
    });
});
