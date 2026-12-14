// Icons der Aktionen ohne eigene Seite, an einer Stelle für Action-Bar, Avatar-Menü und Dashboard.
// Die Icons der Seiten stehen in NAVIGATION_ITEMS (nav-items.ts). Jedes Icon kommt nur einmal vor.
import {Factory, Info, LockKeyhole, LogOut, type LucideIcon, Timer, TimerOff} from "lucide-react";

export const ACTION_ICONS = {
    kommen: Timer, // Stempeln, wenn als Nächstes Kommen dran ist. Nicht LogIn: sieht aus wie Abmelden.
    gehen: TimerOff,
    "industrial-time": Factory,
    password: LockKeyhole,
    version: Info,
    logout: LogOut,
} satisfies Record<string, LucideIcon>;
