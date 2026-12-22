import {
	SETTINGS_PANE_GROUPS,
	SETTINGS_PANE_LABELS,
	type SettingsPaneGroup,
	type SettingsPaneId,
} from "./settings-types";

export interface SettingsSearchEntry {
	pane: SettingsPaneId;
	label: string;
	/** Extra words a person may type instead of the visible label. */
	keywords?: string;
	/** Hidden with its control on the compact (mobile) shell. */
	desktopOnly?: boolean;
}

export interface SettingsSearchHit extends SettingsSearchEntry {
	/** Where the match landed, so ranking can stay deterministic. */
	match: "label" | "keywords";
}

/**
 * Search catalogue for the Settings panel.
 *
 * The catalogue is intentionally declarative: rows live inside several different
 * panes, so browsing the rendered DOM could only ever find the active pane.
 * Labels mirror the visible row text; keywords carry the vocabulary people
 * use instead ("dark", "glass", "hotkey"). Pane labels are never repeated
 * here — category filtering reads `SETTINGS_PANE_LABELS`.
 */
export const SETTINGS_SEARCH_ENTRIES: readonly SettingsSearchEntry[] = [
	// General
	{
		pane: "general",
		label: "Display style",
		keywords: "layout cards icons tiles",
	},
	{ pane: "general", label: "Tile size", keywords: "small medium large scale" },
	{
		pane: "general",
		label: "Card shape",
		keywords: "portrait landscape square aspect",
	},
	{ pane: "general", label: "Show labels", keywords: "icon text name" },
	{
		pane: "general",
		label: "Icon surfaces",
		keywords: "glass tile background",
	},
	{
		pane: "general",
		label: "Show site titles",
		keywords: "title name caption",
	},
	{
		pane: "general",
		label: "Default title source",
		keywords: "saved site url name",
	},
	{
		pane: "general",
		label: "Columns",
		keywords: "grid density width",
		desktopOnly: true,
	},
	{
		pane: "general",
		label: "Open in new tab",
		keywords: "click same tab navigation",
	},
	{
		pane: "general",
		label: "Quick links",
		keywords: "shortcuts favourites favorites",
	},
	{ pane: "widgets", label: "Clock", keywords: "time widget seconds" },
	{ pane: "widgets", label: "Time zone", keywords: "clock region automatic" },
	{ pane: "widgets", label: "24-hour time", keywords: "clock format military" },
	{ pane: "widgets", label: "Show seconds", keywords: "clock digits" },
	{ pane: "widgets", label: "Clock size", keywords: "clock scale" },
	{ pane: "widgets", label: "Date", keywords: "calendar widget day" },
	{ pane: "widgets", label: "Date size", keywords: "calendar scale" },
	{ pane: "widgets", label: "Greeting", keywords: "hello name widget" },
	{ pane: "widgets", label: "Your name", keywords: "greeting personal" },
	{ pane: "widgets", label: "Greeting size", keywords: "greeting scale" },
	{
		pane: "widgets",
		label: "Weather",
		keywords: "forecast temperature widget city",
	},
	{
		pane: "widgets",
		label: "Weather location",
		keywords: "city forecast temperature",
	},
	{ pane: "widgets", label: "Music", keywords: "widget media player album" },
	{
		pane: "widgets",
		label: "Market",
		keywords: "widget stocks crypto exchange ticker",
	},
	{
		pane: "widgets",
		label: "GitHub",
		keywords: "widget contributions graph username",
	},
	{
		pane: "widgets",
		label: "GitHub personal access token",
		keywords: "widget github key token",
	},
	{
		pane: "general",
		label: "Tab switcher shortcut",
		keywords: "keyboard hotkey keys command",
		desktopOnly: true,
	},
	{
		pane: "general",
		label: "After picking",
		keywords: "tab switcher stay open sticky close dismiss overlay",
		desktopOnly: true,
	},

	// Appearance
	{
		pane: "appearance",
		label: "Theme",
		keywords: "light dark auto appearance mode",
	},
	{
		pane: "appearance",
		label: "Accent color",
		keywords: "colour tint blue yellow green purple pink",
	},
	{
		pane: "appearance",
		label: "Material",
		keywords: "glass flat liquid opaque",
	},
	{
		pane: "appearance",
		label: "Corner rounding",
		keywords: "corner squircle shapes discreet soft rounded",
	},
	{
		pane: "appearance",
		label: "Wallpaper",
		keywords: "background image photo",
	},
	{
		pane: "appearance",
		label: "Glass intensity",
		keywords: "blur tint transparency liquid",
	},
	{ pane: "appearance", label: "Opacity", keywords: "background transparency" },
	{ pane: "appearance", label: "Blur", keywords: "background blur" },
	{
		pane: "appearance",
		label: "Brightness",
		keywords: "background light dark",
	},

	// Wallpaper
	{
		pane: "wallpaper",
		label: "Wallpaper library",
		keywords: "background image photo gallery",
	},
	{
		pane: "wallpaper",
		label: "Random",
		keywords: "photos online photography stock",
	},
	{
		pane: "wallpaper",
		label: "Change photo",
		keywords: "frequency refresh every new tab hourly daily daylight",
	},
	{
		pane: "wallpaper",
		label: "Custom wallpaper",
		keywords: "upload image own file",
	},
	{
		pane: "wallpaper",
		label: "Solid colour",
		keywords: "color background picker",
	},

	// Search
	{ pane: "search", label: "Search bar", keywords: "field home show hide" },
	{
		pane: "search",
		label: "Toolbar & shortcut",
		keywords: "ctrl k command k quick access",
	},
	{
		pane: "search",
		label: "Search engine",
		keywords: "google bing duckduckgo provider",
	},
	{ pane: "search", label: "Icon", keywords: "magnifier engine logo glyph" },
	{ pane: "search", label: "Placeholder", keywords: "hint text prompt" },
	{ pane: "search", label: "Search width", keywords: "size field bar" },

	// Bookmarks
	{ pane: "bookmarks", label: "Folder", keywords: "group directory current" },
	{ pane: "bookmarks", label: "Bookmarks", keywords: "links saved sites" },
	{
		pane: "bookmarks",
		label: "Capture missing thumbnails",
		keywords: "preview screenshot photo",
	},
	{
		pane: "bookmarks",
		label: "Capture delay",
		keywords: "preview screenshot timing",
	},
	{
		pane: "bookmarks",
		label: "Missing previews",
		keywords: "refresh thumbnail screenshot",
	},
	{
		pane: "bookmarks",
		label: "Import from browser",
		keywords: "chrome bookmarks html",
	},
	{
		pane: "bookmarks",
		label: "Import from file",
		keywords: "backup html json restore",
	},
	{ pane: "bookmarks", label: "Export", keywords: "backup html json save" },

	// Advanced
	{
		pane: "advanced",
		label: "Online icon sources",
		keywords: "macosicons itunes app store icons",
	},
	{
		pane: "advanced",
		label: "macOSicons API key",
		keywords: "icons key token",
	},
	{
		pane: "advanced",
		label: "Reset everything",
		keywords: "delete erase wipe factory",
	},
];

