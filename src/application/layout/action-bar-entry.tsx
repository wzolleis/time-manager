// Eine Aktion der Action-Bar, als Button in der Leiste oder als Eintrag im Menü „Weitere Aktionen“
import {Link, type LinkProps} from "@tanstack/react-router";
import {type LucideIcon, Timer, TimerOff} from "lucide-react";
import {IconButton, IconLink} from "@/components/buttons/icon-button";
import {DropdownMenuCheckboxItem, DropdownMenuItem} from "@/components/ui/dropdown-menu";
import {useIndustrialTime} from "@/lib/use-time-format";
import type {ActionBarCommand, ActionBarItem} from "@/application/navigation/action-bar-items";
import {useStampTime} from "@features/reports/use-cases/use-stamp-time";

export type ActionBarVariant = "button" | "menu";

/** Aktionen, die einen Dialog öffnen. Die Dialoge stehen in der Leiste, damit sie das Menü überleben. */
export type ActionBarDialog = Exclude<ActionBarCommand, "industrial-time">;

type EntryProps = {variant: ActionBarVariant; icon: LucideIcon; label: string};

function EntryLink({variant, icon: Icon, label, to}: EntryProps & {to: LinkProps["to"]}) {
    if (variant === "button") return <IconLink icon={Icon} label={label} to={to} />;
    return (
        <DropdownMenuItem asChild>
            <Link to={to}>
                <Icon /> {label}
            </Link>
        </DropdownMenuItem>
    );
}

function EntryButton({variant, icon: Icon, label, onClick}: EntryProps & {onClick: () => void}) {
    if (variant === "button") return <IconButton icon={Icon} label={label} onClick={onClick} />;
    return (
        <DropdownMenuItem onSelect={onClick}>
            <Icon /> {label}
        </DropdownMenuItem>
    );
}

/** Schalter ohne Nachfrage, hinterlegt solange die Industriezeit an ist */
function IndustrialTimeEntry({variant, icon: Icon, label}: EntryProps) {
    const [on, setOn] = useIndustrialTime();
    if (variant === "button") {
        return <IconButton icon={Icon} label={label} aria-pressed={on} onClick={() => setOn(!on)} />;
    }
    return (
        <DropdownMenuCheckboxItem checked={on} onCheckedChange={setOn}>
            <Icon /> {label}
        </DropdownMenuCheckboxItem>
    );
}

/**
 * Zeigt, was als Nächstes dran ist: Kommen oder Gehen. Fehlt das Gehen zu einem früheren Tag, führt der Button zum
 * Tagesbericht, dort wird es nachgetragen (features/use-case/time-stamp.md, Regel 4).
 */
function StampEntry({variant, onOpen}: {variant: ActionBarVariant; onOpen: (dialog: ActionBarDialog) => void}) {
    const {isIn, missing} = useStampTime();
    if (missing)
        return <EntryLink variant={variant} icon={TimerOff} label="Gehen nachtragen" to="/user/reports/daily" />;
    return (
        <EntryButton
            variant={variant}
            icon={isIn ? TimerOff : Timer}
            label={isIn ? "Gehen" : "Kommen"}
            onClick={() => onOpen("stamp")}
        />
    );
}

export function ActionBarEntry({
    item,
    variant,
    onOpen,
}: {
    item: ActionBarItem;
    variant: ActionBarVariant;
    onOpen: (dialog: ActionBarDialog) => void;
}) {
    switch (item.kind) {
        case "link":
            return <EntryLink variant={variant} icon={item.icon} label={item.label} to={item.to} />;
        case "stamp":
            return <StampEntry variant={variant} onOpen={onOpen} />;
        case "industrial-time":
            return <IndustrialTimeEntry variant={variant} icon={item.icon} label={item.label} />;
        default: {
            const dialog = item.kind;
            return <EntryButton variant={variant} icon={item.icon} label={item.label} onClick={() => onOpen(dialog)} />;
        }
    }
}
