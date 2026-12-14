import {useMutation, useQueryClient} from "@tanstack/react-query";
import type {Day} from "@shared/date-schemas";
import {mergeTimeEntryDay, toBooking} from "@/api/time-entries";
import {useCurrentUser} from "@/lib/user-context";
import {useSickLeaves} from "@/views/sick-leaves";
import {useTimeEntries} from "@/views/time-entries";
import {isSickDay, sickDayMessage} from "@shared/sick-leave-rules";
import {canMergeDay, checkMergeDay, planMergeDay, type MergeDayPlan} from "@shared/time-rules";
import {optimisticTimeEntries, withMergedDay} from "@features/reports/time-entries-cache";

/** Der User fasst die Buchungen eines Tages zu zwei Buchungspaaren zusammen */
export function useMergeTimeEntryDay() {
    const {currentUser} = useCurrentUser();
    const qc = useQueryClient();
    const entries = useTimeEntries(currentUser?.id); // für Vorschau und Prüfung
    const sickLeaves = useSickLeaves(currentUser?.id); // für den Hinweis an Krankheitstagen

    const save = useMutation({
        mutationFn: (day: Day) => mergeTimeEntryDay(currentUser!.id, day),
        // Die neuen Buchungen stehen sofort im Bericht, ein Fehler des Servers kommt als Toast
        ...optimisticTimeEntries(qc, currentUser?.id, withMergedDay),
    });

    const list = entries.data ?? [];
    const bookings = list.map(toBooking);

    return {
        // Wird die Aktion am Tag ("JJJJ-MM-TT") angeboten? Erst ab drei Buchungspaaren.
        offered: (day: Day) => canMergeDay(bookings, day),
        /** Service, null = alles in Ordnung, sonst der Grund, warum die Aktion gesperrt ist */
        problem: (day: Day) =>
            checkMergeDay(
                list.map((e) => ({...toBooking(e), projectId: e.projectId})),
                day,
            ),
        // Die neuen Buchungen mit Arbeitszeit, Pause und Hinweisen, für die Vorschau im Dialog
        preview: (day: Day): MergeDayPlan | null => planMergeDay(bookings, day).plan,
        // Hinweis, wenn der Tag ein Krankheitstag ist. Zusammenfassen bleibt möglich.
        sickNotice: (day: Day) => (isSickDay(day, sickLeaves.data ?? []) ? sickDayMessage(day) : null),
        merge: save.mutate,
    };
}
