// netlify/functions/lib/mcp-tools/time-entries.ts
// Tools der Zeiterfassung: stempeln, Buchungen auflisten, Buchungen oder ganze Tage nachtragen, einen Tag
// zusammenfassen, ändern und löschen. Die Regeln prüft lib/time-entries-store.ts wie bei der REST-API (Regel 1).
import type {McpServer} from "@modelcontextprotocol/sdk/server/mcp.js";
import {z} from "zod";
import {formatTime} from "@shared/format";
import {addDays, localTimeToUtc, startOfLocalDay} from "@shared/day-range";
import {DaySchema, TimeOfDaySchema} from "@shared/date-schemas";
import {isSickDay, sickDayMessage} from "@shared/sick-leave-rules";
import type {TimeEntryUpdate} from "@shared/time-entry";
import {findMissingGehen, localDay, mergeDayNotices, WORK_DAY_MINUTES, WORK_DAY_START} from "@shared/time-rules";
import type {SessionUser} from "../session";
import {
    type Authorize,
    changeEntry,
    createDay,
    createEntry,
    deleteEntry,
    getEntry,
    listEntries,
    mergeDay,
    previewMergeDay,
    type StoredEntry,
} from "../time-entries-store";
import {NotFoundError} from "../errors";
import {loadProjectNames, loadProjects, loadSickLeaves} from "./data";
import {
    dayShort,
    minutes,
    EntrySchema,
    entryText,
    entryView,
    fail,
    mdTable,
    NOT_FOUND,
    ok,
    run,
    typeLabel,
    workDayText,
} from "./view";

const TypeSchema = z.enum(["kommen", "gehen"]);
const ProjectIdSchema = z.uuid().describe("ID aus list_projects, nur beim Kommen");

const EntryResultSchema = {
    entry: EntrySchema,
    sickNotice: z.string().nullable().describe("Hinweis, wenn der Tag ein Krankheitstag ist"),
};

// Eine fremde Buchung wird wie eine unbekannte behandelt (Regel 3)
const ownOnly =
    (user: SessionUser): Authorize =>
    (ownerId) => {
        if (ownerId !== user.id) throw new NotFoundError();
    };

/** Die gespeicherte Buchung als Ergebnis, mit dem Hinweis an Krankheitstagen (Regel 5) */
async function entryResult(entry: StoredEntry, verb: string) {
    const view = entryView(entry, await loadProjectNames());
    const sickNotice = isSickDay(view.day, await loadSickLeaves(entry.userId)) ? sickDayMessage(view.day) : null;
    const text = [`${verb}: ${entryText(view)}.`, sickNotice].filter(Boolean).join("\n");
    return ok(text, {entry: view, sickNotice});
}

