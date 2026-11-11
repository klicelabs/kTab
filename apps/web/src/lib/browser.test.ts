import { describe, expect, test } from "bun:test";

import {
	BROWSER_ORDER,
	detectBrowserId,
	isMobileBrowser,
	readBrowserOverride,
	writeBrowserOverride,
} from "./browser";
import {
	GITHUB_URL,
	INSTALL_TARGETS,
	installCtaNote,
	resolveInstallCta,
} from "./install";

/**
 * Real user-agent strings. Edge's UA carries Chrome/ and Safari/, which is
 * exactly the case the detection order exists to protect.
 */
const UA = {
	chromeWindows:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
	chromeMac:
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
	edgeWindows:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
	edgeMac:
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
	firefoxWindows:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0",
	firefoxMac:
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:143.0) Gecko/20100101 Firefox/143.0",
	safariMac:
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
	chromeIos:
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.0.0 Mobile/15E148 Safari/604.1",
	firefoxIos:
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/143.0 Mobile/15E148 Safari/605.1.15",
	edgeIos:
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/141.0 Mobile/15E148 Safari/605.1.15",
	opera:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 OPR/120.0.0.0",
	vivaldi:
		"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Vivaldi/7.5.3735.44",
} as const;

describe("detectBrowserId", () => {
	test("detects Chrome from its UA", () => {
		expect(detectBrowserId(UA.chromeWindows)).toBe("chrome");
		expect(detectBrowserId(UA.chromeMac)).toBe("chrome");
	});

	test("detects Edge before Chrome", () => {
		expect(detectBrowserId(UA.edgeWindows)).toBe("edge");
		expect(detectBrowserId(UA.edgeMac)).toBe("edge");
	});

	test("detects Edge on iOS", () => {
		expect(detectBrowserId(UA.edgeIos)).toBe("edge");
	});

	test("detects Firefox from its UA", () => {
		expect(detectBrowserId(UA.firefoxWindows)).toBe("firefox");
		expect(detectBrowserId(UA.firefoxMac)).toBe("firefox");
	});

	test("detects Firefox on iOS", () => {
		expect(detectBrowserId(UA.firefoxIos)).toBe("firefox");
	});

	test("detects Safari only when the Version token is present", () => {
		expect(detectBrowserId(UA.safariMac)).toBe("safari");
	});

	test("detects Chrome on iOS without confusing it with Safari", () => {
		expect(detectBrowserId(UA.chromeIos)).toBe("chrome");
	});

	test("treats headless Chrome as Chrome", () => {
		expect(
			detectBrowserId(
				"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/141.0.0.0 Safari/537.36",
			),
		).toBe("chrome");
	});

	test("classifies Chromium forks with their own token as other", () => {
		expect(detectBrowserId(UA.opera)).toBe("other");
		expect(detectBrowserId(UA.vivaldi)).toBe("other");
	});

	test("returns other for empty or unknown input", () => {
		expect(detectBrowserId("")).toBe("other");
		expect(detectBrowserId(null)).toBe("other");
		expect(detectBrowserId(undefined)).toBe("other");
		expect(detectBrowserId("SomeCrawler/1.0")).toBe("other");
	});

	test("prefers Client Hints brands over the frozen UA", () => {
		const chromeBrands = [
			{ brand: "Chromium", version: "141" },
			{ brand: "Google Chrome", version: "141" },
			{ brand: "Not A(Brand", version: "24" },
		];
		expect(detectBrowserId(UA.chromeWindows, chromeBrands)).toBe("chrome");

		const edgeBrands = [
			{ brand: "Chromium", version: "141" },
			{ brand: "Microsoft Edge", version: "141" },
			{ brand: "Not A(Brand", version: "24" },
		];
		expect(detectBrowserId(UA.chromeWindows, edgeBrands)).toBe("edge");
	});

	test("ignores greased brand entries alone", () => {
		const greaseOnly = [{ brand: "Not A(Brand", version: "24" }];
		expect(detectBrowserId(UA.chromeWindows, greaseOnly)).toBe("chrome");
	});
});

