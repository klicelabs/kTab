/**
 * Folder overflow menu parity.
 *
 * The hidden-folder "⋯" panel is a context menu: it must share the folder
 * menu's surface/row roles and its full action set, including right-click on
 * a row. Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { KtabShape } from "@ktab/ui/lib/shapes";
import {
	glassDropdownItem,
	glassField,
	glassMenu,
	glassMenuInset,
} from "@ktab/ui/product/glass";
import { toolbarControlClassic } from "@ktab/ui/product/toolbar-tokens";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FolderTabs } from "../src/components/newtab/toolbar/folder-tabs";
import type { Folder } from "../src/types";

// ---- Shared surface contract ---------------------------------------------

const toolbar = new URL("../src/components/newtab/toolbar/", import.meta.url);
const sharedSource = readFileSync(
	new URL("folder-context-menu.tsx", toolbar),
	"utf8",
).replace(/\r\n/g, "\n");
const tabsSource = readFileSync(new URL("folder-tabs.tsx", toolbar), "utf8").replace(/\r\n/g, "\n");
// The overflow visual now lives in the shared product layer; the extension
// container injects the folder context menu through the `wrap` slot.
const overflowSource = readFileSync(
	new URL("../../../packages/ui/src/product/toolbar-pill.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const tokens = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
// Soft inherits --radius from the shared UI globals; the other two tiers
// remap it in tokens.css. The menu-control role reads that same variable.
const uiGlobals = readFileSync(
	new URL("../../../packages/ui/src/styles/globals.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
// The real context menu's active pill is painted here, not by a kTab glass
// helper. Its corner formula must agree with the rows kTab passes in.
const motionMenuSource = readFileSync(
	new URL(
		"../../../packages/ui/src/components/motion/context-menu.tsx",
		import.meta.url,
	),
	"utf8",
).replace(/\r\n/g, "\n");

function tierBlock(name: "discreet" | "rounded"): string {
	const start = tokens.indexOf(`:root[data-ktab-corner="${name}"]`);
	expect(start).toBeGreaterThan(-1);
	const next = tokens.indexOf(":root[data-ktab-corner=", start + 1);
	return tokens.slice(start, next === -1 ? undefined : next);
}

function softBlock(): string {
	const match = tokens.match(/:root\s*\{[^}]*--shape-panel[^}]*\}/);
	expect(match).not.toBeNull();
	return match?.[0] ?? "";
}

/** Effective --radius for a tier, in px (1rem = 16px). */
function radiusPx(tier: "discreet" | "soft" | "rounded"): number {
	const block = tier === "soft" ? uiGlobals : tierBlock(tier);
	const match = block.match(/--radius:\s*([\d.]+)rem/);
	expect(match).not.toBeNull();
	return Math.round(Number.parseFloat(match?.[1] ?? "0") * 16);
}

/** A literal px shape token (e.g. --shape-section) for a tier. */
function shapePx(block: string, token: string): number {
	const match = block.match(new RegExp(`${token}:\\s*([\\d.]+)px`));
	expect(match).not.toBeNull();
	return Number.parseFloat(match?.[1] ?? "0");
}

test("both toolbar surfaces use the one extracted folder menu", () => {
	expect(sharedSource).toContain("ContextMenuContent");
	expect(sharedSource.match(/<ContextMenuItem/g)?.length).toBe(7);
	expect(tabsSource).toContain("FolderContextMenu");
	expect(tabsSource).not.toContain("ContextMenuContent");
	expect(overflowSource).toContain("KtabToolbarOverflow");
	expect(overflowSource).toContain("ContextMenuTrigger");
});

