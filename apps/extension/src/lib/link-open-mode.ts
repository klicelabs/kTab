import type { LinkOpenMode } from "../types";

/**
 * Mobile app-vs-browser link opening: one preference, resolved in one place.
 *
 * "app" is the shipped behavior everywhere: the URL navigates exactly as
 * saved and Android may hand a verified App Link to the installed app.
 * "browser" keeps the link in this browser on Android by rewriting the
 * http(s) URL to an `intent://` URI pinned to this browser's own package —
 * the only mechanism a web page has to naming the browser as the handler.
 * It applies only where the package is known from the user agent; outside
 * Android, or where the package is unknown, the URL is left untouched, so
 * desktop behavior is identical in both modes and an unknown browser never
 * gets an intent it cannot honor. A fragment cannot ride inside an intent
 * URI (the `#Intent;…` suffix owns the fragment), so URLs with one also stay
 * plain rather than silently losing the fragment — the browser's own
 * App Link handling still governs those.
 *
 * Every opening surface (dial cards, quick links, unified search) resolves
 * through here. Anchor surfaces keep native navigation with the resolved
 * href, so dnd-kit click-vs-drag suppression and the press-swallow in the
 * quick-link rail apply unchanged; they only arm the fallback below.
 * Imperative surfaces call `openLinkWithMode`, which opens the resolved
 * href through the caller's own opener.
 */

/**
 * How long a forced-browser intent gets to take the foreground before we
 * conclude nothing honored it: a taken intent hides or blurs this page
 * almost immediately, so a still-visible page after this delay means the
 * intent was refused and the plain browser URL should open instead.
 */
export const LINK_INTENT_FALLBACK_MS = 1500;

/** Coerce a stored value to a valid mode, falling back when unknown. */
export function normalizeLinkOpenMode(
	value: unknown,
	fallback: LinkOpenMode,
): LinkOpenMode {
	if (value === "app" || value === "browser") return value;
	return fallback;
}

/**
 * The Android package of the browser named by this user agent, or null when
 * the UA is not Android or names no known browser. A null result means
 * "leave the URL plain" — never guess a package, because a wrong intent
 * strands the user on an error page instead of opening anything.
 */
