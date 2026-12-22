/**
 * Mobile app-vs-browser link opening: storage normalization (default
 * "app"), the pure resolver (app keeps the URL, browser pins an intent to
 * the known Android browser package, desktop/unknown/fragment URLs stay
 * plain), the refused-intent fallback schedule, and the imperative opener.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { DEFAULT_SETTINGS } from "../src/lib/constants";
import {
	browserPackageForUserAgent,
	type LinkOpenFallbackEnv,
	normalizeLinkOpenMode,
	openLinkWithMode,
	resolveLinkOpen,
	scheduleIntentFallback,
} from "../src/lib/link-open-mode";
import { normalizeState } from "../src/lib/storage";

const VIVALDI_ANDROID =
	"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 Vivaldi/7.9";
const CHROME_ANDROID =
	"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const FIREFOX_ANDROID =
	"Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0";
const SAMSUNG_ANDROID =
	"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36 SamsungBrowser/27.0";
const UNKNOWN_ANDROID =
	"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36";
const DESKTOP_CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const YOUTUBE = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s";

test("mode normalization: known values pass, unknown falls back to the default", () => {
	expect(normalizeLinkOpenMode("app", "browser")).toBe("app");
	expect(normalizeLinkOpenMode("browser", "app")).toBe("browser");
	expect(normalizeLinkOpenMode("sideways", "app")).toBe("app");
	expect(normalizeLinkOpenMode(undefined, "app")).toBe("app");
	expect(normalizeLinkOpenMode(null, "browser")).toBe("browser");
	expect(normalizeLinkOpenMode(42, "app")).toBe("app");
});

test("the shipped default is app mode", () => {
	expect(DEFAULT_SETTINGS.linkOpenMode).toBe("app");
});

test("stored settings normalize the mode, legacy payloads default to app", () => {
	const base = {
		folders: [{ id: "home", name: "Home", order: 0, parentId: null }],
		cards: [],
		activeFolderId: "home",
	};
	const browser = normalizeState({
		...base,
		settings: { ...DEFAULT_SETTINGS, linkOpenMode: "browser" },
	});
	expect(browser.settings.linkOpenMode).toBe("browser");
	const legacy = normalizeState({
		...base,
		settings: { linkOpenMode: undefined },
	});
	expect(legacy.settings.linkOpenMode).toBe("app");
	const garbage = normalizeState({
		...base,
		settings: { ...DEFAULT_SETTINGS, linkOpenMode: "sideways" },
	});
	expect(garbage.settings.linkOpenMode).toBe("app");
});

test("browser package detection: known Android browsers, null elsewhere", () => {
	expect(browserPackageForUserAgent(VIVALDI_ANDROID)).toBe(
		"com.vivaldi.browser",
	);
	expect(browserPackageForUserAgent(CHROME_ANDROID)).toBe("com.android.chrome");
	expect(browserPackageForUserAgent(FIREFOX_ANDROID)).toBe(
		"org.mozilla.firefox",
	);
	expect(browserPackageForUserAgent(SAMSUNG_ANDROID)).toBe(
		"com.sec.android.app.sbrowser",
	);
	// Unknown Android UA and every desktop UA: never guess a package.
	expect(browserPackageForUserAgent(UNKNOWN_ANDROID)).toBeNull();
	expect(browserPackageForUserAgent(DESKTOP_CHROME)).toBeNull();
	expect(browserPackageForUserAgent("")).toBeNull();
});

test("app mode never rewrites the URL, on any platform", () => {
	for (const ua of [VIVALDI_ANDROID, FIREFOX_ANDROID, DESKTOP_CHROME]) {
		const resolved = resolveLinkOpen("app", YOUTUBE, ua);
		expect(resolved.href).toBe(YOUTUBE);
		expect(resolved.forceBrowser).toBe(false);
		expect(resolved.originalUrl).toBe(YOUTUBE);
	}
});

test("browser mode pins the current browser on known Android browsers", () => {
	const vivaldi = resolveLinkOpen("browser", YOUTUBE, VIVALDI_ANDROID);
	expect(vivaldi.forceBrowser).toBe(true);
	expect(vivaldi.href).toBe(
		"intent://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s#Intent;scheme=https;package=com.vivaldi.browser;end",
	);
	const chrome = resolveLinkOpen("browser", YOUTUBE, CHROME_ANDROID);
	expect(chrome.href).toContain("package=com.android.chrome;end");
	const firefox = resolveLinkOpen("browser", YOUTUBE, FIREFOX_ANDROID);
	expect(firefox.href).toContain("package=org.mozilla.firefox;end");
	// Root URLs keep the bare host and slash path intact.
	const root = resolveLinkOpen(
		"browser",
		"https://www.youtube.com",
		CHROME_ANDROID,
	);
	expect(root.href).toBe(
		"intent://www.youtube.com/#Intent;scheme=https;package=com.android.chrome;end",
	);
});

test("browser mode leaves desktop, unknown Android, fragments and non-http URLs plain", () => {
	const desktop = resolveLinkOpen("browser", YOUTUBE, DESKTOP_CHROME);
	expect(desktop).toEqual({
		href: YOUTUBE,
		forceBrowser: false,
		originalUrl: YOUTUBE,
	});
	expect(
		resolveLinkOpen("browser", YOUTUBE, UNKNOWN_ANDROID).forceBrowser,
	).toBe(false);
	// A fragment cannot ride inside an intent URI; keep it rather than lose it.
	const withFragment = "https://example.com/app#/watch/1";
	expect(resolveLinkOpen("browser", withFragment, CHROME_ANDROID)).toEqual({
		href: withFragment,
		forceBrowser: false,
		originalUrl: withFragment,
	});
	for (const url of ["mailto:a@b.com", "tel:+123", "not a url", ""]) {
		expect(resolveLinkOpen("browser", url, CHROME_ANDROID).href).toBe(url);
		expect(resolveLinkOpen("browser", url, CHROME_ANDROID).forceBrowser).toBe(
			false,
		);
	}
});

function fakeFallbackEnv(stillHere: boolean) {
	const timers: { callback: () => void; cleared: boolean }[] = [];
	const leaveCallbacks: (() => void)[] = [];
	const opened: string[] = [];
	const env: LinkOpenFallbackEnv = {
		setTimeout: (callback) => {
			const timer = { callback, cleared: false };
			timers.push(timer);
			return timer;
		},
		clearTimeout: (handle) => {
			(handle as { cleared: boolean }).cleared = true;
		},
		onLeave: (callback) => leaveCallbacks.push(callback),
		isStillHere: () => stillHere,
		openFallback: (url) => opened.push(url),
	};
	return { env, timers, leaveCallbacks, opened };
}

test("fallback: still visible after the delay opens the plain URL", () => {
	const { env, timers, opened } = fakeFallbackEnv(true);
	scheduleIntentFallback(YOUTUBE, env);
	expect(timers).toHaveLength(1);
	timers[0].callback();
	expect(opened).toEqual([YOUTUBE]);
});

test("fallback: a taken intent (leave signal) cancels the timer", () => {
	const { env, timers, leaveCallbacks, opened } = fakeFallbackEnv(true);
	scheduleIntentFallback(YOUTUBE, env);
	for (const callback of leaveCallbacks) callback();
	expect(timers[0].cleared).toBe(true);
	timers[0].callback();
	expect(opened).toEqual([]);
});

test("fallback: a vanished page (not still here) opens nothing", () => {
	const { env, timers, opened } = fakeFallbackEnv(false);
	scheduleIntentFallback(YOUTUBE, env);
	timers[0].callback();
	expect(opened).toEqual([]);
});

test("imperative opener: app mode passes the saved URL and target through", () => {
	const calls: [string, string][] = [];
	const resolved = openLinkWithMode(
		"app",
		YOUTUBE,
		true,
		(url, target) => calls.push([url, target]),
		CHROME_ANDROID,
	);
	expect(resolved.forceBrowser).toBe(false);
	expect(calls).toEqual([[YOUTUBE, "_blank"]]);
});

test("imperative opener: desktop browser mode is unchanged", () => {
	const calls: [string, string][] = [];
	openLinkWithMode(
		"browser",
		YOUTUBE,
		false,
		(url, target) => calls.push([url, target]),
		DESKTOP_CHROME,
	);
	expect(calls).toEqual([[YOUTUBE, "_self"]]);
});
