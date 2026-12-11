import { createContext, useContext } from "react";

/**
 * Whether the Settings surface itself is rendering its compact (mobile)
 * shell — decided by the panel's own measured width in SettingsSidebar.
 * Panes use it to hide controls that only make sense with a keyboard,
 * mouse hover, or manual grid sizing (values stay saved; desktop and
 * tablet-with-keyboard shells keep seeing them).
 */
const SettingsShellContext = createContext(false);

export const SettingsShellProvider = SettingsShellContext.Provider;

export function useSettingsCompact(): boolean {
	return useContext(SettingsShellContext);
}
