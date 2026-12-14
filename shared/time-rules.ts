// shared/time-rules.ts
import type {Day, TimeOfDay} from "./date-schemas";
import {localTimeToUtc, TZ} from "./day-range";
import {formatDuration, formatTime, type TimeFormat} from "./format";

export type Booking = {
    id: string;
    type: "kommen" | "gehen";
    bookedAt: Date;
};

export type Period = {from: Date; to: Date | null}; // to = null: läuft noch

const dayFormat = new Intl.DateTimeFormat("sv-SE", {timeZone: TZ}); // ergibt JJJJ-MM-TT
const timeFormat = new Intl.DateTimeFormat("de-DE", {
    timeZone: TZ,
    dateStyle: "short",
    timeStyle: "short",
});

export const localDay = (d: Date): Day => dayFormat.format(d) as Day;
const clockFormat = new Intl.DateTimeFormat("de-DE", {timeZone: TZ, hour: "2-digit", minute: "2-digit"});
const formatClock = (d: Date) => clockFormat.format(d); // "HH:mm" in Berliner Zeit

const sorted = (entries: Booking[]) => [...entries].sort((a, b) => a.bookedAt.getTime() - b.bookedAt.getTime());

/** null = gültig, sonst eine verständliche Fehlermeldung */
export function checkSequence(entries: Booking[]): string | null {
    const list = sorted(entries);
    let expected: Booking["type"] = "kommen";

    for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const prev = list[i - 1];
        const when = timeFormat.format(e.bookedAt);

        if (prev && e.bookedAt.getTime() === prev.bookedAt.getTime()) {
            return `Zwei Buchungen zur gleichen Zeit (${when})`;
        }
        if (e.type !== expected) {
            return expected === "kommen"
                ? `Um ${when} fehlt vorher ein "kommen"`
                : `Um ${when} fehlt vorher ein "gehen"`;
        }
        // Ein gehen schließt das kommen davor ab: beide müssen am selben lokalen Tag liegen
        if (e.type === "gehen" && prev && localDay(e.bookedAt) !== localDay(prev.bookedAt)) {
            return `Kommen (${timeFormat.format(prev.bookedAt)}) und Gehen (${when}) müssen am selben Tag liegen`;
        }
        expected = expected === "kommen" ? "gehen" : "kommen";
    }
    return null;
}

/** Arbeitszeiten und Pausen aus einer gültigen Folge */
export function buildPeriods(entries: Booking[]): {work: Period[]; breaks: Period[]} {
    const list = sorted(entries);
    const work: Period[] = [];
    const breaks: Period[] = [];

    for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const next = list[i + 1];

        if (e.type === "kommen") {
            work.push({from: e.bookedAt, to: next ? next.bookedAt : null});
        } else if (next && localDay(e.bookedAt) === localDay(next.bookedAt)) {
            breaks.push({from: e.bookedAt, to: next.bookedAt});
        }
    }
    return {work, breaks};
}

/** Welche Buchung wäre vor dem Zeitpunkt als Nächstes dran? */
export function nextType(entries: Booking[], before: Date): Booking["type"] {
    const last = sorted(entries)
        .filter((e) => e.bookedAt < before)
        .at(-1);
    return last?.type === "kommen" ? "gehen" : "kommen";
}

/** Das kommen, zu dem an einem früheren Tag das gehen fehlt (sonst null) */
export function findMissingGehen(entries: Booking[], now: Date): Booking | null {
    const last = sorted(entries).at(-1);
    if (last?.type === "kommen" && localDay(last.bookedAt) < localDay(now)) return last;
    return null;
}

/** Das Gegenstück einer Buchung: zum kommen das folgende gehen, zum gehen das kommen davor (sonst null) */
export function findPartner(entries: Booking[], id: string): Booking | null {
    const list = sorted(entries);
    const i = list.findIndex((e) => e.id === id);
    if (i < 0) return null;
    const partner = list[i].type === "kommen" ? list[i + 1] : list[i - 1];
    return partner ?? null;
}

/** Tag ("JJJJ-MM-TT") der ersten Buchung, also der Beginn der Zeiterfassung (null: noch keine Buchung) */
export function firstBookingDay(entries: Booking[]): Day | null {
    const first = sorted(entries)[0];
    return first ? localDay(first.bookedAt) : null;
}

/** null = gültig, sonst eine Fehlermeldung. Ein Projekt gibt es nur beim kommen, es gilt für das ganze Paar. */
export function checkProject(type: Booking["type"], projectId: string | null | undefined): string | null {
    return type === "gehen" && projectId ? 'Ein Projekt kann nur beim "kommen" gebucht werden' : null;
}

