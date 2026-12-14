// netlify/functions/lib/time-entries-store.ts
// Lesen und Schreiben der Buchungen mit den Regeln aus shared/time-rules.ts. Die REST-API
// (time-entries.ts) und der MCP-Server (mcp.ts) nutzen dieselben Funktionen, damit es die Regeln nur
// einmal gibt. Wer auf eine Buchung zugreifen darf, entscheidet der Aufrufer mit authorize.
import {randomUUID} from "node:crypto";
import {and, asc, eq, gte, inArray, lt} from "drizzle-orm";
import {db} from "./db";
import {timeEntries, timeEntryProjects} from "../../../db/schema";
import type {TimeEntryCreate, TimeEntryDayCreate, TimeEntryUpdate} from "@shared/time-entry";
import type {Day} from "@shared/date-schemas";
import {
    type Booking,
    checkMergeDay,
    checkProject,
    checkSequence,
    checkWorkDay,
    findPartner,
    localDay,
    type MergeDayPlan,
    mergeDayProject,
    planMergeDay,
    planWorkDay,
} from "@shared/time-rules";
import {RuleError} from "./rule-error";
import {NotFoundError} from "./errors";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Executor = Pick<typeof db, "select">;

/**
 * Prüft den Zugriff auf die Buchungen eines Users, wirft bei Verbot (ForbiddenError, NotFoundError).
 * Läuft in der Transaktion und muss für eigene Abfragen ex verwenden, nicht db (eine Verbindung im Pool).
 */
export type Authorize = (ownerId: string, ex: Executor) => Promise<void> | void;

export type StoredEntry = {
    id: string;
    userId: string;
    type: Booking["type"];
    bookedAt: Date;
    projectId: string | null; // null, wenn kein Projekt zugeordnet ist
};

const entryColumns = {
    id: timeEntries.id,
    userId: timeEntries.userId,
    type: timeEntries.type,
    bookedAt: timeEntries.bookedAt,
    projectId: timeEntryProjects.projectId,
};

const selectEntries = (ex: Executor) =>
    ex
        .select(entryColumns)
        .from(timeEntries)
        .leftJoin(timeEntryProjects, eq(timeEntryProjects.timeEntryId, timeEntries.id));

export const getEntry = async (id: string, ex: Executor = db): Promise<StoredEntry | null> => {
    const [row] = await selectEntries(ex).where(eq(timeEntries.id, id)).limit(1);
    return row ?? null;
};

// Alle Buchungen eines Users, für die Dauer der Transaktion gesperrt
const lockBookings = (tx: Tx, userId: string): Promise<Booking[]> =>
    tx
        .select({id: timeEntries.id, type: timeEntries.type, bookedAt: timeEntries.bookedAt})
        .from(timeEntries)
        .where(eq(timeEntries.userId, userId))
        .for("update");

const ensureValid = (bookings: Booking[]) => {
    const problem = checkSequence(bookings);
    if (problem) throw new RuleError(problem);
};

const ensureProject = (type: Booking["type"], projectId: string | null | undefined) => {
    const problem = checkProject(type, projectId);
    if (problem) throw new RuleError(problem);
};

const setProject = async (tx: Tx, entryId: string, projectId: string | null) => {
    await tx.delete(timeEntryProjects).where(eq(timeEntryProjects.timeEntryId, entryId));
    if (projectId) await tx.insert(timeEntryProjects).values({timeEntryId: entryId, projectId});
};

/** Buchungen eines Users nach Zeit sortiert, optional im Zeitraum [from, to) */
export const listEntries = (userId: string, range: {from?: Date; to?: Date} = {}): Promise<StoredEntry[]> =>
    selectEntries(db)
        .where(
            and(
                eq(timeEntries.userId, userId),
                range.from ? gte(timeEntries.bookedAt, range.from) : undefined,
                range.to ? lt(timeEntries.bookedAt, range.to) : undefined,
            ),
        )
        .orderBy(asc(timeEntries.bookedAt));

/** Legt eine Buchung des Users an, wenn Projekt und Abfolge stimmen (sonst RuleError) */
export async function createEntry(userId: string, input: TimeEntryCreate): Promise<StoredEntry> {
    ensureProject(input.type, input.projectId);
    const id = randomUUID();
    await db.transaction(async (tx) => {
        const existing = await lockBookings(tx, userId);
        ensureValid([...existing, {id, type: input.type, bookedAt: input.bookedAt}]);
        await tx.insert(timeEntries).values({id, userId, type: input.type, bookedAt: input.bookedAt});
        if (input.projectId) await setProject(tx, id, input.projectId);
    });
    return (await getEntry(id))!;
}

/**
 * Legt die Buchungen eines Zeitraums an, alle oder keine (RuleError). Der Platz am Tag wird in der Transaktion aus
 * den gesperrten Buchungen berechnet. pauseMinutes: die dafür eingeplante Pause.
 */
