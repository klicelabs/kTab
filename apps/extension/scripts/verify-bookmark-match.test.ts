import { expect, test } from "bun:test";
import {
	findBookmarkInFolder,
	findBookmarksByDomain,
	findBookmarksWithoutScreenshot,
	isThumbnailCaptureUrl,
} from "../src/lib/bookmark-match";
import type { Card } from "../src/types";

function card(
	id: string,
	url: string,
	folderId = "folder-1",
	thumbId: string | null = null,
): Card {
	return {
		id,
		folderId,
		title: id,
		url,
		favicon: null,
		thumbId,
		order: 0,
	};
}

test("findBookmarkInFolder only reuses an exact URL in the same destination", () => {
	const saved = card("saved", "https://example.com/article/1");
	const cards = [saved, card("other-folder", saved.url, "folder-2")];

	expect(findBookmarkInFolder(cards, "folder-1", saved.url)?.id).toBe("saved");
	expect(findBookmarkInFolder(cards, "folder-2", saved.url)?.id).toBe(
		"other-folder",
	);
	expect(
		findBookmarkInFolder(cards, "folder-1", "https://example.com/article/2"),
	).toBeUndefined();
	expect(
		findBookmarkInFolder(
			cards,
			"folder-1",
			"https://example.com/article/1?ref=home",
		),
	).toBeUndefined();
	expect(
		findBookmarkInFolder(
			cards,
			"folder-1",
			"https://example.com/article/1#comments",
		),
	).toBeUndefined();
});

test("bookmark URL matching only normalizes safe browser serialization", () => {
	const saved = card("saved", "https://example.com");

	expect(
		findBookmarkInFolder([saved], "folder-1", "https://example.com/")?.id,
	).toBe("saved");
	expect(
		findBookmarkInFolder(
			[card("port", "https://example.com:443/path/")],
			"folder-1",
			"https://example.com/path",
		)?.id,
	).toBe("port");
});

test("navigation matching ignores cards that already have a screenshot", () => {
	const missing = card("missing", "https://example.com");
	const complete = card(
		"complete",
		"https://example.com",
		"folder-1",
		"thumb-1",
	);

	expect(
		findBookmarksWithoutScreenshot(
			[missing, complete],
			["https://example.com/", "https://example.com/home"],
		).map((item) => item.id),
	).toEqual(["missing"]);
});

test("auto-capture domain match falls back across scheme and www upgrades", () => {
	const savedHttp = card("saved-http", "http://example.com/article");
	const savedWww = card("saved-www", "https://www.example.org/article");
	const cards = [savedHttp, savedWww, card("other", "https://other.net/")];

	// HTTPS-First upgrade: http card, https visit.
	expect(
		findBookmarksByDomain(cards, ["https://example.com/other"]).map(
			(item) => item.id,
		),
	).toEqual(["saved-http"]);
	// www redirect: https://www visited for a bare-host card and vice versa.
	expect(
		findBookmarksByDomain(cards, ["https://www.example.com/"]).map(
			(item) => item.id,
		),
	).toEqual(["saved-http"]);
	expect(
		findBookmarksByDomain(cards, ["http://example.org/article"]).map(
			(item) => item.id,
		),
	).toEqual(["saved-www"]);
	// Exact-origin matches still win over the fallback when both exist.
	const both = [
		card("exact", "https://www.example.com/a"),
		card("fallback", "http://example.com/b"),
	];
	expect(
		findBookmarksByDomain(both, ["https://www.example.com/c"]).map(
			(item) => item.id,
		),
	).toEqual(["exact"]);
	// Other subdomains and non-default ports stay distinct.
	expect(findBookmarksByDomain(cards, ["https://sub.example.com/"])).toEqual(
		[],
	);
	expect(
		findBookmarksByDomain(cards, ["https://example.com:8443/"]),
	).toEqual([]);
	// Cards that already have a thumbnail never match in either pass.
	const thumbed = card("thumbed", "http://example.com/a", "folder-1", "thumb-1");
	expect(findBookmarksByDomain([thumbed], ["https://www.example.com/"])).toEqual(
		[],
	);
});

test("automatic thumbnail capture accepts only ordinary web URLs", () => {
	expect(isThumbnailCaptureUrl("https://example.com/path")).toBe(true);
	expect(isThumbnailCaptureUrl("http://example.com")).toBe(true);
	for (const url of [
		"chrome://settings",
		"about:blank",
		"moz-extension://abc/newtab.html",
		"data:text/html,hello",
		"file:///tmp/example.html",
		"not-a-url",
	]) {
		expect(isThumbnailCaptureUrl(url)).toBe(false);
	}
});
