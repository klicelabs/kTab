import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { create } from "zustand";

// The startup rotation never resolves in this test: the cached photo must be
// on screen before the network round-trip completes.
const rotation = Promise.withResolvers<void>();
let refreshes = 0;
const status = create(() => ({ status: "idle", message: null }));

const { mock } = await import("bun:test");
mock.module("../src/services/wallpaper", () => ({
	useWallpaperStatus: status,
	prepareNextWallpaper: async () => undefined,
	refreshWallpaper: async () => {
		refreshes += 1;
		await rotation.promise;
	},
}));

const { BackgroundLayer } = await import(
	"../src/components/newtab/background-layer"
);
const { useImageStore } = await import("../src/stores/image-store");
const { useSetupStore } = await import("../src/stores/setup-store");

const { window } = parseHTML(
	"<!doctype html><html><body><div id=pexels-test></div></body></html>",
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

function background() {
	return document.querySelector("#bg-layer")?.getAttribute("style") ?? "";
}

test("a steady Pexels frequency paints its cached photo before rotating", async () => {
	const target = document.getElementById("pexels-test");
	if (!target) throw new Error("pexels test target missing");

	useSetupStore.getState().updateBackground({
		type: "pexels",
		pexelsQuery: "forest",
		pexelsImageId: "cached",
		pexelsFrequency: "daily",
		pexelsPhoto: {
			id: 1,
			url: "https://www.pexels.com/photo/1",
			photographer: "Test author",
			photographerUrl: "https://www.pexels.com/@test",
			width: 6000,
			height: 4000,
		},
	});
	useImageStore.setState({
		getBackgroundImage: async (id: string) => `data:image/jpeg;base64,${id}`,
	});

	let root: Root | null = null;
	await act(async () => {
		root = createRoot(target);
		root.render(<BackgroundLayer />);
	});

	expect(background()).toContain("base64,cached");
	expect(background()).not.toContain("/wallpapers/");
	expect(refreshes).toBe(1);

	await act(async () => {
		rotation.resolve();
	});
	expect(background()).toContain("base64,cached");
	await act(async () => root?.unmount());
});
