import { BREAKPOINTS } from "@ktab/ui/lib/breakpoints";
import { SPRING_LAYOUT } from "@ktab/ui/lib/ease";
import type {
	KtabGlassSurfaceHandle as GlassSurfaceHandle,
	KtabGlassSceneHandle as MoeratGlassScene,
} from "@ktab/ui/product/glass-registration";
import { animate } from "motion";
import type { AccentColor } from "../types";
import { ext } from "./extension-api";
import {
	DEFAULT_TAB_SWITCHER_FIRST_PRESS,
	DEFAULT_TAB_SWITCHER_STAY_OPEN,
	DEFAULT_TAB_SWITCHER_TITLE_SOURCE,
	normalizeTabSwitcherFirstPress,
	normalizeTabSwitcherStayOpen,
	normalizeTabSwitcherTitleSource,
	readTabSwitcherFirstPress,
	readTabSwitcherStayOpen,
	readTabSwitcherTitleSource,
	resolveSwitcherTitle,
	type SwitcherFirstPress,
	type SwitcherStayOpen,
	type SwitcherTitleSource,
	TAB_SWITCHER_FIRST_PRESS_KEY,
	TAB_SWITCHER_STAY_OPEN_KEY,
	TAB_SWITCHER_TITLE_SOURCE_KEY,
} from "./tab-switcher-settings";
import {
	comboModifierKeys,
	DEFAULT_TAB_SWITCHER_SHORTCUT,
	formatShortcut,
	isComboModifierRelease,
	MODIFIER_EVENT_KEYS,
	matchShortcut,
	normalizeShortcut,
	parseShortcut,
	readTabSwitcherShortcut,
	type ShortcutCombo,
	TAB_SWITCHER_SHORTCUT_KEY,
} from "./tab-switcher-shortcut";

export interface SwitcherTab {
	id: number;
	windowId: number;
	title: string;
	url: string;
	favIconUrl?: string;
	active: boolean;
	preview?: string;
}

/**
 * Material inputs so the overlay renders the SAME Liquid Glass family as the
 * newtab toolbar. The background reads these from the persisted setup. The
 * overlay floats over arbitrary page luminance, so its band is tint-free blur
 * in every scheme and titles are plain text over that blur (no chip behind
 * the caption) whose ink adapts to the backdrop actually behind the band —
 * see `switcherInkForBackdrop`. `colorScheme` and `liquid` stay part of the
 * payload contract: the overlay's blur is identical in flat and liquid mode
 * and deliberately does not key off the product scheme, because the page
 * behind the band may be white in either product scheme.
 */ export interface SwitcherAppearance {
	colorScheme: "auto" | "light" | "dark";
	liquid: boolean;
	intensity: number;
	accent: AccentColor;
}

export interface SwitcherPayload {
	tabs: SwitcherTab[];
	activeTabId: number;
	windowId: number;
	appearance?: SwitcherAppearance;
	/** Configured hotkey, injected by the client so the overlay can toggle/cycle. */
	shortcut?: string;
	/** Caption title source, injected by the client like `shortcut`. */
	titleSource?: SwitcherTitleSource;
	/** First-press behavior, injected by the client like `shortcut`. */
	firstPress?: SwitcherFirstPress;
	/** Whether choosing a card ends the overlay, injected by the client. */
	stayOpen?: SwitcherStayOpen;
}

export interface TabSwitcherSession {
	windowId: number;
	activeTabId: number;
	excludeClientTabId?: boolean;
}

/** What a chosen card does: switch to its tab, or create a new one. */
export type SwitcherCommitAction = "activate" | "create-tab";

/**
 * Releasing a combo modifier commits the highlighted card — the Alt+Tab
 * gesture — unless the stay-open preference makes the overlay sticky, where
 * only an explicit Enter/click/shortcut commit acts.
 */
export function switcherCommitsOnRelease(stayOpen: SwitcherStayOpen): boolean {
	return stayOpen !== "sticky";
}

/**
 * Resolve a chosen card into what it does.
 *
 * The switcher only moves between tabs that are already open — it never opens
 * a page in a new tab. The single exception is the trailing "New tab" card,
 * which sits one position past the last tab and asks for a fresh tab instead.
 */
export function planSwitcherCommit(
	index: number,
	tabCount: number,
): SwitcherCommitAction {
	return index === tabCount ? "create-tab" : "activate";
}

export const TAB_PREVIEW_MAX_ENTRIES = 16;
export const TAB_PREVIEW_MAX_CHARS = 500_000;
export const TAB_PREVIEW_CACHE_MAX_CHARS = 4_000_000;

export function registerTabSwitcherSession(
	sessions: Map<number, TabSwitcherSession>,
	clientTabId: number,
	windowId: number,
	activeTabId: number,
	excludeClientTabId = false,
): boolean {
	if (
		![clientTabId, windowId, activeTabId].every(
			(id) => Number.isInteger(id) && id >= 0,
		)
	)
		return false;
	sessions.set(clientTabId, {
		windowId,
		activeTabId,
		...(excludeClientTabId ? { excludeClientTabId: true } : {}),
	});
	return true;
}

export function removeTabSwitcherSession(
	sessions: Map<number, TabSwitcherSession>,
	clientTabId: number,
): boolean {
	return sessions.delete(clientTabId);
}

export function cacheTabPreview(
	cache: Map<number, string>,
	tabId: number,
	preview: string,
): boolean {
	if (
		tabId < 0 ||
		!preview.startsWith("data:image/") ||
		preview.length > TAB_PREVIEW_MAX_CHARS
	) {
		return false;
	}
	cache.delete(tabId);
	cache.set(tabId, preview);
	let totalChars = [...cache.values()].reduce(
		(sum, image) => sum + image.length,
		0,
	);
	while (
		cache.size > TAB_PREVIEW_MAX_ENTRIES ||
		totalChars > TAB_PREVIEW_CACHE_MAX_CHARS
	) {
		const oldest = cache.keys().next().value;
		if (oldest === undefined) break;
		const removed = cache.get(oldest);
		cache.delete(oldest);
		totalChars -= removed?.length ?? 0;
	}
	return cache.has(tabId);
}

export function applyCachedTabPreviews(
	tabs: SwitcherTab[],
	cache: ReadonlyMap<number, string>,
): SwitcherTab[] {
	return tabs.map((tab) => ({
		...tab,
		preview: cache.get(tab.id) ?? tab.preview,
	}));
}

export function orderTabsByRecency(
	tabs: SwitcherTab[],
	recentIds: number[],
): SwitcherTab[] {
	const rank = new Map(recentIds.map((id, index) => [id, index]));
	return [...tabs].sort((a, b) => {
		const aRank = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER;
		const bRank = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER;
		return aRank - bRank || Number(b.active) - Number(a.active);
	});
}

/**
 * Opening selection. "stay" lands on the CURRENT tab (release = no-op);
 * "next" lands one card ahead of it — the payload is recency-ordered, so that
 * is the most recently used other tab, Alt+Tab style. Falls back to the first
 * card when the active tab is not part of the payload.
 */
