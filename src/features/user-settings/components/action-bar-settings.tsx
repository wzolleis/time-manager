import type {ReactNode} from "react";
import type {LucideIcon} from "lucide-react";
import {ArrowDown, ArrowUp, Plus, RotateCcw, Undo2, X} from "lucide-react";
import {ActionButton} from "@/components/buttons/action-button";
import {IconButton} from "@/components/buttons/icon-button";
import {SettingsSection} from "@features/user-settings/components/settings-section";
import {useConfigureActionBar} from "@features/user-settings/use-cases/use-configure-action-bar";

/** Eine Aktion mit Icon und Namen, rechts die Buttons */
function ActionRow({icon: Icon, label, children}: {icon: LucideIcon; label: string; children: ReactNode}) {
    return (
        <li className="flex items-center gap-2 py-1" aria-label={label}>
            <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="grow">{label}</span>
            {children}
        </li>
    );
}

/** Der User wählt die Aktionen der Action-Bar und ihre Reihenfolge, die Leiste unten zeigt sofort das Ergebnis */
export function ActionBarSettings() {
    const bar = useConfigureActionBar();
    const last = bar.items.length - 1;

    return (
        <SettingsSection
            title="Action-Bar"
            description={[
                "Die Aktionen in der Leiste am unteren Rand. Die Auswahl gilt nur auf diesem Gerät.",
                bar.firstInMenu
                    ? `Auf diesem Bildschirm passen ${bar.capacity} Aktionen, ab „${bar.firstInMenu.label}“ stehen sie im Menü „Weitere Aktionen“.`
                    : `Auf diesem Bildschirm passen ${bar.capacity} Aktionen.`,
                ...(bar.isOff
                    ? ["Die Action-Bar ist ausgeschaltet. Sie wird eingeschaltet, sobald du etwas änderst."]
                    : []),
            ]}
        >
            <ol aria-label="Gewählte Aktionen" className="divide-y">
                {bar.items.map((item, index) => (
                    <ActionRow key={item.id} icon={item.icon} label={item.label}>
                        <IconButton
                            icon={ArrowUp}
                            label="Nach oben"
                            disabled={index === 0}
                            onClick={() => bar.move(index, -1)}
                        />
                        <IconButton
                            icon={ArrowDown}
                            label="Nach unten"
                            disabled={index === last}
                            onClick={() => bar.move(index, 1)}
                        />
                        <IconButton
                            icon={X}
                            label="Entfernen"
                            disabled={!bar.canRemove}
                            onClick={() => bar.remove(item.id)}
                        />
                    </ActionRow>
                ))}
            </ol>

            <div className="flex gap-2">
                <ActionButton
                    icon={Undo2}
                    label="Rückgängig"
                    variant="outline"
                    disabled={!bar.canUndo}
                    onClick={bar.undo}
                />
                <ActionButton icon={RotateCcw} label="Zurücksetzen" variant="outline" onClick={bar.reset} />
            </div>

            {bar.groups.map((group) => (
                <div key={group.id}>
                    <h3 className="pt-2 font-medium">{group.label}</h3>
                    <ul aria-label={group.label}>
                        {group.items.map((item) => (
                            <ActionRow key={item.id} icon={item.icon} label={item.label}>
                                <IconButton icon={Plus} label="Hinzufügen" onClick={() => bar.add(item.id)} />
                            </ActionRow>
                        ))}
                    </ul>
                </div>
            ))}
        </SettingsSection>
    );
}
