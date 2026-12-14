// Texte für Zeiten, Tage und Dauern, wie UI und MCP-Server sie zeigen
import type {Day, Month} from "./date-schemas";
import {TZ} from "./day-range";
import type {DayKind} from "./target-hours";

export const formatTime = (d: Date | string) =>
    new Date(d).toLocaleTimeString("de-DE", {timeZone: TZ, hour: "2-digit", minute: "2-digit"});

/**
 * Die Arbeitszeiten aus Buchungen (nach Zeit sortiert, Kommen, Gehen, …) als "08:00–11:45, 12:40–17:00".
 * Ein offenes Kommen am Ende erscheint nicht.
 */
export const formatWorkPeriods = (bookings: {bookedAt: Date}[]) => {
    const pairs: string[] = [];
    for (let i = 0; i + 1 < bookings.length; i += 2) {
        pairs.push(`${formatTime(bookings[i].bookedAt)}–${formatTime(bookings[i + 1].bookedAt)}`);
    }
    return pairs.join(", ");
};

export const formatDate = (d: Date | number | string) =>
    new Date(d).toLocaleDateString("de-DE", {
        timeZone: TZ,
        weekday: "long",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });

/** Tag als Text ("JJJJ-MM-TT") deutsch geschrieben: "2026-06-08" wird zu "08.06.2026" */
export const formatDay = (day: Day): string => day.split("-").reverse().join(".");

/** Anzeige der Dauern: Stunden und Minuten oder Industriezeit (features/use-case/industriezeit.md) */
export type TimeFormat = "minutes" | "industrial";

/** Ganze Minuten in Stunden mit zwei Nachkommastellen: 500 → "8,33" (Regel 4 der Industriezeit) */
export const industrialHours = (minutes: number): string =>
    (Math.round((minutes * 100) / 60) / 100).toFixed(2).replace(".", ",");

export const formatDuration = (ms: number, format: TimeFormat = "minutes") => {
    const minutes = Math.max(0, Math.floor(ms / 60_000));
    if (format === "industrial") return `${industrialHours(minutes)} h`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m} Min`;
    return m === 0 ? `${h} Std` : `${h} Std ${m} Min`;
};

/** Mit Vorzeichen: "+1 Std 20 Min", "−2 Std", "±0 Min" (unter einer Minute), in Industriezeit "+1,33 h" */
export const formatDifference = (ms: number, format: TimeFormat = "minutes") => {
    const text = formatDuration(Math.abs(ms), format);
    if (Math.abs(ms) < 60_000) return format === "industrial" ? "±0,00 h" : "±0 Min";
    return `${ms > 0 ? "+" : "−"}${text}`;
};

export const formatDayShort = (d: Date) =>
    d.toLocaleDateString("de-DE", {timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit"});

export const formatDayMonth = (d: Date) =>
    d.toLocaleDateString("de-DE", {timeZone: TZ, day: "2-digit", month: "2-digit"});

/** Monat ("JJJJ-MM") ausgeschrieben: "Oktober 2026" */
export const formatMonth = (month: Month) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("de-DE", {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
    });
};

/** Nur der Name des Monats ("JJJJ-MM"): "Oktober" */
export const formatMonthName = (month: Month) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("de-DE", {timeZone: "UTC", month: "long"});
};

/** Tag und Uhrzeit kurz: "19.10.2026, 08:00" */
export const formatDateTime = (d: Date | string) =>
    new Date(d).toLocaleString("de-DE", {timeZone: TZ, dateStyle: "medium", timeStyle: "short"});

/** Hinweis zum Soll: warum ein Tag kein Arbeitstag ist */
export function dayKindLabel(kind: DayKind, holidayName?: string): string | undefined {
    switch (kind) {
        case "holiday":
            return `Feiertag: ${holidayName}`;
        case "sick":
            return "krank";
        case "vacation":
            return "Urlaub";
        case "weekend":
            return "Wochenende";
        case "untracked":
            return "vor Beginn der Zeiterfassung";
        case "workday":
            return undefined;
        default:
            return kind satisfies never; // ein neuer DayKind fällt hier beim Kompilieren auf
    }
}
