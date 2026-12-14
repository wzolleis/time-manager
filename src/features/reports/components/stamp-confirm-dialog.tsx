import {useState} from "react";
import {formatTime} from "@shared/format";
import {ConfirmActionDialog} from "@/components/dashboard-action/confirm-action-dialog";
import {Muted} from "@/components/text/muted";
import {ProjectSelect} from "@features/reports/components/project-select";
import {useStampTime} from "@features/reports/use-cases/use-stamp-time";

/**
 * Fragt vor dem Stempeln nach, mit der aktuellen Uhrzeit und beim Kommen mit der Wahl des Projekts. Für Stempeln
 * ohne Stempelkarte, z. B. in der Action-Bar: Dort tippt man am Bildschirmrand leicht aus Versehen.
 */
export function StampConfirmDialog({open, onOpenChange}: {open: boolean; onOpenChange: (open: boolean) => void}) {
    const {isIn, now, projects, sickNotice, stamp} = useStampTime();
    const [projectChoice, setProjectChoice] = useState<string | null>(null);
    const type = isIn ? "Gehen" : "Kommen";

    return (
        <ConfirmActionDialog
            open={open}
            onOpenChange={onOpenChange}
            variant={isIn ? "destructive" : "default"}
            action={{
                id: "stamp",
                confirmTitle: `${type} um ${formatTime(new Date(now))}?`,
                confirmText: isIn ? "Du stempelst dich aus." : "Du stempelst dich ein.",
                confirmLabel: type,
            }}
            onConfirm={() =>
                stamp(isIn ? {type: "gehen", projectId: null} : {type: "kommen", projectId: projectChoice})
            }
        >
            {!isIn && <ProjectSelect value={projectChoice} onChange={setProjectChoice} projects={projects} />}
            {sickNotice && <Muted>{sickNotice}</Muted>}
        </ConfirmActionDialog>
    );
}