// Zeitraum (features/changes/time-stamp-whole-day.md, time-stamp-period.md): am leeren Tag ab Beginn, sonst nach
// dem letzten Gehen. Pflichtpause für die Arbeitszeit des ganzen Tages, höchstens 6 h am Stück, höchstens 10 h am Tag.
/** Vorgaben eines leeren Tages für Dialog und MCP-Tool: Beginn 08:00, 8 h Arbeitszeit */
export const WORK_DAY_START = "08:00" as TimeOfDay;
export const WORK_DAY_MINUTES = 8 * 60;

const MINUTE = 60_000;
const BREAK_AFTER_MINUTES = 6 * 60;
const MAX_WORK_MINUTES = 10 * 60;
const MIN_SPLIT_BREAK_MINUTES = 15; // kürzester Pausenabschnitt, wenn ein neuer Block nach 6 h geteilt wird

/** Pause in Minuten zur Arbeitszeit eines Tages: bis 6 h keine, bis 9 h 30 min, darüber 45 min */
export const breakMinutes = (workMinutes: number): number =>
    workMinutes <= 6 * 60 ? 0 : workMinutes <= 9 * 60 ? 30 : 45;

/** Die neuen Buchungen und die Pause, die dafür eingeplant ist (Abstand zum letzten Gehen und Teilung nach 6 h) */
export type WorkDayPlan = {bookings: Booking[]; pauseMinutes: number};

type Planned = {plan: WorkDayPlan; earliest: Date | null; problem: string | null};

const minutesOf = (periods: Period[]) =>
    periods.reduce((sum, p) => sum + ((p.to?.getTime() ?? p.from.getTime()) - p.from.getTime()) / MINUTE, 0);

// Ein Block ab from, nach 6 h geteilt, wenn splitPause > 0 und er länger als 6 h ist
function block(from: number, workMinutes: number, splitPause: number): Booking[] {
    const at = (minutes: number) => new Date(from + minutes * MINUTE);
    if (workMinutes <= BREAK_AFTER_MINUTES || splitPause === 0) {
        return [
            {id: "neu-1", type: "kommen", bookedAt: at(0)},
            {id: "neu-2", type: "gehen", bookedAt: at(workMinutes)},
        ];
    }
    return [
        {id: "neu-1", type: "kommen", bookedAt: at(0)},
        {id: "neu-2", type: "gehen", bookedAt: at(BREAK_AFTER_MINUTES)},
        {id: "neu-3", type: "kommen", bookedAt: at(BREAK_AFTER_MINUTES + splitPause)},
        {id: "neu-4", type: "gehen", bookedAt: at(workMinutes + splitPause)},
    ];
}

function planPeriod(existing: Booking[], day: Day, workMinutes: number, start?: TimeOfDay): Planned {
    const none = (problem: string, earliest: Date | null = null): Planned => ({
        plan: {bookings: [], pauseMinutes: 0},
        earliest,
        problem,
    });
    // Das letzte neue Gehen liegt am selben Tag (Regel 4), sonst gibt es keinen Plan
    const planned = (bookings: Booking[], pauseMinutes: number, earliest: Date | null): Planned => {
        const end = bookings[bookings.length - 1].bookedAt;
        if (localDay(end) !== day) {
            return none(`Das Gehen (${timeFormat.format(end)}) muss am selben Tag liegen`, earliest);
        }
        return {plan: {bookings, pauseMinutes}, earliest, problem: null};
    };
    const dayEntries = sorted(existing).filter((e) => localDay(e.bookedAt) === day);

    // Leerer Tag: ab Beginn, Pause nach 6 h
    if (dayEntries.length === 0) {
        if (workMinutes > MAX_WORK_MINUTES) return none("Die Arbeitszeit darf höchstens 10 Stunden betragen");
        const pause = breakMinutes(workMinutes);
        const from = localTimeToUtc(day, start ?? WORK_DAY_START).getTime();
        return planned(block(from, workMinutes, pause), pause, null);
    }

    const last = dayEntries.at(-1)!;
    if (last.type === "kommen") return none(`Erst das Gehen zum Kommen um ${formatClock(last.bookedAt)} buchen`);

    const {work, breaks} = buildPeriods(dayEntries);
    const total = minutesOf(work) + workMinutes;
    if (total > MAX_WORK_MINUTES) return none("Die Arbeitszeit des Tages darf höchstens 10 Stunden betragen");
    const missing = Math.max(0, breakMinutes(total) - minutesOf(breaks));
    const lastEnd = last.bookedAt.getTime();

    // Über 6 h wird der neue Block geteilt, der fehlende Rest liegt dort (Regel 7), sonst vor dem Kommen (Regel 6)
    const split = workMinutes > BREAK_AFTER_MINUTES;
    const earliest = new Date(lastEnd + (split ? 1 : Math.max(missing, 1)) * MINUTE);
    const from = start ? localTimeToUtc(day, start) : earliest;
    if (from < earliest) return none(`Beginn frühestens um ${formatClock(earliest)}`, earliest);

    const gap = (from.getTime() - lastEnd) / MINUTE;
    // Teilung nach 6 h (Regel 7): dort liegt der fehlende Rest, mindestens 15 min.
    // Ein späterer Beginn zählt als Pause, die 1 min Abstand nicht.
    let splitPause = 0;
    if (split) {
        const countedGap = gap > 1 ? gap : 0;
        splitPause = Math.max(missing - countedGap, MIN_SPLIT_BREAK_MINUTES);
    }
    return planned(block(from.getTime(), workMinutes, splitPause), gap + splitPause, earliest);
}

