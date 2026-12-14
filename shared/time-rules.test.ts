import {describe, expect, it} from "vitest";
import {day, time} from "./test-dates";
import {
    type Booking,
    breakMinutes,
    buildPeriods,
    canMergeDay,
    checkMergeDay,
    checkProject,
    mergeDayNotices,
    checkSequence,
    checkWorkDay,
    earliestStart,
    findMissingGehen,
    findPartner,
    firstBookingDay,
    localDay,
    nextType,
    planMergeDay,
    planWorkDay,
    type ProjectBooking,
    suggestedWorkMinutes,
} from "./time-rules";

const b = (id: string, type: Booking["type"], iso: string): Booking => ({
    id,
    type,
    bookedAt: new Date(iso),
});

// Sommerzeit: 08:00 Berlin = 06:00 UTC
const workday = [
    b("1", "kommen", "2026-06-10T06:00:00Z"), // 08:00
    b("2", "gehen", "2026-06-10T10:00:00Z"), // 12:00
    b("3", "kommen", "2026-06-10T10:30:00Z"), // 12:30
    b("4", "gehen", "2026-06-10T15:00:00Z"), // 17:00
];

describe("checkSequence", () => {
    it("akzeptiert eine leere Folge", () => {
        expect(checkSequence([])).toBeNull();
    });

    it("akzeptiert einen normalen Arbeitstag mit Pause", () => {
        expect(checkSequence(workday)).toBeNull();
    });

    it("akzeptiert eine offene Folge (letzter Eintrag ist kommen)", () => {
        expect(checkSequence(workday.slice(0, 3))).toBeNull();
    });

    it("lehnt eine Nachtschicht über Mitternacht ab", () => {
        const night = [
            b("1", "kommen", "2026-06-09T20:00:00Z"), // 22:00 Berlin, 9.6.
            b("2", "gehen", "2026-06-10T04:00:00Z"), // 06:00 Berlin, 10.6.
        ];
        expect(checkSequence(night)).toContain("selben Tag");
    });

    it("akzeptiert ein gehen kurz vor Mitternacht", () => {
        expect(
            checkSequence([
                b("1", "kommen", "2026-06-10T21:00:00Z"), // 23:00 Berlin
                b("2", "gehen", "2026-06-10T21:59:00Z"), // 23:59 Berlin
            ]),
        ).toBeNull();
    });

    it("lehnt ein gehen kurz nach Mitternacht ab", () => {
        const result = checkSequence([
            b("1", "kommen", "2026-06-10T21:59:00Z"), // 23:59 Berlin
            b("2", "gehen", "2026-06-10T22:01:00Z"), // 00:01 Berlin am nächsten Tag
        ]);
        expect(result).toContain("selben Tag");
    });

    it("bestimmt den Tag lokal, nicht in UTC", () => {
        // 00:30 und 08:00 Berlin: am selben lokalen Tag, aber an zwei UTC-Tagen
        expect(
            checkSequence([b("1", "kommen", "2026-06-09T22:30:00Z"), b("2", "gehen", "2026-06-10T06:00:00Z")]),
        ).toBeNull();
    });

    it("erlaubt ein kommen am Tag nach dem gehen", () => {
        expect(
            checkSequence([
                b("1", "kommen", "2026-06-09T06:00:00Z"),
                b("2", "gehen", "2026-06-09T14:00:00Z"),
                b("3", "kommen", "2026-06-10T06:00:00Z"),
            ]),
        ).toBeNull();
    });

    it("sortiert die Eingabe selbst, die Reihenfolge im Array ist egal", () => {
        expect(checkSequence([...workday].reverse())).toBeNull();
    });

    it("lehnt zweimal kommen ab", () => {
        const result = checkSequence([
            b("1", "kommen", "2026-06-10T06:00:00Z"),
            b("2", "kommen", "2026-06-10T07:00:00Z"),
        ]);
        expect(result).toContain('fehlt vorher ein "gehen"');
    });

    it("lehnt zweimal gehen ab", () => {
        const result = checkSequence([
            b("1", "kommen", "2026-06-10T06:00:00Z"),
            b("2", "gehen", "2026-06-10T07:00:00Z"),
            b("3", "gehen", "2026-06-10T08:00:00Z"),
        ]);
        expect(result).toContain('fehlt vorher ein "kommen"');
    });

    it("lehnt eine Folge ab, die mit gehen beginnt", () => {
        const result = checkSequence([b("1", "gehen", "2026-06-10T06:00:00Z")]);
        expect(result).toContain('fehlt vorher ein "kommen"');
    });

    it("lehnt zwei Buchungen zur gleichen Zeit ab", () => {
        const result = checkSequence([
            b("1", "kommen", "2026-06-10T06:00:00Z"),
            b("2", "gehen", "2026-06-10T06:00:00Z"),
        ]);
        expect(result).toContain("gleichen Zeit");
    });

    it("verändert das übergebene Array nicht", () => {
        const input = [...workday].reverse();
        const copy = [...input];
        checkSequence(input);
        expect(input).toEqual(copy);
    });
});