export async function createDay(
    userId: string,
    input: TimeEntryDayCreate,
): Promise<{entries: StoredEntry[]; pauseMinutes: number}> {
    const ids: string[] = [];
    const pauseMinutes = await db.transaction(async (tx) => {
        const existing = await lockBookings(tx, userId);
        const problem = checkWorkDay(existing, input.day, input.workMinutes, input.start);
        if (problem) throw new RuleError(problem);
        const plan = planWorkDay(existing, input.day, input.workMinutes, input.start);
        const planned = plan.bookings.map((b) => ({...b, id: randomUUID()}));
        ids.push(...planned.map((b) => b.id));
        await tx.insert(timeEntries).values(planned.map((b) => ({...b, userId})));
        // Das Projekt gilt für jedes neue kommen
        for (const b of planned) {
            if (b.type === "kommen" && input.projectId) await setProject(tx, b.id, input.projectId);
        }
        return plan.pauseMinutes;
    });
    const entries = await selectEntries(db).where(inArray(timeEntries.id, ids)).orderBy(asc(timeEntries.bookedAt));
    return {entries, pauseMinutes};
}

// Die Buchungen eines Users mit Projekt, die Projekte braucht checkMergeDay
const entriesOf = (ex: Executor, userId: string) => selectEntries(ex).where(eq(timeEntries.userId, userId));

// Der Plan zum Zusammenfassen des Tages, bei einer verletzten Regel RuleError
function planOrThrow(existing: StoredEntry[], day: Day): MergeDayPlan {
    const problem = checkMergeDay(existing, day);
    if (problem) throw new RuleError(problem);
    return planMergeDay(existing, day).plan!;
}

/**
 * Die neuen Buchungen eines Tages wie bei mergeDay, ohne zu speichern (RuleError, wenn es nicht geht).
 * projectId: das Projekt beider neuer Kommen.
 */
export async function previewMergeDay(
    userId: string,
    day: Day,
): Promise<{plan: MergeDayPlan; projectId: string | null}> {
    const existing = await entriesOf(db, userId);
    return {plan: planOrThrow(existing, day), projectId: mergeDayProject(existing, day)};
}

/**
 * Fasst die Buchungen eines Tages zu zwei Buchungspaaren zusammen, alles oder nichts (RuleError). Die neuen
 * Buchungen werden in der Transaktion aus den gesperrten Buchungen berechnet, beide Kommen bekommen das Projekt.
 */
export async function mergeDay(userId: string, day: Day): Promise<{entries: StoredEntry[]; plan: MergeDayPlan}> {
    const ids: string[] = [];
    const plan = await db.transaction(async (tx) => {
        // Wie lockBookings, aber mit den Projekten: verschiedene Projekte am Tag sperren das Zusammenfassen
        const existing = await entriesOf(tx, userId).for("update");
        const planned = planOrThrow(existing, day);
        const projectId = mergeDayProject(existing, day);

        const old = existing.filter((e) => localDay(e.bookedAt) === day).map((e) => e.id);
        await tx.delete(timeEntries).where(inArray(timeEntries.id, old));
        const added = planned.bookings.map((b) => ({...b, id: randomUUID()}));
        ids.push(...added.map((b) => b.id));
        await tx.insert(timeEntries).values(added.map((b) => ({...b, userId})));
        for (const b of added) {
            if (b.type === "kommen" && projectId) await setProject(tx, b.id, projectId);
        }
        return planned;
    });
    const entries = await selectEntries(db).where(inArray(timeEntries.id, ids)).orderBy(asc(timeEntries.bookedAt));
    return {entries, plan};
}

/** Ändert Zeit und/oder Projekt einer Buchung, der Typ bleibt */
export async function changeEntry(id: string, patch: TimeEntryUpdate, authorize: Authorize): Promise<StoredEntry> {
    const {projectId, ...fields} = patch;

    await db.transaction(async (tx) => {
        const current = await getEntry(id, tx);
        if (!current) throw new NotFoundError();
        await authorize(current.userId, tx);
        ensureProject(current.type, projectId);

        const existing = await lockBookings(tx, current.userId);
        const changed: Booking = {id, type: current.type, bookedAt: fields.bookedAt ?? current.bookedAt};
        ensureValid(existing.map((b) => (b.id === id ? changed : b)));

        if (Object.keys(fields).length > 0) {
            await tx.update(timeEntries).set(fields).where(eq(timeEntries.id, id));
        }
        if (projectId !== undefined) await setProject(tx, id, projectId);
    });
    return (await getEntry(id))!;
}

/** Löscht eine Buchung, mit pair zusammen mit ihrem Gegenstück. Ergebnis: die IDs der gelöschten Buchungen. */
export async function deleteEntry(id: string, pair: boolean, authorize: Authorize): Promise<string[]> {
    return db.transaction(async (tx) => {
        const current = await getEntry(id, tx);
        if (!current) throw new NotFoundError();
        await authorize(current.userId, tx);

        const existing = await lockBookings(tx, current.userId);
        const toDelete = new Set([id]);
        const partner = pair ? findPartner(existing, id) : null;
        if (partner) toDelete.add(partner.id);

        ensureValid(existing.filter((b) => !toDelete.has(b.id)));
        await tx.delete(timeEntries).where(inArray(timeEntries.id, [...toDelete]));
        return [...toDelete];
    });
}
