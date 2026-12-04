/**
 * The empty-folder CTA opens the existing add-link flow: one button, one
 * path, and the grid returns once a card exists.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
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