export function initialSwitcherSelection(
	tabs: SwitcherTab[],
	activeTabId: number,
	firstPress: SwitcherFirstPress,
): number {
	const activeIndex = tabs.findIndex((tab) => tab.id === activeTabId);
	if (activeIndex === -1) return 0;
	if (firstPress === "next" && tabs.length > 1) {
		return (activeIndex + 1) % tabs.length;
	}
	return activeIndex;
}

/**
 * The scrollTop that brings a card fully into the grid's viewport, moving
 * the minimum distance (plus a breath of padding). Pure so the many-tabs
 * scroll math is testable without layout: cardTop/cardHeight are in grid
 * content coordinates (the card's offsetTop/offsetHeight), exactly like the
 * highlight's geometry. A card taller than the viewport aligns its top —
 * its first row is never the part that gets cut.
 */
export function cardScrollTop(input: {
	scrollTop: number;
	clientHeight: number;
	cardTop: number;
	cardHeight: number;
	padding?: number;
}): number {
	const padding = input.padding ?? 10;
	if (input.clientHeight <= 0) return input.scrollTop;
	if (input.cardHeight >= input.clientHeight - padding * 2) {
		return Math.max(0, input.cardTop - padding);
	}
	const viewportBottom = input.scrollTop + input.clientHeight;
	if (input.cardTop < input.scrollTop + padding) {
		return Math.max(0, input.cardTop - padding);
	}
	if (input.cardTop + input.cardHeight > viewportBottom - padding) {
		return Math.max(
			0,
			input.cardTop + input.cardHeight - input.clientHeight + padding,
		);
	}
	return input.scrollTop;
}

/**
 * Title ink follows the page actually behind the band, not the product's own
 * scheme: the band is tint-free blur, so on a white page the original light
 * ink camouflaged into the background (reported in both product schemes —
 * it is the page underneath that is sometimes white). A light backdrop gets
 * dark ink from the light-glass family with a pale halo; a dark backdrop
 * keeps the original light ink with its dark halo. Titles stay plain text
 * either way — no chip, veil or tint returns to the band. An indeterminate
 * backdrop keeps the original light-ink fallback.
 */
export type SwitcherBackdropTone = "light" | "dark";

export interface SwitcherInk {
	tone: SwitcherBackdropTone;
	color: string;
	textShadow: string;
}

/**
 * Relative-luminance crossover where the two inks carry equal contrast
 * against the backdrop (~0.2 for #f4f6fb vs rgba(18,20,26,0.94)); at or
 * above it the dark ink wins, below it the light ink wins.
 */
export const SWITCHER_LIGHT_BACKDROP_THRESHOLD = 0.22;

const SWITCHER_DARK_BACKDROP_INK: SwitcherInk = {
	tone: "dark",
	color: "#f4f6fb",
	textShadow: "0 1px 5px rgba(0,0,0,0.38),0 0 2px rgba(0,0,0,0.22)",
};

const SWITCHER_LIGHT_BACKDROP_INK: SwitcherInk = {
	tone: "light",
	color: "rgba(18,20,26,0.94)",
	textShadow: "0 1px 5px rgba(255,255,255,0.45),0 0 2px rgba(255,255,255,0.28)",
};

/** WCAG relative luminance of an sRGB triple, 0 (black) to 1 (white). */
export function relativeLuminance(
	red: number,
	green: number,
	blue: number,
): number {
	const channel = (value: number) => {
		const s = Math.min(1, Math.max(0, value / 255));
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	};
	return (
		0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
	);
}

export function toneForBackdropLuminance(
	luminance: number | null | undefined,
): SwitcherBackdropTone {
	return typeof luminance === "number" &&
		Number.isFinite(luminance) &&
		luminance >= SWITCHER_LIGHT_BACKDROP_THRESHOLD
		? "light"
		: "dark";
}

/** Pick the title ink for a backdrop luminance, an explicit tone, or unknown. */
export function switcherInkForBackdrop(
	input: number | SwitcherBackdropTone | null | undefined,
): SwitcherInk {
	const tone =
		typeof input === "string" ? input : toneForBackdropLuminance(input);
	return tone === "light"
		? { ...SWITCHER_LIGHT_BACKDROP_INK }
		: { ...SWITCHER_DARK_BACKDROP_INK };
}

export interface RgbColor {
	red: number;
	green: number;
	blue: number;
	alpha: number;
}

/**
 * Parse the color spellings a page can paint its background with: hex
 * (#rgb/#rrggbb/#rrggbbaa), rgb()/rgba() (comma or space/slash syntax),
 * and the transparent/white/black keywords. Anything else is unknown.
 */
export function parseCssColor(
	value: string | null | undefined,
): RgbColor | null {
	if (!value) return null;
	const text = value.trim().toLowerCase();
	if (text === "transparent") return { red: 0, green: 0, blue: 0, alpha: 0 };
	if (text === "white") return { red: 255, green: 255, blue: 255, alpha: 1 };
	if (text === "black") return { red: 0, green: 0, blue: 0, alpha: 1 };
	const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
	if (hex) {
		const digits = hex[1];
		if (digits.length === 3) {
			return {
				red: Number.parseInt(digits[0] + digits[0], 16),
				green: Number.parseInt(digits[1] + digits[1], 16),
				blue: Number.parseInt(digits[2] + digits[2], 16),
				alpha: 1,
			};
		}
		return {
			red: Number.parseInt(digits.slice(0, 2), 16),
			green: Number.parseInt(digits.slice(2, 4), 16),
			blue: Number.parseInt(digits.slice(4, 6), 16),
			alpha:
				digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1,
		};
	}
	const rgb = text.match(/^rgba?\(([^)]+)\)$/);
	if (rgb) {
		const parts = rgb[1].split(/[\s,/]+/).filter(Boolean);
		if (parts.length < 3) return null;
		const channel = (part: string) => {
			const parsed = Number.parseFloat(part);
			if (!Number.isFinite(parsed)) return null;
			return Math.min(
				255,
				Math.max(0, part.endsWith("%") ? (parsed / 100) * 255 : parsed),
			);
		};
		const red = channel(parts[0]);
		const green = channel(parts[1]);
		const blue = channel(parts[2]);
		if (red === null || green === null || blue === null) return null;
		let alpha = 1;
		if (parts[3] !== undefined) {
			const parsedAlpha = Number.parseFloat(parts[3]);
			if (!Number.isFinite(parsedAlpha)) return null;
			alpha = parts[3].endsWith("%")
				? Math.min(1, Math.max(0, parsedAlpha / 100))
				: Math.min(1, Math.max(0, parsedAlpha));
		}
		return { red, green, blue, alpha };
	}
	return null;
}

/**
 * Luminance of a painted color. Fully transparent is unknown (the canvas
 * behind it decides, handled by the caller's fallbacks), and a mostly-clear
 * translucent wash counts as unknown too — its effective tone depends on
 * what sits under it.
 */
export function luminanceForCssColor(
	value: string | null | undefined,
): number | null {
	const color = parseCssColor(value);
	if (!color || color.alpha < 0.5) return null;
	return relativeLuminance(color.red, color.green, color.blue);
}

