import type {
	BackgroundSettings,
	ClockSettings,
	GreetingSettings,
	QuickLink,
	SearchSettings,
	Settings,
	Setup,
	ThumbnailCaptureSettings,
	WallpaperFrequency,
} from "../types";
import { FALLBACK_WEATHER_LOCATION } from "./weather-location";
export const MAX_BACKGROUND_IMAGE_BYTES = 10 * 1024 * 1024;

export interface GradientDef {
	id: string;
	label: string;
	css: string;
}

export const GRADIENTS: GradientDef[] = [
	{
		id: "aurora",
		label: "Aurora",
		css: "radial-gradient(120% 100% at 20% 0%, #3a3f8f 0%, #0a0a0c 55%), linear-gradient(160deg,#1b1f4d,#0a0a0c)",
	},
	{
		id: "sunset",
		label: "Sunset",
		css: "linear-gradient(150deg,#3a1c3d 0%,#7a3b2e 45%,#0a0a0c 100%)",
	},
	{
		id: "ocean",
		label: "Ocean",
		css: "linear-gradient(160deg,#0f2f3d 0%,#123a4a 40%,#0a0a0c 100%)",
	},
	{
		id: "graphite",
		label: "Graphite",
		css: "linear-gradient(160deg,#232326 0%,#141416 60%,#0a0a0c 100%)",
	},
	{
		id: "forest",
		label: "Forest",
		css: "linear-gradient(160deg,#122a1e 0%,#16351f 45%,#0a0a0c 100%)",
	},
	{
		id: "rose",
		label: "Rosé",
		css: "linear-gradient(150deg,#3d1c2e 0%,#4a2340 45%,#0a0a0c 100%)",
	},
	{
		id: "ember",
		label: "Ember",
		css: "linear-gradient(160deg,#3a1210 0%,#5a2312 45%,#0a0a0c 100%)",
	},
	{
		id: "mint",
		label: "Mint",
		css: "linear-gradient(160deg,#0f3a34 0%,#123f2f 45%,#0a0a0c 100%)",
	},
];

/**
 * Grid tile widths per size. Heights are DERIVED from CARD_ASPECT_RATIO —
 * these height values feed only fallbacks/icon layout. Small was bumped so it
 * no longer reads as a cramped thumbnail.
 */
export const TILE_SIZE_DIMENSIONS: Record<
	string,
	{ width: number; height: number }
> = {
	small: { width: 132, height: 146 },
	medium: { width: 160, height: 176 },
	large: { width: 196, height: 216 },
};

/**
 * Widest a card cell column-counts at on the compact tier (stage ≤760px).
 * Desktop tiles (132/160/196) resolve 2/2/1 columns on a 372px stage with
 * dead lateral space beside the centered column; capping the fitting
 * width yields small→3, medium→2 stretched, large→2 wide columns that
 * fill the stage (fit-stretch divides the width evenly). Desktop widths
 * never see these caps.
 */
export const COMPACT_CARD_TILE_WIDTH_CAP: Record<string, number> = {
	small: 112,
	medium: 168,
	large: 176,
};

/**
 * Card height as a multiple of the card width, per aspect choice.
 *
 * Vivaldi's Speed Dial cards are TALLER than wide — the thumbnail is
 * landscape and the footer sits beneath it. Square stays exactly 1:1; portrait
 * needs a clear step away from it (1.12 read as "almost the same card"), so it
 * sits at 1.25. Landscape sits under square: combined with its width factor it
 * lands a touch shorter than a square card of the same Tile size.
 */
export const CARD_ASPECT_RATIO: Record<string, number> = {
	horizontal: 0.7,
	square: 1,
	vertical: 1.25,
};

/**
 * Card width as a multiple of the Tile size width, per aspect choice.
 *
 * Landscape is the only shape wider than its tile — the ratio alone keeps the
 * familiar square footprint, and a landscape card that is exactly as wide as
 * a square one still reads small. Multiplied against --tile-w, so the setting
 * stays the single source of scale: 160 → 200 wide at Medium, 196 → 245 at
 * Large. Kept under 1/0.78 so the height stays a touch under a square's.
 */
