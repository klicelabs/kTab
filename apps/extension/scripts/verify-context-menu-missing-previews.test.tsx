/**
 * Page context menu: "Refresh missing previews" is a card-mode-only entry.
 *
 * Icon mode shows favicons, never captured previews, so the entry must not
 * appear there even when cards lack thumbId; card mode keeps it and the
 * action still fires. Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const { mock } = await import("bun:test");
mock.module("../src/services/wallpaper", () => ({
	refreshWallpaper: async () => undefined,
}));

const { PageContextMenu } = await import(
	"../src/components/newtab/page-context-menu"
);
const { useSetupStore } = await import("../src/stores/setup-store");
const { DEFAULT_SETUP } = await import("../src/lib/constants");
import type { Card } from "../src/types";

const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
window.matchMedia = () =>
	({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}) as never;

Object.assign(globalThis, {
	window,
	document: window.document,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	ResizeObserver: class {
		observe() {}
		disconnect() {}
		unobserve() {}
	},
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0) as unknown as number,
	cancelAnimationFrame: (handle: number) => clearTimeout(handle),
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let refreshCalls = 0;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='app'></div>";
});

function seed(dialLayout: "card" | "icon", thumbless: number) {
	const cards: Card[] = Array.from({ length: 3 }, (_, i) => ({
		...DEFAULT_SETUP.cards[0],
		id: `card-${i}`,
		title: `Card ${i}`,
		url: `https://example.com/${i}`,
		thumbId: i < 3 - thumbless ? "thumb" : null,
	}));
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		cards,
		settings: { ...DEFAULT_SETUP.settings, dialLayout },
	});}

function Harness() {
	return (
		<PageContextMenu
			onOpenBackgroundSettings={() => undefined}
			onOpenShortcutSettings={() => undefined}
			onAddQuickLink={() => undefined}
			missingPreviewCount={useSetupStore((s) =>
				s.settings.dialLayout === "card"
					? s.cards.filter((c) => !c.thumbId).length
					: 0,
			)}
			onRefreshMissing={() => {
				refreshCalls += 1;
			}}
		>
			<div id="page-surface" />
		</PageContextMenu>
	);
}

async function mount() {
	refreshCalls = 0;
	const mountPoint = document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(<Harness />);
	});
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function dispatch(element: Element, type: string) {
	element.dispatchEvent(
		new window.Event(type, { bubbles: true, cancelable: true }),
	);
}

function menuLabels(): string[] {
	return Array.from(
		document.querySelectorAll(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	).map((item) => (item.textContent ?? "").trim());
}

async function openMenu() {
	const trigger = document.getElementById("page-surface");
	if (!trigger) throw new Error("page surface missing");
	await act(async () => {
		dispatch(trigger, "contextmenu");
		await tick();
	});
}

test("icon mode never offers the missing-preview refresh", async () => {
	seed("icon", 3);
	await mount();
	await openMenu();
	expect(menuLabels()).not.toContain("Refresh missing previews (3)");
});

test("card mode offers the refresh when previews are missing and it fires", async () => {
	seed("card", 3);
	await mount();
	await openMenu();
	const label = "Refresh missing previews (3)";
	expect(menuLabels()).toContain(label);
	const item = Array.from(
		document.querySelectorAll<HTMLElement>(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	).find((button) => (button.textContent ?? "").trim() === label);
	if (!item) throw new Error("refresh item missing");
	await act(async () => {
		dispatch(item, "click");
		await tick();
	});
	expect(refreshCalls).toBe(1);
});

test("card mode hides the entry when every card has a preview", async () => {
	seed("card", 0);
	await mount();
	await openMenu();
	expect(menuLabels().filter((l) => l.startsWith("Refresh missing"))).toEqual(
		[],
	);
});
