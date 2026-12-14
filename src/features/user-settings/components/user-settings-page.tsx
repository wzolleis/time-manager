import {UserSettingsTable} from "@features/user-settings/components/user-settings-table";
import {ActionBarSettings} from "@features/user-settings/components/action-bar-settings";
import {Page} from "@/components/page/page";

export const UserSettingsPage = () => (
    <Page>
        <UserSettingsTable />
        <ActionBarSettings />
    </Page>
);