export const CARD_WIDTH_FACTOR: Record<string, number> = {
	horizontal: 1.25,
	square: 1,
	vertical: 1,
};

/** Uniform footer height (favicon + site name + breathing room). */
export const CARD_FOOTER_HEIGHT_PX = 30;

export const GRID_GAP_PX = 22;
export const GRID_PADDING_X_PX = 24;
export const MIN_COLUMNS = 4;
export const MAX_COLUMNS = 10;

/** User-facing scale bounds shared by the widget controls and storage repair. */
export const WIDGET_SIZE_MIN = 60;
export const WIDGET_SIZE_MAX = 200;
/** Resting width of the Home search bar (clamped by the viewport). */
export const SEARCH_WIDTH_MIN = 420;
/**
 * Width the field grows into when it opens (beUI morphing search). Deliberately
 * wider than the bar it starts from, and still clamped by the frame and the
 * visual viewport, so narrow windows keep the full available width.
 */
export const SEARCH_WIDTH_EXPANDED = 520;

export const DEFAULT_THUMBNAIL_CAPTURE: ThumbnailCaptureSettings = {
	enabled: true,
	delayMs: 1200,
};

export const DEFAULT_BACKGROUND: BackgroundSettings = {
	// Factory default is Random photography; a fresh install paints the
	// neutral surface until the first photo resolves, offline included.
	type: "pexels",
	color: "#0A0A0C",
	gradientId: null,
	imageId: null,
	customWallpaper: null,
	blur: 0,
	brightness: 100,
	opacity: 100,
	pexelsQuery: "random",
	pexelsFrequency: "daily" as WallpaperFrequency,
	pexelsPreviousFrequency: null,
	pexelsLastFetched: null,
	pexelsLastPeriod: null,
	pexelsImageId: null,
	pexelsPosition: "center",
	pexelsPhoto: null,
};

/**
 * Clean theme-aware surface for the "none" background: no image, just a
 * quiet tinted gradient that glass widgets sit on. Shared by BackgroundLayer
 * and the frame-1 prehydrate shim so both paint the same recipe.
 */
export function cleanSurfaceCss(dark: boolean): string {
	return dark
		? "linear-gradient(180deg,#17191f,#0f1116)"
		: "linear-gradient(180deg,#f6f7fa,#e9edf3)";
}

export const DEFAULT_CLOCK: ClockSettings = {
	enabled: true,
	dateEnabled: true,
	format24: true,
	showSeconds: false,
	size: 200,
	dateSize: 100,
	timezone: "auto",
};

export const DEFAULT_GREETING: GreetingSettings = {
	enabled: true,
	name: "",
	size: 100,
};

export interface SearchEngineDef {
	id: string;
	label: string;
	/** Query template; "%s" is replaced with the URL-encoded search terms. */
	queryUrl: string;
	/** Origin used to derive the engine's favicon for the in-input logo. */
	homepage: string;
}

export const SEARCH_ENGINES: SearchEngineDef[] = [
	{
		id: "google",
		label: "Google",
		queryUrl: "https://www.google.com/search?q=%s",
		homepage: "https://www.google.com",
	},
	{
		id: "bing",
		label: "Bing",
		queryUrl: "https://www.bing.com/search?q=%s",
		homepage: "https://www.bing.com",
	},
	{
		id: "duckduckgo",
		label: "DuckDuckGo",
		queryUrl: "https://duckduckgo.com/?q=%s",
		homepage: "https://duckduckgo.com",
	},
	{
		id: "brave",
		label: "Brave",
		queryUrl: "https://search.brave.com/search?q=%s",
		homepage: "https://search.brave.com",
	},
	{
		id: "ecosia",
		label: "Ecosia",
		queryUrl: "https://www.ecosia.org/search?q=%s",
		homepage: "https://www.ecosia.org",
	},
];

export const DEFAULT_SEARCH: SearchSettings = {
	enabled: true,
	quickAccessEnabled: true,
	engine: "google",
	placeholder: "",
	iconMode: "engine",
};