test("the overflow uses context-menu materials and corner roles, not menu pills", () => {
	expect(overflowSource).toContain("glassMenu(isLiquid, resolvedDark)");
	expect(overflowSource).toContain("glassDropdownItem(isLiquid, resolvedDark)");
	expect(overflowSource).not.toContain("glassDropdownItemPill");
	expect(overflowSource).not.toContain("glassFieldPill");
	expect(overflowSource).not.toContain("glassDropdown(");

	// Menu inset stays at its established value: panel section radius minus
	// the `control` radius (4 / 6 / 8px per tier). Rows use the smaller
	// `menuControl` role for radius and corner formula, but the padding must
	// not grow with it — that made the menus roomier than the rest of the app.
	const inset = glassMenuInset();
	expect(inset).toContain("--shape-section");
	expect(inset).toContain("--shape-control");
	expect(glassMenu(true)).toContain(inset);
	expect(glassMenu(true)).toContain(KtabShape.section);
	// Round 4: menus carry the edge-radius contract class and the inset field
	// uses the concentric edge role (container section minus menu inset =
	// control), so it tracks Corner rounding live with the menu.
	expect(glassMenu(true)).toContain("ktab-menu");
	expect(glassDropdownItem(true)).toContain(KtabShape.menuControl);
	expect(glassField(true)).toContain(KtabShape.control);
	expect(glassField(false)).toContain(KtabShape.control);
	expect(overflowSource).not.toContain("px-0 pt-0");
	// Soft, Discreet and Rounded all define both roles; the helpers read the
	// tokens instead of pinning a radius, so the panel and its rows move with
	// the setting exactly like every other app context menu.
	for (const block of [
		softBlock(),
		tierBlock("discreet"),
		tierBlock("rounded"),
	]) {
		expect(block).toContain("--shape-section:");
		expect(block).toContain("--shape-control:");
	}
});

test("the field follows the concentric edge role and menu rows share menuControl in all three tiers", () => {
	// Round 4: the inset search-folders field sits at the menu's outer edge,
	// so it follows the container radius minus inset (the control role:
	// 8/16/20px), while inner rows keep the quieter menuControl role
	// (6/10/15px). Neither may win a rounder utility from InputGroup's base
	// `rounded-4xl` nor fall back to a capsule class.
	const fieldRadiusClass = KtabShape.control.match(/rounded-\[[^\]]+\]/)?.[0];
	const rowRadiusClass = KtabShape.menuControl.match(
		/rounded-\[[^\]]+\]/,
	)?.[0];
	expect(fieldRadiusClass).toBeTruthy();
	expect(rowRadiusClass).toBeTruthy();
	for (const classes of [glassField(true), glassField(false)]) {
		expect(classes).toContain(KtabShape.control);
		expect(classes).toContain(fieldRadiusClass ?? "");
		expect(classes).not.toMatch(/rounded-(?:full|4xl|lg|xl)\b/);
	}
	for (const classes of [
		glassDropdownItem(true),
		glassDropdownItem(false),
	]) {
		expect(classes).toContain(KtabShape.menuControl);
		expect(classes).toContain(rowRadiusClass ?? "");
		expect(classes).not.toMatch(/rounded-(?:full|4xl|lg|xl)\b/);
	}

	// The menu-control role's radius token is the same --radius the motion
	// menu's active row uses (`rounded-lg` = --radius): 6 / 10 / 15 px.
	expect(tokens).toContain("--shape-menu-control: var(--radius)");
	expect(uiGlobals).toContain("--radius-lg: var(--radius)");
	expect({
		discreet: radiusPx("discreet"),
		soft: radiusPx("soft"),
		rounded: radiusPx("rounded"),
	}).toEqual({ discreet: 6, soft: 10, rounded: 15 });

	// Every tier still defines both shell roles so panel and rows track
	// together; the concentric inset keeps reading them, not a pinned value.
	for (const block of [
		softBlock(),
		tierBlock("discreet"),
		tierBlock("rounded"),
	]) {
		expect(block).toContain("--shape-section:");
		expect(block).toContain("--shape-control:");
	}
});

test("every menu surface and the real highlight use one corner formula", () => {
	// `corner-shape` is NOT inherited: a bare `rounded-lg` pill computes to
	// superellipse(1) while every kTab menu surface is squircle —
	// superellipse(2). The highlight must opt into the row's role so the real
	// context menu and the overflow match at the SAME radius in every tier.
	for (const classes of [glassMenu(true), glassMenu(false)]) {
		expect(classes).toContain("ktab-squircle");
		expect(classes).toContain(KtabShape.section);
	}
	for (const classes of [
		glassDropdownItem(true),
		glassDropdownItem(false),
	]) {
		expect(classes).toContain("ktab-squircle");
		expect(classes).toContain(KtabShape.menuControl);
	}
	for (const classes of [glassField(true), glassField(false)]) {
		expect(classes).toContain("ktab-squircle");
		expect(classes).toContain(KtabShape.control);
	}
	expect(KtabShape.section).toContain("--shape-section");
	expect(KtabShape.menuControl).toContain("--shape-menu-control");

	// Both the item pill and the submenu-trigger pill use the row role, never a
	// bare rounded-lg, so no highlight silently falls back to plain round.
	expect(
		motionMenuSource.match(/KtabShape\.menuControl/g)?.length ?? 0,
	).toBeGreaterThanOrEqual(2);
	expect(motionMenuSource).not.toContain("absolute inset-0 -z-10 rounded-lg");
});

