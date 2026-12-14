import {describe, expect, it} from "vitest";
import {
    ACTION_BAR_ITEMS,
    actionBarIdsToStore,
    actionBarItemsOf,
    availableActionBarItems,
} from "@/application/navigation/action-bar-items";

const idsOf = (stored: string[] | null, isAdmin = false) => actionBarItemsOf(stored, isAdmin).map((item) => item.id);

describe("actionBarItemsOf", () => {
    it("zeigt ohne Auswahl Heute, Woche, Einstellungen und Abmelden", () => {
        expect(idsOf(null)).toEqual(["reports-daily", "reports-weekly", "user-settings", "logout"]);
    });

    it("behält die Reihenfolge und lässt unbekannte und doppelte IDs weg", () => {
        expect(idsOf(["stamp", "weg", "reports-monthly", "stamp"])).toEqual(["stamp", "reports-monthly"]);
    });

    it("zeigt Aktionen der Administration nur mit der Rolle", () => {
        expect(idsOf(["backups", "stamp"], true)).toEqual(["backups", "stamp"]);
        expect(idsOf(["backups", "stamp"], false)).toEqual(["stamp"]);
    });

    it("nimmt die Standard-Auswahl, wenn nichts übrig bleibt", () => {
        expect(idsOf(["backups"], false)).toEqual(idsOf(null));
        expect(idsOf([])).toEqual(idsOf(null));
    });
});

describe("actionBarIdsToStore", () => {
    it("behält Aktionen der Administration, die der User gerade nicht sehen darf", () => {
        expect(actionBarIdsToStore(["stamp", "logout"], ["backups", "stamp"], false)).toEqual([
            "stamp",
            "logout",
            "backups",
        ]);
        expect(actionBarIdsToStore(["stamp"], ["backups", "stamp"], true)).toEqual(["stamp"]);
    });
});

describe("ACTION_BAR_ITEMS", () => {
    it("hat für jede Aktion ein eigenes Icon und eine eigene ID", () => {
        expect(new Set(ACTION_BAR_ITEMS.map((item) => item.icon)).size).toBe(ACTION_BAR_ITEMS.length);
        expect(new Set(ACTION_BAR_ITEMS.map((item) => item.id)).size).toBe(ACTION_BAR_ITEMS.length);
    });

    it("bietet ohne Rolle die Gruppe Administration nicht an", () => {
        const groups = (isAdmin: boolean) => availableActionBarItems([], isAdmin).map((g) => g.label);
        expect(groups(false)).toEqual(["Reports", "Zeiterfassung", "Konto"]);
        expect(groups(true)).toEqual(["Reports", "Zeiterfassung", "Konto", "Administration"]);
    });
});
