import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { KtabCardTile } from "@ktab/ui/product/card-tile";
import { KtabFolderTile } from "@ktab/ui/product/folder-tile";
import { KtabSearchField } from "@ktab/ui/product/search-field";
import { KtabToolbarPill } from "@ktab/ui/product/toolbar-pill";
import { parseHTML } from "linkedom";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const tokens = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

const appearance = {
	isLiquid: true,
	resolvedDark: false,
	prefersContrastMore: false,
	cornerScale: "soft" as const,
};

function render(node: Parameters<typeof renderToStaticMarkup>[0]) {
	return parseHTML(renderToStaticMarkup(node)).document;
}

test("card tile keeps the card silhouette, footer and injected media", () => {
	const document = render(
		h(KtabCardTile, {
			variant: "card",
			title: "GitHub",
			url: "https://github.com",
			theme: "glass",
			thumb: h("img", { src: "thumb.png", className: "thumb-media" }),
			thumbBackground: "linear-gradient(#ccc, #eee)",
		}),
	);
	expect(document.querySelectorAll(".dial-card")).toHaveLength(1);
	expect(document.querySelector(".card-footer .title")?.textContent).toBe(
		"GitHub",
	);
	expect(document.querySelector(".thumb-media")?.getAttribute("src")).toBe(
		"thumb.png",
	);
	expect(document.querySelector(".thumb")?.getAttribute("style")).toContain(
		"linear-gradient",
	);
});

test("icon tile uses the Home-Screen surface class, not the card silhouette", () => {
	const document = render(
		h(KtabCardTile, {
			variant: "icon",
			title: "GitHub",
			url: "https://github.com",
			theme: "flat",
			iconBody: h("span", { className: "icon-app-tile" }, "GH"),
		}),
	);
	const tile = document.querySelector(".dial-card");
	expect(tile?.className).toContain("icon-mode-surface");
	expect(tile?.className).toContain("cursor-default");
	expect(document.querySelector(".card-footer")).toBeNull();
});

test("folder tile shows the 2x2 mosaic and item count injected by the host", () => {
	const document = render(
		h(KtabFolderTile, {
			variant: "card",
			name: "Reading",
			itemCount: 12,
			theme: "flat",
			previews: [
				h("span", { key: "a", className: "preview" }, "a"),
				h("span", { key: "b", className: "preview" }, "b"),
			],
		}),
	);
	expect(document.querySelectorAll(".preview")).toHaveLength(2);
	// The mosaic is inset from the card silhouette by the same 6px rhythm it
	// uses between thumbs; without it the mini tiles touched the edge.
	expect(
		document.querySelector(".preview")?.parentElement?.className,
	).toContain("p-1.5");
	expect(document.querySelector(".card-footer span")?.textContent).toContain(
		"Reading",
	);
	expect(
		document.querySelector(".dial-card span.rounded-full")?.textContent,
	).toBe("12");
});

test("icon folder tile caps the mosaic at nine and shows the overflow badge", () => {
	const document = render(
		h(KtabFolderTile, {
			variant: "icon",
			name: "Reading",
			itemCount: 12,
			theme: "glass",
			iconPreviews: [
				h("span", { key: "a", className: "icon-folder-preview-link" }),
			],
			iconPreviewCount: 12,
		}),
	);
	expect(
		document.querySelector(".icon-folder-preview")?.getAttribute("data-count"),
	).toBe("9");
	expect(
		document.querySelector(".icon-folder-overflow-badge")?.textContent,
	).toBe("+3");
});

test("search field renders the collapsed launcher with no keycap hint", () => {
	const document = render(
		h(KtabSearchField, {
			...appearance,
			mode: "collapsed",
			placeholder: "Search the web",
		}),
	);
	expect(document.querySelectorAll(".ktab-search-field")).toHaveLength(1);
	// The resting bar IS the button: no ⌘K / Ctrl K hint sits beside the
	// placeholder (João's call — the bar itself is the affordance).
	expect(document.querySelector(".ktab-search-launcher kbd")).toBeNull();
	expect(
		document.querySelector(".ktab-search-launcher")?.textContent,
	).toContain("Search the web");
});

test("the compact bar carries the send action beside its hit area", () => {
	const document = render(
		h(KtabSearchField, {
			...appearance,
			mode: "collapsed",
			placeholder: "Search the web",
			send: h("button", { type: "button", className: "ktab-search-send" }),
		}),
	);
	// The resting bar ships the same action as the expanded row, and it must sit
	// BESIDE the launcher's hit area — a button inside a button is invalid and
	// would swallow the pointer.
	const send = document.querySelector(".ktab-search-field .ktab-search-send");
	expect(send).not.toBeNull();
	expect(send?.closest("button.ktab-search-launcher-hit")).toBeNull();
	const hit = document.querySelector("button.ktab-search-launcher-hit");
	expect(hit?.getAttribute("aria-haspopup")).toBe("listbox");
	expect(hit?.textContent).toContain("Search the web");
});

test("the search surface reads as text, but never over its buttons", () => {
	// The compact bar IS the promise of a text field, so it answers with the text
	// cursor before the first click — while the actions inside it keep the
	// product's standing arrow.
	expect(tokens).toMatch(
		/\.ktab-search-field,\s*\.ktab-search-field \* \{\s*cursor: text;/s,
	);
	expect(tokens).toContain(
		".ktab-search-field button:not(.ktab-search-launcher-hit),",
	);
});

test("the send action only turns accent once there is something to send", () => {
	// The accent face is the reward for typing. An idle send (nothing typed in
	// the resting bar, or an empty expanded row) keeps the muted face.
	expect(tokens).toMatch(
		/\.ktab-search-send:disabled,\s*\.ktab-search-send\[data-idle="true"\] \{/s,
	);
});

test("expanded search field forwards value and combobox semantics", () => {
	const document = render(
		h(KtabSearchField, {
			...appearance,
			mode: "expanded",
			value: "hello",
			placeholder: "Search saved pages or the web",
			inputProps: { "aria-controls": "ktab-search-results" },
		}),
	);
	expect(document.querySelector(".ktab-search-input-row")).not.toBeNull();
	const input = document.querySelector("[data-unified-search-input]");
	expect(input?.getAttribute("value")).toBe("hello");
	expect(input?.getAttribute("role")).toBe("combobox");
	expect(input?.getAttribute("aria-controls")).toBe("ktab-search-results");
});

test("toolbar pill renders tabs, the add control and the overflow ellipsis", () => {
	const document = render(
		h(KtabToolbarPill, {
			...appearance,
			folders: [
				{ id: "a", name: "One", active: true },
				{ id: "b", name: "Two" },
			],
			activeId: "a",
			navigationDirection: "forward",
			showAddButton: true,
			onSelectFolder: () => {},
			overflow: {
				folders: [{ id: "c", name: "Hidden" }],
				activeId: "a",
				onSelectFolder: () => {},
				onAddFolder: () => "new",
			},
		}),
	);
	expect(document.querySelectorAll("[data-tab-id]")).toHaveLength(2);
	expect(document.querySelector('[aria-label="New folder"]')).not.toBeNull();
	expect(document.querySelector('[aria-label="More folders"]')).not.toBeNull();
});
