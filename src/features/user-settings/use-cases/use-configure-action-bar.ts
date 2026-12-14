import {useState} from "react";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {createUserSettingValue} from "@/api/user-settings";
import {
    actionBarCapacity,
    moveActionBarId,
    removeActionBarId,
    splitActionBar,
    useStoredActionBarIds,
    useWindowWidth,
} from "@/lib/action-bar-selection";
import {notifyError} from "@/lib/notify";
import {useCurrentUser, useIsAdmin} from "@/lib/user-context";
import {useUserSettings} from "@/views/user-settings";
import {SHOW_ACTION_BAR_SETTING_ID} from "@shared/user-setting";
import {booleanSettingOf} from "@shared/user-setting-rules";
import {
    actionBarIdsToStore,
    actionBarItemsOf,
    availableActionBarItems,
} from "@/application/navigation/action-bar-items";

const sameIds = (a: string[] | null, b: string[] | null) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Der User richtet die Action-Bar ein: Aktionen hinzufügen, entfernen und verschieben. Jede Änderung gilt sofort.
 * Die Auswahl gilt nur auf diesem Gerät, ist die Action-Bar aus, schaltet die erste Änderung sie ein.
 * Rückgängig stellt den Zustand beim Öffnen der Seite wieder her (features/changes/action-bar-configurable.md).
 */
export function useConfigureActionBar() {
    const {currentUser} = useCurrentUser();
    const isAdmin = useIsAdmin();
    const qc = useQueryClient();
    const settings = useUserSettings(currentUser?.id);
    const [storedIds, setStoredIds] = useStoredActionBarIds();
    const [initialIds] = useState(storedIds); // Zustand beim Öffnen der Seite, für Rückgängig
    const [switchedOn, setSwitchedOn] = useState(false); // eine Änderung hat die Action-Bar eingeschaltet
    const width = useWindowWidth();

    const isOff = settings.data !== undefined && !booleanSettingOf(settings.data, SHOW_ACTION_BAR_SETTING_ID);

    const showBar = useMutation({
        mutationFn: (on: boolean) =>
            createUserSettingValue(currentUser.id, {settingId: SHOW_ACTION_BAR_SETTING_ID, value: String(on)}),
        onSuccess: () => qc.invalidateQueries({queryKey: ["user-settings"]}),
        // Die Auswahl bleibt gespeichert, sie betrifft nur dieses Gerät
        onError: (_error, on) => {
            if (on) setSwitchedOn(false);
            notifyError(`Action-Bar konnte nicht ${on ? "eingeschaltet" : "wieder ausgeschaltet"} werden`);
        },
    });

    const items = actionBarItemsOf(storedIds, isAdmin);
    const ids = items.map((item) => item.id);
    const {menu} = splitActionBar(items, width);

    function change(next: string[] | null) {
        setStoredIds(next === null ? null : actionBarIdsToStore(next, storedIds, isAdmin));
        if (isOff && !showBar.isPending) {
            setSwitchedOn(true);
            showBar.mutate(true);
        }
    }

    return {
        items,
        groups: availableActionBarItems(ids, isAdmin),
        isOff,
        canRemove: ids.length > 1,
        add: (id: string) => change([...ids, id]),
        remove: (id: string) => change(removeActionBarId(ids, id)),
        move: (index: number, delta: number) => change(moveActionBarId(ids, index, delta)),
        reset: () => change(null), // Standard-Auswahl
        undo: () => {
            setStoredIds(initialIds);
            if (switchedOn) showBar.mutate(false);
            setSwitchedOn(false);
        },
        canUndo: switchedOn || !sameIds(storedIds, initialIds),
        // Hinweis, ab welcher Aktion das Menü „Weitere Aktionen“ beginnt
        capacity: actionBarCapacity(width),
        firstInMenu: menu[0],
    };
}