export function registerTimeEntryTools(server: McpServer, user: SessionUser): void {
    const authorize = ownOnly(user);

    server.registerTool(
        "get_stamp_status",
        {
            title: "Stempelstatus",
            description:
                "Zeigt, ob der User gerade eingestempelt ist, seit wann und für welches Projekt, und ob an einem " +
                "früheren Tag das Gehen fehlt. Vor stamp aufrufen, wenn unklar ist, ob Kommen oder Gehen dran ist.",
            outputSchema: {
                stampedIn: z.boolean().describe("die letzte Buchung ist ein Kommen von heute"),
                last: EntrySchema.nullable().describe("die letzte Buchung"),
                missingGehen: EntrySchema.nullable().describe(
                    "Kommen eines früheren Tages ohne Gehen: zuerst das Gehen mit add_time_entry nachtragen",
                ),
                next: TypeSchema.describe("welche Buchung als Nächstes dran ist"),
                sickNotice: z.string().nullable().describe("Hinweis, wenn heute ein Krankheitstag ist"),
            },
            annotations: {readOnlyHint: true},
        },
        () =>
            run(async () => {
                const now = new Date();
                const today = localDay(now);
                const entries = await listEntries(user.id);
                const names = await loadProjectNames();
                const lastEntry = entries.at(-1);
                const missingId = findMissingGehen(entries, now)?.id;
                const missingEntry = entries.find((e) => e.id === missingId);
                const last = lastEntry ? entryView(lastEntry, names) : null;
                const missingGehen = missingEntry ? entryView(missingEntry, names) : null;
                const stampedIn = last?.type === "kommen" && !missingGehen;
                const sickNotice = isSickDay(today, await loadSickLeaves(user.id)) ? sickDayMessage(today) : null;

                const status = missingGehen
                    ? `Zum Kommen am ${dayShort(missingGehen.day)} um ${missingGehen.time} fehlt das Gehen. ` +
                      "Erst das Gehen nachtragen, dann wieder stempeln."
                    : stampedIn
                      ? `Eingestempelt seit ${last!.time}${last!.projectName ? ` für ${last!.projectName}` : ""}.`
                      : last
                        ? `Ausgestempelt, zuletzt ${entryText(last)}.`
                        : "Noch keine Buchung.";
                return ok([status, sickNotice].filter(Boolean).join("\n"), {
                    stampedIn,
                    last,
                    missingGehen,
                    next: last?.type === "kommen" ? "gehen" : "kommen",
                    sickNotice,
                });
            }),
    );

    server.registerTool(
        "stamp",
        {
            title: "Stempeln",
            description:
                "Bucht jetzt ein Kommen oder Gehen. Der Typ ist Pflicht: Vorher get_stamp_status aufrufen, wenn " +
                "unklar ist, ob Kommen oder Gehen dran ist. Passt der Typ nicht zur letzten Buchung, scheitert der " +
                "Aufruf; dann die Meldung dem User zeigen und nachfragen, nicht den Typ wechseln. Ein Projekt gibt " +
                "es nur beim Kommen.",
            inputSchema: {type: TypeSchema, projectId: ProjectIdSchema.optional()},
            outputSchema: EntryResultSchema,
            annotations: {destructiveHint: false},
        },
        ({type, projectId}) =>
            run(async () => {
                const entry = await createEntry(user.id, {type, bookedAt: new Date(), projectId});
                return entryResult(entry, "Gebucht");
            }),
    );

    server.registerTool(
        "list_projects",
        {
            title: "Projekte",
            description: "Listet die Projekte mit id und name. Die id braucht stamp und add_time_entry beim Kommen.",
            outputSchema: {projects: z.array(z.object({id: z.string(), name: z.string()}))},
            annotations: {readOnlyHint: true},
        },
        () =>
            run(async () => {
                const projects = (await loadProjects()).map(({id, name}) => ({id, name}));
                const text = projects.length
                    ? mdTable(
                          ["Projekt", "ID"],
                          projects.map((p) => [p.name, p.id]),
                      )
                    : "Keine Projekte.";
                return ok(text, {projects});
            }),
    );

    server.registerTool(
        "list_time_entries",
        {
            title: "Buchungen",
            description:
                "Listet die Buchungen des Users von from bis to (beide Tage eingeschlossen) mit Projektname und id. " +
                "Die id braucht change_time_entry und delete_time_entry.",
            inputSchema: {from: DaySchema, to: DaySchema},
            outputSchema: {entries: z.array(EntrySchema)},
            annotations: {readOnlyHint: true},
        },
        ({from, to}) =>
            run(async () => {
                if (to < from) return fail("to liegt vor from");
                const rows = await listEntries(user.id, {
                    from: startOfLocalDay(from),
                    to: startOfLocalDay(addDays(to, 1)),
                });
                const names = await loadProjectNames();
                const entries = rows.map((e) => entryView(e, names));
                const text = entries.length
                    ? mdTable(
                          ["Tag", "Uhrzeit", "Buchung", "Projekt", "ID"],
                          entries.map((e) => [dayShort(e.day), e.time, typeLabel(e.type), e.projectName ?? "–", e.id]),
                      )
                    : "Keine Buchungen in diesem Zeitraum.";
                return ok(text, {entries});
            }),
    );

    server.registerTool(
        "add_time_entry",
        {
            title: "Buchung nachtragen",
            description:
                "Trägt eine vergessene Buchung nach, z. B. ein fehlendes Gehen von gestern. Tag und Uhrzeit in " +
                "Berliner Zeit. Die Abfolge Kommen, Gehen, Kommen … muss danach stimmen, sonst scheitert der Aufruf " +
                "mit einer Meldung. Ein Projekt gibt es nur beim Kommen.",
            inputSchema: {
                type: TypeSchema,
                day: DaySchema.describe("Tag JJJJ-MM-TT"),
                time: TimeOfDaySchema.describe("Uhrzeit HH:mm"),
                projectId: ProjectIdSchema.optional(),
            },
            outputSchema: EntryResultSchema,
            annotations: {destructiveHint: false},
        },
        ({type, day, time, projectId}) =>
            run(async () => {
                const entry = await createEntry(user.id, {
                    type,
                    bookedAt: localTimeToUtc(day, time),
                    projectId,
                });
                return entryResult(entry, "Nachgetragen");
            }),
    );

    server.registerTool(
        "add_time_entry_day",
        {
            title: "Zeitraum nachtragen",
            description:
                "Trägt eine Arbeitszeit an einem Tag nach. Am leeren Tag entstehen Kommen und Gehen ab Beginn, über " +
                "6 h mit einer Pause nach 6 h Arbeit (30 min, über 9 h 45 min). Hat der Tag schon Buchungen, entsteht " +
                "ein neues Paar nach dem letzten Gehen, mit der fehlenden Pause davor; die Pflichtpause gilt für die " +
                "Arbeitszeit des ganzen Tages, vorhandene Pausen zählen. Dann workMinutes immer angeben. Ein offenes " +
                "Kommen am Tag muss vorher mit stamp oder add_time_entry geschlossen werden. Höchstens 10 h am Tag, " +
                "das Gehen muss am selben Tag liegen, sonst scheitert der Aufruf und nichts wird gebucht; dann die " +
                "Meldung dem User zeigen. Ohne Angabe beginnt ein leerer Tag um 08:00 mit 8 h Arbeitszeit, die " +
                "Arbeitszeit in Minuten angeben (7,5 h = 450). Auch für Sätze wie 'Buche mir 9 h für gestern', " +
                "'Buche mir heute noch 2 h' oder 'Buche 9 h auf das Projekt " +
                "Alpha am 27.10.'. day immer als JJJJ-MM-TT: Angaben wie heute, gestern, vorgestern oder 'am " +
                "Montag' vorher in das Datum umrechnen. Ein Projekt per Name vorher mit list_projects in die ID " +
                "auflösen, bei keinem oder mehreren Treffern beim User nachfragen.",
            inputSchema: {
                day: DaySchema.describe("Tag JJJJ-MM-TT"),
                start: TimeOfDaySchema.optional().describe(
                    `Beginn HH:mm, Standard ${WORK_DAY_START} am leeren Tag, sonst so früh wie möglich`,
                ),
                workMinutes: z
                    .number()
                    .int()
                    .positive()
                    .optional()
                    .describe(
                        `Arbeitszeit ohne Pause in Minuten, Standard ${WORK_DAY_MINUTES} am leeren Tag, sonst Pflicht`,
                    ),
                projectId: z.uuid().optional().describe("ID aus list_projects, gilt für jedes neue Kommen"),
            },
            outputSchema: {
                entries: z.array(EntrySchema).describe("die angelegten Buchungen nach Zeit"),
                pauseMinutes: z.number().describe("die dafür eingeplante Pause in Minuten"),
                sickNotice: z.string().nullable().describe("Hinweis, wenn der Tag ein Krankheitstag ist"),
            },
            annotations: {destructiveHint: false},
        },
        ({day, start, workMinutes, projectId}) =>
            run(async () => {
                if (workMinutes === undefined) {
                    const onDay = await listEntries(user.id, {
                        from: startOfLocalDay(day),
                        to: startOfLocalDay(addDays(day, 1)),
                    });
                    if (onDay.length > 0) return fail("Bitte workMinutes angeben, der Tag hat schon Buchungen");
                }
                const created = await createDay(user.id, {
                    day,
                    start,
                    workMinutes: workMinutes ?? WORK_DAY_MINUTES,
                    projectId,
                });
                const names = await loadProjectNames();
                const entries = created.entries.map((e) => entryView(e, names));
                const {pauseMinutes} = created;
                const sickNotice = isSickDay(day, await loadSickLeaves(user.id)) ? sickDayMessage(day) : null;
                const text = [`Nachgetragen ${workDayText(entries, pauseMinutes)}.`, sickNotice]
                    .filter(Boolean)
                    .join("\n");
                return ok(text, {entries, pauseMinutes, sickNotice});
            }),
    );

    server.registerTool(
        "merge_time_entry_day",
        {
            title: "Tag zusammenfassen",
            description:
                "Fasst die Buchungen eines Tages zu zwei Buchungspaaren mit einer Pause dazwischen zusammen. Beginn " +
                "und Arbeitszeit bleiben, über 10 h wird der Rest verworfen. Die Pause liegt dort, wo die längste " +
                "Pause des Tages beginnt, ist mindestens die Pflichtpause (über 6 h 30 min, über 9 h 45 min) und " +
                "kein Paar ist länger als 6 h. Ist die Pause zu kurz, rückt das Ende nach hinten. Geht nur ab drei " +
                "Buchungspaaren, ohne offenes Kommen und wenn alle Kommen dasselbe Projekt oder keines haben, sonst " +
                "scheitert der Aufruf und nichts wird geändert; dann die Meldung dem User zeigen. Die alten " +
                "Buchungen werden gelöscht, rückgängig machen geht nicht: Erst mit preview: true aufrufen, das " +
                "Ergebnis dem User zeigen und erst nach seiner Zustimmung ohne preview speichern. day immer als " +
                "JJJJ-MM-TT: Angaben wie heute, gestern oder 'am Montag' vorher in das Datum umrechnen.",
            inputSchema: {
                day: DaySchema.describe("Tag JJJJ-MM-TT"),
                preview: z.boolean().optional().describe("true: nur berechnen, nichts speichern, Standard false"),
            },
            outputSchema: {
                saved: z.boolean().describe("false bei preview: true"),
                entries: z
                    .array(EntrySchema.extend({id: z.string().nullable()}))
                    .describe("die neuen Buchungen nach Zeit, in der Vorschau ohne id"),
                workMinutes: z.number().describe("Arbeitszeit danach in Minuten"),
                pauseMinutes: z.number().describe("Pause zwischen den Paaren in Minuten"),
                extendedMinutes: z.number().describe("um so viel wurde die Pause verlängert, sonst 0"),
                discardedMinutes: z.number().describe("so viel Arbeitszeit über 10 h wurde verworfen, sonst 0"),
                notices: z.array(z.string()).describe("Hinweise wie im Dialog der UI"),
                sickNotice: z.string().nullable().describe("Hinweis, wenn der Tag ein Krankheitstag ist"),
            },
            annotations: {destructiveHint: true},
        },
        ({day, preview = false}) =>
            run(async () => {
                const names = await loadProjectNames();
                // In der Vorschau gibt es die Buchungen noch nicht, also auch keine id
                const preview_ = async () => {
                    const {plan, projectId} = await previewMergeDay(user.id, day);
                    const entries = plan.bookings.map((b) => {
                        const stored = {...b, userId: user.id, projectId: b.type === "kommen" ? projectId : null};
                        return {...entryView(stored, names), id: null};
                    });
                    return {plan, entries};
                };
                const save = async () => {
                    const {plan, entries} = await mergeDay(user.id, day);
                    return {plan, entries: entries.map((e) => entryView(e, names))};
                };
                const {plan, entries} = preview ? await preview_() : await save();
                const pauseMinutes = minutes(plan.pauseMs);
                const sickNotice = isSickDay(day, await loadSickLeaves(user.id)) ? sickDayMessage(day) : null;
                const notices = mergeDayNotices(plan);
                const verb = preview ? "Vorschau, nichts gespeichert:" : "Zusammengefasst";
                const text = [`${verb} ${workDayText(entries, pauseMinutes)}.`, ...notices, sickNotice]
                    .filter(Boolean)
                    .join("\n");
                return ok(text, {
                    saved: !preview,
                    entries,
                    workMinutes: minutes(plan.workMs),
                    pauseMinutes,
                    extendedMinutes: minutes(plan.extendedMs),
                    discardedMinutes: minutes(plan.discardedMs),
                    notices,
                    sickNotice,
                });
            }),
    );

    server.registerTool(
        "change_time_entry",
        {
            title: "Buchung ändern",
            description:
                "Ändert die Uhrzeit (am selben Tag) und/oder das Projekt einer Buchung. Typ und Tag bleiben. " +
                "projectId null entfernt das Projekt. Die Abfolge muss danach stimmen, sonst scheitert der Aufruf.",
            inputSchema: {
                id: z.uuid().describe("ID der Buchung"),
                time: TimeOfDaySchema.optional().describe("neue Uhrzeit HH:mm"),
                projectId: ProjectIdSchema.nullable().optional(),
            },
            outputSchema: EntryResultSchema,
        },
        ({id, time, projectId}) =>
            run(async () => {
                if (time === undefined && projectId === undefined) return fail("Bitte time oder projectId angeben");
                const current = await getEntry(id);
                if (!current || current.userId !== user.id) return fail(NOT_FOUND);

                const patch: TimeEntryUpdate = {};
                // Unveränderte Uhrzeit nicht senden, damit die Sekunden der Buchung erhalten bleiben (wie in der UI)
                if (time !== undefined && time !== formatTime(current.bookedAt)) {
                    patch.bookedAt = localTimeToUtc(localDay(current.bookedAt), time);
                }
                if (projectId !== undefined) patch.projectId = projectId;

                const entry = Object.keys(patch).length ? await changeEntry(id, patch, authorize) : current;
                return entryResult(entry, "Geändert");
            }),
    );

    server.registerTool(
        "delete_time_entry",
        {
            title: "Buchung löschen",
            description:
                "Löscht eine Buchung, mit pair: true zusammen mit ihrem Gegenstück (zum Kommen das folgende " +
                "Gehen, zum Gehen das Kommen davor). Würde die Abfolge danach nicht mehr stimmen, scheitert der " +
                "Aufruf und nichts wird gelöscht. Ein ganzes Paar immer mit pair: true löschen: einzeln geht es " +
                "nur, wenn danach keine Buchung mehr folgt.",
            inputSchema: {
                id: z.uuid().describe("ID der Buchung"),
                pair: z.boolean().optional().describe("true: auch das Gegenstück löschen, Standard false"),
            },
            outputSchema: {deletedIds: z.array(z.string())},
            annotations: {destructiveHint: true},
        },
        ({id, pair = false}) =>
            run(async () => {
                const current = await getEntry(id);
                if (!current || current.userId !== user.id) return fail(NOT_FOUND);
                // Vorher laden, damit der Text auch das Gegenstück nennen kann
                const before = await listEntries(user.id);
                const deletedIds = await deleteEntry(id, pair, authorize);
                const names = await loadProjectNames();
                const texts = before
                    .filter((e) => deletedIds.includes(e.id))
                    .map((e) => entryText(entryView(e, names)));
                return ok(`Gelöscht: ${texts.join(", ")}.`, {deletedIds});
            }),
    );
}
