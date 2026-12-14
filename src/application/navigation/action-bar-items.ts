// Katalog der Aktionen, die der User in die Action-Bar legen kann (features/changes/action-bar-configurable.md).
// Die Links kommen aus NAVIGATION_ITEMS, dazu die Aktionen ohne eigene Seite.
import type {LucideIcon} from "lucide-react";
import type {LinkProps} from "@tanstack/react-router";
import {findNavigationItem} from "@/application/navigation/nav-utils";
import type {NavItemId} from "@/application/navigation/nav-items";
import {ACTION_ICONS} from "@/application/navigation/action-icons";

export type ActionBarGroup = "reports" | "time" | "account" | "admin";

/** Aktionen ohne eigene Seite, die Leiste führt sie selbst aus */
export type ActionBarCommand = "stamp" | "industrial-time" | "password" | "version" | "logout";

type ActionBarBase = {id: string; label: string; icon: LucideIcon; group: ActionBarGroup};

export type ActionBarItem =
    (ActionBarBase & {kind: "link"; to: LinkProps["to"]}) | (ActionBarBase & {kind: ActionBarCommand});

/** Gruppen in der Reihenfolge auf der Einstellungsseite. Administration nur mit der Rolle Administrator. */
export const ACTION_BAR_GROUPS: {id: ActionBarGroup; label: string}[] = [
    {id: "reports", label: "Reports"},
    {id: "time", label: "Zeiterfassung"},
    {id: "account", label: "Konto"},
    {id: "admin", label: "Administration"},
];

// Gleiche Namen wie im User-Bereich: In der Leiste und im Menü „Weitere Aktionen“ fehlt die Gruppe als Hinweis
const LABELS: Partial<Record<NavItemId, string>> = {
    settings: "Einstellungen (Administration)",
    "holidays-admin": "Feiertage (Administration)",
};

function link(id: NavItemId, group: ActionBarGroup): ActionBarItem {
    const item = findNavigationItem(id);
    return {id, kind: "link", label: LABELS[id] ?? item.label, icon: item.icon, group, to: item.to};
}

const command = (kind: ActionBarCommand, label: string, icon: LucideIcon, group: ActionBarGroup): ActionBarItem => ({
    id: kind,
    kind,
    label,
    icon,
    group,
});

/** Alle Aktionen, je Gruppe in der Reihenfolge der Auswahl. Jedes Icon kommt nur einmal vor. */
export const ACTION_BAR_ITEMS: ActionBarItem[] = [
    link("dashboard", "reports"),
    link("reports", "reports"),
    link("reports-daily", "reports"),
    link("reports-weekly", "reports"),
    link("reports-monthly", "reports"),
    link("reports-yearly", "reports"),
    link("reports-overtime", "reports"),
    // Das Icon wechselt mit dem Zustand (Kommen oder Gehen), im Katalog steht Kommen
    command("stamp", "Stempeln", ACTION_ICONS.kommen, "time"),
    link("vacations", "time"),
    link("sick-leaves", "time"),
    link("holidays", "time"),
    link("projects", "time"),
    link("user-settings", "account"),
    command("industrial-time", "Industriezeit", ACTION_ICONS["industrial-time"], "account"),
    link("passkeys", "account"),
    link("api-tokens", "account"),
    command("password", "Passwort ändern", ACTION_ICONS.password, "account"),
    command("version", "Version", ACTION_ICONS.version, "account"),
    command("logout", "Abmelden", ACTION_ICONS.logout, "account"),
    link("admin", "admin"),
    link("settings", "admin"),
    link("users", "admin"),
    link("holidays-admin", "admin"),
    link("api-tokens-admin", "admin"),
    link("backups", "admin"),
];

/** Was die Leiste zeigt, solange der User nichts gewählt hat */
export const DEFAULT_ACTION_BAR_IDS = ["reports-daily", "reports-weekly", "user-settings", "logout"];

const byId = new Map(ACTION_BAR_ITEMS.map((item) => [item.id, item]));

/** Darf der User die Aktion sehen? Die Gruppe Administration nur mit der Rolle Administrator. */
const isAllowed = (item: ActionBarItem, isAdmin: boolean) => isAdmin || item.group !== "admin";

/**
 * Die Aktionen, die die Leiste zeigt, in der gespeicherten Reihenfolge. Unbekannte IDs (z. B. nach einem Update),
 * doppelte und ohne Rolle die der Administration fallen weg. Bleibt nichts übrig, gilt die Standard-Auswahl.
 */
export function actionBarItemsOf(storedIds: string[] | null, isAdmin: boolean): ActionBarItem[] {
    const items = [...new Set(storedIds ?? [])]
        .map((id) => byId.get(id))
        .filter((item): item is ActionBarItem => item !== undefined && isAllowed(item, isAdmin));
    // Die Standard-Auswahl enthält keine Aktion der Administration, sie ist nie leer
    return items.length > 0 || storedIds === DEFAULT_ACTION_BAR_IDS
        ? items
        : actionBarItemsOf(DEFAULT_ACTION_BAR_IDS, isAdmin);
}

/**
 * Die IDs zum Speichern: die sichtbare Auswahl, dahinter die gespeicherten Aktionen, die der User gerade nicht sehen
 * darf. Bekommt er die Rolle Administrator zurück, sind sie wieder da.
 */
export function actionBarIdsToStore(visibleIds: string[], storedIds: string[] | null, isAdmin: boolean): string[] {
    const hidden = (storedIds ?? []).filter((id) => {
        const item = byId.get(id);
        return item !== undefined && !isAllowed(item, isAdmin) && !visibleIds.includes(id);
    });
    return [...visibleIds, ...hidden];
}

/** Die Aktionen, die der User noch hinzufügen kann, nach Gruppen. Gruppen ohne Aktion fallen weg. */
export function availableActionBarItems(selectedIds: string[], isAdmin: boolean) {
    return ACTION_BAR_GROUPS.map((group) => ({
        ...group,
        items: ACTION_BAR_ITEMS.filter(
            (item) => item.group === group.id && isAllowed(item, isAdmin) && !selectedIds.includes(item.id),
        ),
    })).filter((group) => group.items.length > 0);
}
