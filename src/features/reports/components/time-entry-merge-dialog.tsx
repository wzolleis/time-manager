import type {Day} from "@shared/date-schemas";
import {Button} from "@/components/ui/button";
import {formatDuration, formatWorkPeriods} from "@shared/format";
import {mergeDayNotices} from "@shared/time-rules";
import {useTimeFormat} from "@/lib/use-time-format";
import {useMergeTimeEntryDay} from "@features/reports/use-cases/use-merge-time-entry-day";
import type {EntryRow} from "@features/reports/time-entry-row";
import {isOptimistic} from "@features/reports/time-entries-cache";
import {Muted} from "@/components/text/muted";
import {ErrorText} from "@/components/text/error-text";
import {FormDialog} from "@/components/form/form-dialog";

type Props = {
    day: Day; // "JJJJ-MM-TT"
    rows: EntryRow[]; // die Buchungen des Tages, für die Vorschau „vorher“
};

/** Fasst die Buchungen eines Tages nach einer Vorschau zu zwei Buchungspaaren zusammen, ab drei Paaren angeboten */
export function TimeEntryMergeDialog({day, rows}: Props) {
    const merge = useMergeTimeEntryDay();
    const timeFormat = useTimeFormat();
    if (!merge.offered(day)) return null;

    const problem = merge.problem(day);
    const plan = problem ? null : merge.preview(day);
    const sickNotice = merge.sickNotice(day);
    const duration = (ms: number) => formatDuration(ms, timeFormat);

    const handleSubmit = (close: () => void) => {
        if (problem) return;
        // Die neuen Buchungen stehen sofort in der Liste, ein Fehler des Servers kommt als Toast
        merge.merge(day);
        close();
    };

    return (
        <FormDialog
            title="Buchungen zusammenfassen"
            description="Die Buchungen des Tages werden zu zwei Buchungspaaren mit einer Pause dazwischen. Beginn und
                Arbeitszeit bleiben, die Pause erfüllt die Pausenregeln."
            onSubmit={handleSubmit}
            saving={false}
            disabled={problem !== null}
            submitLabel="Zusammenfassen"
            trigger={
                // Vorläufige Buchungen kennt der Server noch nicht
                <Button variant="outline" size="sm" disabled={rows.some((r) => isOptimistic(r.id))}>
                    Zusammenfassen
                </Button>
            }
        >
            <Muted>Vorher: {formatWorkPeriods(rows)}</Muted>
            {plan && (
                <>
                    <Muted>Nachher: {formatWorkPeriods(plan.bookings)}</Muted>
                    <Muted>
                        Arbeitszeit {duration(plan.workMs)}, Pause {duration(plan.pauseMs)}
                    </Muted>
                    {mergeDayNotices(plan, timeFormat).map((notice) => (
                        <Muted key={notice}>{notice}</Muted>
                    ))}
                </>
            )}
            {sickNotice && <Muted>{sickNotice}</Muted>}
            {problem && <ErrorText alert={false}>{problem}</ErrorText>}
        </FormDialog>
    );
}