describe("checkSequence beim Bearbeiten", () => {
    it("lehnt ein gehen ab, das auf den nächsten Tag verschoben wird", () => {
        const edited = workday.map((e) => (e.id === "4" ? {...e, bookedAt: new Date("2026-06-11T06:00:00Z")} : e));
        expect(checkSequence(edited)).toContain("selben Tag");
    });

    it("akzeptiert eine Korrektur innerhalb der Lücken", () => {
        // gehen (Id 2) von 12:00 auf 11:45
        const edited = workday.map((e) => (e.id === "2" ? {...e, bookedAt: new Date("2026-06-10T09:45:00Z")} : e));
        expect(checkSequence(edited)).toBeNull();
    });

    it("lehnt das Löschen eines einzelnen gehen mitten in der Folge ab", () => {
        const afterDelete = workday.filter((e) => e.id !== "2");
        expect(checkSequence(afterDelete)).not.toBeNull();
    });

    it("akzeptiert das Löschen eines kompletten Paares", () => {
        const afterDelete = workday.filter((e) => e.id !== "3" && e.id !== "4");
        expect(checkSequence(afterDelete)).toBeNull();
    });
});

describe("buildPeriods", () => {
    it("liefert zwei Arbeitszeiten und eine Pause", () => {
        const {work, breaks} = buildPeriods(workday);
        expect(work).toHaveLength(2);
        expect(breaks).toHaveLength(1);
        expect(breaks[0].from).toEqual(new Date("2026-06-10T10:00:00Z"));
        expect(breaks[0].to).toEqual(new Date("2026-06-10T10:30:00Z"));
    });

    it("markiert die laufende Arbeitszeit mit to = null", () => {
        const {work} = buildPeriods(workday.slice(0, 3));
        expect(work.at(-1)?.to).toBeNull();
    });

    it("zählt gehen und kommen an verschiedenen Tagen nicht als Pause", () => {
        const {breaks} = buildPeriods([
            b("1", "kommen", "2026-06-09T06:00:00Z"),
            b("2", "gehen", "2026-06-09T14:00:00Z"),
            b("3", "kommen", "2026-06-10T06:00:00Z"),
        ]);
        expect(breaks).toHaveLength(0);
    });

    it("bestimmt den Tag lokal, nicht in UTC (Mitternacht in Berlin)", () => {
        // 22:30 UTC = 00:30 Berlin am nächsten Tag
        const {breaks} = buildPeriods([
            b("1", "kommen", "2026-06-09T20:00:00Z"), // 22:00 Berlin, 9.6.
            b("2", "gehen", "2026-06-09T21:30:00Z"), // 23:30 Berlin, 9.6.
            b("3", "kommen", "2026-06-09T22:30:00Z"), // 00:30 Berlin, 10.6.
        ]);
        expect(breaks).toHaveLength(0);
    });

    it("erkennt eine Pause kurz nach lokaler Mitternacht am selben Tag", () => {
        // beide Buchungen am 10.6. in Berlin, aber noch am 9.6. in UTC
        const {breaks} = buildPeriods([
            b("1", "kommen", "2026-06-09T22:05:00Z"), // 00:05 Berlin, 10.6.
            b("2", "gehen", "2026-06-09T22:20:00Z"), // 00:20 Berlin, 10.6.
            b("3", "kommen", "2026-06-09T22:40:00Z"), // 00:40 Berlin, 10.6.
        ]);
        expect(breaks).toHaveLength(1);
    });

    it("funktioniert über den Wechsel auf Winterzeit", () => {
        // 25.10.2026: Sommerzeit endet, die Pause liegt am selben lokalen Tag
        const {breaks} = buildPeriods([
            b("1", "kommen", "2026-10-25T05:00:00Z"),
            b("2", "gehen", "2026-10-25T10:00:00Z"),
            b("3", "kommen", "2026-10-25T10:30:00Z"),
        ]);
        expect(breaks).toHaveLength(1);
    });
});

