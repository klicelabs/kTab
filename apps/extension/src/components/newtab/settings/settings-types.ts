export type SettingsPaneId =
	| "general"
	| "appearance"
	| "wallpaper"
	| "widgets"
	| "search"
	| "bookmarks"
	| "advanced";

export const SETTINGS_PANE_LABELS: Record<SettingsPaneId, string> = {
	general: "General",
	appearance: "Appearance",
	wallpaper: "Wallpaper",
	widgets: "Widgets",
	search: "Search",
	bookmarks: "Bookmarks",
	advanced: "Advanced",
};

/**
 * The sidebar is one list split into quiet groups by spacing, mirroring the
 * macOS System Settings sidebar. Every pane owns a permanent category; the
 * Random photo controls live inside the Wallpaper pane.
 */
export interface SettingsPaneGroup {
	id: "home" | "content" | "system";
	panes: readonly SettingsPaneId[];
}

export const SETTINGS_PANE_GROUPS: readonly SettingsPaneGroup[] = [
	{ id: "home", panes: ["general", "appearance", "wallpaper", "widgets"] },
	{ id: "content", panes: ["search", "bookmarks"] },
	{ id: "system", panes: ["advanced"] },
];

export const SETTINGS_DEFAULT_PANE: SettingsPaneId = "general";

/**
 * One settings history for the whole panel. The split Back/Forward pill and
 * any in-pane navigation read and write this same state — there is no second
 * trail of visited panes.
 */
export interface SettingsNavigationState {
	entries: SettingsPaneId[];
	index: number;
}

export function createSettingsNavigation(
	initialPane: SettingsPaneId = SETTINGS_DEFAULT_PANE,
): SettingsNavigationState {
	return { entries: [initialPane], index: 0 };
}

export function pushSettingsNavigation(
	state: SettingsNavigationState,
	nextPane: SettingsPaneId,
): SettingsNavigationState {
	if (state.entries[state.index] === nextPane) return state;

	return {
		entries: [...state.entries.slice(0, state.index + 1), nextPane],
		index: state.index + 1,
	};
}

export function canStepSettingsNavigation(
	state: SettingsNavigationState,
	direction: "back" | "forward",
): boolean {
	const nextIndex = state.index + (direction === "back" ? -1 : 1);
	return nextIndex >= 0 && nextIndex < state.entries.length;
}

export function stepSettingsNavigation(
	state: SettingsNavigationState,
	direction: "back" | "forward",
): SettingsNavigationState {
	if (!canStepSettingsNavigation(state, direction)) return state;
	const index = state.index + (direction === "back" ? -1 : 1);
	return { entries: state.entries, index };
}

export interface SettingsPaneProps {
	className?: string;
}

export interface SettingsSidebarProps {
	open: boolean;
	onClose: () => void;
	onOpenComplete?: () => void;
	onCloseComplete?: () => void;
	initialPane?: SettingsPaneId;
	initialAction?: {
		type: "add-link" | "edit-link" | "add-folder" | "edit-folder";
		cardId?: string;
		folderId?: string;
	};
}
