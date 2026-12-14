import type {ConfirmAction, DashboardAction} from "@/components/dashboard-action/types";
import {ACTION_ICONS} from "@/application/navigation/action-icons";
import {findNavigationItem} from "@/application/navigation/nav-utils";

export const LOGOUT_ACTION_ID = "logout";

// Abmelden mit Nachfrage, auch in der Action-Bar
export const LOGOUT_ACTION: ConfirmAction = {
    id: LOGOUT_ACTION_ID,
    kind: "confirm",
    title: "Abmelden",
    description: "Beendet deine Sitzung auf diesem Gerät",
    label: "Abmelden",
    icon: ACTION_ICONS.logout,
    confirmTitle: "Abmelden?",
    confirmText: "Du wirst auf diesem Gerät abgemeldet.",
    confirmLabel: "Abmelden",
};

// Die Karten des User Dashboards, fest vorgegeben. Die Reihenfolge ist die Reihenfolge der Anzeige.
// Die Action-Bar hat ihren eigenen Katalog (application/navigation/action-bar-items.ts).
export const userDashboardActions: DashboardAction[] = [
    {
        id: "reports-daily",
        kind: "link",
        title: "Heute",
        description: "Stempeln und deine Buchungen von heute",
        label: "Zum Tagesbericht",
        icon: findNavigationItem("reports-daily").icon,
        to: "/user/reports/daily",
    },
    {
        id: "reports-weekly",
        kind: "link",
        title: "Woche",
        description: "Deine Arbeitszeit in dieser Woche",
        label: "Zum Wochenbericht",
        icon: findNavigationItem("reports-weekly").icon,
        to: "/user/reports/weekly",
    },
    {
        id: "user-settings",
        kind: "link",
        title: "Einstellungen",
        description: "Soll pro Tag und Urlaubstage pro Jahr",
        label: "Zu den Einstellungen",
        icon: findNavigationItem("user-settings").icon,
        to: "/user/settings",
    },
    LOGOUT_ACTION,
];