describe("localDay", () => {
    it("liefert den lokalen Kalendertag in Berlin", () => {
        expect(localDay(new Date("2026-06-09T22:30:00Z"))).toBe("2026-06-10");
        expect(localDay(new Date("2026-06-09T21:30:00Z"))).toBe("2026-06-09");
    });

    describe("nextType", () => {
        it("beginnt mit kommen", () => {
            expect(nextType([], new Date("2026-06-10T22:00:00Z"))).toBe("kommen");
        });

        it("nach einem kommen folgt gehen", () => {
            expect(nextType(workday.slice(0, 1), new Date("2026-06-10T22:00:00Z"))).toBe("gehen");
        });

        it("nach einem gehen folgt kommen", () => {
            expect(nextType(workday, new Date("2026-06-10T22:00:00Z"))).toBe("kommen");
        });

        it("berücksichtigt nur Buchungen vor dem Zeitpunkt", () => {
            // vor 11:00 Berlin ist das letzte kommen 08:00, also folgt gehen
            expect(nextType(workday, new Date("2026-06-10T09:00:00Z"))).toBe("gehen");
        });
    });

    describe("findMissingGehen", () => {
        const forgotten = [b("1", "kommen", "2026-06-09T06:00:00Z")];

        it("findet ein kommen eines früheren Tages ohne gehen", () => {
            expect(findMissingGehen(forgotten, new Date("2026-06-10T09:00:00Z"))?.id).toBe("1");
        });

        it("meldet nichts, solange der Tag des kommen läuft", () => {
            expect(findMissingGehen(forgotten, new Date("2026-06-09T20:00:00Z"))).toBeNull();
        });

        it("meldet nichts, wenn die Folge mit gehen endet", () => {
            expect(findMissingGehen(workday, new Date("2026-06-12T09:00:00Z"))).toBeNull();
        });

        it("meldet nichts ohne Buchungen", () => {
            expect(findMissingGehen([], new Date("2026-06-10T09:00:00Z"))).toBeNull();
        });
    });
});

describe("findPartner", () => {
    it("findet zum kommen das folgende gehen und zum gehen das kommen davor", () => {
        const shuffled = [workday[2], workday[0], workday[3], workday[1]]; // Reihenfolge egal
        expect(findPartner(shuffled, "3")?.id).toBe("4");
        expect(findPartner(shuffled, "2")?.id).toBe("1");
    });

    it("liefert null ohne Gegenstück oder bei unbekannter ID", () => {
        expect(findPartner(workday.slice(0, 3), "3")).toBeNull(); // laufendes kommen
        expect(findPartner(workday, "x")).toBeNull();
    });
});

