/** Headful Firefox through Marionette (Playwright does not support extension documents).
 * Uses an isolated temporary addon copy/profile. GECKODRIVER points to the driver.
 * GRANTED_CAPTURE=1 declares all_urls on the test copy; it is NOT a consent test.
 */

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { buildSeed } from "./bench-lib.mjs";

const output = process.env.BB_THREAD_STORAGE;
if (!output) throw new Error("BB_THREAD_STORAGE required");
const artifactDir = path.join(output, `firefox-webdriver-${Date.now()}`);
fs.mkdirSync(artifactDir, { recursive: true });
const report = {
	assertions: [],
	stages: [],
	limitations: ["Patched Playwright Firefox executable, not retail Firefox."],
};
const record = (name, pass, detail) => {
	report.assertions.push({
		name,
		status: pass ? "passed" : "failed",
		message: detail ? JSON.stringify(detail) : undefined,
	});
	fs.writeFileSync(
		path.join(artifactDir, "tests.json"),
		JSON.stringify(report.assertions, null, 2),
	);
	console.log(`${pass ? "PASS" : "FAIL"} ${name}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SEGMENTS = new Set((process.env.FF_SEGMENTS || "all").split(","));
const want = (s) => SEGMENTS.has("all") || SEGMENTS.has(s);
const FF_LEG = process.env.FF_LEG || "all";
const portServer = net.createServer();
await new Promise((r) => portServer.listen(0, "127.0.0.1", r));
const port = portServer.address().port;
await new Promise((r) => portServer.close(r));
const log = fs.openSync(path.join(artifactDir, "geckodriver.log"), "w");
const driver = spawn(
	process.env.GECKODRIVER || path.join(output, "geckodriver/geckodriver.exe"),
	["--port", String(port)],
	{ stdio: ["ignore", log, log] },
);
let session;
let server;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-ff-driver-"));
async function command(method, endpoint, body) {
	const response = await fetch(`http://127.0.0.1:${port}${endpoint}`, {
		method,
		...(body
			? {
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body),
				}
			: {}),
	});
	const data = await response.json();
	if (data.value?.error)
		throw new Error(`${endpoint}: ${data.value.error}: ${data.value.message}`);
	return data.value;
}
const cmd = (method, endpoint, body) =>
	command(method, `/session/${session}${endpoint}`, body);
const evaluate = async (fn, arg = null) => {
	const result = await cmd("POST", "/execute/async", {
		script: `const done = arguments[arguments.length-1]; Promise.resolve((${fn.toString()})(arguments[0])).then(value=>done({result:value}),error=>done({failure:String(error)}));`,
		args: [arg],
	});
	if (result?.failure) throw new Error(result.failure);
	return result?.result;
};
const find = async (using, value) =>
	(await cmd("POST", "/element", { using, value }))[
		"element-6066-11e4-a52e-4f735466cecf"
	];
