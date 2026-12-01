import type { IconName } from "@ktab/ui/icons/icon";
import type { SettingsCategoryPaneId } from "./settings-types";

interface SettingsCategoryChrome {
	icon: IconName;
	/** Solid tile behind the white glyph, one hue per category. */
	tile: string;
}

/**
 * Sidebar chrome only: the category label itself always comes from
 * `SETTINGS_PANE_LABELS`, so the nav and the panel title cannot drift.
 */
export const SETTINGS_CATEGORY_CHROME: Record<
	SettingsCategoryPaneId,
	SettingsCategoryChrome
> = {
	general: { icon: "settings", tile: "bg-neutral-500" },
	appearance: { icon: "palette", tile: "bg-blue-500" },
	wallpaper: { icon: "image", tile: "bg-cyan-600" },
	widgets: { icon: "stack", tile: "bg-pink-500" },
	search: { icon: "search", tile: "bg-violet-500" },
	bookmarks: { icon: "bookmark", tile: "bg-orange-500" },
	advanced: { icon: "wrench", tile: "bg-slate-600" },
};
