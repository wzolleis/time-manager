import {useMemo, useState, type ReactNode} from "react";
import {Ellipsis} from "lucide-react";
import {IconButton} from "@/components/buttons/icon-button";
import {ConfirmActionDialog} from "@/components/dashboard-action/confirm-action-dialog";
import {useLogout} from "@/components/login/use-logout";
import {DropdownMenu, DropdownMenuContent, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {splitActionBar, useStoredActionBarIds, useWindowWidth} from "@/lib/action-bar-selection";
import {useCurrentUser, useIsAdmin} from "@/lib/user-context";
import {cn} from "@/lib/utils";
import {useUserSettings} from "@/views/user-settings";
import {SHOW_ACTION_BAR_SETTING_ID} from "@shared/user-setting";
import {booleanSettingOf} from "@shared/user-setting-rules";
import {actionBarItemsOf} from "@/application/navigation/action-bar-items";
import {ActionBarEntry, type ActionBarDialog} from "@/application/layout/action-bar-entry";
import {LOGOUT_ACTION} from "@features/dashboard/actions/user-dashboard-actions";
import {PasswordChangeDialog} from "@features/auth/components/password-change-dialog";
import {VersionDialog} from "@features/version/components/version-dialog";
import {StampConfirmDialog} from "@features/reports/components/stamp-confirm-dialog";

/** Platz, den der Inhalt unten freihält: Höhe der Leiste (h-14) und Abstand des Geräts */
const ACTION_BAR_SPACE = "pb-[calc(3.5rem+env(safe-area-inset-bottom))]";

/**
 * Ob die Action-Bar zu sehen ist (Einstellung Action Bar). Erst wenn die Einstellungen geladen sind,
 * damit sie bei einem User, der sie ausgeschaltet hat, nicht kurz aufblitzt.
 */
function useShowActionBar(): boolean {
    const {currentUser} = useCurrentUser();
    const settings = useUserSettings(currentUser?.id);
    return settings.data !== undefined && booleanSettingOf(settings.data, SHOW_ACTION_BAR_SETTING_ID);
}

/**
 * Umgibt die Seite: Ist die Action-Bar eingeschaltet, zeigt er sie nach den children und hält unten Platz frei,
 * damit sie kein Seitenende verdeckt.
 */
export function ActionBarContainer({className, children}: {className?: string; children: ReactNode}) {
    const showActionBar = useShowActionBar();
    return (
        <div className={cn(className, showActionBar && ACTION_BAR_SPACE)}>
            {children}
            {showActionBar && <ActionBar />}
        </div>
    );
}

/** Leiste am unteren Rand mit den Aktionen, die der User gewählt hat, nur als Icons */
function ActionBar() {
    const isAdmin = useIsAdmin();
    const [storedIds] = useStoredActionBarIds();
    const items = useMemo(() => actionBarItemsOf(storedIds, isAdmin), [storedIds, isAdmin]);
    const {bar, menu} = splitActionBar(items, useWindowWidth());
    const [dialog, setDialog] = useState<ActionBarDialog | null>(null);
    const logout = useLogout();

    const openChange = (name: ActionBarDialog) => (open: boolean) => setDialog(open ? name : null);

    return (
        <nav
            aria-label="Aktionen"
            className="fixed inset-x-0 bottom-0 z-40 border-t bg-muted pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_rgb(0_0_0/0.06)]"
        >
            {/* Der Link zur aktuellen Seite (aria-current="page", setzt der Router) und ein eingeschalteter Schalter
                (aria-pressed) sind farbig hinterlegt */}
            <div className="flex h-14 items-center justify-around px-2 [&_[aria-current=page]]:bg-primary [&_[aria-current=page]]:text-primary-foreground [&_[aria-current=page]]:hover:bg-primary [&_[aria-pressed=true]]:bg-primary [&_[aria-pressed=true]]:text-primary-foreground [&_[aria-pressed=true]]:hover:bg-primary">
                {bar.map((item) => (
                    <PressFeedback key={item.id}>
                        <ActionBarEntry item={item} variant="button" onOpen={setDialog} />
                    </PressFeedback>
                ))}
                {menu.length > 0 && (
                    <PressFeedback>
                        {/* Nicht modal: Ein Eintrag öffnet danach einen Dialog, der sonst gesperrt bliebe */}
                        <DropdownMenu modal={false}>
                            <DropdownMenuTrigger asChild>
                                <IconButton icon={Ellipsis} label="Weitere Aktionen" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent side="top" align="end">
                                {menu.map((item) => (
                                    <ActionBarEntry key={item.id} item={item} variant="menu" onOpen={setDialog} />
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </PressFeedback>
                )}
            </div>

            <ConfirmActionDialog
                action={LOGOUT_ACTION}
                open={dialog === "logout"}
                onOpenChange={openChange("logout")}
                onConfirm={() => void logout()}
            />
            <PasswordChangeDialog open={dialog === "password"} onOpenChange={openChange("password")} />
            <VersionDialog open={dialog === "version"} onOpenChange={openChange("version")} />
            {/* Erst beim Öffnen, damit die Buchungen nur geladen werden, wenn gestempelt wird */}
            {dialog === "stamp" && <StampConfirmDialog open onOpenChange={openChange("stamp")} />}
        </nav>
    );
}

/**
 * Zeigt, dass ein Button gedrückt wird: Fährt die Maus darüber, wird er etwas größer (nur auf Geräten mit Maus,
 * Tailwind setzt hover: dort ein). Solange der Finger oder die Maus drückt, wird er noch größer.
 * Nach dem Klick läuft ein kurzer Ring um ihn herum. Bei „Bewegung reduzieren“ entfällt beides.
 */
function PressFeedback({children}: {children: ReactNode}) {
    // Jeder Klick erzeugt einen neuen key, damit der Ring auch bei schnellen Klicks neu startet
    const [clicks, setClicks] = useState(0);

    return (
        <div
            className="relative *:transition-transform *:duration-150 *:ease-out *:motion-safe:hover:scale-110 *:motion-safe:active:scale-125"
            onClick={() => setClicks((count) => count + 1)}
        >
            {children}
            {clicks > 0 && (
                <span
                    key={clicks}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-full bg-primary/25 opacity-0 motion-safe:animate-press-ripple"
                />
            )}
        </div>
    );
}