const clickText = async (role, text) => {
	const id = await find(
		"xpath",
		`//*[@role='${role}' and normalize-space(.)='${text}']`,
	);
	await cmd("POST", `/element/${id}/click`, {});
};
const waitFor = async (fn, ms = 30000) => {
	const start = Date.now();
	while (Date.now() - start < ms) {
		const value = await fn();
		if (value) return value;
		await sleep(150);
	}
	throw new Error("Timed out waiting for actual extension state");
};
try {
	await waitFor(async () => {
		try {
			return await command("GET", "/status");
		} catch {
			return null;
		}
	}, 10000);
	const build = path.resolve(".output/firefox-mv3");
	const addon = path.join(temp, "addon");
	fs.cpSync(build, addon, { recursive: true });
	const manifest = JSON.parse(
		fs.readFileSync(path.join(addon, "manifest.json"), "utf8"),
	);
	if (process.env.GRANTED_CAPTURE === "1") {
		manifest.host_permissions = [
			...new Set([...(manifest.host_permissions ?? []), "<all_urls>"]),
		];
		manifest.optional_host_permissions = [];
		fs.writeFileSync(
			path.join(addon, "manifest.json"),
			JSON.stringify(manifest),
		);
		report.limitations.push(
			"Install-time all_urls on isolated test copy; native permission prompt excluded.",
		);
	}
	const uuid = crypto.randomUUID();
	const started = await command("POST", "/session", {
		capabilities: {
			alwaysMatch: {
				browserName: "firefox",
				"moz:firefoxOptions": {
					binary:
						process.env.FIREFOX_EXECUTABLE ||
						"C:/Users/joao/AppData/Local/ms-playwright/firefox-1543/firefox/firefox.exe",
					args: ["-remote-allow-system-access"],
					prefs: {
						"extensions.webextensions.uuids": JSON.stringify({
							[manifest.browser_specific_settings.gecko.id]: uuid,
						}),
						"browser.shell.checkDefaultBrowser": false,
					},
				},
			},
		},
	});
	session = started.sessionId;
	report.capabilities = started.capabilities;
	await cmd("POST", "/timeouts", { script: 20000, pageLoad: 30000 });
	await cmd("POST", "/moz/addon/install", { path: addon, temporary: true });
	const dashboardUrl = `moz-extension://${uuid}/newtab.html`;
	// Extension URLs require navigation through Firefox's trusted browser UI.
	await cmd("POST", "/moz/context", { context: "chrome" });
	await cmd("POST", "/execute/sync", {
		script:
			"gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }); return true;",
		args: [dashboardUrl],
	});
	await cmd("POST", "/moz/context", { context: "content" });
	await waitFor(() => evaluate(() => !!document.querySelector("main")));
	const colors = [
		[45, 127, 181],
		[181, 68, 45],
		[61, 143, 78],
	];
	server = http.createServer((req, res) => {
		const index = Number((req.url ?? "").split("/").at(-1));
		const rgb = colors[index] ?? [80, 80, 80];
		report.stages.push({ at: Date.now(), request: req.url });
		res.writeHead(200, {
			"content-type": "text/html",
			"cache-control": "no-store",
		});
		res.end(
			`<html style="margin:0;background:rgb(${rgb})"><head><link rel="icon" href="data:,"></head><body style="margin:0;background:rgb(${rgb});min-height:100vh"></body></html>`,
		);
	});
	await new Promise((r) => server.listen(0, "127.0.0.1", r));
	const fixtureBase = `http://127.0.0.1:${server.address().port}`;
	const seed = buildSeed({ folders: 1, cardsPerFolder: 3 });
	seed.state.settings.thumbnailCapture.enabled = true;
	seed.state.cards.forEach((c, i) => {
		c.title = `Fixture ${i}`;
		c.url = `http://127.0.0.1:${server.address().port}/target/${i}`;
	});
	await evaluate(
		(seed) =>
			browser.storage.local.set({ "perch-setup": JSON.stringify(seed) }),
		seed,
	);
	await cmd("POST", "/refresh", {});
	await waitFor(() =>
		evaluate(() => document.querySelectorAll("[data-marquee-id]").length === 3),
	);
	await sleep(1500);
	await evaluate(async () => {
		window.__events = [];
		window.__originalTab = await browser.tabs.getCurrent();
		window.__originalWindows = await browser.windows.getAll();
		browser.runtime.onMessage.addListener((m) => {
			if (m?.type === "refresh:progress")
				window.__events.push({ at: Date.now(), ...m });
		});
		browser.windows.onFocusChanged.addListener((windowId) =>
			window.__events.push({ at: Date.now(), type: "focus", windowId }),
		);
		const bg = await browser.runtime.getBackgroundPage();
		bg.__apiTrace = [];
		for (const [area, methods] of Object.entries({
			tabs: [
				"create",
				"get",
				"update",
				"remove",
				"captureVisibleTab",
				"captureTab",
			],
			windows: ["create", "remove", "update"],
		})) {
			for (const method of methods) {
				if (typeof bg.browser[area][method] !== "function") continue;
				const real = bg.browser[area][method].bind(bg.browser[area]);
				bg.browser[area][method] = async (...args) => {
					const row = { at: Date.now(), method: `${area}.${method}`, args };
					if (method === "captureVisibleTab") {
						// Focus discipline evidence: snapshot which tab is active
						// and which window is focused at capture time (queries
						// are not wrapped, so this cannot recurse).
						try {
							const scopedWindow =
								typeof args[0] === "number" ? args[0] : undefined;
							const actives = await bg.browser.tabs.query({
								active: true,
								...(scopedWindow !== undefined
									? { windowId: scopedWindow }
									: {}),
							});
							row.activeTabId = actives[0]?.id ?? null;
							row.windowId = scopedWindow ?? actives[0]?.windowId ?? null;
							const wins = await bg.browser.windows.getAll({
								populate: false,
							});
							row.focusedWindowId =
								wins.find((w) => w.focused)?.id ?? null;
						} catch {}
					}
					if (method === "captureTab") {
						// args[0] is a TAB id: resolve its window + focus state.
						try {
							const tab = await bg.browser.tabs.get(args[0]);
							row.windowId = tab.windowId ?? null;
							row.tabActive = tab.active === true;
							const win = await bg.browser.windows.get(tab.windowId);
							row.focusedWindowId = win.focused === true ? win.id : null;
						} catch {}
					}
					bg.__apiTrace.push(row);
					try {
						const result = await real(...args);
						row.result =
							typeof result === "string" ? result.slice(0, 30) : result;
						return result;
					} catch (error) {
						row.error = String(error);
						throw error;
					}
				};
			}
		}
	});
	const readState = () =>
		evaluate(async () => {
			const state = JSON.parse(
				(await browser.storage.local.get("perch-setup"))["perch-setup"],
			).state;
			// Background writes compact the envelope (cards live in the IDB
			// bookmark-tree store); merge the tree back the way the product
			// hydrates it, or cards read as [] after the first refresh write.
			const tree = await new Promise((resolve) => {
				const open = indexedDB.open("perch-db");
				open.onerror = () => resolve(null);
				open.onsuccess = () => {
					const db = open.result;
					try {
						const rq = db
							.transaction("bookmark-tree", "readonly")
							.objectStore("bookmark-tree")
							.get("current");
						rq.onsuccess = () => { db.close(); resolve(rq.result ?? null); };
						rq.onerror = () => { db.close(); resolve(null); };
					} catch { db.close(); resolve(null); }
				};
			});
			if (tree && Array.isArray(tree.cards) && tree.cards.length > 0) {
				return { ...state, cards: tree.cards, folders: tree.folders, itemOrder: tree.itemOrder };
			}
			return state;
		});
	const decode = (thumbId) =>
		evaluate(async (id) => {
			const db = await new Promise((resolve, reject) => {
				const r = indexedDB.open("perch-db");
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
			const dataUrl = await new Promise((resolve, reject) => {
				const r = db
					.transaction("thumbnails")
					.objectStore("thumbnails")
					.get(id);
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			});
			db.close();
			const image = new Image();
			image.src = dataUrl;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = image.naturalWidth;
			canvas.height = image.naturalHeight;
			const ctx = canvas.getContext("2d");
			ctx.drawImage(image, 0, 0);
			return {
				width: canvas.width,
				height: canvas.height,
				rgb: [...ctx.getImageData(10, 10, 1, 1).data],
				dataUrl,
			};
		}, thumbId);
	for (const batch of want("basic") ? [false, true] : []) {
		const name = batch ? "batch" : "single";
		const before = await readState();
		const offset = await evaluate(() => window.__events.length);
		// Per-phase API trace cursor: later assertions slice the background
		// trace from here, so each run is judged on its own backend truth.
		await evaluate(async () => {
			window.__traceCursor = (
				await browser.runtime.getBackgroundPage()
			).__apiTrace.length;
		});
		if (batch) {
			// Trusted WebDriver keyboard gesture drives the actual tray action.
			await cmd("POST", "/actions", {
				actions: [
					{
						type: "key",
						id: "keyboard",
						actions: [
							{ type: "keyDown", value: "\uE009" },
							{ type: "keyDown", value: "a" },
							{ type: "keyUp", value: "a" },
							{ type: "keyUp", value: "\uE009" },
						],
					},
				],
			});
			const button = await find(
				"css selector",
				'[aria-label="Selection actions"]',
			);
			await cmd("POST", `/element/${button}/click`, {});
			await clickText("menuitem", "Refresh previews (3)");
		} else {
			const card = await find("css selector", "[data-marquee-id]");
			await cmd("POST", "/actions", {
				actions: [
					{
						type: "pointer",
						id: "mouse",
						parameters: { pointerType: "mouse" },
						actions: [
							{
								type: "pointerMove",
								origin: { "element-6066-11e4-a52e-4f735466cecf": card },
								x: 0,
								y: 0,
							},
							{ type: "pointerDown", button: 2 },
							{ type: "pointerUp", button: 2 },
						],
					},
				],
			});
			await clickText("menuitem", "Refresh thumbnail");
		}
		// Mid-batch surface sample: the 1500ms scheduler lane keeps the run
		// mid-flight long enough to observe the capture surface as it exists.
		await sleep(1100);
		report.surface = report.surface ?? {};
		report.surface[name] = await evaluate(async () => ({
			windows: (await browser.windows.getAll()).map((window) => ({
				id: window.id,
				type: window.type,
				focused: window.focused,
			})),
			tabs: (await browser.tabs.query({})).map((tab) => ({
				id: tab.id,
				windowId: tab.windowId,
				active: tab.active,
				url: (tab.url ?? "").slice(0, 90),
			})),
		}));
		await waitFor(
			() =>
				evaluate(
					(offset) =>
						window.__events
							.slice(offset)
							.some((e) =>
								["done", "cancelled", "needs-permission"].includes(e.status),
							),
					offset,
				),
			60000,
		);
		const state = await readState();
		for (const index of batch ? [0, 1, 2] : [0]) {
			const c = state.cards[index];
			const pixels = c.thumbId ? await decode(c.thumbId) : null;
			if (pixels) {
				fs.writeFileSync(
					path.join(artifactDir, `${name}-${index}.jpg`),
					Buffer.from(pixels.dataUrl.split(",")[1], "base64"),
				);
				delete pixels.dataUrl;
			}
			record(
				`${name}: card ${index} replaced with correct pixels`,
				c.thumbId !== before.cards[index].thumbId &&
					!!pixels &&
					colors[index].every((v, i) => Math.abs(v - pixels.rgb[i]) < 10),
				pixels,
			);
		}
		const integrity = await evaluate(async () => ({
			tab: await browser.tabs.getCurrent(),
			original: window.__originalTab,
			windows: await browser.windows.getAll(),
			before: window.__originalWindows,
			events: window.__events,
			session: (await browser.storage.session.get("ktab-refresh-batch"))[
				"ktab-refresh-batch"
			],
			tabs: await browser.tabs.query({}),
			captureUrl: browser.runtime.getURL("/capture.html"),
		}));
		record(
			`${name}: dashboard preserved`,
			integrity.tab.id === integrity.original.id &&
				integrity.tab.url === integrity.original.url &&
				integrity.tab.windowId === integrity.original.windowId,
		);
		record(
			`${name}: resources cleaned`,
			integrity.windows.length === integrity.before.length &&
				!integrity.session,
		);
		const runTrace = await evaluate(async () =>
			(await browser.runtime.getBackgroundPage()).__apiTrace
				.slice(window.__traceCursor ?? 0)
				.map((row) => row.method),
		);
		// The Firefox backend owns no secondary window. The lane discipline
		// (round-2 rework) activates the single lane tab before every
		// capture, so tabs.update + exactly 2 tabs.create (anchor + lane)
		// per run are expected; windows.create/remove would be a leak.
		record(
			`${name}: lane surface — no window created/removed, one lane tab activated`,
			!runTrace.includes("windows.create") &&
				!runTrace.includes("windows.remove") &&
				runTrace.filter((m) => m === "tabs.create").length === 2 &&
				runTrace.includes("tabs.update"),
			[...new Set(runTrace)].join(","),
		);
		const leftovers = integrity.tabs.filter(
			(tab) =>
				tab.id !== integrity.original.id &&
				((tab.url ?? "").startsWith(integrity.captureUrl) ||
					(tab.url ?? "").startsWith(fixtureBase)),
		);
		// The anchor and capture tabs live in the user's window, so window
		// counts cannot see leaks; only the tab census can.
		record(
			`${name}: no leftover anchor or capture tabs`,
			leftovers.length === 0,
			leftovers.map((tab) => tab.url),
		);
		const sample = report.surface[name];
		record(
			`${name}: mid-batch surface stays window-free`,
			sample.windows.length === integrity.before.length &&
				sample.windows.every((window) => window.type === "normal"),
			sample.windows,
		);
		record(
			`${name}: anchor tab present while capturing`,
			sample.tabs.some((tab) =>
				(tab.url ?? "").startsWith(integrity.captureUrl),
			),
			sample.tabs
				.filter((tab) => (tab.url ?? "").startsWith(integrity.captureUrl))
				.map((tab) => `${tab.id}:${tab.url}`),
		);
		report[name] = integrity;
	}
	// Compare browser-native background capture strategies after the unchanged baseline.
	report.probes = [];
	for (const minimized of want("probes") ? [false, true] : []) {
		const probe = await evaluate(
			async ({ url, minimized }) => {
				let win;
				let tab;
				try {
					if (minimized) {
						win = await browser.windows.create({
							url,
							state: "minimized",
							focused: false,
						});
						tab = win.tabs[0];
					} else tab = await browser.tabs.create({ url, active: false });
					for (
						let i = 0;
						i < 100 && (await browser.tabs.get(tab.id)).status !== "complete";
						i++
					)
						await new Promise((r) => setTimeout(r, 100));
					await new Promise((r) => setTimeout(r, 1800));
					const dataUrl = await browser.tabs.captureTab(tab.id, {
						format: "jpeg",
						quality: 82,
					});
					const image = new Image();
					image.src = dataUrl;
					await image.decode();
					const canvas = document.createElement("canvas");
					canvas.width = image.naturalWidth;
					canvas.height = image.naturalHeight;
					const ctx = canvas.getContext("2d");
					ctx.drawImage(image, 0, 0);
					return {
						minimized,
						tab: await browser.tabs.get(tab.id),
						window: await browser.windows.get(tab.windowId),
						rgb: [...ctx.getImageData(10, 10, 1, 1).data],
						dataUrl,
					};
				} catch (e) {
					return { minimized, error: String(e) };
				} finally {
					if (win) await browser.windows.remove(win.id);
					else if (tab) await browser.tabs.remove(tab.id);
				}
			},
			{ url: seed.state.cards[2].url, minimized },
		);
		if (probe.dataUrl) {
			fs.writeFileSync(
				path.join(artifactDir, `probe-${minimized}.jpg`),
				Buffer.from(probe.dataUrl.split(",")[1], "base64"),
			);
			delete probe.dataUrl;
		}
		report.probes.push(probe);
	}
	if (want("basic")) {
	// ── Cancel lifecycle: a mid-batch cancel must release the surface too ──
	const cancelCursor = await evaluate(async () => {
		window.__cancelCursor = (
			await browser.runtime.getBackgroundPage()
		).__apiTrace.length;
		return window.__events.length;
	});
	const stateBeforeCancel = await readState();
	await cmd("POST", "/actions", {
		actions: [
			{
				type: "key",
				id: "keyboard",
				actions: [
					{ type: "keyDown", value: "\uE009" },
					{ type: "keyDown", value: "a" },
					{ type: "keyUp", value: "a" },
					{ type: "keyUp", value: "\uE009" },
				],
			},
		],
	});
	const cancelMenu = await find(
		"css selector",
		'[aria-label="Selection actions"]',
	);
	await cmd("POST", `/element/${cancelMenu}/click`, {});
	await clickText("menuitem", "Refresh previews (3)");
	await waitFor(
		() =>
			evaluate(
				(offset) =>
					window.__events
						.slice(offset)
						.some((event) => event.status === "card-done"),
				cancelCursor,
			),
		25000,
	);
	// Land mid-batch: the next card is in flight when the cancel arrives.
	await sleep(1100);
	await evaluate(() => browser.runtime.sendMessage({ type: "refresh:cancel" }));
	await waitFor(
		() =>
			evaluate(
				(offset) =>
					window.__events
						.slice(offset)
						.some((event) => event.status === "cancelled"),
				cancelCursor,
			),
		30000,
	);
	const afterCancel = await evaluate(async () => ({
		windows: await browser.windows.getAll(),
		tabs: await browser.tabs.query({}),
		session: (await browser.storage.session.get("ktab-refresh-batch"))[
			"ktab-refresh-batch"
		],
		dashId: (await browser.tabs.getCurrent()).id,
		captureUrl: browser.runtime.getURL("/capture.html"),
		trace: (await browser.runtime.getBackgroundPage()).__apiTrace
			.slice(window.__cancelCursor ?? 0)
			.map((row) => row.method),
	}));
	record(
		"cancel: batch stopped, session released, lane surface reused",
		!afterCancel.session &&
			!afterCancel.trace.includes("windows.create") &&
			!afterCancel.trace.includes("windows.remove") &&
			afterCancel.trace.includes("tabs.create") &&
			afterCancel.trace.includes("tabs.update"),
		[...new Set(afterCancel.trace)].join(","),
	);
	record(
		"cancel: no secondary window",
		afterCancel.windows.length === (report.single?.before?.length ?? 1),
		afterCancel.windows.map((window) => ({ id: window.id, type: window.type })),
	);
	const cancelLeftovers = afterCancel.tabs.filter(
		(tab) =>
			tab.id !== afterCancel.dashId &&
			((tab.url ?? "").startsWith(afterCancel.captureUrl) ||
				(tab.url ?? "").startsWith(fixtureBase)),
	);
	record(
		"cancel: no leftover anchor or capture tabs",
		cancelLeftovers.length === 0,
		cancelLeftovers.map((tab) => tab.url),
	);
	const cancelStateFinal = await readState();
	const replaced = cancelStateFinal.cards.filter(
		(card, index) =>
			card.thumbId !== (stateBeforeCancel.cards[index] ?? card).thumbId,
	).length;
	record(
		"cancel: partial progress preserved, rest untouched",
		replaced >= 1 && replaced <= 3,
		{ replaced, total: cancelStateFinal.cards.length },
	);
	report.afterCancel = afterCancel;
	report.apiTrace = await evaluate(
		async () => (await browser.runtime.getBackgroundPage()).__apiTrace,
	);
	report.events = await evaluate(() => window.__events);

	}
	// ── Lane reuse at scale: 20 thumb-less cards through ONE lane tab ──
	// Driven by runtime message (no UI clicks, no manual focus): the lane
	// must focus+activate+assert by itself for every capture, create
	// exactly one anchor+lane pair, and restore the dashboard tab after.
	if (want("lane20")) {
		const laneState0 = await readState();
		const template = laneState0.cards[0];
		const laneFolderId = template.folderId;
		const laneCards = Array.from({ length: 20 }, (_, i) => ({
			...template,
			id: `lane-${i}`,
			title: `Lane ${i}`,
			url: `${fixtureBase}/target/${i}`,
			thumbId: null,
			capturedAt: null,
			order: i,
		}));
		const laneItemOrder = {
			...laneState0.itemOrder,
			[laneFolderId]: laneCards.map((c) => `card:${c.id}`),
		};
		await evaluate(
			async ({ cards, folders, itemOrder }) => {
				const raw = (await browser.storage.local.get("perch-setup"))[
					"perch-setup"
				];
				const envelope = JSON.parse(raw);
				envelope.state.cards = cards;
				envelope.state.folders = folders;
				envelope.state.itemOrder = itemOrder;
				await browser.storage.local.set({
					"perch-setup": JSON.stringify(envelope),
				});
				const db = await new Promise((resolve, reject) => {
					const r = indexedDB.open("perch-db");
					r.onsuccess = () => resolve(r.result);
					r.onerror = () => reject(r.error);
				});
				await new Promise((resolve, reject) => {
					const rq = db
						.transaction("bookmark-tree", "readwrite")
						.objectStore("bookmark-tree")
						.put({ cards, folders, itemOrder }, "current");
					rq.onsuccess = () => resolve();
					rq.onerror = () => reject(rq.error);
				});
				db.close();
			},
			{
				cards: laneCards,
				folders: laneState0.folders,
				itemOrder: laneItemOrder,
			},
		);
		await cmd("POST", "/refresh", {});
		await waitFor(() => evaluate(() => !!document.querySelector("main")));
		// The reload wiped the observer tap installed on the old page
		// instance; reinstall it (the background API wrapper survives).
		await evaluate(async () => {
			window.__events = [];
			window.__originalTab = await browser.tabs.getCurrent();
			window.__originalWindows = await browser.windows.getAll();
			browser.runtime.onMessage.addListener((m) => {
				if (m?.type === "refresh:progress")
					window.__events.push({ at: Date.now(), ...m });
			});
		});
		await waitFor(
			async () => (await readState()).cards.length === 20,
			30000,
		);
		await sleep(1500);
		const laneEventCursor = await evaluate(async () => {
			window.__laneTraceCursor = (
				await browser.runtime.getBackgroundPage()
			).__apiTrace.length;
			return window.__events.length;
		});
		await evaluate(
			(ids) =>
				browser.runtime.sendMessage({
					type: "refresh:batch",
					cardIds: ids,
				}),
			laneCards.map((c) => c.id),
		);
		await waitFor(
			() =>
				evaluate(
					(offset) =>
						window.__events
							.slice(offset)
							.some((e) => e.status === "done"),
					laneEventCursor,
				),
			240000,
		);
		const laneTerminal = await evaluate(
			(offset) =>
				window.__events
					.slice(offset)
					.filter((e) => e.status === "done")
					.at(-1),
			laneEventCursor,
		);
		record(
			"lane20: all 20 updated, none failed",
			laneTerminal?.updated === 20 && laneTerminal?.failed === 0,
			JSON.stringify({
				updated: laneTerminal?.updated,
				failed: laneTerminal?.failed,
				errors: (laneTerminal?.recent || []).filter((r) => !r.ok),
			}),
		);
		const laneState = await readState();
		record(
			"lane20: all 20 thumbs in storage",
			laneState.cards.filter((c) => c.thumbId).length === 20,
			`thumbed=${laneState.cards.filter((c) => c.thumbId).length}/20`,
		);
		const laneTrace = await evaluate(
			async () =>
				(await browser.runtime.getBackgroundPage()).__apiTrace.slice(
					window.__laneTraceCursor ?? 0,
				),
		);
		const laneCreates = laneTrace.filter((r) => r.method === "tabs.create");
		const laneWindowCreates = laneTrace.filter(
			(r) => r.method === "windows.create",
		).length;
		const laneCaptures = laneTrace.filter(
			(r) =>
				r.method === "tabs.captureVisibleTab" ||
				r.method === "tabs.captureTab",
		);
		const laneTabId = laneCreates[1]?.result?.id;
		record(
			"lane20: exactly anchor+lane tabs created, no windows",
			laneCreates.length === 2 &&
				laneWindowCreates === 0 &&
				laneTabId !== undefined,
			`tabs.create=${laneCreates.length} windows.create=${laneWindowCreates} lane=${laneTabId}`,
		);
		// captureTab is captured as a direct reference at import, so the
		// wrapper cannot observe direct-path captures; landed thumbs above
		// prove them. Any fallback captureVisibleTab rows must be focused.
		record(
			"lane20: every trace-visible capture succeeded focused+active (direct path proven by landed thumbs)",
			laneCaptures.every(
				(c) =>
					!c.error &&
					(c.method === "tabs.captureTab" ||
						(c.activeTabId === laneTabId &&
							c.focusedWindowId === c.windowId)),
			),
			JSON.stringify(
				laneCaptures.map((c) => ({
					m: c.method,
					a: c.activeTabId,
					f: c.focusedWindowId,
					w: c.windowId,
					err: c.error ?? null,
				})),
			),
		);
		const laneActive = await evaluate(async () => ({
			active: (await browser.tabs.query({ active: true }))[0]?.id ?? null,
			dash: window.__originalTab?.id ?? null,
		}));
		record(
			"lane20: dashboard tab active again after batch",
			laneActive.active === laneActive.dash && laneActive.dash !== null,
			JSON.stringify(laneActive),
		);
		const laneFirst = laneState.cards.find((c) => c.id === "lane-0");
		const lanePx = laneFirst?.thumbId
			? await decode(laneFirst.thumbId).catch(() => null)
			: null;
		record(
			"lane20: card lane-0 pixels match target/0",
			!!lanePx &&
				colors[0].every((v, i) => Math.abs(v - lanePx.rgb[i]) < 10),
			lanePx ? { rgb: lanePx.rgb } : null,
		);
		report.lane20 = {
			terminal: laneTerminal,
			captures: laneCaptures.length,
			laneTabId,
		};
	}

	// ── Lane reuse on REAL public sites (round-2 addition) ──
	// Local solid-color fixtures load instantly with no redirects or heavy
	// JS — the conditions that break capture in the wild. This bulk leg
	// seeds real URLs (http->https upgrades, apex<->www, heavy/SPA pages,
	// slow loads) and drives the same single lane with no manual focus.
	// A site that genuinely cannot be captured must surface as a per-item
	// error after retries, never silently pass or vanish.
	if (want("real")) {
		const REAL_URLS = [
			"http://example.com/",
			"https://example.com/",
			"https://www.example.com/",
			"http://www.example.com/",
			"http://neverssl.com/",
			"https://en.wikipedia.org/wiki/Calculator",
			"https://en.wikipedia.org/wiki/Browser_extension",
			"https://developer.mozilla.org/en-US/docs/Web",
			"https://github.com/",
			"https://news.ycombinator.com/",
			"https://www.wikipedia.org/",
			"https://openlibrary.org/",
			"https://www.gutenberg.org/",
			"https://archive.org/",
			"https://www.python.org/",
			"https://www.mozilla.org/en-US/firefox/",
			"https://duckduckgo.com/",
			"https://www.bbc.com/",
			"https://www.w3.org/",
			"https://www.ietf.org/",
			"https://www.kernel.org/",
			"https://www.rfc-editor.org/",
		];
		const realState0 = await readState();
		const realTemplate = realState0.cards[0];
		const realFolderId = realTemplate.folderId;
		const realCards = REAL_URLS.map((url, i) => ({
			...realTemplate,
			id: `real-${i}`,
			title: url,
			url,
			thumbId: null,
			capturedAt: null,
			order: i,
		}));
		const AUTO_REAL_URL = "https://www.iana.org/domains/root/db";
		const autoRealCard = {
			...realTemplate,
			id: "real-auto",
			title: AUTO_REAL_URL,
			url: AUTO_REAL_URL,
			thumbId: null,
			capturedAt: null,
			order: REAL_URLS.length,
		};
		const allRealCards = [...realCards, autoRealCard];
		const realItemOrder = {
			...realState0.itemOrder,
			[realFolderId]: allRealCards.map((c) => `card:${c.id}`),
		};
		await evaluate(
			async ({ cards, folders, itemOrder }) => {
				const raw = (await browser.storage.local.get("perch-setup"))[
					"perch-setup"
				];
				const envelope = JSON.parse(raw);
				envelope.state.cards = cards;
				envelope.state.folders = folders;
				envelope.state.itemOrder = itemOrder;
				await browser.storage.local.set({
					"perch-setup": JSON.stringify(envelope),
				});
				const db = await new Promise((resolve, reject) => {
					const r = indexedDB.open("perch-db");
					r.onsuccess = () => resolve(r.result);
					r.onerror = () => reject(r.error);
				});
				await new Promise((resolve, reject) => {
					const rq = db
						.transaction("bookmark-tree", "readwrite")
						.objectStore("bookmark-tree")
						.put({ cards, folders, itemOrder }, "current");
					rq.onsuccess = () => resolve();
					rq.onerror = () => reject(rq.error);
				});
				db.close();
			},
			{
				cards: allRealCards,
				folders: realState0.folders,
				itemOrder: realItemOrder,
			},
		);
		await cmd("POST", "/refresh", {});
		await waitFor(() => evaluate(() => !!document.querySelector("main")));
		await evaluate(async () => {
			window.__events = [];
			window.__originalTab = await browser.tabs.getCurrent();
			window.__originalWindows = await browser.windows.getAll();
			browser.runtime.onMessage.addListener((m) => {
				if (m?.type === "refresh:progress")
					window.__events.push({ at: Date.now(), ...m });
			});
		});
		await waitFor(
			async () =>
				(await readState()).cards.length === REAL_URLS.length + 1,
			30000,
		);
		await sleep(1500);
		const realEventCursor = await evaluate(async () => {
			window.__realTraceCursor = (
				await browser.runtime.getBackgroundPage()
			).__apiTrace.length;
			return window.__events.length;
		});
		await evaluate(
			(ids) =>
				browser.runtime.sendMessage({
					type: "refresh:batch",
					cardIds: ids,
				}),
			realCards.map((c) => c.id),
		);
		await waitFor(
			() =>
				evaluate(
					(offset) =>
						window.__events
							.slice(offset)
							.some((e) => e.status === "done"),
					realEventCursor,
				),
			600000,
		);
		const realTerminal = await evaluate(
			(offset) =>
				window.__events
					.slice(offset)
					.filter((e) => e.status === "done")
					.at(-1),
			realEventCursor,
		);
		const realState = await readState();
		const realById = new Map(realState.cards.map((c) => [c.id, c]));
		const realRecent = new Map(
			(realTerminal?.recent || []).map((r) => [r.cardId, r]),
		);
		const unaccounted = realCards.filter((c) => {
			const landed = !!realById.get(c.id)?.thumbId;
			const failedWithError =
				realRecent.get(c.id)?.ok === false &&
				typeof realRecent.get(c.id)?.error === "string" &&
				realRecent.get(c.id).error.length > 0;
			return !landed && !failedWithError;
		});
		const landedCount = realCards.filter(
			(c) => realById.get(c.id)?.thumbId,
		).length;
		record(
			"lane-real: every item accounted (thumb landed or logged per-item error)",
			unaccounted.length === 0 &&
				(realTerminal?.updated ?? 0) + (realTerminal?.failed ?? 0) ===
					REAL_URLS.length,
			JSON.stringify({
				updated: realTerminal?.updated,
				failed: realTerminal?.failed,
				landed: landedCount,
				unaccounted: unaccounted.map((c) => c.id),
				errors: (realTerminal?.recent || []).filter((r) => !r.ok),
			}),
		);
		const realTrace = await evaluate(
			async () =>
				(await browser.runtime.getBackgroundPage()).__apiTrace.slice(
					window.__realTraceCursor ?? 0,
				),
		);
		const realCreates = realTrace.filter((r) => r.method === "tabs.create");
		const realWindowCreates = realTrace.filter(
			(r) => r.method === "windows.create",
		).length;
		const realCaptures = realTrace.filter(
			(r) =>
				r.method === "tabs.captureVisibleTab" ||
				r.method === "tabs.captureTab",
		);
		const realLaneTabId = realCreates[1]?.result?.id;
		record(
			"lane-real: exactly anchor+lane tabs created, no windows",
			realCreates.length === 2 &&
				realWindowCreates === 0 &&
				realLaneTabId !== undefined,
			`tabs.create=${realCreates.length} windows.create=${realWindowCreates} lane=${realLaneTabId}`,
		);
		record(
			"lane-real: every trace-visible capture succeeded focused+active (direct path proven by landed thumbs)",
			realCaptures.every(
				(c) =>
					!c.error &&
					(c.method === "tabs.captureTab" ||
						(c.activeTabId === realLaneTabId &&
							c.focusedWindowId === c.windowId)),
			),
			JSON.stringify(
				realCaptures.map((c) => ({
					m: c.method,
					a: c.activeTabId,
					f: c.focusedWindowId,
					w: c.windowId,
					err: c.error ?? null,
				})),
			),
		);
		const realActive = await evaluate(async () => ({
			active: (await browser.tabs.query({ active: true }))[0]?.id ?? null,
			dash: window.__originalTab?.id ?? null,
		}));
		record(
			"lane-real: dashboard tab active again after batch",
			realActive.active === realActive.dash && realActive.dash !== null,
			JSON.stringify(realActive),
		);
		const realLanded = realCards
			.map((c) => realById.get(c.id))
			.filter((c) => c?.thumbId)
			.slice(0, 3);
		let realSizesOk = realLanded.length > 0;
		for (const c of realLanded) {
			const decoded = await decode(c.thumbId).catch(() => null);
			if (!decoded?.dataUrl || decoded.dataUrl.length < 3000)
				realSizesOk = false;
		}
		record(
			"lane-real: landed thumbs are real screenshots (spot-checked sizes)",
			realSizesOk,
			`spotChecked=${realLanded.length}`,
		);
		// Auto-capture leg: opening the saved thumb-less site in an active
		// tab (the user's own visit) must land its thumb with no extra
		// product surface — no windows created by the capture pipeline.
		await evaluate(async () => {
			window.__realAutoCursor = (
				await browser.runtime.getBackgroundPage()
			).__apiTrace.length;
		});
		const autoTabCreated = await evaluate(
			async (url) => await browser.tabs.create({ url, active: true }),
			AUTO_REAL_URL,
		);
		let autoCard = null;
		await waitFor(
			async () => {
				autoCard = (await readState()).cards.find(
					(c) => c.id === "real-auto",
				);
				return autoCard?.thumbId ? autoCard : null;
			},
			45000,
		).catch(() => null);
		record(
			"lane-real auto: visited thumb-less site gains thumb with no manual steps",
			!!autoCard?.thumbId,
			JSON.stringify(autoCard),
		);
		const autoTrace = await evaluate(
			async () =>
				(await browser.runtime.getBackgroundPage()).__apiTrace.slice(
					window.__realAutoCursor ?? 0,
				),
		);
		const autoCaptures = autoTrace.filter(
			(r) => r.method === "tabs.captureVisibleTab",
		);
		record(
			"lane-real auto: capture ran on the visited active tab in the focused window, no window created",
			autoCaptures.length > 0 &&
				autoCaptures.every(
					(c) =>
						c.activeTabId === autoTabCreated?.id &&
						c.focusedWindowId === c.windowId,
				) &&
				autoTrace.filter((r) => r.method === "windows.create").length ===
					0,
			JSON.stringify(
				autoCaptures.map((c) => ({
					a: c.activeTabId,
					f: c.focusedWindowId,
					w: c.windowId,
					err: c.error ?? null,
				})),
			),
		);
		if (autoTabCreated?.id !== undefined) {
			await evaluate(
				async (id) => await browser.tabs.remove(id).catch(() => undefined),
				autoTabCreated.id,
			);
			await evaluate(async () => {
				const dash = window.__originalTab?.id;
				if (dash !== undefined)
					await browser.tabs
						.update(dash, { active: true })
						.catch(() => undefined);
			});
		}
		report.laneReal = {
			terminal: realTerminal,
			landed: landedCount,
			unaccounted: unaccounted.map((c) => c.id),
			captures: realCaptures.length,
			laneTabId: realLaneTabId,
		};
	}

	// ── Round-3 legs: focus loss / minimized / lane-tab closed (real sites) ──
	// Same 22 real URLs as lane-real. Focus loss must PAUSE (or, on the
	// invisible direct-capture path, not disturb the batch at all) — never
	// flood per-item errors; minimized likewise; a closed lane tab is
	// recreated exactly once. Zero manual focus steps in all legs.
	if (want("round3")) {
		const REAL_URLS_FF = [
			"http://example.com/",
			"https://example.com/",
			"https://www.example.com/",
			"http://www.example.com/",
			"http://neverssl.com/",
			"https://en.wikipedia.org/wiki/Calculator",
			"https://en.wikipedia.org/wiki/Browser_extension",
			"https://developer.mozilla.org/en-US/docs/Web",
			"https://github.com/",
			"https://news.ycombinator.com/",
			"https://www.wikipedia.org/",
			"https://openlibrary.org/",
			"https://www.gutenberg.org/",
			"https://archive.org/",
			"https://www.python.org/",
			"https://www.mozilla.org/en-US/firefox/",
			"https://duckduckgo.com/",
			"https://www.bbc.com/",
			"https://www.w3.org/",
			"https://www.ietf.org/",
			"https://www.kernel.org/",
			"https://www.rfc-editor.org/",
		];
		async function seedRealFF(prefix) {
			const st0 = await readState();
			const tpl = st0.cards[0];
			const cards = REAL_URLS_FF.map((url, i) => ({
				...tpl,
				id: `${prefix}-${i}`,
				title: url,
				url,
				thumbId: null,
				capturedAt: null,
				order: i,
			}));
			const itemOrder = {
				...st0.itemOrder,
				[tpl.folderId]: cards.map((c) => `card:${c.id}`),
			};
			await evaluate(
				async ({ cards, folders, itemOrder }) => {
					const raw = (await browser.storage.local.get("perch-setup"))[
						"perch-setup"
					];
					const envelope = JSON.parse(raw);
					envelope.state.cards = cards;
					envelope.state.folders = folders;
					envelope.state.itemOrder = itemOrder;
					await browser.storage.local.set({
						"perch-setup": JSON.stringify(envelope),
					});
					const db = await new Promise((resolve, reject) => {
						const r = indexedDB.open("perch-db");
						r.onsuccess = () => resolve(r.result);
						r.onerror = () => reject(r.error);
					});
					await new Promise((resolve, reject) => {
						const rq = db
							.transaction("bookmark-tree", "readwrite")
							.objectStore("bookmark-tree")
							.put({ cards, folders, itemOrder }, "current");
						rq.onsuccess = () => resolve();
						rq.onerror = () => reject(rq.error);
					});
					db.close();
				},
				{ cards, folders: st0.folders, itemOrder },
			);
			await cmd("POST", "/refresh", {});
			await waitFor(() => evaluate(() => !!document.querySelector("main")));
			await evaluate(async () => {
				window.__events = [];
				window.__originalTab = await browser.tabs.getCurrent();
				window.__originalWindows = await browser.windows.getAll();
				browser.runtime.onMessage.addListener((m) => {
					if (m?.type === "refresh:progress")
						window.__events.push({ at: Date.now(), ...m });
				});
			});
			await waitFor(
				async () => (await readState()).cards.length === REAL_URLS_FF.length,
				30000,
			);
			await sleep(1200);
			return cards;
		}
		async function runRealBatchFF(cards) {
			const cursors = await evaluate(async () => {
				window.__legTraceCursor = (
					await browser.runtime.getBackgroundPage()
				).__apiTrace.length;
				return window.__events.length;
			});
			await evaluate(
				(ids) =>
					browser.runtime.sendMessage({
						type: "refresh:batch",
						cardIds: ids,
					}),
				cards.map((c) => c.id),
			);
			return cursors;
		}
		async function waitLegCompletedFF(cursor, n, timeoutMs) {
			const t0 = Date.now();
			while (Date.now() - t0 < timeoutMs) {
				const snap = await evaluate(
					(o) => {
						const evs = window.__events.slice(o);
						return {
							completed: evs.at(-1)?.completed ?? 0,
							done: evs.some((e) => e.status === "done"),
						};
					},
					cursor,
				).catch(() => ({ completed: 0, done: false }));
				if (snap.done || snap.completed >= n) return snap;
				await sleep(1000);
			}
			return { completed: 0, done: false };
		}
		async function waitLegTerminalFF(cursor, timeoutMs) {
			await waitFor(
				() =>
					evaluate(
						(o) => window.__events.slice(o).some((e) => e.status === "done"),
						cursor,
					),
				timeoutMs,
			);
			return evaluate(
				(o) =>
					window.__events
						.slice(o)
						.filter((e) => e.status === "done")
						.at(-1),
				cursor,
			);
		}
		async function legTraceFF() {
			return evaluate(
				async (from) =>
					(await browser.runtime.getBackgroundPage()).__apiTrace.slice(from),
				await evaluate(() => window.__legTraceCursor ?? 0),
			);
		}
		function legAccountedFF(terminal, state, cards) {
			const byId = new Map(state.cards.map((c) => [c.id, c]));
			const recent = new Map(
				(terminal?.recent || []).map((r) => [r.cardId, r]),
			);
			const unaccounted = cards
				.map((c) => c.id)
				.filter((id) => {
					const landed = !!byId.get(id)?.thumbId;
					const failedWithError =
						recent.get(id)?.ok === false &&
						typeof recent.get(id)?.error === "string" &&
						recent.get(id).error.length > 0;
					return !landed && !failedWithError;
				});
			const landed = cards.filter((c) => byId.get(c.id)?.thumbId).length;
			return { unaccounted, landed };
		}

		// Focus-loss leg: overlay window focused over the browser for 20s.
		if (FF_LEG === "all" || FF_LEG === "focus") {
			const cards = await seedRealFF("ffocus");
			const cursor = await runRealBatchFF(cards);
			await waitLegCompletedFF(cursor, 5, 300000);
			const overlayId = await evaluate(async () => {
				const w = await browser.windows.create({
					url: "about:blank",
					focused: true,
					width: 420,
					height: 320,
				});
				return w.id;
			});
			await sleep(20000);
			const midFocus = await evaluate(
				(o) => ({
					done: window.__events
						.slice(o)
						.some((e) => e.status === "done"),
					paused: window.__events
						.slice(o)
						.some((e) => e.status === "paused"),
					completed: window.__events.slice(o).at(-1)?.completed ?? 0,
				}),
				cursor,
			);
			await evaluate(
				async (id) => await browser.windows.remove(id),
				overlayId,
			);
			const terminal = await waitLegTerminalFF(cursor, 600000);
			const state = await readState();
			const acc = legAccountedFF(terminal, state, cards);
			record(
				"lane-focus(FF): all accounted after overlay, zero focus-loss failures",
				acc.unaccounted.length === 0 && terminal?.failed === 0,
				JSON.stringify({
					updated: terminal?.updated,
					failed: terminal?.failed,
					landed: acc.landed,
					unaccounted: acc.unaccounted,
					mid: midFocus,
					errors: (terminal?.recent || []).filter((r) => !r.ok),
				}),
			);
			const trace = await legTraceFF();
			record(
				"lane-focus(FF): one anchor+lane pair, no windows created by product",
				trace.filter((r) => r.method === "tabs.create").length === 2 &&
					trace.filter((r) => r.method === "windows.create").length === 0,
				JSON.stringify({
					tabsCreate: trace.filter((r) => r.method === "tabs.create").length,
					windowsCreate: trace.filter((r) => r.method === "windows.create")
						.length,
					captures: trace.filter(
						(r) =>
							r.method === "tabs.captureVisibleTab" ||
							r.method === "tabs.captureTab",
					).length,
				}),
			);
		}

		// Minimized leg: dashboard window minimized mid-batch for 20s.
		if (FF_LEG === "all" || FF_LEG === "min") {
			const cards = await seedRealFF("fmin");
			const cursor = await runRealBatchFF(cards);
			await waitLegCompletedFF(cursor, 5, 300000);
			const winId = await evaluate(async () => {
				const w = await browser.windows.getCurrent();
				await browser.windows.update(w.id, { state: "minimized" });
				return w.id;
			});
			const completedAtMinStart = await evaluate(
				(o) => window.__events.slice(o).at(-1)?.completed ?? 0,
				cursor,
			);
			await sleep(20000);
			const midMin = await evaluate(
				(o) => ({
					done: window.__events
						.slice(o)
						.some((e) => e.status === "done"),
					paused: window.__events
						.slice(o)
						.some((e) => e.status === "paused"),
					completed: window.__events.slice(o).at(-1)?.completed ?? 0,
				}),
				cursor,
			);
			await evaluate(
				async (id) =>
					await browser.windows.update(id, {
						state: "normal",
						focused: true,
					}),
				winId,
			);
			const terminal = await waitLegTerminalFF(cursor, 600000);
			const state = await readState();
			const acc = legAccountedFF(terminal, state, cards);
			record(
				"lane-minimized(FF): all accounted after restore, zero minimize-caused failures",
				acc.unaccounted.length === 0 && terminal?.failed === 0,
				JSON.stringify({
					updated: terminal?.updated,
					failed: terminal?.failed,
					landed: acc.landed,
					unaccounted: acc.unaccounted,
					completedAtMinStart,
					mid: midMin,
					capturedWhileMinimized:
						midMin.completed > completedAtMinStart,
					errors: (terminal?.recent || []).filter((r) => !r.ok),
				}),
			);
		}

		// Closed-lane-tab leg: lane tab removed mid-batch, recreated once.
		if (FF_LEG === "all" || FF_LEG === "closed") {
			const cards = await seedRealFF("fclose");
			const cursor = await runRealBatchFF(cards);
			await waitLegCompletedFF(cursor, 5, 300000);
			const traceBeforeClose = await legTraceFF();
			const laneId =
				traceBeforeClose.filter((r) => r.method === "tabs.create")[1]
					?.result?.id;
			record(
				"lane-closed(FF): lane tab identified mid-batch",
				laneId !== undefined,
				`lane=${laneId}`,
			);
			if (laneId !== undefined) {
				await evaluate(
					async (id) => await browser.tabs.remove(id),
					laneId,
				);
			}
			const terminal = await waitLegTerminalFF(cursor, 600000);
			const state = await readState();
			const acc = legAccountedFF(terminal, state, cards);
			record(
				"lane-closed(FF): all accounted after lane recreation, zero failures",
				acc.unaccounted.length === 0 && terminal?.failed === 0,
				JSON.stringify({
					updated: terminal?.updated,
					failed: terminal?.failed,
					landed: acc.landed,
					unaccounted: acc.unaccounted,
					errors: (terminal?.recent || []).filter((r) => !r.ok),
				}),
			);
			const trace = await legTraceFF();
			record(
				"lane-closed(FF): lane recreated exactly once (anchor+lane+lane2), no windows",
				trace.filter((r) => r.method === "tabs.create").length === 3 &&
					trace.filter((r) => r.method === "windows.create").length === 0,
				JSON.stringify({
					tabsCreate: trace.filter((r) => r.method === "tabs.create").length,
					windowsCreate: trace.filter((r) => r.method === "windows.create")
						.length,
				}),
			);
		}
	}

	// ── corner scale + search shape morph (Gecko) ──
	const cornerProbe = { morph: [] };
	{
		const original = await evaluate(
			async () =>
				(await browser.storage.local.get("perch-setup"))["perch-setup"],
		);
		const patch = (tier) =>
			evaluate(async (tier) => {
				const raw = (await browser.storage.local.get("perch-setup"))[
					"perch-setup"
				];
				const envelope = JSON.parse(raw);
				envelope.state.settings.search.enabled = true;
				envelope.state.settings.cornerScale = tier;
				await browser.storage.local.set({
					"perch-setup": JSON.stringify(envelope),
				});
				return true;
			}, tier);
		const read = () =>
			evaluate(() => {
				const root = getComputedStyle(document.documentElement);
				const surface = document.querySelector(
					"[data-unified-search] form",
				)?.parentElement;
				// Bookmark/folder cards, not quick-link icon tiles: both share
				// .dial-card, but icon tiles intentionally pin their own
				// Home-Screen squircle and never follow the corner scale.
				// The marquee id lives on the grid-cell wrapper, so the card
				// itself is a descendant of it.
				const card = document.querySelector("[data-marquee-id] .dial-card");
				const cardStyle = card ? getComputedStyle(card) : null;
				return {
					attr: document.documentElement.dataset.ktabCorner ?? "",
					collapsedVar: root
						.getPropertyValue("--shape-search-collapsed")
						.trim(),
					collapsedRadius: surface
						? getComputedStyle(surface).borderTopLeftRadius
						: "",
					expandedVar: root.getPropertyValue("--shape-surface").trim(),
					expandedFallbackVar: root
						.getPropertyValue("--shape-surface-fallback")
						.trim(),
					cardVar: root.getPropertyValue("--shape-card").trim(),
					cardFallbackVar: root
						.getPropertyValue("--shape-card-fallback")
						.trim(),
					cardRadius: cardStyle ? cardStyle.borderTopLeftRadius : "",
					cardSquircle: cardStyle
						? cardStyle.getPropertyValue("--squircle-r").trim()
						: "",
					cardClass: card ? card.className : "",
					cornerShapeSupported: CSS.supports("corner-shape", "squircle"),
				};
			});
		const reload = async () => {
			await cmd("POST", "/refresh", {});
			await waitFor(() => evaluate(() => !!document.querySelector("main")));
			await sleep(500);
		};

		await patch("discreet");
		await reload();
		cornerProbe.discreet = await read();

		await patch("soft");
		await reload();
		cornerProbe.soft = await read();

		await patch("rounded");
		await reload();
		cornerProbe.rounded = await read();
		// Start the morph from a blurred, settled close state so focus() emits
		// a real focus event and the transition runs from its first frame.
		await evaluate(() => document.activeElement?.blur?.());
		await sleep(300);
		// Sample the radius across the open choreography. Finite endpoints
		// (28px resting capsule → 14px calibrated surface fallback at this
		// tier) must produce values strictly between the ends; before the
		// fix the pill held through the transition and snapped, so no
		// sample ever landed inside the range.
		cornerProbe.morph = await evaluate(
			() =>
				new Promise((resolve) => {
					const surface = document.querySelector(
						"[data-unified-search] form",
					)?.parentElement;
					const input = surface?.querySelector("input");
					input?.focus();
					const samples = [];
					const started = performance.now();
					const tick = () => {
						samples.push({
							at: Math.round(performance.now() - started),
							radius: Number.parseFloat(
								getComputedStyle(surface).borderTopLeftRadius,
							),
						});
						if (performance.now() - started < 260) {
							requestAnimationFrame(tick);
						} else {
							resolve(samples);
						}
					};
					requestAnimationFrame(tick);
				}),
		);
		cornerProbe.expanded = await evaluate(() => {
			const surface = document.querySelector(
				"[data-unified-search] form",
			)?.parentElement;
			return {
				varValue: getComputedStyle(document.documentElement)
					.getPropertyValue("--shape-surface")
					.trim(),
				radius: surface ? getComputedStyle(surface).borderTopLeftRadius : "",
				squircleVar: surface
					? getComputedStyle(surface).getPropertyValue("--squircle-r").trim()
					: "",
			};
		});
		// Keep a visual artifact of the expanded container at the top tier:
		// Gecko has no corner-shape, so this is the surface the calibrated
		// surface fallback actually renders.
		try {
			const png = await cmd("GET", "/screenshot");
			fs.writeFileSync(
				path.join(artifactDir, "corner-expanded.png"),
				Buffer.from(png, "base64"),
			);
		} catch {}
		await evaluate(() => document.activeElement?.blur?.());

		// Restore the seeded envelope so the dashboard closes on its default
		// geometry and later runs see the same state.
		await evaluate(
			async (raw) => browser.storage.local.set({ "perch-setup": raw }),
			original,
		);
		await reload();

		const interpolating = cornerProbe.morph.some(
			(sample) => sample.radius > 14.2 && sample.radius < 27.8,
		);
		const settled = cornerProbe.morph.at(-1)?.radius ?? 0;
		record(
			"corner: tiers drive cards + search, morph interpolates, capsule only on the resting field",
			cornerProbe.discreet.attr === "discreet" &&
				cornerProbe.discreet.collapsedVar === "12px" &&
				cornerProbe.discreet.collapsedRadius === "12px" &&
				cornerProbe.discreet.expandedVar === "10px" &&
				cornerProbe.discreet.expandedFallbackVar === "6px" &&
				cornerProbe.discreet.cardVar === "10px" &&
				cornerProbe.discreet.cardFallbackVar === "5px" &&
				cornerProbe.discreet.cardRadius ===
					cornerProbe.discreet.cardFallbackVar &&
				cornerProbe.soft.attr === "soft" &&
				cornerProbe.soft.collapsedVar === "22px" &&
				cornerProbe.soft.collapsedRadius === "22px" &&
				cornerProbe.soft.expandedVar === "18px" &&
				cornerProbe.soft.expandedFallbackVar === "11px" &&
				cornerProbe.soft.cardVar === "18px" &&
				cornerProbe.soft.cardFallbackVar === "10px" &&
				cornerProbe.soft.cardRadius === cornerProbe.soft.cardFallbackVar &&
				cornerProbe.rounded.attr === "rounded" &&
				cornerProbe.rounded.collapsedVar === "28px" &&
				cornerProbe.rounded.collapsedRadius === "28px" &&
				cornerProbe.rounded.expandedVar === "24px" &&
				cornerProbe.rounded.expandedFallbackVar === "14px" &&
				cornerProbe.rounded.cardVar === "24px" &&
				cornerProbe.rounded.cardFallbackVar === "13px" &&
				cornerProbe.rounded.cardRadius ===
					cornerProbe.rounded.cardFallbackVar &&
				cornerProbe.expanded.varValue === "24px" &&
				cornerProbe.expanded.radius === "14px" &&
				cornerProbe.expanded.squircleVar === "14px" &&
				interpolating &&
				settled >= 13.8 &&
				settled <= 14.2,
			{
				discreet: cornerProbe.discreet,
				soft: cornerProbe.soft,
				rounded: cornerProbe.rounded,
				expanded: cornerProbe.expanded,
				interpolating,
				settled,
				samples: cornerProbe.morph.slice(0, 6),
			},
		);
		report.corner = cornerProbe;
	}
} catch (error) {
	report.error = String(error.stack ?? error);
	console.error(report.error);
	process.exitCode = 2;
} finally {
	if (session) {
		try {
			const png = await cmd("GET", "/screenshot");
			fs.writeFileSync(
				path.join(artifactDir, "dashboard.png"),
				Buffer.from(png, "base64"),
			);
		} catch {}
		await command("DELETE", `/session/${session}`).catch(() => {});
	}
	driver.kill();
	fs.closeSync(log);
	if (server) await new Promise((r) => server.close(r));
	fs.rmSync(temp, {
		recursive: true,
		force: true,
		maxRetries: 5,
		retryDelay: 300,
	});
	fs.writeFileSync(
		path.join(artifactDir, "report.json"),
		JSON.stringify(report, null, 2),
	);
	fs.writeFileSync(
		path.join(output, "firefox-latest.json"),
		JSON.stringify({ artifactDir }, null, 2),
	);
	console.log(`Report: ${artifactDir}`);
	if (!process.exitCode)
		process.exitCode = report.assertions.some((r) => r.status === "failed")
			? 1
			: 0;
}
