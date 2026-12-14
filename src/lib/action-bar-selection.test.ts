import {describe, expect, it} from "vitest";
import {
    actionBarCapacity,
    moveActionBarId,
    parseActionBarIds,
    removeActionBarId,
    splitActionBar,
} from "@/lib/action-bar-selection";

describe("parseActionBarIds", () => {
    it("liefert ohne Wert und bei kaputtem Text null, dann gilt die Standard-Auswahl", () => {
        expect(parseActionBarIds(null)).toBeNull();
        expect(parseActionBarIds("{kaputt")).toBeNull();
        expect(parseActionBarIds('{"a": 1}')).toBeNull();
    });

    it("liest die IDs in ihrer Reihenfolge und überspringt alles, was kein Text ist", () => {
        expect(parseActionBarIds('["b", 1, "a"]')).toEqual(["b", "a"]);
    });
});

describe("moveActionBarId", () => {
    it("tauscht mit dem Nachbarn und bleibt am Rand stehen", () => {
        expect(moveActionBarId(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
        expect(moveActionBarId(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
        expect(moveActionBarId(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
        expect(moveActionBarId(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
    });
});

describe("removeActionBarId", () => {
    it("entfernt eine Aktion, aber nie die letzte", () => {
        expect(removeActionBarId(["a", "b"], "a")).toEqual(["b"]);
        expect(removeActionBarId(["a"], "a")).toEqual(["a"]);
    });
});

describe("splitActionBar", () => {
    const ten = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];

    it("rechnet mit 44 px je Button und dem Innenabstand der Leiste", () => {
        expect(actionBarCapacity(320)).toBe(6);
        expect(actionBarCapacity(375)).toBe(8);
        expect(actionBarCapacity(10)).toBe(1);
    });

    it("zeigt alle in der Leiste, wenn sie passen", () => {
        expect(splitActionBar(ten.slice(0, 6), 320)).toEqual({bar: ten.slice(0, 6), menu: []});
    });

    it("lässt den letzten Platz für das Menü frei, wenn nicht alle passen", () => {
        expect(splitActionBar(ten, 320)).toEqual({bar: ten.slice(0, 5), menu: ten.slice(5)});
    });
});
