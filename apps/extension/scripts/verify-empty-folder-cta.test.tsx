/**
 * The empty-folder CTA opens the existing add-link flow: one button, one
 * path, and the grid returns once a card exists.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const { EmptyFolderCta } = await import(
	"../src/components/newtab/empty-folder-cta"
);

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
let adds = 0;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	adds = 0;
	document.body.innerHTML = "<div id='app'></div>";
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("clicking the empty-folder CTA opens the add-link flow", async () => {
	const mountPoint = document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(<EmptyFolderCta onAdd={() => (adds += 1)} />);
	});
	const button = document.querySelector("button");
	if (!button) throw new Error("CTA button missing");
	expect(document.querySelectorAll("button")).toHaveLength(1);
	await act(async () => {
		button.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(adds).toBe(1);
});

const ctaSource = readFileSync(
	new URL("../src/components/newtab/empty-folder-cta.tsx", import.meta.url),
	"utf8",
);
const dialGridSource = readFileSync(
	new URL("../src/components/newtab/dial-grid.tsx", import.meta.url),
	"utf8",
);

test("an empty page never takes the absolute cell path", () => {
	// The absolute path pins a height computed from the row count: zero rows used
	// to collapse the stage to 0 and the stage's overflow clipped the CTA away —
	// in the DOM, invisible on screen. Empty pages have to stay in plain flow.
	expect(dialGridSource).toMatch(
		/absoluteCells =\s*\/\/[\s\S]*?orderedRefs\.length > 0 &&/s,
	);
});

test("flat mode dresses the CTA in the flat material, not a glassy wash", () => {
	// A translucent bg-background fill with a hand-drawn border read as glass on
	// the wallpaper; flat has its own face + elevation family.
	expect(ctaSource).toContain('flatSurface("floating")');
	expect(ctaSource).not.toContain("bg-background/75");
});