export function browserPackageForUserAgent(userAgent: string): string | null {
	if (!/Android/i.test(userAgent)) return null;
	// Forks carry a Chrome token too, so the specific browsers win first.
	if (/Vivaldi\//i.test(userAgent)) return "com.vivaldi.browser";
	if (/SamsungBrowser\//i.test(userAgent))
		return "com.sec.android.app.sbrowser";
	if (/EdgA\//i.test(userAgent)) return "com.microsoft.emmx";
	if (/Brave\//i.test(userAgent)) return "com.brave.browser";
	if (/Firefox\//i.test(userAgent)) return "org.mozilla.firefox";
	if (/Chrome\//i.test(userAgent)) return "com.android.chrome";
	return null;
}

export interface ResolvedLinkOpen {
	/** The href to navigate to: the intent URI when forcing the browser. */
	href: string;
	/** True when `href` is an intent URI pinned to this browser. */
	forceBrowser: boolean;
	/** The URL as saved — the fallback target when the intent is refused. */
	originalUrl: string;
}

/**
 * Resolve `url` under `mode` for the given user agent. Anything that is not
 * a plain http(s) URL without a fragment passes through unchanged in both
 * modes: custom schemes already name their app, and a fragment cannot be
 * represented inside an intent URI.
 */
export function resolveLinkOpen(
	mode: LinkOpenMode,
	url: string,
	userAgent: string,
): ResolvedLinkOpen {
	const unchanged: ResolvedLinkOpen = {
		href: url,
		forceBrowser: false,
		originalUrl: url,
	};
	if (mode !== "browser") return unchanged;
	const browserPackage = browserPackageForUserAgent(userAgent);
	if (!browserPackage) return unchanged;
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return unchanged;
	}
	const scheme = parsed.protocol.slice(0, -1);
	if (scheme !== "http" && scheme !== "https") return unchanged;
	if (parsed.hash) return unchanged;
	return {
		href: `intent://${parsed.host}${parsed.pathname}${parsed.search}#Intent;scheme=${scheme};package=${browserPackage};end`,
		forceBrowser: true,
		originalUrl: url,
	};
}

export interface LinkOpenFallbackEnv {
	setTimeout(callback: () => void, delayMs: number): unknown;
	clearTimeout(handle: unknown): void;
	/** Register the one-shot "user left this page" signal (blur or hidden). */
	onLeave(callback: () => void): void;
	/** True while this page is still the visible, focused one. */
	isStillHere(): boolean;
	openFallback(url: string): void;
}

/**
 * After a forced-browser intent, open the plain URL if this page is still
 * here once the grace delay passes. A taken intent blurs or hides the page
 * (see `onLeave`), which cancels; anything left visible was refused.
 */
export function scheduleIntentFallback(
	url: string,
	env: LinkOpenFallbackEnv,
	delayMs: number = LINK_INTENT_FALLBACK_MS,
): void {
	let settled = false;
	const timer = env.setTimeout(() => {
		if (settled) return;
		settled = true;
		if (env.isStillHere()) env.openFallback(url);
	}, delayMs);
	env.onLeave(() => {
		if (settled) return;
		settled = true;
		env.clearTimeout(timer);
	});
}

/** The real fallback environment: blur/hidden cancel, visibility decides. */
export function browserLinkOpenEnv(
	openFallback: (url: string) => void,
): LinkOpenFallbackEnv {
	const win = typeof window !== "undefined" ? window : undefined;
	return {
		setTimeout: (callback, delayMs) =>
			(win ?? globalThis).setTimeout(callback, delayMs),
		clearTimeout: (handle) =>
			(win ?? globalThis).clearTimeout(handle as ReturnType<typeof setTimeout>),
		onLeave: (callback) => {
			if (!win || typeof document === "undefined") return;
			win.addEventListener("blur", callback, { once: true });
			document.addEventListener(
				"visibilitychange",
				() => {
					if (document.visibilityState === "hidden") callback();
				},
				{ once: true },
			);
		},
		isStillHere: () =>
			win !== undefined &&
			typeof document !== "undefined" &&
			document.visibilityState === "visible" &&
			document.hasFocus(),
		openFallback,
	};
}

function currentUserAgent(userAgent: string | undefined): string {
	if (userAgent !== undefined) return userAgent;
	return typeof navigator !== "undefined" ? navigator.userAgent : "";
}

/**
 * Arm the refused-intent fallback for a resolution that forced the browser.
 * Anchor surfaces call this from their click handler after letting native
 * navigation (and every upstream suppression) run: arming only schedules a
 * rescue, it never opens anything by itself.
 */
export function armLinkOpenFallback(
	resolved: ResolvedLinkOpen,
	openPlain: (url: string) => void,
): void {
	if (!resolved.forceBrowser) return;
	scheduleIntentFallback(resolved.originalUrl, browserLinkOpenEnv(openPlain));
}

export type LinkOpenTarget = "_blank" | "_self";

/**
 * Imperative opening for menu/search actions: open the resolved href
 * through the caller's own opener (preserving its current plain-URL
 * mechanics), and arm the fallback when the browser was forced.
 */
export function openLinkWithMode(
	mode: LinkOpenMode,
	url: string,
	openInNewTab: boolean,
	openPlain: (url: string, target: LinkOpenTarget) => void,
	userAgent?: string,
): ResolvedLinkOpen {
	const resolved = resolveLinkOpen(mode, url, currentUserAgent(userAgent));
	const target: LinkOpenTarget = openInNewTab ? "_blank" : "_self";
	openPlain(resolved.href, target);
	if (resolved.forceBrowser) {
		scheduleIntentFallback(
			resolved.originalUrl,
			browserLinkOpenEnv((fallbackUrl) => openPlain(fallbackUrl, target)),
		);
	}
	return resolved;
}