describe("firstBookingDay", () => {
    it("liefert den lokalen Tag der frühesten Buchung, unabhängig von der Reihenfolge", () => {
        const late = b("x", "kommen", "2026-06-09T22:30:00Z"); // 10.06. 00:30 in Berlin
        expect(firstBookingDay([workday[2], late, workday[0]])).toBe("2026-06-10");
    });

    it("liefert null ohne Buchungen", () => {
        expect(firstBookingDay([])).toBeNull();
    });
});

describe("checkProject", () => {
    it("erlaubt ein Projekt beim kommen", () => {
        expect(checkProject("kommen", "0effae8f-a1cb-49fd-ac9e-fbf53bb844b6")).toBeNull();
    });

    it("lehnt ein Projekt beim gehen ab", () => {
        expect(checkProject("gehen", "0effae8f-a1cb-49fd-ac9e-fbf53bb844b6")).not.toBeNull();
    });

    it("erlaubt ein gehen ohne Projekt", () => {
        expect(checkProject("gehen", null)).toBeNull();
        expect(checkProject("gehen", undefined)).toBeNull();
    });
});

// Lokale Uhrzeiten der Buchungen als "kommen 08:00"
const times = (bookings: Booking[]) =>
    bookings.map(
        (e) =>
            `${e.type} ${e.bookedAt.toLocaleTimeString("de-DE", {timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit"})}`,
    );

describe("breakMinutes", () => {
    it("gibt bis 6 h keine Pause", () => {
        expect(breakMinutes(6 * 60)).toBe(0);
    });

    it("gibt über 6 h bis 9 h 30 min", () => {
        expect(breakMinutes(6 * 60 + 1)).toBe(30);
        expect(breakMinutes(9 * 60)).toBe(30);
    });

    it("gibt über 9 h 45 min", () => {
        expect(breakMinutes(9 * 60 + 1)).toBe(45);
    });
});

// Ein Paar am 26.10.2026 (Winterzeit) von–bis als Buchungen
const pair = (from: string, to: string, n = from): Booking[] => [
    b(`k${n}`, "kommen", `2026-10-26T${from}:00+01:00`),
    b(`g${n}`, "gehen", `2026-10-26T${to}:00+01:00`),
];
const DAY = day("2026-10-26");
const H = 60;

describe("planWorkDay am leeren Tag", () => {
    const plan = (start: string, minutes: number) =>
        times(planWorkDay([], day("2026-06-10"), minutes, time(start)).bookings);

    it("legt bis 6 h ein Buchungspaar an", () => {
        expect(plan("08:00", 4 * H)).toEqual(["kommen 08:00", "gehen 12:00"]);
        expect(plan("08:00", 6 * H)).toEqual(["kommen 08:00", "gehen 14:00"]);
    });

    it("legt über 6 h die Pause nach 6 h Arbeit", () => {
        expect(plan("08:00", 8 * H)).toEqual(["kommen 08:00", "gehen 14:00", "kommen 14:30", "gehen 16:30"]);
        expect(plan("08:00", 9 * H)).toEqual(["kommen 08:00", "gehen 14:00", "kommen 14:30", "gehen 17:30"]);
    });

    it("legt über 9 h 45 min Pause ein", () => {
        expect(plan("08:00", 10 * H)).toEqual(["kommen 08:00", "gehen 14:00", "kommen 14:45", "gehen 18:45"]);
    });

    it("beginnt ohne Angabe um 08:00 und nennt die Pause", () => {
        const {bookings, pauseMinutes} = planWorkDay([], day("2026-06-10"), 8 * H);
        expect(times(bookings)[0]).toBe("kommen 08:00");
        expect(pauseMinutes).toBe(30);
    });

    it("rechnet am Tag der Umstellung auf Sommerzeit mit der echten Dauer", () => {
        // 29.03.2026: um 02:00 springt die Uhr auf 03:00
        expect(times(planWorkDay([], day("2026-03-29"), 4 * H, time("00:30")).bookings)).toEqual([
            "kommen 00:30",
            "gehen 05:30",
        ]);
    });
});

