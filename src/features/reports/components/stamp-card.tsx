import {useState} from "react";
import {Button} from "@/components/ui/button";
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card";
import {formatDayShort, formatDuration, formatTime} from "@shared/format";
import {useTimeFormat} from "@/lib/use-time-format";
import {localDay} from "@shared/time-rules";
import {TimeEntryCreateDialog} from "@features/reports/components/time-entry-create-dialog";
import {useStampTime} from "@features/reports/use-cases/use-stamp-time";
import {Muted} from "@/components/text/muted";
import {ErrorText} from "@/components/text/error-text";
import {ProjectSelect} from "@features/reports/components/project-select";

const formatSince = (iso: string) => {
    const date = new Date(iso);
    if (localDay(date) === localDay(new Date())) return `${formatTime(iso)} Uhr`;
    return `${formatDayShort(date)}, ${formatTime(iso)} Uhr`;
};

export function StampCard() {
    const {currentUser, now, last, isIn, missing, projectName, projects, sickNotice, ...stamping} = useStampTime();
    const [projectChoice, setProjectChoice] = useState<string | null>(null);
    const timeFormat = useTimeFormat();

    if (!currentUser) {
        return <Muted>Bitte zuerst einen User anlegen und auswählen.</Muted>;
    }

    const stamp = () =>
        stamping.stamp({
            type: isIn ? "gehen" : "kommen",
            projectId: projectChoice,
        });

    return (
        <Card className="max-w-md">
            <CardHeader>
                <CardTitle>{currentUser.name}</CardTitle>
                <CardDescription>
                    {stamping.isPending && "Lade Status…"}
                    {stamping.loadError && "Status nicht ladbar"}
                    {stamping.isLoaded && !last && "Noch keine Buchungen"}
                    {missing && <>Gehen zum Kommen am {formatDayShort(missing.bookedAt)} fehlt</>}
                    {last && isIn && !missing && (
                        <>
                            Eingestempelt seit {formatSince(last.bookedAt)} (
                            {formatDuration(now - new Date(last.bookedAt).getTime(), timeFormat)})
                            {projectName && <> · {projectName}</>}
                        </>
                    )}
                    {last && !isIn && <>Ausgestempelt seit {formatSince(last.bookedAt)}</>}
                </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
                {sickNotice && <Muted>{sickNotice}</Muted>}
                {missing ? (
                    <div className="space-y-3">
                        <ErrorText alert={false}>
                            Ein Gehen lässt sich nur am Tag des Kommens buchen. Trage es nach, danach kannst du wieder
                            stempeln.
                        </ErrorText>
                        <TimeEntryCreateDialog
                            defaultDay={localDay(missing.bookedAt)}
                            defaultType="gehen"
                            label="Gehen nachtragen"
                            variant="default"
                            size="lg"
                        />
                    </div>
                ) : (
                    <>
                        {!isIn && (
                            <ProjectSelect value={projectChoice} onChange={setProjectChoice} projects={projects} />
                        )}

                        <Button
                            className="w-full"
                            size="lg"
                            variant={isIn ? "destructive" : "default"}
                            disabled={!stamping.canStamp}
                            onClick={stamp}
                        >
                            {isIn ? "Gehen" : "Kommen"}
                        </Button>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