/** Die neuen Buchungen eines Zeitraums am Tag ("JJJJ-MM-TT"), leer, wenn eine Regel verletzt ist */
export const planWorkDay = (existing: Booking[], day: Day, workMinutes: number, start?: TimeOfDay): WorkDayPlan =>
    planPeriod(existing, day, workMinutes, start).plan;

/** Frühester Beginn eines Zeitraums an einem Tag mit Buchungen (null: leerer Tag oder offenes Kommen) */
export const earliestStart = (existing: Booking[], day: Day, workMinutes: number): Date | null =>
    planPeriod(existing, day, workMinutes).earliest;

/** Vorgabe für die Arbeitszeit, wenn das Soll des Tages schon erreicht ist */
export const FALLBACK_WORK_MINUTES = 60;

/**
 * Vorgabe für die Arbeitszeit eines Zeitraums am Tag ("JJJJ-MM-TT"): was zum Soll (targetMinutes) noch fehlt,
 * ist das Soll erreicht oder 0, dann FALLBACK_WORK_MINUTES. Ein offenes Kommen zählt nicht.
 */
export function suggestedWorkMinutes(existing: Booking[], day: Day, targetMinutes: number): number {
    const {work} = buildPeriods(sorted(existing).filter((e) => localDay(e.bookedAt) === day));
    const missing = Math.round(targetMinutes - minutesOf(work));
    return missing > 0 ? missing : FALLBACK_WORK_MINUTES;
}

/** null = der Zeitraum lässt sich zu den vorhandenen Buchungen eintragen, sonst eine Fehlermeldung */
export function checkWorkDay(existing: Booking[], day: Day, workMinutes: number, start?: TimeOfDay): string | null {
    if (workMinutes <= 0) return "Die Arbeitszeit muss größer als 0 sein";
    const {plan, problem} = planPeriod(existing, day, workMinutes, start);
    return problem ?? checkSequence([...existing, ...plan.bookings]);
}

// Zusammenfassen eines Tages, beschrieben im Abschnitt „Zusammenfassen“ von features/use-case/time-stamp.md

/** Eine Buchung mit dem Projekt ihres Paares (nur beim kommen, null: kein Projekt) */
export type ProjectBooking = Booking & {projectId: string | null};

/** Die zwei neuen Buchungspaare eines Tages und die Werte für die Hinweise im Dialog, alle Dauern in ms */
export type MergeDayPlan = {
    bookings: Booking[]; // kommen, gehen, kommen, gehen
    workMs: number; // Arbeitszeit danach, höchstens 10 h
    pauseMs: number; // die Pause zwischen den Paaren
    extendedMs: number; // um so viel wurde die Pause auf die Pflichtpause verlängert, 0: nicht verlängert
    discardedMs: number; // so viel Arbeitszeit über 10 h wurde verworfen
    endShiftMs: number; // um so viel verschiebt sich das letzte Gehen, positiv: später
};

export type MergeDay = {plan: MergeDayPlan; problem: null} | {plan: null; problem: string};

const MERGE_MIN_PAIRS = 3;

/**
 * Die zwei neuen Buchungspaare des Tages ("JJJJ-MM-TT"), sonst ein Problem. Beginn und Arbeitszeit bleiben, über 10 h
 * wird der Rest am Ende verworfen. Die Pause liegt in einem Stück dort, wo die längste Pause beginnt, ist mindestens
 * die Pflichtpause und wird verschoben, wenn ein Paar sonst länger als 6 h wäre. Das letzte Gehen bleibt am selben Tag.
 */
