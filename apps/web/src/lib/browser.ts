/**
 * Browser detection for the install CTA.
 *
 * Pure and dependency-free so it can be unit-tested without a DOM. The
 * client wrapper at the bottom reads `navigator` and session storage; nothing
 * here touches either until that wrapper runs.
 *
 * Ordering is deliberate: Edge's UA contains `Chrome/` and `Safari/`, so it
 * must be identified before either of those checks. The same rule applies to
 * Client Hints brands, where a greased "Not A(Brand" entry and a Chromium
 * entry sit beside the real product name.
 */

export type BrowserId = "chrome" | "firefox" | "safari" | "edge" | "other";

export interface UserAgentBrand {
	readonly brand: string;
	readonly version: string;
}

/** Every browser the selector offers, in display order. */
export const BROWSER_ORDER: readonly BrowserId[] = [
	"chrome",
	"firefox",
	"safari",
	"edge",
];

export const BROWSER_NAMES: Record<BrowserId, string> = {
	chrome: "Chrome",
	firefox: "Firefox",
	safari: "Safari",
	edge: "Edge",
	other: "your browser",
};

const EDGE_TOKEN = /\bEdg(?:e|A|iOS)?\//i;
const FIREFOX_TOKEN = /\b(?:Firefox|FxiOS)\//i;
const CHROME_TOKEN = /\b(?:HeadlessChrome|Chrome|Chromium|CriOS)\//i;
const SAFARI_TOKEN = /\bSafari\//i;
const SAFARI_VERSION_TOKEN = /\bVersion\//i;
const OPERA_TOKEN = /\b(?:OPR|Opera)\//i;
const VIVALDI_TOKEN = /\bVivaldi\//i;
const GREASE_TOKEN = /not.?a.?brand/i;

/**
 * Detect the browser from a user-agent string and, when available, Client
 * Hints brands.
 *
 * Client Hints take precedence for Chromium-family browsers because the UA
 * string is frozen and increasingly ambiguous. Edge is always resolved before
 * Chrome.
 */
export function detectBrowserId(
	userAgent: string | null | undefined,
	brands?: readonly UserAgentBrand[] | null,
): BrowserId {
	const ua = userAgent ?? "";

	// Edge first: its UA also carries Chrome/ and Safari/ tokens.
	if (EDGE_TOKEN.test(ua)) return "edge";
	if (FIREFOX_TOKEN.test(ua)) return "firefox";

	if (brands && brands.length > 0) {
		const named = brands.filter((entry) => !GREASE_TOKEN.test(entry.brand));
		if (named.some((entry) => /Microsoft Edge/i.test(entry.brand))) {
			return "edge";
		}
		if (named.some((entry) => /Google Chrome/i.test(entry.brand))) {
			return "chrome";
		}
	}

	// Chromium forks that ship their own token are not Chrome. They are also
	// not browsers we can honestly promise a store listing for.
	if (OPERA_TOKEN.test(ua) || VIVALDI_TOKEN.test(ua)) return "other";

	if (CHROME_TOKEN.test(ua)) return "chrome";

	// Safari is the only remaining engine that carries Safari/ plus a separate
	// Version/ token; every other WebKit shell lacks it.
	if (SAFARI_TOKEN.test(ua) && SAFARI_VERSION_TOKEN.test(ua)) return "safari";

	return "other";
}

/** Phones and tablets cannot install browser extensions. */
export function isMobileBrowser(userAgent: string | null | undefined): boolean {
	const ua = userAgent ?? "";
	return /\b(?:iPhone|iPad|iPod|Android)\b/i.test(ua);
}

/**
 * The visitor's browser, as resolved on the client.
 *
 * A manual choice from the browser selector wins over detection for the rest
 * of the session (session storage, never a cookie or localStorage).
 */
export interface ResolvedBrowser {
	readonly detected: BrowserId;
	readonly selected: BrowserId;
	readonly overridden: boolean;
	readonly mobile: boolean;
}

const OVERRIDE_KEY = "ktab:browser-override";

function isBrowserId(value: unknown): value is BrowserId {
	return (
		value === "chrome" ||
		value === "firefox" ||
		value === "safari" ||
		value === "edge" ||
		value === "other"
	);
}

/** Read the session override. Accepts any Storage-shaped object for tests. */
export function readBrowserOverride(
	storage: Pick<Storage, "getItem"> | null | undefined,
): BrowserId | null {
	if (!storage) return null;
	try {
		const raw = storage.getItem(OVERRIDE_KEY);
		return isBrowserId(raw) ? raw : null;
	} catch {
		return null;
	}
}

/** Persist (or clear, with `null`) the session override. */
export function writeBrowserOverride(
	storage: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
	browser: BrowserId | null,
): void {
	if (!storage) return;
	try {
		if (browser && browser !== "other") {
			storage.setItem(OVERRIDE_KEY, browser);
		} else {
			storage.removeItem(OVERRIDE_KEY);
		}
	} catch {
		// Session storage can be unavailable (privacy modes, sandboxed frames).
		// Detection still works; the choice simply does not persist.
	}
}

/** Resolve the browser on the client. Call inside an effect, never in render. */
export function resolveBrowser(): ResolvedBrowser {
	if (typeof navigator === "undefined") {
		return {
			detected: "other",
			selected: "other",
			overridden: false,
			mobile: false,
		};
	}

	const hints = (
		navigator as Navigator & {
			userAgentData?: { brands?: readonly UserAgentBrand[] };
		}
	).userAgentData;
	const detected = detectBrowserId(navigator.userAgent, hints?.brands);
	const storage = typeof sessionStorage === "undefined" ? null : sessionStorage;
	const override = readBrowserOverride(storage);

	return {
		detected,
		selected: override ?? detected,
		overridden: override !== null,
		mobile: isMobileBrowser(navigator.userAgent),
	};
}
