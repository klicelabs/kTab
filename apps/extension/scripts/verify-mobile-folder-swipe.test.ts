/**
 * Compact folder swipe (lib/folder-swipe.ts): direction + threshold
 * judgement, neighbour paging without wrap-around, and the blocked-start
 * contract — a touch that begins inside a container with its own horizontal
 * scroll (pill carousel, Quick Links rail, any genuinely sideways-scrolling
 * ancestor), a widget slot, an editable field, or the floating chrome never
 * pages between folders.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import {
	FOLDER_SWIPE_THRESHOLD_PX,
	folderSwipeDirection,
	isFolderSwipeBlockedStart,
	neighborRootId,
} from "../src/lib/folder-swipe";

const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
Object.assign(globalThis, {
	window,
	document: window.document,
	Element: window.Element,
});
// Generic own-scroll detection reads the computed overflow-x; the harness
// keys it off a dataset flag so each element can opt in.
Object.assign(globalThis, {
	getComputedStyle: (element: Element) => ({
		overflowX:
			(element as HTMLElement).dataset?.ownScroll === "true"
				? "auto"
				: "visible",
	}),
});

const document = window.document;

function el(html: string): HTMLElement {
	const host = document.createElement("div");
	host.innerHTML = html;
	document.body.append(host);
	return host.firstElementChild as HTMLElement;
}

function sized(element: HTMLElement, scrollWidth: number, clientWidth: number) {
	Object.defineProperties(element, {
		scrollWidth: { configurable: true, value: scrollWidth },
		clientWidth: { configurable: true, value: clientWidth },
	});
	return element;
}

// ---- Direction judgement --------------------------------------------------

test("swipe left pages next, swipe right pages previous", () => {
	expect(folderSwipeDirection(-120, 0)).toBe("next");
	expect(folderSwipeDirection(120, 0)).toBe("previous");
});

test("short or diagonal travel never pages", () => {
	// Below the threshold: an accidental brush or the start of a scroll.
	expect(folderSwipeDirection(-(FOLDER_SWIPE_THRESHOLD_PX - 1), 0)).toBeNull();
	// At the threshold but mostly vertical: a scroll, not a swipe.
	expect(folderSwipeDirection(-60, 60)).toBeNull();
	expect(folderSwipeDirection(60, -31)).toBeNull();
	// Slightly diagonal but clearly sideways still pages.
	expect(folderSwipeDirection(-60, 30)).toBe("next");
});

// ---- Neighbour paging -----------------------------------------------------

test("neighbour paging steps without wrapping at either end", () => {
	const ids = ["speed-dial", "design", "dev"];
	expect(neighborRootId(ids, "speed-dial", "next")).toBe("design");
	expect(neighborRootId(ids, "design", "previous")).toBe("speed-dial");
	expect(neighborRootId(ids, "speed-dial", "previous")).toBeNull();
	expect(neighborRootId(ids, "dev", "next")).toBeNull();
	expect(neighborRootId(ids, "missing", "next")).toBeNull();
});

// ---- Blocked starts: own horizontal scroll --------------------------------

test("a touch starting on the pill carousel never pages", () => {
	const pill = el(
		'<div data-toolbar-pill-carousel="true"><button type="button">Design</button></div>',
	);
	expect(isFolderSwipeBlockedStart(pill.querySelector("button"), null)).toBe(
		true,
	);
});

test("a touch starting in the Quick Links rail never pages", () => {
	const rail = el(
		'<nav data-quick-links="true"><div><a href="https://example.com">L</a></div></nav>',
	);
	expect(isFolderSwipeBlockedStart(rail.querySelector("a"), null)).toBe(true);
});

test("a touch starting in any sideways-scrolling ancestor never pages", () => {
	const scroller = sized(
		el('<div data-own-scroll="true"><span>chip</span></div>'),
		400,
		200,
	);
	expect(isFolderSwipeBlockedStart(scroller.querySelector("span"), null)).toBe(
		true,
	);
	// A comfortable fit (nothing actually overflows) does not block.
	const fitting = sized(
		el('<div data-own-scroll="true"><span>chip</span></div>'),
		200,
		200,
	);
	expect(isFolderSwipeBlockedStart(fitting.querySelector("span"), null)).toBe(
		false,
	);
});

// ---- Blocked starts: slots, fields, chrome --------------------------------

test("widget slots, editable fields, and floating chrome never page", () => {
	const widget = el(
		'<div data-widget-slot-id="weather"><span>72°</span></div>',
	);
	expect(isFolderSwipeBlockedStart(widget.querySelector("span"), null)).toBe(
		true,
	);
	const field = el('<label><input type="text"></label>');
	expect(isFolderSwipeBlockedStart(field.querySelector("input"), null)).toBe(
		true,
	);
	const trigger = el(
		'<button type="button" data-settings-ui="true">⚙</button>',
	);
	expect(isFolderSwipeBlockedStart(trigger, null)).toBe(true);
	const dialog = el('<div role="dialog"><p>menu</p></div>');
	expect(isFolderSwipeBlockedStart(dialog.querySelector("p"), null)).toBe(true);
});

test("plain page content is free to swipe", () => {
	const card = el(
		'<div class="dial-cell"><a href="https://example.com">Tile</a></div>',
	);
	expect(isFolderSwipeBlockedStart(card.querySelector("a"), card)).toBe(false);
	const blank = el("<main><p>hero</p></main>");
	expect(isFolderSwipeBlockedStart(blank.querySelector("p"), blank)).toBe(
		false,
	);
	expect(isFolderSwipeBlockedStart(null, null)).toBe(true);
});
