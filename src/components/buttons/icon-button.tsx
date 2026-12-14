import type {ComponentProps} from "react";
import type {LucideIcon} from "lucide-react";
import {Link, type LinkProps} from "@tanstack/react-router";
import {Button} from "@/components/ui/button";
import {cn} from "@/lib/utils";

type ActiveProps = {
    // Hinterlegt, solange der Button aktiv ist: als Link zur aktuellen Seite (aria-current="page", setzt der
    // Router) oder als eingeschalteter Schalter (aria-pressed)
    showActive?: boolean;
};

type IconButtonProps = Omit<ComponentProps<typeof Button>, "className" | "children"> &
    ActiveProps & {
        icon: LucideIcon;
        // Ohne sichtbaren Text: wird zu aria-label und Tooltip
        label: string;
    };

// Auf Touch-Geräten 44 px groß, damit der Finger den Button sicher trifft
const ICON_BUTTON = {variant: "ghost", size: "icon"} as const;
const TOUCH_SIZE = "pointer-coarse:size-11";
const ACTIVE =
    "aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary";

const classesOf = (showActive?: boolean) => cn(TOUCH_SIZE, showActive && ACTIVE);

// Ein Button nur mit Icon
export const IconButton = ({icon: Icon, label, showActive, ...props}: IconButtonProps) => {
    return (
        <Button {...ICON_BUTTON} className={classesOf(showActive)} aria-label={label} title={label} {...props}>
            <Icon className="size-5" />
        </Button>
    );
};

// Ein Link nur mit Icon, sieht aus wie IconButton und bleibt ein echtes <a>
export const IconLink = ({
    icon: Icon,
    label,
    to,
    showActive,
}: ActiveProps & {icon: LucideIcon; label: string; to: LinkProps["to"]}) => (
    <Button asChild {...ICON_BUTTON} className={classesOf(showActive)}>
        <Link to={to} aria-label={label} title={label}>
            <Icon className="size-5" />
        </Link>
    </Button>
);
