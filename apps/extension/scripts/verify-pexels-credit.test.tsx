/**
 * Pexels credit badge: "Photo by {photographer}" only — no "on Pexels" —
 * with the photo page and the photographer kept as separate links (never
 * nested) and long names truncating inside the badge.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const { mock } = await import("bun:test");
mock.module("../src/services/wallpaper", () => ({
	useWallpaperStatus: { subscribe: () => () => {}, getState: () => "idle" },
	prepareNextWallpaper: async () => undefined,
	refreshWallpaper: async () => undefined,
}));

const { BackgroundLayer } = await import(
	"../src/components/newtab/background-layer"
);
const { useImageStore } = await import("../src/stores/image-store");
const { useSetupStore } = await import("../src/stores/setup-store");

const { window } = parseHTML(
	"<!doctype html><html><body><div id=pexels-credit-test></div></body></html>",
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
	Image: class {
		src = "";
		decode = async () => undefined;
	},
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

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='pexels-credit-test'></div>";
});

async function mountWith(photographer: string) {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		settings: {
			...useSetupStore.getInitialState().settings,
			background: {
				...useSetupStore.getInitialState().settings.background,
				type: "pexels",
				pexelsImageId: "cached",
				pexelsPhoto: {
					id: 1,
					url: "https://www.pexels.com/photo/1",
					photographer,
					photographerUrl: "https://www.pexels.com/@test",
					width: 6000,
					height: 4000,
				},
			},
		},
	});
	useImageStore.setState({
		getBackgroundImage: async (id: string) => `data:image/jpeg;base64,${id}`,
	});
	const target = document.getElementById("pexels-credit-test");
	if (!target) throw new Error("credit test target missing");
	root = createRoot(target);
	await act(async () => {
		root?.render(<BackgroundLayer />);
	});
}

function creditBadge(): HTMLElement {
	const badge = document.querySelector('[aria-label="Photo credits"]');
	if (!badge) throw new Error("credit badge missing");
	return badge as HTMLElement;
}

test("the badge credits only the photographer, with separate photo and photographer links", async () => {
	await mountWith("Test author");
	const badge = creditBadge();
	const links = Array.from(badge.querySelectorAll("a"));
	expect(links.map((a) => a.textContent?.trim())).toEqual([
		"Photo by",
		"Test author",
	]);
	expect(links.map((a) => a.getAttribute("href"))).toEqual([
		"https://www.pexels.com/photo/1",
		"https://www.pexels.com/@test",
	]);
	// No anchor inside another anchor, and no "on Pexels" copy anywhere.
	expect(badge.textContent).not.toContain("on Pexels");
	for (const a of links) {
		expect(a.querySelector("a")).toBeNull();
	}
});

test("a long photographer name truncates instead of breaking the badge", async () => {
	await mountWith("A Very Long Photographer Name That Would Overflow The Corner");
	const nameLink = creditBadge().querySelectorAll("a")[1];
	if (!nameLink) throw new Error("photographer link missing");
	expect(nameLink.className).toContain("truncate");
	expect(creditBadge().className).toContain("max-w-");
});