/** First explicit color in a shorthand/gradient value, if one is written. */
function firstCssColorIn(value: string | null | undefined): string | null {
	if (!value) return null;
	const match = value.match(
		/#[0-9a-f]{3}(?:[0-9a-f]{3}(?:[0-9a-f]{2})?)?\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/i,
	);
	return match?.[0] ?? null;
}

/**
 * Read one style property the way a browser knows it (computed), falling
 * back to the inline style — which is all a sparse DOM (tests) exposes.
 */
function readStyleProperty(
	doc: Document,
	element: Element,
	property: string,
): string {
	try {
		const computed = doc.defaultView?.getComputedStyle(element) as
			| Record<string, string | undefined>
			| undefined;
		const value = computed?.[property];
		if (value) return value;
	} catch {
		/* fall through to the inline style */
	}
	const inline = (element as HTMLElement).style as unknown as
		| Record<string, string | undefined>
		| undefined;
	return inline?.[property] ?? "";
}

/** Luminance proxies for the two UA canvas tones. */
const LIGHT_CANVAS_LUMINANCE = 0.9;
const DARK_CANVAS_LUMINANCE = 0.02;

function systemSchemeLuminance(doc: Document): number | null {
	try {
		const matches = doc.defaultView?.matchMedia(
			"(prefers-color-scheme: dark)",
		)?.matches;
		if (typeof matches !== "boolean") return null;
		return matches ? DARK_CANVAS_LUMINANCE : LIGHT_CANVAS_LUMINANCE;
	} catch {
		return null;
	}
}

function blendLuminance(
	luminance: number,
	opacity: number,
	underlying: number | null,
): number {
	return underlying === null
		? luminance
		: luminance * opacity + underlying * (1 - opacity);
}

function elementOpacity(doc: Document, element: Element): number {
	const parsed = Number.parseFloat(readStyleProperty(doc, element, "opacity"));
	return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 1;
}

/**
 * The kTab newtab's backdrop is the wallpaper layer, not the page
 * background. Its tone, synchronously: a solid color or a gradient reads
 * directly; an image cannot be measured synchronously, so the known theme
 * tone (the `dark`/`light` class the appearance provider sets) stands in
 * until the async sampler in `mountTabSwitcher` can measure the image and
 * correct the ink if the wallpaper disagrees with the theme.
 */
function luminanceForNewtabBackdrop(
	doc: Document,
	bgLayer: Element,
): number | null {
	const root = doc.documentElement;
	const themeTone: SwitcherBackdropTone | null = root.classList.contains("dark")
		? "dark"
		: root.classList.contains("light")
			? "light"
			: null;
	const underlying =
		themeTone === "light"
			? LIGHT_CANVAS_LUMINANCE
			: themeTone === "dark"
				? DARK_CANVAS_LUMINANCE
				: systemSchemeLuminance(doc);
	const opacity = elementOpacity(doc, bgLayer);
	const image = readStyleProperty(doc, bgLayer, "backgroundImage");
	if (image.includes("url(")) return underlying;
	if (image.includes("gradient(")) {
		const luminance = luminanceForCssColor(firstCssColorIn(image));
		if (luminance !== null)
			return blendLuminance(luminance, opacity, underlying);
	}
	const colorLuminance =
		luminanceForCssColor(readStyleProperty(doc, bgLayer, "backgroundColor")) ??
		luminanceForCssColor(
			firstCssColorIn(readStyleProperty(doc, bgLayer, "background")),
		);
	if (colorLuminance !== null) {
		return blendLuminance(colorLuminance, opacity, underlying);
	}
	return underlying;
}

/**
 * The luminance actually painted behind the centred band, measured at
 * mount. Order: the kTab wallpaper layer on the newtab; otherwise the page
 * background (`<html>` then `<body>`, the first opaque one); then a
 * `theme-color` meta that matches the current scheme; then a single-value
 * `color-scheme` (it decides the UA canvas color); then
 * `prefers-color-scheme` for transparent/indeterminate pages. Null means
 * "cannot tell" and `switcherInkForBackdrop` falls back to light ink.
 * Never throws — detection must not break the switcher.
 */
export function detectSwitcherBackdropLuminance(
	doc: Document = document,
): number | null {
	try {
		if (!doc?.documentElement) return null;
		const bgLayer = doc.getElementById("bg-layer");
		if (bgLayer) return luminanceForNewtabBackdrop(doc, bgLayer);

		for (const element of [doc.documentElement, doc.body]) {
			if (!element) continue;
			const luminance = luminanceForCssColor(
				readStyleProperty(doc, element, "backgroundColor"),
			);
			if (luminance !== null) return luminance;
			const shorthand = readStyleProperty(doc, element, "background");
			if (shorthand && !shorthand.includes("url(")) {
				const shorthandLuminance = luminanceForCssColor(
					firstCssColorIn(shorthand),
				);
				if (shorthandLuminance !== null) return shorthandLuminance;
			}
		}

		for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
			const media = meta.getAttribute("media")?.trim();
			if (media) {
				let matches: boolean | undefined;
				try {
					matches = doc.defaultView?.matchMedia(media)?.matches;
				} catch {
					matches = undefined;
				}
				if (matches === false) continue;
			}
			const luminance = luminanceForCssColor(meta.getAttribute("content"));
			if (luminance !== null) return luminance;
		}

		const colorScheme = readStyleProperty(
			doc,
			doc.documentElement,
			"colorScheme",
		)
			.trim()
			.toLowerCase();
		if (colorScheme === "light") return LIGHT_CANVAS_LUMINANCE;
		if (colorScheme === "dark") return DARK_CANVAS_LUMINANCE;

		return systemSchemeLuminance(doc);
	} catch {
		return null;
	}
}

function brightnessFactor(filter: string): number {
	const match = filter.match(/brightness\(([\d.]+)(%?)\)/);
	if (!match) return 1;
	const value = Number.parseFloat(match[1]);
	if (!Number.isFinite(value) || value < 0) return 1;
	return match[2] === "%" ? value / 100 : value;
}

/**
 * Average the newtab wallpaper image actually painted behind the band
 * (16×16 downsample, mean relative luminance, with the layer's brightness
 * filter and opacity applied over `underlying`). Used only to correct the
 * synchronous theme estimate — a white wallpaper under a dark theme must
 * still get dark titles. Cross-origin pixels taint the canvas and throw;
 * that, an undecodable image, or a missing canvas all yield null and the
 * synchronous estimate stands. Never rejects.
 */
