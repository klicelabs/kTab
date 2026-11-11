/**
 * Install destinations, in one place.
 *
 * The store URLs are the only values a launch needs to change: set
 * `chrome.url` / `firefox.url` to the live listing and the primary CTA turns
 * from an honest "Coming soon" into "Add to Chrome" / "Add to Firefox" with
 * no other edits. Until then every CTA points at the public repository, which
 * is the one destination that genuinely exists.
 *
 * No invented store links: a `null` URL renders the coming-soon state.
 */

import type { BrowserId } from "./browser";

export const GITHUB_URL = "https://github.com/klicelabs/kTab";
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;
export const GITHUB_RELEASES_URL = `${GITHUB_URL}/releases`;
export const GITHUB_ORG_URL = "https://github.com/klicelabs";

export type InstallAvailability = "available" | "coming-soon" | "desktop-only";

export interface InstallTarget {
	readonly id: BrowserId;
	readonly name: string;
	readonly storeName: string | null;
	/** Live listing URL. Stays `null` until the store listing exists. */
	readonly url: string | null;
}

export const INSTALL_TARGETS: Record<BrowserId, InstallTarget> = {
	chrome: {
		id: "chrome",
		name: "Chrome",
		storeName: "Chrome Web Store",
		url: null,
	},
	firefox: {
		id: "firefox",
		name: "Firefox",
		storeName: "Firefox Add-ons",
		url: null,
	},
	safari: {
		id: "safari",
		name: "Safari",
		storeName: null,
		url: null,
	},
	edge: {
		id: "edge",
		name: "Edge",
		storeName: null,
		url: null,
	},
	other: {
		id: "other",
		name: "your browser",
		storeName: null,
		url: null,
	},
};

export interface InstallCta {
	readonly browser: BrowserId;
	readonly label: string;
	readonly availability: InstallAvailability;
	readonly href: string;
	readonly storeName: string | null;
	readonly external: boolean;
}

/**
 * The primary CTA for a browser.
 *
 * A store URL is the only thing that makes an "Add to …" label truthful. When
 * it is missing the CTA says "Coming soon" and links to the repository.
 * Phones and tablets get a desktop-only state instead: no mobile browser can
 * install an extension.
 */
export function resolveInstallCta(
	browser: BrowserId,
	options: { mobile?: boolean } = {},
): InstallCta {
	const target = INSTALL_TARGETS[browser];
	const external = true;

	if (target.url) {
		return {
			browser,
			label: `Add to ${target.name}`,
			availability: "available",
			href: target.url,
			storeName: target.storeName,
			external,
		};
	}

	if (options.mobile && (browser === "chrome" || browser === "firefox")) {
		return {
			browser,
			label: "Available on desktop",
			availability: "desktop-only",
			href: GITHUB_URL,
			storeName: target.storeName,
			external,
		};
	}

	return {
		browser,
		label: "Coming soon",
		availability: "coming-soon",
		href: GITHUB_URL,
		storeName: target.storeName,
		external,
	};
}

/** Supporting line under the CTA, kept honest per state. */
export function installCtaNote(cta: InstallCta): string {
	switch (cta.availability) {
		case "available":
			return cta.storeName ?? "Store listing";
		case "desktop-only":
			return "Extensions run in desktop browsers";
		case "coming-soon":
			return cta.storeName
				? `${cta.storeName} — in preparation`
				: "Follow the launch on GitHub";
	}
}