describe("planWorkDay an einem Tag mit Buchungen", () => {
    const plan = (existing: Booking[], minutes: number, start?: string) =>
        planWorkDay(existing, DAY, minutes, start === undefined ? undefined : time(start));

    it("legt das Paar 1 min nach dem letzten Gehen, wenn keine Pause nötig ist", () => {
        const p = plan(pair("08:00", "12:00"), 1 * H);
        expect(times(p.bookings)).toEqual(["kommen 12:01", "gehen 13:01"]);
        expect(p.pauseMinutes).toBe(1);
    });

    it("plant die Pflichtpause vor dem neuen Kommen ein", () => {
        const p = plan(pair("08:00", "12:00"), 3 * H);
        expect(times(p.bookings)).toEqual(["kommen 12:30", "gehen 15:30"]);
        expect(p.pauseMinutes).toBe(30);
    });

    it("nimmt einen späteren Beginn, der Abstand zählt als Pause", () => {
        expect(times(plan(pair("08:00", "12:00"), 3 * H, "13:00").bookings)).toEqual(["kommen 13:00", "gehen 16:00"]);
    });

    it("rechnet vorhandene Pausen an", () => {
        const existing = [...pair("08:00", "12:00"), ...pair("12:30", "14:00")];
        expect(times(plan(existing, 2 * H).bookings)).toEqual(["kommen 14:01", "gehen 16:01"]);
    });

    it("plant nur den fehlenden Rest der Pause ein", () => {
        const existing = [...pair("08:00", "14:00"), ...pair("14:30", "16:30")];
        expect(times(plan(existing, 1.5 * H).bookings)).toEqual(["kommen 16:45", "gehen 18:15"]);
    });

    it("teilt einen neuen Block über 6 h nach 6 h", () => {
        const p = plan(pair("08:00", "09:00"), 8 * H);
        expect(times(p.bookings)).toEqual(["kommen 09:01", "gehen 15:01", "kommen 15:31", "gehen 17:31"]);
        expect(p.pauseMinutes).toBe(31);
    });

    it("teilt mit mindestens 15 min, auch wenn die Pausen schon reichen", () => {
        const existing = [...pair("08:00", "08:30"), ...pair("09:15", "09:30")]; // 45 min Pause vorhanden
        expect(times(plan(existing, 7 * H).bookings)).toEqual([
            "kommen 09:31",
            "gehen 15:31",
            "kommen 15:46",
            "gehen 16:46",
        ]);
    });
});

describe("earliestStart", () => {
    it("ist am leeren Tag und bei offenem Kommen null", () => {
        expect(earliestStart([], DAY, 2 * H)).toBeNull();
        expect(earliestStart([b("k", "kommen", "2026-10-26T08:00:00+01:00")], DAY, 2 * H)).toBeNull();
    });

    it("liegt nach dem letzten Gehen und der fehlenden Pause", () => {
        expect(
            times([{id: "x", type: "kommen", bookedAt: earliestStart(pair("08:00", "12:00"), DAY, 3 * H)!}]),
        ).toEqual(["kommen 12:30"]);
    });
});