/** Common destinations shown to first-time users above their bookmark grid. */
export const DEFAULT_QUICK_LINKS: readonly QuickLink[] = [
	{ id: "google", label: "Google", url: "https://www.google.com" },
	{ id: "youtube", label: "YouTube", url: "https://www.youtube.com" },
	{ id: "gmail", label: "Gmail", url: "https://mail.google.com" },
	{ id: "github", label: "GitHub", url: "https://github.com" },
	{ id: "chatgpt", label: "ChatGPT", url: "https://chatgpt.com" },
	{ id: "wikipedia", label: "Wikipedia", url: "https://www.wikipedia.org" },
	{ id: "spotify", label: "Spotify", url: "https://open.spotify.com" },
	{ id: "reddit", label: "Reddit", url: "https://www.reddit.com" },
];

export const DEFAULT_SETTINGS: Settings = {
	tileSize: "medium",
	maxColumns: 7,
	gridFit: false,
	/** Two-section home is opt-in; the single stacked home ships as default. */
	twoSectionLayout: false,
	hoverEffect: "selection",
	showTitle: true,
	showDeleteButton: true,
	openInNewTab: false,
	/** Mobile links open in the installed app by default (shipped behavior). */
	linkOpenMode: "app",
	/** Folder tiles enter their folder by default; expand is opt-in. */
	folderOpenBehavior: "navigate",
	/** New tabs open the dashboard by default; Launchpad is opt-in. */
	launcherMode: "dashboard",
	/** Full screen matches the macOS default Launchpad presentation. */
	launchpadPresentation: "fullscreen",
	/** Paged horizontal carousel is the macOS Launchpad default. */
	launchpadBrowsingStyle: "paged",
	launchpadSort: "manual",
	/** 5 × 7 matches the paged page in the macOS reference photo. */
	launchpadIconGrid: { rows: 5, cols: 7 },
	dialLayout: "card",
	cardAspect: "vertical",
	iconShowLabel: true,
	/** Icon + label tile surfaces are opt-in; the bare launcher look ships. */
	iconTileSurface: false,
	defaultTitleSource: "saved",
	quickLinks: {
		enabled: true,
		items: DEFAULT_QUICK_LINKS.map((link) => ({ ...link })),
	},
	thumbnailCapture: { ...DEFAULT_THUMBNAIL_CAPTURE },
	background: { ...DEFAULT_BACKGROUND },
	clock: { ...DEFAULT_CLOCK },
	greeting: { ...DEFAULT_GREETING },
	search: { ...DEFAULT_SEARCH },
	weather: {
		// Fresh installs ship the compact weather + music pair only; market and
		// GitHub stay opt-in.
		enabled: true,
		display: "compact",
		appearance: "atmospheric",
		...FALLBACK_WEATHER_LOCATION,
		dynamicAtmosphere: false,
	},
	widgets: {
		order: ["weather", "music", "market", "github"],
		// Widgets start on the shelf below Quick Links; the clock row is a
		// drag-away target.
		placement: {
			weather: "shelf",
			music: "shelf",
			market: "shelf",
			github: "shelf",
		},
		music: { enabled: true, appearance: "album-blur", size: "compact" },
		market: {
			enabled: false,
			appearance: "oled",
			size: "expanded",
			tickers: ["^BVSP", "DIS", "AAPL"],
		},
		github: {
			enabled: false,
			appearance: "oled",
			size: "expanded",
			palette: "github",
			username: "",
			token: "",
		},
	},
	appearanceMode: "liquid",
	colorScheme: "auto",
	accentColor: "blue",
	/** Calibrated middle default: survives arbitrary wallpapers (see glass.ts). */
	glassIntensity: 60,
	/** "soft" reproduces the shipped panel geometry for existing installs. */
	cornerScale: "soft",
};

export const DEFAULT_SETUP: Setup = {
	folders: [{ id: "default", name: "Home", order: 0, parentId: null }],
	cards: [],
	activeFolderId: "default",
	settings: { ...DEFAULT_SETTINGS },
};
