// src/lib/action-bar-selection.ts
// Auswahl der Action-Bar (features/changes/action-bar-configurable.md): gespeichert je User und Gerät, dazu reine
// Funktionen zum Ändern und zum Aufteilen auf Leiste und Menü. Welche Aktionen es gibt, kennt nur der Katalog in
// application/navigation, hier sind es IDs.
import {useMemo, useSyncExternalStore} from "react";
import {createUserStorage} from "@/lib/user-storage";

/** Breite eines Buttons in der Leiste, auf Touch-Geräten das Mindestmaß für den Finger */
export const ACTION_BAR_BUTTON_WIDTH = 44;
/** Innenabstand der Leiste links und rechts zusammen (px-2) */
const ACTION_BAR_PADDING = 16;

const useActionBarStorage = createUserStorage("action-bar");

/** Die gespeicherten IDs in ihrer Reihenfolge, null: der User hat noch nichts gewählt */
export function parseActionBarIds(text: string | null): string[] | null {
    if (text === null) return null;
    try {
        const ids: unknown = JSON.parse(text);
        return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : null;
    } catch {
        return null;
    }
}

/** Die gespeicherte Auswahl des angemeldeten Users, mit Funktion zum Speichern (null: wieder die Standard-Auswahl) */
export function useStoredActionBarIds(): [string[] | null, (ids: string[] | null) => void] {
    const [text, setText] = useActionBarStorage();
    const ids = useMemo(() => parseActionBarIds(text), [text]);
    return [ids, (next) => setText(next === null ? null : JSON.stringify(next))];
}

/** Verschiebt die Aktion an index um delta Plätze, am Rand bleibt die Liste gleich */
export function moveActionBarId(ids: string[], index: number, delta: number): string[] {
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ids.length) return ids;
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

/** Entfernt eine Aktion. Die letzte bleibt: Ausblenden geht über die Einstellung Action Bar. */
export function removeActionBarId(ids: string[], id: string): string[] {
    return ids.length <= 1 ? ids : ids.filter((other) => other !== id);
}

/** Wie viele Buttons bei dieser Breite nebeneinander passen, mindestens einer */
export const actionBarCapacity = (width: number) =>
    Math.max(1, Math.floor((width - ACTION_BAR_PADDING) / ACTION_BAR_BUTTON_WIDTH));

/**
 * Teilt die Auswahl auf: Passen alle, stehen alle in der Leiste. Sonst bleibt der letzte Platz für den Button
 * „Weitere Aktionen“, und der Rest steht in dessen Menü.
 */
export function splitActionBar<T>(items: T[], width: number): {bar: T[]; menu: T[]} {
    const capacity = actionBarCapacity(width);
    if (items.length <= capacity) return {bar: items, menu: []};
    const inBar = Math.max(0, capacity - 1);
    return {bar: items.slice(0, inBar), menu: items.slice(inBar)};
}

function subscribeResize(listener: () => void) {
    window.addEventListener("resize", listener);
    return () => window.removeEventListener("resize", listener);
}

/** Breite des Fensters, die Leiste nimmt die ganze Breite ein. Ändert sich beim Drehen und beim Ziehen. */
export const useWindowWidth = () => useSyncExternalStore(subscribeResize, () => window.innerWidth);