async function sampleBackdropImageLuminance(
	doc: Document,
	bgLayer: Element,
	underlying: number | null,
): Promise<number | null> {
	try {
		const imageCss =
			readStyleProperty(doc, bgLayer, "backgroundImage") ||
			readStyleProperty(doc, bgLayer, "background");
		const urlMatch = imageCss.match(/url\((?:"([^"]+)"|'([^']+)'|([^)]+))\)/);
		const url = urlMatch?.[1] ?? urlMatch?.[2] ?? urlMatch?.[3]?.trim();
		const ImageCtor = doc.defaultView?.Image;
		if (!url || typeof ImageCtor !== "function") return null;
		const img = new ImageCtor();
		img.src = url;
		try {
			await img.decode();
		} catch {
			if (!img.complete || !img.naturalWidth) return null;
		}
		if (!img.naturalWidth || !img.naturalHeight) return null;
		const canvas = doc.createElement("canvas");
		canvas.width = 16;
		canvas.height = 16;
		const ctx = canvas.getContext("2d");
		if (!ctx) return null;
		ctx.drawImage(img, 0, 0, 16, 16);
		const pixels = ctx.getImageData(0, 0, 16, 16).data;
		const brightness = brightnessFactor(
			readStyleProperty(doc, bgLayer, "filter"),
		);
		const scaleChannel = (value: number) =>
			Math.min(255, Math.max(0, value * brightness));
		let total = 0;
		let count = 0;
		for (let i = 0; i + 3 < pixels.length; i += 4) {
			if (pixels[i + 3] === 0) continue;
			total += relativeLuminance(
				scaleChannel(pixels[i]),
				scaleChannel(pixels[i + 1]),
				scaleChannel(pixels[i + 2]),
			);
			count += 1;
		}
		if (!count) return null;
		return blendLuminance(
			total / count,
			elementOpacity(doc, bgLayer),
			underlying,
		);
	} catch {
		return null;
	}
}

const DEFAULT_APPEARANCE: SwitcherAppearance = {
	colorScheme: "auto",
	liquid: true,
	intensity: 60,
	accent: "blue",
};

/**
 * Build the overlay stylesheet from the shared glass recipe.
 *
 * The band is a broad, softly masked frost — deliberately softer and blurrier
 * than the in-app surface tiers so the card row sits in a premium haze rather
 * than a panel. It is macOS vibrancy and nothing else: blur + saturation over
 * a transparent background, in liquid AND flat mode, so no dark (or light)
 * rectangle ever paints over the page. Legibility therefore lives on the
 * cards: thumbnails are self-legible images, titles are plain text over
 * the blur whose ink adapts to the backdrop tone behind the band (dark ink
 * with a pale halo on a light page, light ink with a dark halo on a dark
 * page — see `switcherInkForBackdrop`; no chip behind the caption), and
 * only the no-preview tile keeps its light frost fill. Each card
 * keeps a transparent frame around ONLY the thumbnail (title outside,
 * left-aligned); selection is a single toolbar-tier glass container
 * (`.highlight`) that glides between frames like a segmented control, driven
 * by motion's vanilla `animate` with SPRING_LAYOUT.
 *
 * Every shape is a squircle, calibrated like `KtabShape`: the larger radius
 * renders in engines with `corner-shape`, and the `@supports` fallback swaps
 * in the paired Gecko radius.
 */
const FROST_EASE_STEPS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const smoothstep = (t: number) => 3 * t * t - 2 * t * t * t;

/**
 * Vertical mask dissolving the frost over an eased `span` ramp from each edge.
 * A two-stop gradient reads as a visible boundary because blur-vs-sharp is
 * perceptually non-linear; the smoothstep ramp approaches zero alpha
 * asymptotically so the band has no perceptible edge. Bottom stops are
 * generated edge-first, so they are reversed to keep positions non-decreasing
 * — out-of-order stops get clamped and silently flatten the ramp.
 */
function bandFrostMask(span: number): string {
	const top = FROST_EASE_STEPS.map(
		(u) => `rgba(0,0,0,${smoothstep(u).toFixed(3)}) ${(u * span).toFixed(1)}%`,
	);
	const bottom = FROST_EASE_STEPS.map(
		(u) =>
			`rgba(0,0,0,${smoothstep(u).toFixed(3)}) ${(100 - u * span).toFixed(1)}%`,
	).reverse();
	return `linear-gradient(to bottom, ${[...top, ...bottom].join(",")})`;
}

function buildStyles(appearance: SwitcherAppearance, ink: SwitcherInk): string {
	// `appearance.liquid` is deliberately NOT consulted: the switcher's blur
	// is the same material in flat and liquid mode (product decision — the
	// overlay frosts the page either way). The field stays in the payload
	// contract because the background sends it for the whole material family.
	const t = Math.min(100, Math.max(0, appearance.intensity)) / 100;
	const bandBlur = 20 + 12 * t;
	// The band is pure vibrancy: blur + saturation over a transparent
	// background, with no brightness term and no tint of its own. Saturation
	// sits well above the in-app tiers because that is the macOS material
	// cue — the page behind keeps its colours, only softened. Any veil here
	// (dark or light) read as a rectangle over the page, so there is none.
	const bandSaturation = 1.45 + 0.35 * t;
	const frameBlur = 1.5 + 3.5 * t;
	// The selection container wears the LIGHT toolbar recipe: the smoked dark
	// veil read too transparent around a thumbnail, while the milky veil gives
	// the selection a solid, readable body.
	const frameSaturation = 1.01 + 0.08 * t;
	const frameBrightness = 1.02 + 0.01 * t;

	// Titles are plain ink over the tint-free blur, as before — no chip or
	// pill behind the caption. `ink` is chosen for the backdrop tone behind
	// the band (`switcherInkForBackdrop`): dark ink with a pale halo on a
	// light page, light ink with a dark halo on a dark page. `inkMuted`
	// stays dark: it only paints the fallback letter/`+` on the light
	// frost preview tile.
	const inkMuted = "rgba(18,20,26,0.62)";
	const hairlineStrong = "rgba(18,20,26,0.32)";
	// The highlight wears the toolbar tier's hairline in its light form
	// (black/10) — part of the milky container material.
	const highlightHairline = "rgba(0,0,0,0.10)";

	// Bevel belongs to the container's light material.
	const bevel =
		"inset 0 1px 0 rgba(0,0,0,0.08), inset 0 -10px 22px -10px rgba(60,90,140,0.08), inset 0.5px 0 0 rgba(0,0,0,0.045), inset -0.5px 0 0 rgba(0,0,0,0.035)";
	// The no-preview tile keeps a light frost fill (dark letter on it).
	const tileBackground = `rgba(255,255,255,${Math.round(48 + t * 8) / 100})`;
	// Every backdrop filter is unconditional — flat and liquid render the
	// identical frost (see the `appearance.liquid` note above).
	const tileFilter =
		"backdrop-filter:blur(16px) saturate(1.5);-webkit-backdrop-filter:blur(16px) saturate(1.5);";
	const bandFilter = `backdrop-filter:blur(${bandBlur}px) saturate(${bandSaturation});-webkit-backdrop-filter:blur(${bandBlur}px) saturate(${bandSaturation});`;
	const frameFilter = `backdrop-filter:blur(${frameBlur}px) saturate(${frameSaturation}) brightness(${frameBrightness});-webkit-backdrop-filter:blur(${frameBlur}px) saturate(${frameSaturation}) brightness(${frameBrightness});`;
	// `.grid` uses align-content:start on purpose: with overflow-y:auto, a
	// centered content distribution overflows past the scroll origin — with
	// many rows the first cards were cut at the top and unreachable by
	// scrolling. Start-aligned tracks scroll from the very first row.
	// The band's height is a fixed, generous default (the negative inset on
	// `.band`) — the blur's reach does not track the content. What grows
	// with the number of tab rows is the CONTAINER (stage/grid, capped by
	// its max-height, then scrolling); the band simply stays tall behind it
	// at every row count, and the mask dissolves its edges above/below.
	const bandMask = bandFrostMask(26);
	const bandMaskCompact = bandFrostMask(24);
	// Milky light toolbar veil — see frameSaturation.
	const selectedBackground = `rgba(255,255,255,${(34 + t * 10) / 100})`;

	return `
:host{all:initial;color-scheme:light dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}
/* The lib scene normally injects these canvas rules into the document head;
   this overlay lives in a closed shadow root, so document CSS never reaches
   its canvas. Without them the canvas is an inline static child and the glass
   body paints offset by its bleed (the displaced highlight bug, round 4). */
[data-lg-canvas]{position:absolute;display:block;z-index:-1;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;background:none}
[data-lg-surface]{isolation:isolate}
[data-lg-fallback]>[data-lg-canvas]{display:none}
.ktab-switcher{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:5vh 32px;overflow:hidden}
.stage{position:relative;display:flex;width:100%;max-width:min(1200px,100%);max-height:100%}
.band{position:absolute;inset:-520px calc(50% - 50vw);background:transparent;${bandFilter}pointer-events:none;-webkit-mask-image:${bandMask};mask-image:${bandMask}}
.grid{position:relative;display:grid;grid-template-columns:repeat(auto-fill,minmax(216px,1fr));align-content:start;gap:16px;width:100%;max-height:min(84vh,900px);overflow-y:auto;overflow-x:hidden;padding:10px 8px;scroll-padding-block:10px;scrollbar-width:thin;scrollbar-color:rgba(128,128,128,0.5) transparent}
.grid::-webkit-scrollbar{width:8px}
.grid::-webkit-scrollbar-thumb{border-radius:99px;background:rgba(128,128,128,0.45)}
.grid::-webkit-scrollbar-thumb:hover{background:rgba(128,128,128,0.7)}
.card{position:relative;display:flex;flex-direction:column;padding:0;border:0;background:none;color:${ink.color};text-align:left;animation:ks-card .24s cubic-bezier(.16,1,.3,1) backwards}
.frame{position:relative;display:block;padding:8px;border:0.5px solid transparent;border-radius:26px;corner-shape:squircle;background:transparent}
.highlight{position:absolute;left:0;top:0;border:0.5px solid ${highlightHairline};border-radius:26px;corner-shape:squircle;background:${selectedBackground};${frameFilter}box-shadow:${bevel},0 14px 36px -18px rgba(0,0,0,0.28);pointer-events:none;opacity:0;transition:opacity .18s cubic-bezier(.16,1,.3,1)}
.highlight.on{opacity:1}
.preview{position:relative;aspect-ratio:16/10;display:grid;place-items:center;overflow:hidden;border-radius:18px;corner-shape:squircle;background:transparent;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)}
.preview.is-fallback{background:${tileBackground};${tileFilter}}
.preview img{width:100%;height:100%;object-fit:cover}
.preview .fallback{font-size:30px;font-weight:650;color:${inkMuted}}
.preview.newtab-card .plus{font-size:34px;font-weight:300;line-height:1;color:${inkMuted}}
.close{position:absolute;top:6px;right:6px;display:grid;place-items:center;width:22px;height:22px;padding:0;border:0;border-radius:11px;corner-shape:squircle;background:transparent;color:rgba(255,255,255,0.88);opacity:0;transition:opacity .15s ease,background-color .15s ease,color .15s ease}
.card:hover .close,.close:focus-visible{opacity:1}
.close:hover{background:rgba(235,60,60,0.16);color:#ff5f57}
.close:focus-visible{outline:1px solid ${hairlineStrong};outline-offset:2px}
.close svg{display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,0.5))}
.caption{display:flex;align-items:center;gap:6px;min-width:0;padding:5px 8px 0;text-align:left}
.favicon{width:14px;height:14px;flex:none;object-fit:contain;border-radius:4px;corner-shape:squircle}
.tabtitle{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:550;letter-spacing:-.01em;color:${ink.color};opacity:.9;text-shadow:${ink.textShadow}}
.card[aria-selected=true] .tabtitle{opacity:1}
.card:focus-visible{outline:none}
@supports not (corner-shape:squircle){.frame{border-radius:15px}.preview{border-radius:11px}.close{border-radius:8px}.highlight{border-radius:15px}}
@keyframes ks-card{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(max-width:${BREAKPOINTS.compact}px){.ktab-switcher{padding:3vh 14px}.band{inset:-300px calc(50% - 50vw);-webkit-mask-image:${bandMaskCompact};mask-image:${bandMaskCompact}}.grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));max-height:min(88vh,760px);gap:10px}.frame{padding:6px;border-radius:21px}.preview{border-radius:15px}.highlight{border-radius:21px}.caption{padding:4px 6px 0}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;
}

/**
 * Mount the switcher overlay. Clean by design: only the card grid over a
 * masked blur band — no header, count, or help footer.
 *
 * Keyboard model (default Alt+Q), Alt+Tab style:
 *   • with the default "stay" first press, the full combo opens the overlay
 *     with the CURRENT tab highlighted — releasing a modifier right away
 *     commits the current tab (a no-op stay);
 *   • with the "next" first press, the opening press already selects the next
 *     most recent tab, so a quick tap switches right away;
 *   • pressing the combo again cycles to the next card; releasing a combo
 *     modifier commits the highlighted card — the `activateOnMount` flag
 *     covers a fast tap whose modifiers went up before the payload arrived;
 *   • arrows / Tab move, Enter switches, Esc / outside-click dismiss without
 *     switching; each card carries a close control in its top-right corner;
 *   • one extra card, shaped like the others, sits after the last tab and
 *     creates a tab instead of switching to one.
 *
 * `stayOpen` decides whether releasing the combo commits the highlighted card
 * (see `switcherCommitsOnRelease`) or leaves the overlay up for an explicit
 * Enter/click.
 *
 * The overlay also closes itself the moment its tab is hidden or the window
 * loses focus, so switching page can never leave a stale overlay behind.
 */
export function mountTabSwitcher(
	payload: SwitcherPayload,
	onActivate: (tabId: number, windowId: number) => void,
	onDismiss: () => void = () => {},
	onClose: (tabId: number, windowId: number) => void = () => {},
	activateOnMount = false,
	onCreateTab: (windowId: number) => void = () => {},
): () => void {
	document.getElementById("ktab-tab-switcher")?.remove();
	// The overlay takes focus for its cards; remember what had it so cleanup
	// can hand it back instead of dropping the page to <body>.
	// Duck-typed, not instanceof: in a content script's isolated world the
	// page element's realm can make `instanceof HTMLElement` fail.
	const activeElement = document.activeElement as HTMLElement | null;
	const previouslyFocused =
		activeElement && typeof activeElement.focus === "function"
			? activeElement
			: null;
	const appearance = payload.appearance ?? DEFAULT_APPEARANCE;
	// Ink for the backdrop actually behind the band (see
	// `detectSwitcherBackdropLuminance`); the newtab wallpaper sampler below
	// may correct it once the image is measured.
	const backdropLuminance = detectSwitcherBackdropLuminance(document);
	let currentInk = switcherInkForBackdrop(backdropLuminance);
	const titleSource = payload.titleSource ?? DEFAULT_TAB_SWITCHER_TITLE_SOURCE;
	const stayOpen = payload.stayOpen ?? DEFAULT_TAB_SWITCHER_STAY_OPEN;
	const combo: ShortcutCombo =
		parseShortcut(payload.shortcut ?? DEFAULT_TAB_SWITCHER_SHORTCUT) ??
		(parseShortcut(DEFAULT_TAB_SWITCHER_SHORTCUT) as ShortcutCombo);

	const host = document.createElement("div");
	host.id = "ktab-tab-switcher";
	const shadow = host.attachShadow({ mode: "closed" });
	const style = document.createElement("style");
	style.textContent = buildStyles(appearance, currentInk);

	const scrim = document.createElement("div");
	scrim.className = "ktab-switcher";
	scrim.setAttribute("role", "presentation");
	const stage = document.createElement("div");
	stage.className = "stage";
	const band = document.createElement("div");
	band.className = "band";
	band.setAttribute("aria-hidden", "true");
	const grid = document.createElement("div");
	grid.className = "grid";
	grid.setAttribute("role", "listbox");
	grid.setAttribute("aria-label", "Open tabs");
	grid.setAttribute("aria-orientation", "horizontal");
	const highlight = document.createElement("div");
	highlight.className = "highlight";
	highlight.setAttribute("aria-hidden", "true");
	grid.append(highlight);

	// "stay" opens on the CURRENT tab (release = stay); "next" already jumps to
	// the next most recent tab, Alt+Tab style. Either way, further combo
	// presses cycle and releasing the modifier commits the highlighted card.
	let selected = initialSwitcherSelection(
		payload.tabs,
		payload.activeTabId,
		payload.firstPress ?? DEFAULT_TAB_SWITCHER_FIRST_PRESS,
	);
	const cards: HTMLDivElement[] = [];
	let cleanup = () => {};

	const commit = (index: number) => {
		const action = planSwitcherCommit(index, payload.tabs.length);
		// Act first, tear down after: a create/activate that runs behind the
		// overlay's cleanup can lose its message to a dying context.
		if (action === "create-tab") {
			onCreateTab(payload.windowId);
		} else {
			const tab = payload.tabs[index];
			if (tab) onActivate(tab.id, tab.windowId);
		}
		cleanup();
	};

	const closeTab = (index: number) => {
		const tab = payload.tabs[index];
		if (!tab) return;
		payload.tabs.splice(index, 1);
		cards.splice(index, 1)[0]?.remove();
		if (cards.length) {
			updateSelection(Math.min(index, cards.length - 1));
		} else {
			cleanup();
		}
		onClose(tab.id, tab.windowId);
	};

	for (const [index, tab] of payload.tabs.entries()) {
		const card = document.createElement("div");
		card.className = "card";
		card.setAttribute("role", "option");
		card.setAttribute("aria-selected", String(index === selected));
		card.setAttribute("aria-label", resolveSwitcherTitle(tab, titleSource));
		card.tabIndex = -1;
		card.style.animationDelay = `${Math.min(index * 22, 180)}ms`;

		const frame = document.createElement("div");
		frame.className = "frame";
		const preview = document.createElement("div");
		preview.className = "preview";
		if (tab.preview) {
			const img = document.createElement("img");
			img.src = tab.preview;
			img.alt = "";
			img.loading = "lazy";
			preview.append(img);
		} else {
			preview.className = "preview is-fallback";
			const fallback = document.createElement("span");
			fallback.className = "fallback";
			fallback.textContent =
				(tab.title || tab.url || "?").trim().charAt(0).toUpperCase() || "?";
			preview.append(fallback);
		}

		const close = document.createElement("button");
		close.type = "button";
		close.className = "close";
		close.setAttribute("aria-label", "Close tab");
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("viewBox", "0 0 12 12");
		svg.setAttribute("width", "12");
		svg.setAttribute("height", "12");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "1.6");
		svg.setAttribute("stroke-linecap", "round");
		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
		path.setAttribute("d", "M3 3l6 6M9 3l-6 6");
		svg.append(path);
		close.append(svg);
		close.addEventListener("click", (event) => {
			event.stopPropagation();
			closeTab(payload.tabs.indexOf(tab));
		});
		preview.append(close);
		frame.append(preview);

		const caption = document.createElement("div");
		caption.className = "caption";
		if (tab.favIconUrl) {
			const icon = document.createElement("img");
			icon.className = "favicon";
			icon.src = tab.favIconUrl;
			icon.alt = "";
			icon.loading = "lazy";
			caption.append(icon);
		}
		const title = document.createElement("span");
		title.className = "tabtitle";
		title.textContent = resolveSwitcherTitle(tab, titleSource);
		caption.append(title);

		card.append(frame, caption);
		card.addEventListener("click", (event) => {
			event.stopPropagation();
			const live = payload.tabs.indexOf(tab);
			if (live !== -1) commit(live);
		});
		card.addEventListener("mousemove", () => {
			const live = payload.tabs.indexOf(tab);
			if (live !== -1 && live !== selected) updateSelection(live);
		});
		cards.push(card);
		grid.append(card);
	}

	// The trailing card: the same shape as the others, one position past the
	// last tab, and the only card that creates something instead of switching.
	const newTabCard = document.createElement("div");
	newTabCard.className = "card";
	newTabCard.setAttribute("role", "option");
	newTabCard.setAttribute("aria-selected", "false");
	newTabCard.setAttribute("aria-label", "New tab");
	newTabCard.tabIndex = -1;
	newTabCard.style.animationDelay = `${Math.min(payload.tabs.length * 22, 180)}ms`;

	const newTabFrame = document.createElement("div");
	newTabFrame.className = "frame";
	const newTabPreview = document.createElement("div");
	newTabPreview.className = "preview newtab-card is-fallback";
	const plus = document.createElement("span");
	plus.className = "plus";
	plus.textContent = "+";
	plus.setAttribute("aria-hidden", "true");
	newTabPreview.append(plus);
	newTabFrame.append(newTabPreview);

	const newTabCaption = document.createElement("div");
	newTabCaption.className = "caption";
	const newTabTitle = document.createElement("span");
	newTabTitle.className = "tabtitle";
	newTabTitle.textContent = "New tab";
	newTabCaption.append(newTabTitle);

	newTabCard.append(newTabFrame, newTabCaption);
	newTabCard.addEventListener("click", (event) => {
		event.stopPropagation();
		commit(payload.tabs.length);
	});
	newTabCard.addEventListener("mousemove", () => {
		const index = payload.tabs.length;
		if (index !== selected) updateSelection(index);
	});
	cards.push(newTabCard);
	grid.append(newTabCard);

	stage.append(band, grid);
	scrim.append(stage);
	shadow.append(style, scrim);
	document.documentElement.append(host);

	// Live moerat glass for the selection highlight — newtab page world
	// only: `KtabGlassScene` publishes its scene on the page `window`, and
	// the receiver mounts this overlay in that same world. Everywhere else
	// (arbitrary pages, content-script world) the CSS frost below stays the
	// material, unchanged. The highlight wears the LIGHT toolbar recipe in
	// both schemes (see buildStyles), so the surface pins light appearance;
	// its inline backdrop filter goes off while registered (the canvas
	// would double it) and the stylesheet's filter returns on cleanup.
	let highlightSurface: GlassSurfaceHandle | null = null;
	const glassScene = (
		window as unknown as { __ktabGlassScene?: MoeratGlassScene }
	).__ktabGlassScene;
	if (glassScene && !glassScene.error) {
		try {
			highlightSurface = glassScene.addSurface(highlight, {
				floating: true,
				appearance: "light",
			});
			// The lib canvas is the only material: the page-wide
			// [data-ktab-glass-live] reset cannot reach inside this closed shadow
			// root, so the highlight's CSS glass (fill, rim border, shadow,
			// backdrop blur) is switched off inline while the surface is live.
			highlight.style.background = "transparent";
			highlight.style.borderColor = "transparent";
			highlight.style.boxShadow = "none";
			highlight.style.backdropFilter = "none";
			highlight.style.setProperty("-webkit-backdrop-filter", "none");
		} catch {
			highlightSurface = null;
		}
	}

	// Newtab only: the synchronous ink above came from the theme tone. If
	// the wallpaper image behind the band measures to the other tone (a
	// white photo under a dark theme), swap the stylesheet's ink once the
	// sample lands — the overlay is still up, and a dead overlay (host
	// removed) ignores the late result.
	const bgLayer = document.getElementById("bg-layer");
	if (bgLayer) {
		void sampleBackdropImageLuminance(
			document,
			bgLayer,
			backdropLuminance,
		).then((luminance) => {
			if (luminance === null || !host.isConnected) return;
			const nextInk = switcherInkForBackdrop(luminance);
			if (nextInk.tone !== currentInk.tone) {
				currentInk = nextInk;
				style.textContent = buildStyles(appearance, nextInk);
			}
		});
	}

	// Segmented-control highlight: one glass container glides between the
	// cards' frames, following hover and keyboard selection.
	let highlightAnimation: { stop: () => void } | null = null;
	let highlightShown = false;
	const reduceMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;

	const moveHighlight = (glide: boolean) => {
		const card = cards[selected];
		const frame = card?.firstElementChild as HTMLElement | undefined;
		if (!card || !frame) {
			highlightShown = false;
			highlight.classList.remove("on");
			return;
		}
		highlight.style.width = `${frame.offsetWidth}px`;
		highlight.style.height = `${frame.offsetHeight}px`;
		const x = card.offsetLeft + frame.offsetLeft;
		const y = card.offsetTop + frame.offsetTop;
		highlightAnimation?.stop();
		if (glide && !reduceMotion) {
			highlightAnimation = animate(highlight, { x, y }, SPRING_LAYOUT);
		} else {
			highlight.style.transform = `translate(${x}px, ${y}px)`;
		}
		if (!highlightShown) {
			highlightShown = true;
			highlight.classList.add("on");
		}
	};

	// Scroll ONLY the grid to the selected card. scrollIntoView also scrolled
	// every ancestor — the host page behind the overlay jumped along — and
	// never guaranteed the first row stayed reachable with many tabs.
	const ensureCardVisible = (card: HTMLElement) => {
		const top = cardScrollTop({
			scrollTop: grid.scrollTop,
			clientHeight: grid.clientHeight,
			cardTop: card.offsetTop,
			cardHeight: card.offsetHeight,
		});
		if (top !== grid.scrollTop) grid.scrollTop = top;
	};

	const updateSelection = (next: number) => {
		if (!cards.length) return;
		selected = (next + cards.length) % cards.length;
		cards.forEach((card, index) => {
			card.setAttribute("aria-selected", String(index === selected));
		});
		cards[selected].focus({ preventScroll: true });
		ensureCardVisible(cards[selected]);
		moveHighlight(true);
	};

	const keydown = (event: KeyboardEvent) => {
		if (matchShortcut(event, combo)) {
			event.preventDefault();
			event.stopPropagation();
			if (!event.repeat) updateSelection(selected + 1);
			return;
		}
		switch (event.key) {
			case "Escape":
				event.preventDefault();
				event.stopPropagation();
				cleanup();
				break;
			case "ArrowRight":
			case "ArrowDown":
				event.preventDefault();
				updateSelection(selected + 1);
				break;
			case "ArrowLeft":
			case "ArrowUp":
				event.preventDefault();
				updateSelection(selected - 1);
				break;
			case "Tab":
				event.preventDefault();
				updateSelection(selected + (event.shiftKey ? -1 : 1));
				break;
			case "Enter":
				if (cards.length) {
					event.preventDefault();
					event.stopPropagation();
					// The trailing card creates a tab; every other card switches.
					commit(selected);
				}
				break;
		}
	};

	// Releasing a combo modifier commits the highlighted card, the way Alt+Tab
	// switches the moment Alt goes up — unless the stay-open preference is
	// sticky, where the release only leaves the overlay in place.
	const keyup = (event: KeyboardEvent) => {
		if (!switcherCommitsOnRelease(stayOpen)) return;
		if (isComboModifierRelease(event.key, combo)) commit(selected);
	};

	const onScrimClick = (event: MouseEvent) => {
		if ((event.target as HTMLElement).closest(".card")) return;
		cleanup();
	};

	const onVisibilityChange = () => {
		if (document.visibilityState === "hidden") cleanup();
	};

	const onWindowBlur = () => cleanup();

	// A resize reflows the grid; without this the highlight stayed parked at
	// the selected card's old geometry.
	const onResize = () => moveHighlight(false);

	let cleanedUp = false;
	cleanup = () => {
		if (cleanedUp) return;
		cleanedUp = true;
		highlightSurface?.remove();
		highlightSurface = null;
		highlightAnimation?.stop();
		document.removeEventListener("keydown", keydown, true);
		document.removeEventListener("keyup", keyup, true);
		document.removeEventListener("visibilitychange", onVisibilityChange);
		window.removeEventListener("blur", onWindowBlur);
		window.removeEventListener("resize", onResize);
		scrim.removeEventListener("click", onScrimClick);
		host.remove();
		if (previouslyFocused?.isConnected) {
			previouslyFocused.focus({ preventScroll: true });
		}
		onDismiss();
	};
	document.addEventListener("keydown", keydown, true);
	document.addEventListener("keyup", keyup, true);
	document.addEventListener("visibilitychange", onVisibilityChange);
	window.addEventListener("blur", onWindowBlur);
	window.addEventListener("resize", onResize);
	scrim.addEventListener("click", onScrimClick);
	cards[selected]?.focus({ preventScroll: true });
	// Open already showing the selection: with many tabs the initial card can
	// sit below the first rows, and scrollTop starts at 0.
	if (cards[selected]) ensureCardVisible(cards[selected]);
	moveHighlight(false);
	if (activateOnMount && cards.length) commit(selected);
	return cleanup;
}

/**
 * Install the extension-owned hotkey. Shared by the content script (web pages)
 * and the newtab page (extension context) — both have a `sender.tab`, so the
 * background can build the payload from the requesting tab.
 *
 * The combo is read from storage and kept live via storage.onChanged, so a
 * remap in Settings takes effect without reloading the page. Returns a teardown
 * for hosts that unmount (the newtab React tree).
 */
export function installTabSwitcherHotkey(): () => void {
	let combo: ShortcutCombo = parseShortcut(DEFAULT_TAB_SWITCHER_SHORTCUT) ?? {
		alt: true,
		ctrl: false,
		shift: false,
		meta: false,
		key: "Q",
	};
	let currentCleanup: (() => void) | null = null;
	let requesting = false;
	let suppressClosed = false;
	// Modifier keys currently physically held, needed to detect a fast tap
	// whose modifiers were released while the payload was still in flight.
	const heldModifiers = new Set<string>();

	let titleSource: SwitcherTitleSource = DEFAULT_TAB_SWITCHER_TITLE_SOURCE;
	let firstPress: SwitcherFirstPress = DEFAULT_TAB_SWITCHER_FIRST_PRESS;
	let stayOpen: SwitcherStayOpen = DEFAULT_TAB_SWITCHER_STAY_OPEN;

	void readTabSwitcherShortcut().then((value) => {
		combo = parseShortcut(value) ?? combo;
	});
	void readTabSwitcherTitleSource().then((value) => {
		titleSource = value;
	});
	void readTabSwitcherFirstPress().then((value) => {
		firstPress = value;
	});
	void readTabSwitcherStayOpen().then((value) => {
		stayOpen = value;
	});

	const onChanged = (
		changes: Record<string, { newValue?: unknown }>,
		area: string,
	) => {
		if (area !== "local") return;
		if (TAB_SWITCHER_SHORTCUT_KEY in changes) {
			combo =
				parseShortcut(
					normalizeShortcut(changes[TAB_SWITCHER_SHORTCUT_KEY].newValue),
				) ?? combo;
		}
		if (TAB_SWITCHER_TITLE_SOURCE_KEY in changes) {
			titleSource = normalizeTabSwitcherTitleSource(
				changes[TAB_SWITCHER_TITLE_SOURCE_KEY].newValue,
			);
		}
		if (TAB_SWITCHER_FIRST_PRESS_KEY in changes) {
			firstPress = normalizeTabSwitcherFirstPress(
				changes[TAB_SWITCHER_FIRST_PRESS_KEY].newValue,
			);
		}
		if (TAB_SWITCHER_STAY_OPEN_KEY in changes) {
			stayOpen = normalizeTabSwitcherStayOpen(
				changes[TAB_SWITCHER_STAY_OPEN_KEY].newValue,
			);
		}
	};
	ext.storage.onChanged.addListener(onChanged);

	const dismiss = () => {
		currentCleanup = null;
		if (!suppressClosed) {
			void ext.runtime.sendMessage({ type: "tab-switcher:closed" });
		}
	};

	const activateTab = (tabId: number, windowId: number) => {
		void ext.runtime.sendMessage({
			type: "tab-switcher:activate",
			tabId,
			windowId,
		});
	};

	const closeTab = (tabId: number, windowId: number) => {
		void ext.runtime.sendMessage({
			type: "tab-switcher:close",
			tabId,
			windowId,
		});
	};

	// An extension page (the startpage) owns the tabs API and creates the tab
	// itself; a content script does not, so it asks the worker. Both paths end in
	// the same call, and the startpage needs no round-trip to get there.
	const createTab = (windowId: number) => {
		const tabsApi = ext.tabs as { create?: unknown } | undefined;
		if (typeof tabsApi?.create === "function") {
			try {
				void Promise.resolve(tabsApi.create({ windowId, active: true })).catch(
					() => {
						void ext.runtime.sendMessage({
							type: "tab-switcher:new-tab",
							windowId,
						});
					},
				);
				return;
			} catch {
				/* fall through to the worker */
			}
		}
		void ext.runtime.sendMessage({ type: "tab-switcher:new-tab", windowId });
	};

	const mount = (payload: SwitcherPayload) => {
		payload.shortcut = formatShortcut(combo);
		payload.titleSource = titleSource;
		payload.firstPress = firstPress;
		payload.stayOpen = stayOpen;
		const modifiersHeld = comboModifierKeys(combo).some((key) =>
			heldModifiers.has(key),
		);
		// A fast tap commits INSIDE mountTabSwitcher, before it returns its
		// cleanup — dismiss fires during the call, so assigning the returned
		// cleanup afterwards would resurrect a dead overlay and block every
		// later open. Track the in-mount dismissal and drop the stale handle.
		let closedDuringMount = false;
		currentCleanup = mountTabSwitcher(
			payload,
			activateTab,
			() => {
				closedDuringMount = true;
				dismiss();
			},
			closeTab,
			// A fast tap commits on mount only where releasing the modifier
			// still commits; sticky mode waits for an explicit pick.
			!modifiersHeld && switcherCommitsOnRelease(stayOpen),
			createTab,
		);
		if (closedDuringMount) currentCleanup = null;
	};

	const open = async () => {
		if (requesting || currentCleanup) return;
		requesting = true;
		try {
			const response = (await ext.runtime.sendMessage({
				type: "tab-switcher:request",
			})) as { payload?: SwitcherPayload } | undefined;
			if (!response?.payload) return;
			mount(response.payload);
			// A mount-time commit (fast tap) already closed the overlay; only
			// register the session when it is actually on screen.
			if (currentCleanup) {
				void ext.runtime.sendMessage({
					type: "tab-switcher:opened",
					windowId: response.payload.windowId,
					activeTabId: response.payload.activeTabId,
				});
			}
		} catch {
			/* The worker may be unavailable; the hotkey simply does nothing. */
		} finally {
			requesting = false;
		}
	};

	const keydown = (event: KeyboardEvent) => {
		if (event.key in MODIFIER_EVENT_KEYS) heldModifiers.add(event.key);
		if (currentCleanup || event.repeat) return;
		if (matchShortcut(event, combo)) {
			event.preventDefault();
			event.stopPropagation();
			void open();
		}
	};
	const keyup = (event: KeyboardEvent) => {
		if (event.key in MODIFIER_EVENT_KEYS) heldModifiers.delete(event.key);
	};
	document.addEventListener("keydown", keydown, true);
	document.addEventListener("keyup", keyup, true);

	const onMessage = (message: unknown) => {
		const update = message as {
			type?: string;
			payload?: SwitcherPayload;
		} | null;
		if (
			update?.type !== "tab-switcher:update" ||
			!update.payload ||
			!currentCleanup
		)
			return;
		suppressClosed = true;
		currentCleanup();
		suppressClosed = false;
		mount(update.payload);
	};
	ext.runtime.onMessage.addListener(onMessage);

	return () => {
		document.removeEventListener("keydown", keydown, true);
		document.removeEventListener("keyup", keyup, true);
		ext.storage.onChanged.removeListener(onChanged);
		ext.runtime.onMessage.removeListener(onMessage);
		currentCleanup?.();
		currentCleanup = null;
	};
}

/** Content-script entry: own the hotkey and render the overlay in the page. */
export function installTabSwitcherReceiver(): void {
	installTabSwitcherHotkey();
}
