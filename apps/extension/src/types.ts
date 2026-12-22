import type { HoverEffect } from "./lib/hover-effect";
import type { ItemOrder } from "./lib/item-order";

export interface Folder {
	id: string;
	name: string;
	order: number;
	parentId?: string | null;
}

export interface Card {
	id: string;
	folderId: string;
	title: string;
	/** Optional override; omitted cards follow the global title source. */
	titleSource?: TitleSource;
	url: string;
	favicon: string | null;
	thumbId: string | null;
	order: number;
	/** "local" for user-created cards, "browser" for imported cards. */
	origin?: "local" | "browser";
	/** Timestamp (ms) when thumbnail was captured by background script. */
	capturedAt?: number | null;
}

/** Saved bookmark title or a short site name derived from its URL. */
export type TitleSource = "saved" | "site";

export interface ThumbnailCaptureSettings {
	enabled: boolean;
	delayMs: number;
}

export type WallpaperFrequency =
	| "per-tab"
	| "hourly"
	| "daily"
	| "daylight"
	| "locked";

export interface CustomWallpaper {
	id: string;
	name: string;
}

export interface BackgroundSettings {
	type: "solid" | "gradient" | "image" | "pexels" | "none";
	color: string;
	gradientId: string | null;
	imageId: string | null;
	/** The one user-owned wallpaper slot, or null when it is empty. */
	customWallpaper: CustomWallpaper | null;
	blur: number;
	brightness: number;
	opacity: number;
	pexelsQuery: string;
	pexelsFrequency: WallpaperFrequency;
	/** Previous frequency saved before locking — restored on unlock. */
	pexelsPreviousFrequency: WallpaperFrequency | null;
	pexelsLastFetched: number | null;
	pexelsLastPeriod: "morning" | "afternoon" | "night" | null;
	pexelsImageId: string | null;
	pexelsPosition?: "center" | "top" | "bottom" | "left" | "right";
	pexelsPhoto?: {
		id: number;
		url: string;
		photographer: string;
		photographerUrl: string;
		width: number;
		height: number;
	} | null;
}

export interface ClockSettings {
	enabled: boolean;
	/** Show the time portion of the clock widget. */
	dateEnabled: boolean;
	format24: boolean;
	showSeconds: boolean;
	size: number;
	/** Date scale as a percentage of the 20px base date size. */
	dateSize: number;
	timezone: string;
}

export interface GreetingSettings {
	enabled: boolean;
	name: string;
	/** Greeting scale as a percentage of the 34px base greeting size. */
	size: number;
}

export interface SearchSettings {
	/** Show the search field on Home; quick access is independent. */
	enabled: boolean;
	/** Allow Search from the toolbar and Ctrl/Cmd+K. */
	quickAccessEnabled: boolean;
	engine: string;
	/**
	 * Placeholder text. When empty, the UI shows a dynamic default that names
	 * the active engine (e.g. `Search with "Google"`).
	 */
	placeholder: string;
	/** Leading glyph: the engine's own logo, or a classic magnifying glass. */
	iconMode: "engine" | "search";
}

/** Top-level look: rich CSS glass material vs flat surfaces. */
export type AppearanceMode = "liquid" | "classic";

/** Product material concept: Glass chrome vs Flat chrome. Mirrors AppearanceMode. */
export type MaterialMode = "glass" | "flat";

/**
 * Liquid Glass intensity: one continuous slider from Ultra Clear (0) to
 * Fully Tinted (100). Drives the whole semantic Glass system (veil density,
 * refraction strength, saturation, blur) — never a raw opacity override.
 * Calibrated default is 60: legible on arbitrary wallpapers, not a demo value.
 */
export type GlassIntensity = number;

/** System appearance mode: follow system or explicit light/dark. */
export type ColorScheme = "auto" | "light" | "dark";

/** Curated semantic accent palette used for interactive emphasis. */
export type AccentColor = "blue" | "yellow" | "green" | "purple" | "pink";

/** Speed Dial display mode: full cards vs app-launcher icons. */
export type DialLayout = "card" | "icon";

/**
 * What activating a folder tile does: enter the folder as its own page
 * (navigate, the shipped behavior) or expand it in place over the current
 * page (expand, the macOS Launchpad presentation).
 */
