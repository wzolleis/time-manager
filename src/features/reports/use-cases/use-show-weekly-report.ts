import {useMemo} from "react";
import type {Day} from "@shared/date-schemas";
import {weekTotals} from "@shared/time-report";
import {isoWeek, isSkippedDay, weekDays} from "@shared/week";
import {useReportData} from "@features/reports/use-report-data";

/** Der User sieht seinen Wochenbericht für die Woche, in der anchor "JJJJ-MM-TT" liegt */
export function useShowWeeklyReport(anchor: Day) {
    const {
        currentUser,
        now,
        today,
        bookings,
        vacations,
        holidays,
        sickLeaves,
        soll,
        skipWeekend,
        bookedDays,
        isPending,
        error,
        retry,
    } = useReportData();

    const days = useMemo(() => weekDays(anchor), [anchor]);

    const totals = useMemo(
        () => weekTotals(bookings, days, vacations, holidays, sickLeaves, soll, today, new Date(now)),
        [bookings, vacations, holidays, sickLeaves, soll, days, today, now],
    );

    // Leere Samstage und Sonntage fehlen mit „Wochenende überspringen“, der aktuelle Tag ist immer sichtbar. Die
    // Summen bleiben gleich, denn ein leerer Wochenendtag hat weder Soll noch Arbeitszeit.
    const rows = useMemo(
        () => totals.days.filter((d) => d.day === today || !isSkippedDay(d.day, skipWeekend, bookedDays)),
        [totals.days, today, skipWeekend, bookedDays],
    );

    return {
        currentUser,
        today,
        ...isoWeek(anchor),
        firstDay: days[0], // Montag, für den Kopf, auch wenn die Zeile fehlt
        lastDay: days[days.length - 1], // Sonntag
        totals,
        rows,
        thisWeek: weekDays(today)[0] === days[0],
        futureWeek: days[0] > today,
        partial: totals.targetToDateMs !== totals.targetWeekMs,
        isPending,
        error,
        retry,
    };
}