test("the menu inset keeps its original panel-minus-control padding in every tier", () => {
	const formula = glassMenuInset().match(
		/var\(--shape-section,\s*([\d.]+)px\)\s*-\s*var\(--shape-control,\s*([\d.]+)px\)/,
	);
	expect(formula).not.toBeNull();
	expect(Number(formula?.[1])).toBe(22);
	expect(Number(formula?.[2])).toBe(16);

	// The padding is deliberately narrower than the row radius; widening it
	// to section - menuControl (6 / 12 / 13px) made the menus too roomy.
	expect({
		discreet:
			shapePx(tierBlock("discreet"), "--shape-section") -
			shapePx(tierBlock("discreet"), "--shape-control"),
		soft:
			shapePx(softBlock(), "--shape-section") -
			shapePx(softBlock(), "--shape-control"),
		rounded:
			shapePx(tierBlock("rounded"), "--shape-section") -
			shapePx(tierBlock("rounded"), "--shape-control"),
	}).toEqual({ discreet: 4, soft: 6, rounded: 8 });
});

test("flat toolbar marks the active tab with a neutral selection wash", () => {
	// face-control and face-panel are byte-identical in Dark (#282828 →
	// #252525), so an active tab painted with the control face disappeared
	// into the shell. The Tabs indicator now owns the pill and paints it with
	// the design system's neutral ink wash (never the accent blue, which read
	// as a second primary action); the trigger keeps only ink so the pill can
	// slide between tabs.
	expect(toolbarControlClassic(true)).toContain("text-flat-ink");
	expect(toolbarControlClassic(true)).not.toContain("face-control");
	expect(toolbarControlClassic(true)).not.toContain("--ktab-nav-selection");
	expect(toolbarControlClassic(true)).toContain("hover:bg-transparent");
	// Hover/press must contrast with the shell in both themes: the wash is
	// derived from the ink, never from a surface tone that can equal the panel.
	expect(toolbarControlClassic(false)).toContain("--flat-wash-hover");
	expect(toolbarControlClassic(false)).toContain("--flat-wash-press");
	expect(toolbarControlClassic(false)).not.toContain("flat-sunken-raised");
	expect(overflowSource).toContain("bg-[var(--flat-wash-press)] shadow-none");
	expect(overflowSource).not.toContain("bg-[var(--ktab-nav-selection)]");
	expect(uiGlobals).toContain("--flat-wash-hover:");
	expect(uiGlobals).toContain("--flat-wash-press:");
	// The sliding indicator must resolve to the same selection paint.
	expect(overflowSource).toContain('"bg-[var(--flat-wash-press)] shadow-none"');
});

// ---- Rendered behaviour --------------------------------------------------
const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
const raf = (callback: FrameRequestCallback) =>
	setTimeout(() => callback(Date.now()), 0) as unknown as number;

Object.assign(globalThis, {
	window,
	document: window.document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	requestAnimationFrame: raf,
	cancelAnimationFrame: (id: number) => clearTimeout(id),
	ResizeObserver: class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
	// The lib GlassSegmented watches its bar/segments with the global
	// MutationObserver; linkedom ships none and the geometry is static here.
	MutationObserver: class {
		observe() {}
		disconnect() {}
		takeRecords() {
			return [];
		}
	},
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
	matchMedia: () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}),
});
Object.defineProperty(window, "innerWidth", {
	configurable: true,
	value: 1000,
});
Object.defineProperty(window, "innerHeight", {
	configurable: true,
	value: 1000,
});
// linkedom has no layout: menu positioning divides by rects, so give every
// element a finite box instead of letting NaN reach a style property.
window.HTMLElement.prototype.getBoundingClientRect = () =>
	({
		left: 0,
		top: 0,
		right: 200,
		bottom: 40,
		width: 200,
		height: 40,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	}) as DOMRect;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const FOLDERS: Folder[] = [
	{ id: "visible", name: "Visible", parentId: null, order: 0 },
	{ id: "hidden", name: "Hidden", parentId: null, order: 1 },
];
const EXPECTED_ACTIONS = [
	"Open",
	"New Folder",
	"New subfolder",
	"Rename",
	"Select",
	"Move to…",
	"Delete",
];

let root: Root | null = null;
let calls: string[] = [];

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='app'></div>";
});