export type FolderOpenBehavior = "navigate" | "expand";

/**
 * What a new tab opens with: the dashboard ("dashboard", the shipped
 * behavior) or the macOS-style Launchpad over it ("launchpad"). Closing the
 * Launchpad (Esc / backdrop) always lands back on the dashboard.
 */
export type LauncherMode = "dashboard" | "launchpad";

/** How much space the Launchpad takes: the whole tab, or a floating panel. */
export type LaunchpadPresentation = "fullscreen" | "window";

/**
 * How the Launchpad grid moves: one paged screen at a time (horizontal
 * carousel; page indicators exist only for this style) or continuous
 * vertical scroll. See GLOSSARY "Launchpad modes".
 */
export type LaunchpadBrowsingStyle = "paged" | "scroll";

/**
 * Launchpad item order: the stored manual order, alphabetical by display
 * name, or folders first (each kind keeping its manual hierarchy order).
 */
export type LaunchpadSort = "manual" | "name" | "folders";

/** Rows × columns of one paged Launchpad page. Belongs to *paged* only. */
export interface LaunchpadIconGrid {
	rows: number;
	cols: number;
}

/**
 * How http(s) links answer on mobile: let Android hand verified App Links
 * to the installed app ("app", the shipped behavior) or keep them in this
 * browser ("browser"). Desktop has no app interception either way — see
 * lib/link-open-mode for the per-browser resolution and its limits.
 */
export type LinkOpenMode = "app" | "browser";

/**
 * Shared corner roundness for the semantic shape roles (panel, section,
 * surface, control, pill and the search field). Toolbar capsules and card
 * thumbnails keep their own intentional geometry and do not follow this.
 */
export type CornerScale = "discreet" | "soft" | "rounded";

/** Card shape in card layout. Vertical is taller than wide (Vivaldi-style). */
export type CardAspect = "square" | "horizontal" | "vertical";

/** A small, ordered destination shown above the bookmark library. */
export interface QuickLink {
	id: string;
	label: string;
	url: string;
}

/** Quick Links stay grouped so future editing/reordering needs no schema split. */
export interface QuickLinksSettings {
	enabled: boolean;
	items: QuickLink[];
}

export interface WeatherSettings {
	enabled: boolean;
	/** `widget` is accepted only as a legacy stored value and normalizes to expanded. */
	display: "toolbar" | "widget" | "compact" | "expanded";
	appearance: WeatherAppearance;
	place: string;
	latitude: number | null;
	longitude: number | null;
	dynamicAtmosphere: boolean;
}

export type WidgetAppearance = "glass" | "flat" | "oled";
export type WeatherAppearance = WidgetAppearance | "atmospheric";
export type MusicAppearance = WidgetAppearance | "album-blur";
export type WidgetSizePreference = "compact" | "expanded";
export type DashboardWidgetId = "weather" | "music" | "market" | "github";
export type GitHubHeatmapPalette =
	| "github"
	| "blue"
	| "purple"
	| "orange"
	| "monochrome";

export interface MusicWidgetSettings {
	enabled: boolean;
	appearance: MusicAppearance;
	size: WidgetSizePreference;
}

export interface MarketWidgetSettings {
	enabled: boolean;
	appearance: WidgetAppearance;
	size: WidgetSizePreference;
	tickers: string[];
}

export interface GitHubWidgetSettings {
	enabled: boolean;
	appearance: WidgetAppearance;
	size: WidgetSizePreference;
	palette: GitHubHeatmapPalette;
	username: string;
	token: string;
}

export type WidgetPlacement = "shelf" | "clock";
/** Where each dashboard widget lives; missing entries mean the shelf. */
export type WidgetPlacementMap = Record<DashboardWidgetId, WidgetPlacement>;

export interface WidgetsSettings {
	order: DashboardWidgetId[];
	placement: WidgetPlacementMap;
	music: MusicWidgetSettings;
	market: MarketWidgetSettings;
	github: GitHubWidgetSettings;
}

export interface WeatherDay {
	date: string;
	weatherCode: number;
	highC: number | null;
	lowC: number | null;
}

export interface WeatherHour {
	time: string;
	temperatureC: number | null;
	weatherCode: number;
	isDay: boolean;
}

