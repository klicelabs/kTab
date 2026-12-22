/**
 * Main search bar context menu probe (diagnostic):
 *  A) tap bar: search opens + input focused (unchanged behavior).
 *  B) long-press bar: menu opens, search stays closed, input NOT focused.
 *  C) engine submenu: pick Brave, reopen -> Brave is the checked radio.
 *  D) "Open in new tab" checkbox toggles (reopen -> aria-checked flips).
 *  E) desktop right-click on the bar opens the same menu.
 *  F) fast horizontal swipe from the bar: no menu (pager/lane keeps it).
 *  G) Shift+F10 on the launcher opens, Escape closes.
 * Run: bun run build && node scripts/bench-search-menu.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildInteractionSeed,
	launchExtension,
	openNewtab,
} from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const seed = buildInteractionSeed();
const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, { seed });
await page.setViewportSize({ width: 412, height: 915 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setDeviceMetricsOverride", {
	width: 412,
	height: 915,
	deviceScaleFactor: 2.6,
	mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(2000);
await page.evaluate(() => window.scrollTo(0, 0));

const touch = (type, x, y) =>
	session.send("Input.dispatchTouchEvent", {
		type,
		touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
	});
const tap = async (x, y) => {
	await touch("touchStart", x, y);
	await page.waitForTimeout(90);
	await touch("touchEnd");
	await page.waitForTimeout(550);
};
const barBox = () =>
	page.evaluate(() => {
		const el = document.querySelector(".ktab-search-launcher-hit");
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	});
const searchState = () =>
	page.evaluate(() => ({
		open: document
			.querySelector("[data-unified-search]")
			?.getAttribute("data-search-open"),
		inputFocused:
			document.activeElement?.hasAttribute("data-unified-search-input") ??
			false,
		menuOpen: document.querySelector("[data-context-menu-portal]") !== null,
	}));
const menuTexts = () =>
	page.evaluate(() =>
		[
			...document.querySelectorAll(
				"[data-context-menu-portal] [role^='menuitem'], [data-context-menu-submenu] [role^='menuitem']",
			),
		].map((el) => el.textContent?.trim()),
	);
const tapMenuItem = async (text, { exact = false } = {}) => {
	const box = await page.evaluate(
		({ t, exact }) => {
			const items = [
				...document.querySelectorAll(
					"[data-context-menu-portal] [role^='menuitem'], [data-context-menu-submenu] [role^='menuitem']",
				),
			];
			const el = items.find((node) =>
				exact ? node.textContent?.trim() === t : node.textContent?.includes(t),
			);
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		},
		{ t: text, exact },
	);
	if (!box) return false;
	await tap(box.x, box.y);
	return true;
};
const checkedRadio = (text) =>
	page.evaluate((t) => {
		const el = [
			...document.querySelectorAll(
				"[data-context-menu-portal] [role='menuitemradio'], [data-context-menu-submenu] [role='menuitemradio']",
			),
		].find((node) => node.textContent?.includes(t));
		return el?.getAttribute("aria-checked") ?? null;
	}, text);
const checkedItem = (text) =>
	page.evaluate((t) => {
		const el = [
			...document.querySelectorAll(
				"[data-context-menu-portal] [role='menuitemcheckbox'], [data-context-menu-submenu] [role='menuitemcheckbox']",
			),
		].find((node) => node.textContent?.includes(t));
		return el?.getAttribute("aria-checked") ?? null;
	}, text);
const longPressBar = async () => {
	const b = await barBox();
	await touch("touchStart", b.x, b.y);
	await page.waitForTimeout(1150);
	return b;
};

// A) tap opens search and focuses the input (prior behavior intact)
const a = await barBox();
await tap(a.x, a.y);
const aState = await searchState();
await page.keyboard.press("Escape");
await page.waitForTimeout(700);

// B) long-press opens only the menu
const b = await longPressBar();
const bItems = await menuTexts();
const bStateHeld = await searchState();
await page
	.screenshot({ path: path.join(OUT, `searchmenu-${label}-longpress.png`) })
	.catch(() => {});
await touch("touchEnd");
await page.waitForTimeout(600);
const bStateReleased = await searchState();

// C) engine submenu -> Brave; reopen to verify the checked radio
console.log(
	"tap Search engine ->",
	await tapMenuItem("Search engine", { exact: true }),
);
await page.waitForTimeout(500);
console.log(
	"sub trigger expanded:",
	await page.evaluate(() =>
		[
			...document.querySelectorAll(
				"[data-context-menu-portal] [aria-haspopup='menu']",
			),
		].map(
			(el) => `${el.textContent?.trim()}=${el.getAttribute("aria-expanded")}`,
		),
	),
);
await page
	.screenshot({ path: path.join(OUT, `searchmenu-${label}-submenu.png`) })
	.catch(() => {});
const cSubItems = await menuTexts();
await tapMenuItem("Brave", { exact: true });
await page.waitForTimeout(700);
const b2 = await longPressBar();
await touch("touchEnd");
await page.waitForTimeout(500);
await tapMenuItem("Search engine", { exact: true });
await page.waitForTimeout(500);
const braveChecked = await checkedRadio("Brave");
await page.keyboard.press("Escape");
await page.waitForTimeout(500);

// D) Open-in-new-tab checkbox flips
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(400);
const d = await longPressBar();
await touch("touchEnd");
await page.waitForTimeout(500);
const newTabBefore = await checkedItem("Open in new tab");
await tapMenuItem("Open in new tab");
await page.waitForTimeout(600);
const d2 = await longPressBar();
await touch("touchEnd");
await page.waitForTimeout(500);
const newTabAfter = await checkedItem("Open in new tab");
await page.keyboard.press("Escape");
await page.waitForTimeout(500);

// E) desktop right-click opens the menu
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(400);
const e = await barBox();
await page.mouse.click(e.x, e.y, { button: "right" });
await page.waitForTimeout(600);
const eState = await searchState();
const eItems = await menuTexts();
await page.keyboard.press("Escape");
await page.waitForTimeout(400);

// F) fast swipe from the bar: no menu
const f = await barBox();
await touch("touchStart", f.x, f.y);
for (let i = 1; i <= 10; i++) {
	await touch("touchMove", f.x - i * 18, f.y);
	await page.waitForTimeout(35);
}
await touch("touchEnd");
await page.waitForTimeout(600);
const fState = await searchState();

// G) Shift+F10 on the launcher opens, Escape closes
await page.evaluate(() => {
	document.querySelector(".ktab-search-launcher-hit")?.focus();
});
await page.keyboard.down("Shift");
await page.keyboard.press("F10");
await page.keyboard.up("Shift");
await page.waitForTimeout(600);
const gState = await searchState();
await page.keyboard.press("Escape");
await page.waitForTimeout(500);
const gClosed = await searchState();

const result = {
	label,
	tap: aState,
	longpress: { items: bItems, held: bStateHeld, released: bStateReleased },
	engine: { subItems: cSubItems, braveChecked },
	openInNewTab: { before: newTabBefore, after: newTabAfter },
	rightClick: { state: eState, items: eItems },
	swipe: fState,
	keyboard: { opened: gState, closed: gClosed },
};
fs.writeFileSync(
	path.join(OUT, `searchmenu-${label}.json`),
	JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
await context.close().catch(() => {});