function Harness() {
	return (
		<FolderTabs
			folders={FOLDERS.slice(0, 1)}
			hiddenFolders={FOLDERS.slice(1)}
			activeRootId="visible"
			activeFolderId="hidden"
			navigationDirection="forward"
			onAddFolder={(name) => `created:${name}`}
			onSelectFolder={(id) => calls.push(`select:${id}`)}
			onNewRootFolder={() => calls.push("new-root")}
			onNewSubfolder={(id) => calls.push(`sub:${id}`)}
			onDeleteFolder={(id) => calls.push(`delete:${id}`)}
		/>
	);
}

async function mount() {
	calls = [];
	const mountPoint = document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(<Harness />);
	});
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function dispatch(element: Element, type: string) {
	const event = new window.Event(type, { bubbles: true, cancelable: true });
	Object.defineProperties(event, {
		clientX: { value: 40 },
		clientY: { value: 40 },
	});
	element.dispatchEvent(event);
}

function menuLabels(): string[] {
	return Array.from(
		document.querySelectorAll(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	).map((item) => (item.textContent ?? "").trim());
}

function menuItem(label: string): HTMLElement {
	const item = Array.from(
		document.querySelectorAll<HTMLElement>(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	).find((button) => (button.textContent ?? "").trim() === label);
	if (!item) throw new Error(`menu item ${label} missing`);
	return item;
}

async function openOverflowMenu() {
	const trigger = document.querySelector('[aria-label="More folders"]');
	if (!trigger) throw new Error("overflow trigger missing");
	await act(async () => {
		dispatch(trigger, "click");
		await tick();
	});
	const row = document.querySelector('[data-folder-row="hidden"]');
	if (!row) throw new Error("overflow folder row missing");
	await act(async () => {
		dispatch(row, "contextmenu");
		await tick();
	});
}

test("right-click on an overflow row opens the same actions as a visible tab", async () => {
	await mount();
	await openOverflowMenu();

	// The dropdown itself is now the context-menu surface, and its rows use
	// the control corner role — both tier-aware, both runtime-verified here.
	const surface = document.querySelector(
		'[data-morph-popover-portal] [role="dialog"]',
	);
	expect(surface?.className).toContain("--shape-section");
	expect(surface?.className).toContain(glassMenuInset());
	const row = document.querySelector('[data-folder-row="hidden"]');
	expect(row?.className).toContain(KtabShape.menuControl);
	// Same leading edge as the real menu rows: the original menu padding.
	expect(row?.className).toContain("px-3");
	const field = document.querySelector('input[aria-label="Search folders"]');
	expect(field?.parentElement?.className).toContain("h-9");
	expect(field?.parentElement?.className).toContain(KtabShape.control);
	expect(field?.parentElement?.className).not.toMatch(
		/rounded-(?:full|4xl|lg|xl)\b/,
	);
	const menuRow = document.querySelector(
		'[role="menu"] button[data-context-menu-item="true"]',
	);
	expect(menuRow?.className).toContain(KtabShape.menuControl);
	expect(
		field?.parentElement
			?.querySelector('[data-slot="input-group-addon"]')
			?.className.toString(),
	).toContain("pl-3");
	const menu = document.querySelector('[role="menu"]');
	expect(menu?.className).toContain("--shape-section");
	expect(menu?.className).toContain(glassMenuInset());

	expect(menuLabels()).toEqual(EXPECTED_ACTIONS);
	const overflowLabels = menuLabels();

	// Dismiss the menu (a press outside it), then compare with a visible tab.
	await act(async () => {
		dispatch(document.body, "pointerdown");
		await tick();
	});
	expect(document.querySelector('[role="menu"]')).toBeNull();

	const tab = document.querySelector('[data-tab-id="visible"]');
	if (!tab) throw new Error("visible tab missing");
	await act(async () => {
		dispatch(tab, "contextmenu");
		await tick();
	});
	expect(menuLabels()).toEqual(overflowLabels);
});

test("an overflow row menu action survives the popover's outside-press dismissal", async () => {
	await mount();
	await openOverflowMenu();

	const deleteItem = menuItem("Delete");
	// A press on the portalled menu is outside the popover DOM. The popover
	// must ignore it, or the menu unmounts before its click can run.
	await act(async () => {
		dispatch(deleteItem, "pointerdown");
		await tick();
	});
	expect(document.querySelector('[role="menu"]')).not.toBeNull();

	await act(async () => {
		dispatch(deleteItem, "click");
		await tick();
	});
	expect(calls).toContain("delete:hidden");
});