export function planMergeDay(existing: Booking[], day: Day): MergeDay {
    const fail = (problem: string): MergeDay => ({plan: null, problem});
    const dayEntries = sorted(existing).filter((e) => localDay(e.bookedAt) === day);
    const first = dayEntries[0];
    const last = dayEntries.at(-1);
    if (!first || !last) return fail("An diesem Tag gibt es keine Buchungen");
    if (last.type === "kommen") return fail(`Erst das Gehen zum Kommen um ${formatClock(last.bookedAt)} buchen`);

    const {work, breaks} = buildPeriods(dayEntries);
    const start = first.bookedAt.getTime();
    const end = last.bookedAt.getTime();
    const totalWork = minutesOf(work) * MINUTE;
    const workMs = Math.min(totalWork, MAX_WORK_MINUTES * MINUTE);
    const totalPause = end - start - totalWork;
    const requiredPause = breakMinutes(workMs / MINUTE) * MINUTE;
    const pauseMs = Math.max(totalPause, requiredPause);

    // Die Pause liegt, wo die längste Pause beginnt (bei gleich langen die erste), aber kein Paar über 6 h
    const longest = breaks.reduce((a, p) => (minutesOf([p]) > minutesOf([a]) ? p : a), breaks[0]);
    const before = longest ? minutesOf(work.filter((p) => p.from < longest.from)) * MINUTE : workMs;
    const maxPair = BREAK_AFTER_MINUTES * MINUTE;
    const firstMs = Math.min(Math.max(before, workMs - maxPair), maxPair, workMs);

    const at = (ms: number) => new Date(start + ms);
    const bookings: Booking[] = [
        {id: "neu-1", type: "kommen", bookedAt: at(0)},
        {id: "neu-2", type: "gehen", bookedAt: at(firstMs)},
        {id: "neu-3", type: "kommen", bookedAt: at(firstMs + pauseMs)},
        {id: "neu-4", type: "gehen", bookedAt: at(workMs + pauseMs)},
    ];
    const newEnd = bookings[3].bookedAt;
    if (localDay(newEnd) !== day) return fail(`Das Gehen (${timeFormat.format(newEnd)}) muss am selben Tag liegen`);

    return {
        plan: {
            bookings,
            workMs,
            pauseMs,
            extendedMs: pauseMs - totalPause,
            discardedMs: totalWork - workMs,
            endShiftMs: newEnd.getTime() - end,
        },
        problem: null,
    };
}

/** Die Hinweise zu einem Plan für Dialog und MCP-Tool: verlängerte Pause, verworfene Arbeitszeit, neues Ende */
export function mergeDayNotices(plan: MergeDayPlan, format: TimeFormat = "minutes"): string[] {
    const duration = (ms: number) => formatDuration(ms, format);
    const end = formatTime(plan.bookings[plan.bookings.length - 1].bookedAt);
    const notices: string[] = [];
    if (plan.extendedMs > 0) notices.push(`Pause auf ${duration(plan.pauseMs)} verlängert.`);
    if (plan.discardedMs > 0) notices.push(`${duration(plan.discardedMs)} verworfen, mehr als 10 Std Arbeitszeit.`);
    if (plan.endShiftMs > 0) notices.push(`Ende verschiebt sich um ${duration(plan.endShiftMs)} auf ${end} Uhr.`);
    if (plan.endShiftMs < 0) notices.push(`Ende rückt um ${duration(-plan.endShiftMs)} vor auf ${end} Uhr.`);
    return notices;
}

/** Wird der Tag ("JJJJ-MM-TT") zum Zusammenfassen angeboten? Erst ab drei Buchungspaaren (ein offenes Kommen zählt). */
export const canMergeDay = (existing: Booking[], day: Day): boolean =>
    existing.filter((e) => e.type === "kommen" && localDay(e.bookedAt) === day).length >= MERGE_MIN_PAIRS;

/** Das Projekt beider neuer Kommen: das gemeinsame Projekt aller Kommen des Tages (null: keines) */
export const mergeDayProject = (existing: ProjectBooking[], day: Day): string | null =>
    existing.find((e) => e.type === "kommen" && localDay(e.bookedAt) === day)?.projectId ?? null;

/**
 * null = der Tag ("JJJJ-MM-TT") lässt sich zusammenfassen, sonst eine Fehlermeldung. Zusätzlich zu planMergeDay:
 * mindestens drei Buchungspaare, ein gemeinsames Projekt (oder keines) aller Kommen und eine gültige Abfolge danach.
 */
export function checkMergeDay(existing: ProjectBooking[], day: Day): string | null {
    if (!canMergeDay(existing, day)) return "Zusammenfassen geht erst ab drei Buchungspaaren am Tag";
    const merged = planMergeDay(existing, day);
    if (!merged.plan) return merged.problem;

    const projects = new Set(
        existing.filter((e) => e.type === "kommen" && localDay(e.bookedAt) === day).map((e) => e.projectId),
    );
    if (projects.size > 1) return "Die Buchungen haben verschiedene Projekte, die Zuordnung ginge verloren";

    const others = existing.filter((e) => localDay(e.bookedAt) !== day);
    return checkSequence([...others, ...merged.plan.bookings]);
}
