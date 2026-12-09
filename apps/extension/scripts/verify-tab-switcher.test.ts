import { expect, test } from "bun:test";
import {
	applyCachedTabPreviews,
	cacheTabPreview,
	cardScrollTop,
	orderTabsByRecency,
	planSwitcherCommit,
	registerTabSwitcherSession,
	removeTabSwitcherSession,
	type SwitcherTab,
	switcherCommitsOnRelease,
	type TabSwitcherSession,
} from "../src/lib/tab-switcher";

const tab = (id: number, active = false): SwitcherTab => ({
	id,
	windowId: 1,
	title: `Tab ${id}`,
	url: `https://example.com/${id}`,
	active,
});

test("tab switcher prioritizes the most recently activated tabs", () => {
	expect(
		orderTabsByRecency([tab(1, true), tab(2), tab(3)], [3, 1, 2]).map(
			(entry) => entry.id,
		),
	).toEqual([3, 1, 2]);
});

test("tab switcher keeps an active tab first when recency is not known", () => {
	expect(
		orderTabsByRecency([tab(1), tab(2, true), tab(3)], []).map(
			(entry) => entry.id,
		),
	).toEqual([2, 1, 3]);
});

test("tab switcher ordering does not mutate the browser query result", () => {
	const input = [tab(1, true), tab(2), tab(3)];
	const ordered = orderTabsByRecency(input, [3, 2, 1]);
	expect(input.map((entry) => entry.id)).toEqual([1, 2, 3]);
	expect(ordered.map((entry) => entry.id)).toEqual([3, 2, 1]);
});

test("tab switcher opened message registers the active tab field consistently", () => {
	const sessions = new Map<number, TabSwitcherSession>();
	expect(registerTabSwitcherSession(sessions, 90, 4, 12)).toBe(true);
	expect(sessions.get(90)).toEqual({ windowId: 4, activeTabId: 12 });
	expect(registerTabSwitcherSession(sessions, -1, 4, 12)).toBe(false);
	expect(removeTabSwitcherSession(sessions, 90)).toBe(true);
	expect(sessions.size).toBe(0);
});

test("tab switcher commits on modifier release only in the default mode", () => {
	expect(switcherCommitsOnRelease("shortcut")).toBe(true);
	expect(switcherCommitsOnRelease("sticky")).toBe(false);
});

test("tab switcher switches tabs and only the trailing card creates one", () => {
	expect(planSwitcherCommit(0, 3)).toBe("activate");
	expect(planSwitcherCommit(2, 3)).toBe("activate");
	// The new-tab card sits one position past the last tab.
	expect(planSwitcherCommit(3, 3)).toBe("create-tab");
});

test("the new-tab card survives closing every open tab", () => {
	expect(planSwitcherCommit(0, 0)).toBe("create-tab");
});

test("cardScrollTop reaches the first card from a deep scroll position", () => {
	// Scrolled far down, the first card (top 10 = grid padding) must come
	// back to scrollTop 0 — never a negative/cut-off position.
	expect(
		cardScrollTop({
			scrollTop: 800,
			clientHeight: 400,
			cardTop: 10,
			cardHeight: 160,
		}),
	).toBe(0);
});

test("cardScrollTop scrolls down just enough for a card below the fold", () => {
	expect(
		cardScrollTop({
			scrollTop: 0,
			clientHeight: 400,
			cardTop: 600,
			cardHeight: 160,
		}),
	).toBe(370); // 600 + 160 - 400 + 10 padding
});

test("cardScrollTop leaves an already visible card untouched", () => {
	expect(
		cardScrollTop({
			scrollTop: 100,
			clientHeight: 400,
			cardTop: 200,
			cardHeight: 160,
		}),
	).toBe(100);
});

test("cardScrollTop aligns the top of a card taller than the viewport", () => {
	expect(
		cardScrollTop({
			scrollTop: 500,
			clientHeight: 300,
			cardTop: 1000,
			cardHeight: 600,
		}),
	).toBe(990);
});

test("cardScrollTop is a no-op without layout (clientHeight 0)", () => {
	expect(
		cardScrollTop({
			scrollTop: 42,
			clientHeight: 0,
			cardTop: 900,
			cardHeight: 160,
		}),
	).toBe(42);
});

test("tab switcher caches only bounded image previews and attaches them by tab", () => {
	const previews = new Map<number, string>();
	expect(cacheTabPreview(previews, 1, "https://example.com/image.png")).toBe(
		false,
	);
	expect(cacheTabPreview(previews, 1, "data:image/jpeg;base64,one")).toBe(true);
	expect(cacheTabPreview(previews, 2, "data:image/jpeg;base64,two")).toBe(true);
	const tabs = [tab(1), tab(2), tab(3)];
	expect(
		applyCachedTabPreviews(tabs, previews).map((entry) => entry.preview),
	).toEqual([
		"data:image/jpeg;base64,one",
		"data:image/jpeg;base64,two",
		undefined,
	]);
	expect(tabs.every((entry) => entry.preview === undefined)).toBe(true);
});