describe("suggestedWorkMinutes", () => {
    it("ist am leeren Tag das Soll", () => {
        expect(suggestedWorkMinutes([], DAY, 8 * H)).toBe(8 * H);
    });

    it("ist an einem Tag mit Buchungen der Rest zum Soll", () => {
        const existing = [...pair("08:00", "12:00"), ...pair("12:30", "13:45")]; // 5:15 h gearbeitet
        expect(suggestedWorkMinutes(existing, DAY, 8 * H)).toBe(2 * H + 45);
    });

    it("ist 1 h, wenn das Soll erreicht oder 0 ist", () => {
        expect(suggestedWorkMinutes(pair("08:00", "16:00"), DAY, 8 * H)).toBe(1 * H);
        expect(suggestedWorkMinutes(pair("08:00", "17:00"), DAY, 8 * H)).toBe(1 * H);
        expect(suggestedWorkMinutes([], DAY, 0)).toBe(1 * H);
    });

    it("zählt nur die Buchungen dieses Tages und kein offenes Kommen", () => {
        const otherDay = [b("x", "kommen", "2026-10-27T08:00:00+01:00"), b("y", "gehen", "2026-10-27T12:00:00+01:00")];
        const open = [b("k", "kommen", "2026-10-26T08:00:00+01:00")];
        expect(suggestedWorkMinutes([...otherDay, ...open], DAY, 8 * H)).toBe(8 * H);
    });
});

describe("checkWorkDay", () => {
    it("akzeptiert einen leeren Tag", () => {
        expect(checkWorkDay([], day("2026-06-11"), 8 * H, time("08:00"))).toBeNull();
        expect(checkWorkDay(workday, day("2026-06-11"), 10 * H, time("08:00"))).toBeNull();
    });

    it("lehnt mehr als 10 h ab, auch zusammen mit den vorhandenen", () => {
        expect(checkWorkDay([], day("2026-06-11"), 10 * H + 1, time("08:00"))).toMatch(/höchstens 10 Stunden/);
        const existing = [...pair("08:00", "14:00"), ...pair("14:30", "16:30")];
        expect(checkWorkDay(existing, DAY, 2 * H)).toBeNull(); // genau 10 h
        expect(checkWorkDay(existing, DAY, 2.5 * H)).toMatch(/höchstens 10 Stunden/);
    });

    it("lehnt eine Arbeitszeit von 0 ab", () => {
        expect(checkWorkDay([], day("2026-06-11"), 0, time("08:00"))).not.toBeNull();
    });

    it("lehnt ein Gehen nach Mitternacht ab", () => {
        expect(checkWorkDay([], day("2026-06-11"), 10 * H, time("15:00"))).toMatch(/am selben Tag/);
        expect(checkWorkDay(pair("17:00", "21:00"), DAY, 4 * H)).toMatch(/am selben Tag/);
    });

    it("lehnt einen zu frühen Beginn ab", () => {
        expect(checkWorkDay(pair("08:00", "12:00"), DAY, 3 * H, time("12:15"))).toBe("Beginn frühestens um 12:30");
    });

    it("lehnt ein offenes Kommen am Tag ab", () => {
        expect(checkWorkDay([b("k", "kommen", "2026-10-26T08:00:00+01:00")], DAY, 2 * H)).toBe(
            "Erst das Gehen zum Kommen um 08:00 buchen",
        );
    });

    it("prüft die Abfolge mit den übrigen Buchungen", () => {
        // Am Vortag fehlt das gehen
        const open = [b("1", "kommen", "2026-06-10T06:00:00Z")];
        expect(checkWorkDay(open, day("2026-06-11"), 4 * H, time("08:00"))).not.toBeNull();
    });
});

