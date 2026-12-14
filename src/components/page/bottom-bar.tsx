import type {ReactNode} from "react";

/** Platz, den der Inhalt unten freihält: Höhe der Leiste (h-14) und Abstand des Geräts */
export const BOTTOM_BAR_SPACE = "pb-[calc(3.5rem+env(safe-area-inset-bottom))]";

/**
 * Leiste am unteren Rand über die ganze Breite, bleibt beim Scrollen stehen. Die Kinder stehen nebeneinander,
 * gleichmäßig verteilt. Den Platz darunter hält der Aufrufer mit BOTTOM_BAR_SPACE frei.
 */
export function BottomBar({label, children}: {label: string; children: ReactNode}) {
    return (
        <nav
            aria-label={label}
            className="fixed inset-x-0 bottom-0 z-40 border-t bg-muted pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgb(0_0_0/0.06)]"
        >
            <div className="flex h-14 items-center justify-around px-2">{children}</div>
        </nav>
    );
}