function fold(value: string): string {
	return value
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.trim();
}

export function normalizeSettingsQuery(query: string): string {
	return fold(query).replace(/\s+/g, " ");
}

function matches(text: string, tokens: readonly string[]): boolean {
	const folded = fold(text);
	return tokens.every((token) => folded.includes(token));
}

function entryMatches(
	entry: SettingsSearchEntry,
	tokens: readonly string[],
): SettingsSearchHit["match"] | null {
	if (matches(entry.label, tokens)) return "label";
	if (entry.keywords && matches(entry.keywords, tokens)) return "keywords";
	return null;
}

/**
 * Rank label matches above keyword matches, then keep the catalogue order so
 * typing the same query twice always yields the same list.
 */
export function searchSettingsEntries(
	query: string,
	entries: readonly SettingsSearchEntry[] = SETTINGS_SEARCH_ENTRIES,
): SettingsSearchHit[] {
	const normalized = normalizeSettingsQuery(query);
	if (!normalized) return [];
	const tokens = normalized.split(" ").filter(Boolean);
	const labelHits: SettingsSearchHit[] = [];
	const keywordHits: SettingsSearchHit[] = [];

	for (const entry of entries) {
		const match = entryMatches(entry, tokens);
		if (match === "label") labelHits.push({ ...entry, match });
		else if (match === "keywords") keywordHits.push({ ...entry, match });
	}

	return [...labelHits, ...keywordHits];
}

/**
 * Filter the sidebar to categories whose own label or any indexed row matches.
 * Clearing the query returns the original groups untouched, so restoring the
 * full list never depends on a second copy of the navigation data.
 */
export function filterSettingsPaneGroups(
	query: string,
	groups: readonly SettingsPaneGroup[] = SETTINGS_PANE_GROUPS,
	entries: readonly SettingsSearchEntry[] = SETTINGS_SEARCH_ENTRIES,
): SettingsPaneGroup[] {
	const normalized = normalizeSettingsQuery(query);
	if (!normalized) return [...groups];
	const tokens = normalized.split(" ").filter(Boolean);
	const hitPanes = new Set<SettingsPaneId>(
		entries
			.filter((entry) => entryMatches(entry, tokens) !== null)
			.map((entry) => entry.pane),
	);

	return groups
		.map((group) => ({
			...group,
			panes: group.panes.filter(
				(pane: SettingsPaneId) =>
					hitPanes.has(pane) || matches(SETTINGS_PANE_LABELS[pane], tokens),
			),
		}))
		.filter((group) => group.panes.length > 0);
}