export interface WeatherReading {
	temperatureC: number;
	weatherCode: number;
	isDay: boolean;
	currentTime?: string | null;
	timezone?: string | null;
	sunrise?: string | null;
	sunset?: string | null;
	highC?: number | null;
	lowC?: number | null;
	windSpeedKmh?: number | null;
	hourly?: WeatherHour[];
	daily?: WeatherDay[];
}

export interface CachedWeather {
	locationKey: string;
	fetchedAt: number;
	reading: WeatherReading;
}

export interface Settings {
	tileSize: "small" | "medium" | "large";
	maxColumns: number;
	/** Fit mode: tiles fill the grid's full width; the first row stays centered. */
	gridFit: boolean;
	/**
	 * Two-section home: clock/greeting, search, quick links and shelf widgets
	 * live in a full-height hero section; the folder navbar and the bookmark
	 * grid live in the section below it. Off keeps the single stacked home.
	 */
	twoSectionLayout: boolean;
	/**
	 * How tiles answer hover (cards, icons and Quick Links together). The
	 * selection frame, a tile zoom and a pointer-following light, in any
	 * combination — see lib/hover-effect.
	 */
	hoverEffect: HoverEffect;
	showTitle: boolean;
	/**
	 * @deprecated The hover delete button was removed; deletion lives in the
	 * context menu. Kept so stored settings still normalize.
	 */
	showDeleteButton: boolean;
	openInNewTab: boolean;
	/** Mobile link opening: installed app when available, or always browser. */
	linkOpenMode: LinkOpenMode;
	/** Folder-tile activation: enter the folder page or expand it in place. */
	folderOpenBehavior: FolderOpenBehavior;
	/** New-tab surface: dashboard (default) or the Launchpad over it. */
	launcherMode: LauncherMode;
	/** Launchpad presentation: full screen or floating window. */
	launchpadPresentation: LaunchpadPresentation;
	/** Launchpad browsing: paged carousel or vertical scroll. */
	launchpadBrowsingStyle: LaunchpadBrowsingStyle;
	/** Launchpad item order projection over the manual order. */
	launchpadSort: LaunchpadSort;
	/** One paged Launchpad page's icon grid (paged style only). */
	launchpadIconGrid: LaunchpadIconGrid;
	/** Speed Dial display mode. */
	dialLayout: DialLayout;
	/** Card aspect ratio (card layout only). */
	cardAspect: CardAspect;
	/** Show the site title under the icon in icon layout. */
	iconShowLabel: boolean;
	/**
	 * Wrap each Icon-mode tile (icon + label) in one translucent glass panel.
	 * Exclusive to the icon layout, off by default: the bare Home-Screen
	 * silhouette is the shipped identity and the glass layer doubles the
	 * page's backdrop-filter surface count (opt-in material).
	 */
	iconTileSurface: boolean;
	/** Default display title source in both Card and Icon layouts. */
	defaultTitleSource: TitleSource;
	thumbnailCapture: ThumbnailCaptureSettings;
	background: BackgroundSettings;
	clock: ClockSettings;
	greeting: GreetingSettings;
	search: SearchSettings;
	quickLinks: QuickLinksSettings;
	weather: WeatherSettings;
	widgets: WidgetsSettings;
	appearanceMode: AppearanceMode;
	colorScheme: ColorScheme;
	accentColor: AccentColor;
	/** Liquid Glass intensity 0 (Ultra Clear) … 100 (Fully Tinted). */
	glassIntensity: GlassIntensity;
	/** Shared corner roundness for the semantic shape roles. */
	cornerScale: CornerScale;
}

export interface Setup {
	folders: Folder[];
	cards: Card[];
	activeFolderId: string;
	settings: Settings;
	/**
	 * Unified per-container display order (`containerId -> ["card:id",
	 * "folder:id"]`). The source of truth for mixed folder/bookmark ordering;
	 * legacy `order` fields are reindexed from it. Absent in legacy payloads
	 * and backfilled on load (folders-first) by `normalizeState`.
	 */
	itemOrder?: ItemOrder;
}

// ── SVGL API ─────────────────────────────────────────────────────────────────

export type SVGLThemeOptions = { dark: string; light: string };

export interface SVGLItem {
	id: number;
	title: string;
	category: string | string[];
	route: string | SVGLThemeOptions;
	url: string;
}
