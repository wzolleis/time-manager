// src/lib/user-storage.ts
// Ein Wert je User im localStorage, z. B. Industriezeit oder die Auswahl der Action-Bar. Er gilt nur auf diesem Gerät.
import {useCallback, useSyncExternalStore} from "react";
import {useCurrentUser} from "@/lib/user-context";

/**
 * Legt einen Speicher unter dem Schlüssel `time-manager:<name>:<userId>` an. Der Hook liefert den Text (null: kein
 * Wert) und eine Funktion zum Schreiben (null: Wert löschen). Ohne localStorage (z. B. gesperrt im privaten Fenster)
 * gilt der Wert nur bis zum Neuladen.
 */
export function createUserStorage(name: string) {
    const keyOf = (userId: string) => `time-manager:${name}:${userId}`;
    const fallback = new Map<string, string | null>();
    const listeners = new Set<() => void>();

    function read(userId: string): string | null {
        try {
            return localStorage.getItem(keyOf(userId));
        } catch {
            return fallback.get(userId) ?? null;
        }
    }

    function write(userId: string, value: string | null) {
        try {
            if (value === null) localStorage.removeItem(keyOf(userId));
            else localStorage.setItem(keyOf(userId), value);
        } catch {
            fallback.set(userId, value);
        }
        listeners.forEach((l) => l());
    }

    function subscribe(listener: () => void) {
        listeners.add(listener);
        window.addEventListener("storage", listener); // Änderung in einem anderen Tab
        return () => {
            listeners.delete(listener);
            window.removeEventListener("storage", listener);
        };
    }

    /** Der Wert für den angemeldeten User, mit Funktion zum Schreiben */
    return function useUserStorage(): [string | null, (value: string | null) => void] {
        const userId = useCurrentUser().currentUser.id;
        const value = useSyncExternalStore(subscribe, () => read(userId));
        const setValue = useCallback((next: string | null) => write(userId, next), [userId]);
        return [value, setValue];
    };
}