describe("isMobileBrowser", () => {
	test("flags phones and tablets", () => {
		expect(isMobileBrowser(UA.chromeIos)).toBe(true);
		expect(
			isMobileBrowser(
				"Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
			),
		).toBe(true);
	});

	test("does not flag desktop user agents", () => {
		expect(isMobileBrowser(UA.chromeWindows)).toBe(false);
		expect(isMobileBrowser(UA.safariMac)).toBe(false);
	});
});

describe("session override", () => {
	function memoryStorage(initial: Record<string, string> = {}) {
		const data = new Map(Object.entries(initial));
		return {
			getItem: (key: string) => data.get(key) ?? null,
			setItem: (key: string, value: string) => {
				data.set(key, value);
			},
			removeItem: (key: string) => {
				data.delete(key);
			},
			has: (key: string) => data.has(key),
		};
	}

	test("round-trips a valid override", () => {
		const storage = memoryStorage();
		writeBrowserOverride(storage, "firefox");
		expect(readBrowserOverride(storage)).toBe("firefox");
		writeBrowserOverride(storage, null);
		expect(readBrowserOverride(storage)).toBeNull();
	});

	test("rejects unknown stored values", () => {
		const storage = memoryStorage({ "ktab:browser-override": "netscape" });
		expect(readBrowserOverride(storage)).toBeNull();
	});

	test("clears instead of storing the generic other id", () => {
		const storage = memoryStorage();
		writeBrowserOverride(storage, "chrome");
		writeBrowserOverride(storage, "other");
		expect(storage.has("ktab:browser-override")).toBe(false);
	});

	test("tolerates missing storage", () => {
		expect(readBrowserOverride(null)).toBeNull();
		expect(() => writeBrowserOverride(null, "chrome")).not.toThrow();
	});

	test("tolerates a storage that throws", () => {
		const hostile = {
			getItem: () => {
				throw new Error("denied");
			},
			setItem: () => {
				throw new Error("denied");
			},
			removeItem: () => {
				throw new Error("denied");
			},
		};
		expect(readBrowserOverride(hostile)).toBeNull();
		expect(() => writeBrowserOverride(hostile, "chrome")).not.toThrow();
	});
});

describe("resolveInstallCta", () => {
	test("every selectable browser has a target", () => {
		for (const browser of BROWSER_ORDER) {
			expect(INSTALL_TARGETS[browser]).toBeDefined();
		}
	});

	test("shows coming soon while no store URL is configured", () => {
		const cta = resolveInstallCta("chrome");
		expect(cta.label).toBe("Coming soon");
		expect(cta.availability).toBe("coming-soon");
		expect(cta.href).toBe(GITHUB_URL);
		expect(cta.storeName).toBe("Chrome Web Store");
	});

	test("turns into Add to Chrome once a real listing URL exists", () => {
		const target = INSTALL_TARGETS.chrome as { url: string | null };
		const original = target.url;
		target.url = "https://chromewebstore.google.com/detail/ktab/example";
		try {
			const cta = resolveInstallCta("chrome");
			expect(cta.label).toBe("Add to Chrome");
			expect(cta.availability).toBe("available");
			expect(cta.href).toBe(
				"https://chromewebstore.google.com/detail/ktab/example",
			);
			expect(installCtaNote(cta)).toBe("Chrome Web Store");
		} finally {
			target.url = original;
		}
	});

	test("offers Firefox its own label and store", () => {
		const target = INSTALL_TARGETS.firefox as { url: string | null };
		const original = target.url;
		target.url = "https://addons.mozilla.org/firefox/addon/ktab/";
		try {
			const cta = resolveInstallCta("firefox");
			expect(cta.label).toBe("Add to Firefox");
			expect(installCtaNote(cta)).toBe("Firefox Add-ons");
		} finally {
			target.url = original;
		}
	});

	test("degrades to a desktop-only state on phones", () => {
		const cta = resolveInstallCta("chrome", { mobile: true });
		expect(cta.label).toBe("Available on desktop");
		expect(cta.availability).toBe("desktop-only");
	});

	test("keeps Safari and Edge honest", () => {
		for (const browser of ["safari", "edge"] as const) {
			const cta = resolveInstallCta(browser);
			expect(cta.availability).toBe("coming-soon");
			expect(cta.href).toBe(GITHUB_URL);
		}
	});
});
