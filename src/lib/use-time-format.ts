// src/lib/use-time-format.ts
// Anzeige der Dauern in Stunden und Minuten oder in Industriezeit (features/use-case/industriezeit.md).
// Die Einstellung liegt pro User im localStorage, nicht auf dem Server.
import {useCallback} from "react";
import type {TimeFormat} from "@shared/format";
import {createUserStorage} from "@/lib/user-storage";

const useIndustrialTimeStorage = createUserStorage("industriezeit");

/** Ist die Industriezeit für den angemeldeten User an? Mit Funktion zum Umschalten. */
export function useIndustrialTime(): [boolean, (on: boolean) => void] {
    const [value, setValue] = useIndustrialTimeStorage();
    const setOn = useCallback((on: boolean) => setValue(on ? "1" : null), [setValue]);
    return [value === "1", setOn];
}

/** Das Format der Dauern für formatDuration, formatDifference und formatOffset */
export function useTimeFormat(): TimeFormat {
    return useIndustrialTime()[0] ? "industrial" : "minutes";
}
