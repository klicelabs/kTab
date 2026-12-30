import type { Card } from "../types";
import {
	autoCaptureHostKey,
	canonicalizeForAutoCapture,
	canonicalUrl,
	isAbsoluteHttpUrl,
} from "./url";

/** Automatic screenshots only support ordinary web pages. */
export function isThumbnailCaptureUrl(rawUrl: string): boolean {
	return isAbsoluteHttpUrl(rawUrl);
}

/** Find one bookmark with the same URL in the requested destination. */
export function findBookmarkInFolder(
	cards: readonly Card[],
	folderId: string,
	rawUrl: string,
): Card | undefined {
	const key = canonicalUrl(rawUrl);
	if (!key) return undefined;
	return cards.find(
		(card) => card.folderId === folderId && canonicalUrl(card.url) === key,
	);
}

/**
 * Find thumbnail-less cards whose ORIGIN matches any of the given URLs.
 * This is the on-visit auto-capture matcher: any visit to the same site
 * (any path) refreshes the card. Thumbnail-ed cards never match.
 *
 * Exact-origin matches win. When none match, fall back to the host-only
 * identity (scheme and leading "www." ignored): real visits routinely
 * arrive as https://www.example.com/ for a card saved as
 * http://example.com/ (HTTPS-First upgrades, www redirects), and the
 * saved site is still the site the user is looking at. Other subdomains
 * and non-default ports stay distinct in both passes.
 */
export function findBookmarksByDomain(
	cards: readonly Card[],
	rawUrls: readonly string[],
): Card[] {
	const origins = new Set<string>();
	const hosts = new Set<string>();
	for (const rawUrl of rawUrls) {
		const origin = canonicalizeForAutoCapture(rawUrl);
		if (origin) origins.add(origin);
		const host = autoCaptureHostKey(rawUrl);
		if (host) hosts.add(host);
	}
	if (origins.size === 0) return [];

	const exact = cards.filter(
		(card) =>
			!card.thumbId && origins.has(canonicalizeForAutoCapture(card.url) ?? ""),
	);
	if (exact.length > 0) return exact;

	return cards.filter(
		(card) => !card.thumbId && hosts.has(autoCaptureHostKey(card.url) ?? ""),
	);
}

/** Find screenshot-less bookmarks matching any URL in one navigation. */
export function findBookmarksWithoutScreenshot(
	cards: readonly Card[],
	rawUrls: readonly string[],
): Card[] {
	const keys = new Set<string>();
	for (const rawUrl of rawUrls) {
		const key = canonicalUrl(rawUrl);
		if (key) keys.add(key);
	}
	if (keys.size === 0) return [];

	return cards.filter(
		(card) => !card.thumbId && keys.has(canonicalUrl(card.url) ?? ""),
	);
}