describe("planMergeDay", () => {
    const pairs = (...periods: [string, string][]) => periods.flatMap(([from, to]) => pair(from, to));
    const merge = (...periods: [string, string][]) => planMergeDay(pairs(...periods), DAY);
    const merged = (...periods: [string, string][]) => times(merge(...periods).plan?.bookings ?? []);
    const MIN = 60_000;

    it("legt die Pause an den Beginn der längsten Pause und behält Beginn und Ende", () => {
        const {plan} = merge(["08:00", "10:00"], ["10:15", "12:00"], ["12:30", "15:00"], ["15:10", "17:00"]);
        expect(times(plan!.bookings)).toEqual(["kommen 08:00", "gehen 11:45", "kommen 12:40", "gehen 17:00"]);
        expect(plan).toMatchObject({
            workMs: 485 * MIN,
            pauseMs: 55 * MIN,
            extendedMs: 0,
            discardedMs: 0,
            endShiftMs: 0,
        });
    });

    it("verschiebt die Pause, damit kein Paar länger als 6 h ist", () => {
        expect(merged(["07:00", "09:00"], ["09:05", "13:30"], ["13:35", "14:00"], ["14:30", "16:00"])).toEqual([
            "kommen 07:00",
            "gehen 13:00",
            "kommen 13:40",
            "gehen 16:00",
        ]);
    });

    it("verlängert eine zu kurze Pause auf die Pflichtpause, bei gleich langen Pausen an der ersten", () => {
        const {plan} = merge(["08:00", "11:00"], ["11:05", "14:00"], ["14:05", "17:00"]);
        expect(times(plan!.bookings)).toEqual(["kommen 08:00", "gehen 11:00", "kommen 11:30", "gehen 17:20"]);
        expect(plan).toMatchObject({pauseMs: 30 * MIN, extendedMs: 20 * MIN, endShiftMs: 20 * MIN});
    });

    it("verlangt bis 6 h keine Pflichtpause", () => {
        expect(merged(["08:00", "09:00"], ["09:30", "10:00"], ["13:00", "15:00"])).toEqual([
            "kommen 08:00",
            "gehen 09:30",
            "kommen 13:00",
            "gehen 15:00",
        ]);
    });

    it("verwirft Arbeitszeit über 10 h am Ende des zweiten Paares", () => {
        const {plan} = merge(["07:00", "12:00"], ["12:30", "15:00"], ["15:15", "18:00"]);
        expect(times(plan!.bookings)).toEqual(["kommen 07:00", "gehen 12:00", "kommen 12:45", "gehen 17:45"]);
        expect(plan).toMatchObject({workMs: 600 * MIN, discardedMs: 15 * MIN, endShiftMs: -15 * MIN});
    });

    it("lehnt ein Gehen am nächsten Tag ab", () => {
        expect(merge(["15:00", "20:00"], ["20:01", "22:00"], ["22:01", "23:55"]).problem).toBe(
            "Das Gehen (27.10.26, 00:23) muss am selben Tag liegen",
        );
    });

    it("lehnt einen Tag mit offenem Kommen ab", () => {
        const open = [...pairs(["08:00", "10:00"], ["10:15", "12:00"]), b("k", "kommen", "2026-10-26T12:30:00+01:00")];
        expect(planMergeDay(open, DAY).problem).toBe("Erst das Gehen zum Kommen um 12:30 buchen");
    });

    it("lässt eine Pause, die genau der Pflichtpause entspricht", () => {
        expect(merge(["08:00", "11:00"], ["11:15", "14:00"], ["14:15", "16:30"]).plan).toMatchObject({
            pauseMs: 30 * MIN,
            extendedMs: 0,
        });
    });

    it("erlaubt ein Paar von genau 6 h, teilt bei 6:01 h", () => {
        expect(merged(["08:00", "12:00"], ["12:01", "14:01"], ["14:31", "16:00"])).toEqual([
            "kommen 08:00",
            "gehen 14:00",
            "kommen 14:31",
            "gehen 16:00",
        ]);
        expect(merged(["08:00", "12:00"], ["12:01", "14:02"], ["14:32", "16:01"])).toEqual([
            "kommen 08:00",
            "gehen 14:00",
            "kommen 14:31",
            "gehen 16:01",
        ]);
    });

    it("verwirft bei genau 10 h nichts, bei 10:01 h eine Minute", () => {
        expect(merge(["07:00", "12:00"], ["12:30", "15:00"], ["15:15", "17:45"]).plan?.discardedMs).toBe(0);
        expect(merge(["07:00", "12:00"], ["12:30", "15:00"], ["15:15", "17:46"]).plan?.discardedMs).toBe(MIN);
    });

    it("behält die Arbeitszeit auch bei Buchungen mit Sekunden", () => {
        const withSeconds = [
            b("k1", "kommen", "2026-10-26T08:00:30+01:00"),
            b("g1", "gehen", "2026-10-26T10:00:00+01:00"),
            b("k2", "kommen", "2026-10-26T10:30:15+01:00"),
            b("g2", "gehen", "2026-10-26T12:00:00+01:00"),
            b("k3", "kommen", "2026-10-26T12:10:00+01:00"),
            b("g3", "gehen", "2026-10-26T13:00:45+01:00"),
        ];
        const {plan} = planMergeDay(withSeconds, DAY);
        const work = buildPeriods(plan!.bookings).work.reduce((s, p) => s + p.to!.getTime() - p.from.getTime(), 0);
        expect(work).toBe(plan!.workMs);
        expect(plan!.workMs).toBe((4 * 60 + 20) * MIN);
        expect(plan!.bookings[0].bookedAt).toEqual(new Date("2026-10-26T08:00:30+01:00"));
        expect(plan!.bookings[3].bookedAt).toEqual(new Date("2026-10-26T13:00:45+01:00"));
    });
});

