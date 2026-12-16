/**
 * Grid selection toggle probe (diagnostic):
 *  A) card mode: enter selection (Space on card-3), then TAP card-2's body
 *     -> added; tap again -> removed; checkbox still toggles (icon mode).
 *  B) icon mode: same enter + body tap toggles.
 *  C) outside selection: tap card-1 -> opens link (popup), no selection.
 * Note: the selection tray overlays the grid's lower rows, so body taps aim
 * at the item's upper area (the part a user can actually see).
 * Run: bun run build && node scripts/bench-selection-toggle.mjs [label]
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

const touch = (session, type, x, y) =>
	session.send("Input.dispatchTouchEvent", {
		type,
		touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
	});

async function setupPage({ dialLayout } = {}) {
	const seed = buildInteractionSeed();
	if (dialLayout) seed.state.settings.dialLayout = dialLayout;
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
	await page.waitForTimeout(2500);
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.evaluate(() => {
		window.__selEvents = [];
		for (const t of ["pointerdown", "pointerup", "click", "contextmenu"]) {
			window.addEventListener(
				t,
				(e) => {
					const cell = e.target?.closest?.("[data-marquee-id]");
					window.__selEvents.push(
						`${t}:detail=${e.detail ?? ""} type=${e.pointerType ?? ""} target=${e.target?.tagName} cell=${cell?.dataset?.marqueeId ?? "-"} menu=${document.querySelector("[data-context-menu-portal]") !== null}`,
					);
				},
				true,
			);
		}
	});
	return { context, page, session };
}

const cellCenter = async (page, id) => {
	const result = await page.evaluate((cid) => {
		const matches = [
			...document.querySelectorAll(`[data-marquee-id="${cid}"]`),
		];
		const tries = matches.map((el) => {
			const r = el.getBoundingClientRect();
			const center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
			const at = document.elementFromPoint(center.x, center.y);
			return {
				el,
				center,
				neighbor: Boolean(el.closest("[data-folder-pager-neighbor]")),
				atCell: at?.closest?.("[data-marquee-id]")?.dataset?.marqueeId ?? null,
				rect: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`,
			};
		});
		const pick =
			tries.find((t) => !t.neighbor && t.atCell === cid) ??
			tries.find((t) => t.atCell === cid) ??
			tries.find((t) => !t.neighbor) ??
			tries[0];
		// Tap the item's upper area: the selection tray overlays the grid's
		// lower rows, so the geometric center can land on the tray instead of
		// the item. The upper area is the part a user actually sees/taps.
		if (pick) {
			const r = pick.el.getBoundingClientRect();
			pick.center = {
				x: pick.center.x,
				y: r.top + Math.min(10, r.height * 0.25),
			};
			pick.atCell =
				document
					.elementFromPoint(pick.center.x, pick.center.y)
					?.closest?.("[data-marquee-id]")?.dataset?.marqueeId ?? null;
		}
		return {
			center: pick?.center ?? null,
			debug: tries.map(
				(t) => `${t.neighbor ? "N" : "C"}@${t.rect} at=${t.atCell}`,
			),
		};
	}, id);
	console.log(
		`cell ${id}:`,
		JSON.stringify(result?.debug),
		"->",
		JSON.stringify(result?.center),
	);
	return result?.center ?? null;
};

const selectedInfo = (page) =>
	page.evaluate(() => ({
		checkedBoxes: document.querySelectorAll(
			"[data-selection-checkbox] [aria-checked='true']",
		).length,
		selectedCells: document.querySelectorAll("[data-selected='true']").length,
		selectionActive:
			document.querySelector("[data-selection-active='true']") !== null,
	}));

async function tapCell(page, session, id) {
	const c = await cellCenter(page, id);
	await touch(session, "touchStart", c.x, c.y);
	await page.waitForTimeout(90);
	await touch(session, "touchEnd");
	await page.waitForTimeout(650);
}

async function scenario(layout) {
	const { context, page, session } = await setupPage({ dialLayout: layout });
	const before = await selectedInfo(page);

	// Enter selection deterministically: focus card-3's link, press Space
	// (the keyboard toggle DialCard already supports).
	await page.evaluate(() => {
		const cells = [...document.querySelectorAll('[data-marquee-id="card-3"]')];
		const cell =
			cells.find((m) => !m.closest("[data-folder-pager-neighbor]")) ?? cells[0];
		cell?.querySelector("a")?.focus();
	});
	await page.keyboard.press(" ");
	await page.waitForTimeout(650);
	const afterEnter = await selectedInfo(page);

	// Toggle card-2 by tapping its body (not the checkbox).
	await tapCell(page, session, "card-2");
	const afterBodyTap = await selectedInfo(page);
	console.log(
		`[${layout}] events around body tap:`,
		JSON.stringify(
			await page
				.evaluate(() => (window.__selEvents ?? []).slice(-14))
				.catch(() => []),
		),
	);
	await page
		.screenshot({
			path: path.join(OUT, `seltoggle-${label}-${layout}-selected.png`),
		})
		.catch(() => {});

	await tapCell(page, session, "card-2");
	const afterSecondTap = await selectedInfo(page);

	// Checkbox still toggles card-3 (off).
	const box = await page.evaluate(() => {
		const cells = [...document.querySelectorAll('[data-marquee-id="card-3"]')];
		const cell =
			cells.find((m) => !m.closest("[data-folder-pager-neighbor]")) ?? cells[0];
		const cb =
			cell?.querySelector("[data-selection-checkbox] button") ??
			cell?.querySelector("[data-selection-checkbox]");
		if (!cb) return null;
		const r = cb.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	});
	let afterCheckbox = null;
	if (box) {
		await touch(session, "touchStart", box.x, box.y);
		await page.waitForTimeout(90);
		await touch(session, "touchEnd");
		await page.waitForTimeout(650);
		afterCheckbox = await selectedInfo(page);
	}

	await context.close().catch(() => {});
	return { before, afterEnter, afterBodyTap, afterSecondTap, afterCheckbox };
}

const card = await scenario("card");
const icon = await scenario("icon");

// C) Outside selection: plain tap opens the link.
const { context, page, session } = await setupPage();
const popupPromise = context
	.waitForEvent("page", { timeout: 4000 })
	.catch(() => null);
await tapCell(page, session, "card-1");
const popup = await popupPromise;
const outsideSelection = await selectedInfo(page);
const outsideResult = {
	popupUrl: popup ? popup.url() : null,
	selection: outsideSelection,
};
await context.close().catch(() => {});

const result = { label, card, icon, outside: outsideResult };
fs.writeFileSync(
	path.join(OUT, `seltoggle-${label}.json`),
	JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
await context.close().catch(() => {});