describe("checkMergeDay", () => {
    const withProject = (bookings: Booking[], ...projects: (string | null)[]): ProjectBooking[] => {
        let k = 0;
        return bookings.map((e) => ({...e, projectId: e.type === "kommen" ? projects[k++] : null}));
    };
    const threePairs = [...pair("08:00", "10:00"), ...pair("10:15", "12:00"), ...pair("12:30", "15:00")];

    it("bietet das Zusammenfassen erst ab drei Buchungspaaren an", () => {
        expect(canMergeDay(workday, day("2026-06-10"))).toBe(false);
        expect(canMergeDay(threePairs, DAY)).toBe(true);
        expect(checkMergeDay(withProject(workday), day("2026-06-10"))).toBe(
            "Zusammenfassen geht erst ab drei Buchungspaaren am Tag",
        );
    });

    it("akzeptiert dasselbe Projekt oder keines", () => {
        expect(checkMergeDay(withProject(threePairs, "A", "A", "A"), DAY)).toBeNull();
        expect(checkMergeDay(withProject(threePairs, null, null, null), DAY)).toBeNull();
    });

    it("lehnt verschiedene Projekte ab, auch ein Kommen ohne Projekt", () => {
        const message = "Die Buchungen haben verschiedene Projekte, die Zuordnung ginge verloren";
        expect(checkMergeDay(withProject(threePairs, "A", "A", "B"), DAY)).toBe(message);
        expect(checkMergeDay(withProject(threePairs, "A", "A", null), DAY)).toBe(message);
    });
});

describe("mergeDayNotices", () => {
    const notices = (...periods: [string, string][]) =>
        mergeDayNotices(
            planMergeDay(
                periods.flatMap(([from, to]) => pair(from, to)),
                DAY,
            ).plan!,
        );

    it("gibt keinen Hinweis, wenn Pause und Ende bleiben", () => {
        expect(notices(["08:00", "10:00"], ["10:15", "12:00"], ["12:30", "15:00"])).toEqual([]);
    });

    it("nennt die verlängerte Pause und das spätere Ende", () => {
        expect(notices(["08:00", "11:00"], ["11:05", "14:00"], ["14:05", "17:00"])).toEqual([
            "Pause auf 30 Min verlängert.",
            "Ende verschiebt sich um 20 Min auf 17:20 Uhr.",
        ]);
    });

    it("nennt die verworfene Arbeitszeit und das frühere Ende", () => {
        expect(notices(["07:00", "12:00"], ["12:30", "15:00"], ["15:15", "18:00"])).toEqual([
            "15 Min verworfen, mehr als 10 Std Arbeitszeit.",
            "Ende rückt um 15 Min vor auf 17:45 Uhr.",
        ]);
    });
});
