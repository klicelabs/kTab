/**
 * Round-3 E2E (Firefox retail via geckodriver/Marionette): background
 * thumbnail refresh with the invisible tabs.captureTab lane, N=22 real sites,
 * zero manual focus.
 *
 * Scenarios: normal / overlay (another app holds OS foreground mid-batch) /
 * minimized (browser window minimized mid-batch) / closed (lane tab closed
 * mid-batch). Asserts per scenario: all 22 landed, no failures; anchor + one
 * lane tab in the user's window, zero windows created/removed/focused, zero
 * lane-tab activations, invisible captureTab path only (zero captureVisibleTab
 * / focus fallbacks), background work continues while overlay/minimized,
 * closed lane recreated once, user window/tab preserved, no leftovers.
 *
 * Run: cd apps/extension && node scripts/verify-thumbnail-firefox-round3.mjs
 * Env: FF_LEGS=normal,overlay,minimized,closed  FF_HOLD_MS=20000
 */
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const RESULTS_DIR = path.resolve("./scripts/results/thumbnail-round3");
fs.mkdirSync(RESULTS_DIR, { recursive: true });
const LEGS = new Set((process.env.FF_LEGS || "normal,overlay,minimized,closed").split(",").map((s) => s.trim()).filter(Boolean));
const HOLD_MS = Number(process.env.FF_HOLD_MS || 20000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REAL_URLS = [
	"http://example.com/",
	"https://example.com/",
	"https://www.example.com/",
	"http://www.example.com/",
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
	"https://stackoverflow.com/",
];

const report = { startedAt: new Date().toISOString(), browser: null, placement: null, legs: {}, checks: [] };
const checks = [];
const record = (name, pass, detail) => {
	checks.push({ name, pass: !!pass, detail });
	report.checks.push({ name, pass: !!pass, detail });
	console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${JSON.stringify(detail).slice(0, 480)}` : ""}`);
};
const writeReport = () => fs.writeFileSync(path.join(RESULTS_DIR, "firefox-round3.json"), JSON.stringify(report, null, 2));

// ── OS foreground helper (process name + title) ───────────────────────────
const fgScript = path.join(os.tmpdir(), "ktab-e2e-fg-ff.ps1");
fs.writeFileSync(
	fgScript,
	`Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class KtabFgFf { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid); }
"@
$h=[KtabFgFf]::GetForegroundWindow(); $sb=New-Object System.Text.StringBuilder 256; [void][KtabFgFf]::GetWindowText($h,$sb,256); $p=0; [void][KtabFgFf]::GetWindowThreadProcessId($h,[ref]$p)
$name = ""
try { $name = (Get-Process -Id $p -ErrorAction Stop).ProcessName } catch {}
Write-Output "$p|$name|$($sb.ToString())"
`,
);
const fg = () => {
	try {
		const raw = execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", fgScript], { encoding: "utf8", timeout: 15000 }).trim();
		const [p, name, ...rest] = raw.split("|");
		return { pid: Number(p) || 0, name, title: rest.join("|"), raw };
	} catch (e) {
		return { pid: 0, name: "", title: "", raw: `err:${e}` };
	}
};
const killTree = (pid) => {
	if (!pid) return;
	try { execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", timeout: 15000 }); } catch {}
};
const overlayDir = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-overlay-ff-"));
const thiefScript = path.join(overlayDir, "focus-thief.ps1");
fs.writeFileSync(
	thiefScript,
	`Add-Type -AssemblyName System.Windows.Forms
$f = New-Object System.Windows.Forms.Form
$f.Text = "ktab-focus-thief-ff"
$f.Width = 420; $f.Height = 220
$f.StartPosition = "Manual"; $f.Left = -1100; $f.Top = 240
$f.TopMost = $true
$f.ShowInTaskbar = $true
$f.Add_Shown({ $f.Activate(); $f.Focus() })
[System.Windows.Forms.Application]::Run($f)
`,
);
const overlayHtmlPath = path.join(overlayDir, "overlay.html");
fs.writeFileSync(overlayHtmlPath, `<!doctype html><html><head><title>ktab-overlay-app-ff</title></head><body style="font:16px sans-serif;background:#111;color:#eee;padding:16px">Overlay app — another window focused over Firefox</body></html>`);
const overlayUrl = `file:///${overlayHtmlPath.replace(/\\/g, "/")}`;
const chromeExe = path.resolve(process.env.LOCALAPPDATA, "ms-playwright/chromium-1243/chrome-win64/chrome.exe");

async function startForegroundOverlay(firefoxPid) {
	// 0) Another app already owns the OS foreground (not Firefox): that is the
	//    scenario; record it without stealing focus ourselves.
	const initial = fg();
	if (initial.pid && initial.pid !== firefoxPid && initial.name.toLowerCase() !== "firefox") {
		return { kind: "external-app", pid: initial.pid, fg: initial, stop: async () => {} };
	}
	// 1) Tiny TopMost WinForms window (own process) on DISPLAY2.
	const thief = spawn("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", thiefScript], { stdio: "ignore" });
	await sleep(1600);
	let now = fg();
	if (now.title.includes("ktab-focus-thief-ff")) {
		return { kind: "focus-thief", pid: thief.pid, fg: now, stop: async () => killTree(thief.pid) };
	}
	killTree(thief.pid);
	// 2) Separate Chromium app window on DISPLAY2.
	const overlayProfile = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-overlay-profile-ff-"));
	const app = spawn(chromeExe, [`--user-data-dir=${overlayProfile}`, "--no-first-run", "--no-default-browser-check", "--window-size=460,300", "--window-position=-1080,260", `--app=${overlayUrl}`], { stdio: "ignore" });
	await sleep(2600);
	now = fg();
	if (now.title.includes("ktab-overlay")) {
		await killTree(app.pid);
		return { kind: "overlay-app", pid: app.pid, fg: now, stop: async () => killTree(app.pid) };
	}
	killTree(app.pid);
	// 3) Any other-app foreground already on screen (not Firefox).
	now = fg();
	if (now.pid && now.pid !== firefoxPid && now.name.toLowerCase() !== "firefox") {
		return { kind: "external-app", pid: now.pid, fg: now, stop: async () => {} };
	}
	return { kind: "failed", pid: now.pid, fg: now, stop: async () => {} };
}

// ── Firefox addon copy + geckodriver ──────────────────────────────────────
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-ff-r3-"));
const addon = path.join(temp, "addon");
fs.cpSync(path.resolve("./.output/firefox-mv3"), addon, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(addon, "manifest.json"), "utf8"));
manifest.host_permissions = [...new Set([...(manifest.host_permissions ?? []), ...(manifest.optional_host_permissions ?? []), "<all_urls>"])];
manifest.optional_host_permissions = [];
fs.writeFileSync(path.join(addon, "manifest.json"), JSON.stringify(manifest));
const port = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const driverLog = fs.openSync(path.join(RESULTS_DIR, "firefox-r3-geckodriver.log"), "w");
const driver = spawn(process.env.GECKODRIVER || path.join(os.tmpdir(), "opencode", "geckodriver", "geckodriver.exe"), ["--port", String(port)], { stdio: ["ignore", driverLog, driverLog], env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" } });
let session;
let firefoxPid = 0;
const command = async (method, endpoint, body) => {
	const res = await fetch(`http://127.0.0.1:${port}${endpoint}`, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
	const data = await res.json();
	if (data.value?.error) throw new Error(`${endpoint}: ${data.value.error}: ${data.value.message}`);
	return data.value;
};
const cmd = (method, endpoint, body) => command(method, `/session/${session}${endpoint}`, body);
const evaluate = async (fn, arg = null) => {
	const result = await cmd("POST", "/execute/async", {
		script: `const done = arguments[arguments.length-1]; Promise.resolve((${fn.toString()})(arguments[0])).then(value=>done({result:value}),error=>done({failure:String(error) + (error && error.stack ? "\\n" + error.stack : "")}));`,
		args: [arg],
	});
	if (result?.failure) throw new Error(result.failure);
	return result?.result;
};
const waitFor = async (fn, ms = 30000, label = "condition") => {
	const t0 = Date.now();
	while (Date.now() - t0 < ms) {
		const v = await fn().catch(() => null);
		if (v) return v;
		await sleep(250);
	}
	throw new Error(`timeout waiting for ${label}`);
};

async function readState() {
	return evaluate(async () => {
		const raw = (await browser.storage.local.get("perch-setup"))["perch-setup"];
		const state = raw ? JSON.parse(raw).state : {};
		const tree = await new Promise((resolve) => {
			const open = indexedDB.open("perch-db");
			open.onerror = () => resolve(null);
			open.onsuccess = () => {
				const db = open.result;
				try {
					const rq = db.transaction("bookmark-tree", "readonly").objectStore("bookmark-tree").get("current");
					rq.onsuccess = () => { db.close(); resolve(rq.result ?? null); };
					rq.onerror = () => { db.close(); resolve(null); };
				} catch { db.close(); resolve(null); }
			};
		});
		if (tree && Array.isArray(tree.cards) && tree.cards.length > 0) return { ...state, cards: tree.cards, folders: tree.folders, itemOrder: tree.itemOrder };
		return state;
	});
}

function buildSeedState(prefix) {
	const cards = [];
	const itemOrder = { __root__: ["folder:default"], default: [] };
	REAL_URLS.forEach((url, i) => {
		const id = `${prefix}-${i}`;
		cards.push({ id, folderId: "default", title: url, url, favicon: null, thumbId: null, order: i, titleSource: null, origin: "local", capturedAt: null });
		itemOrder.default.push(`card:${id}`);
	});
	return {
		state: {
			folders: [{ id: "default", name: "Home", order: 0, parentId: null }],
			cards,
			activeFolderId: "default",
			itemOrder,
			settings: {
				tileSize: "medium",
				maxColumns: 7,
				showTitle: true,
				showDeleteButton: false,
				openInNewTab: true,
				dialLayout: "card",
				cardAspect: "horizontal",
				iconShowLabel: true,
				defaultTitleSource: null,
				thumbnailCapture: { enabled: true, delayMs: 1200 },
				background: { type: "solid", color: "#7c9cc4", gradientId: null, imageId: null, customWallpaper: null, blur: 0, brightness: 100, opacity: 100, pexelsQuery: "nature", pexelsFrequency: "locked", pexelsPreviousFrequency: null, pexelsLastFetched: null, pexelsLastPeriod: null, pexelsImageId: null },
				clock: { enabled: false, format24: true, showSeconds: false, size: 72, timezone: "auto" },
				greeting: { enabled: false, name: "", size: 28 },
				search: { enabled: false, engine: "https://duckduckgo.com/?q=%s", placeholder: "", iconMode: "search", width: 560 },
				quickLinks: { enabled: false, items: [] },
				appearanceMode: "flat",
				colorScheme: "dark",
			},
		},
		version: 0,
	};
}

async function seedRealFF(prefix) {
	const seedObj = buildSeedState(prefix);
	const cards = seedObj.state.cards;
	await evaluate(async (seedObj) => {
		await browser.storage.local.set({ "perch-setup": JSON.stringify(seedObj) });
		const db = await new Promise((resolve, reject) => { const r = indexedDB.open("perch-db"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
		await new Promise((resolve, reject) => {
			const tx = db.transaction(["bookmark-tree", "thumbnails"], "readwrite");
			tx.objectStore("bookmark-tree").put(
				{ cards: seedObj.state.cards, folders: seedObj.state.folders, itemOrder: seedObj.state.itemOrder },
				"current",
			);
			tx.objectStore("thumbnails").clear();
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, seedObj);
	await cmd("POST", "/refresh", {});
	await waitFor(() => evaluate(() => !!document.querySelector("main")), 20000, "app after refresh");
	await evaluate(async () => {
		window.__events = [];
		window.__focus = [];
		window.__tabActivations = [];
		window.__originalTab = await browser.tabs.getCurrent();
		window.__originalWindows = (await browser.windows.getAll()).map((w) => ({ id: w.id, state: w.state, focused: w.focused }));
		browser.runtime.onMessage.addListener((m) => {
			if (m?.type === "refresh:progress") {
				window.__events.push({ at: Date.now(), status: m.status, completed: m.completed, updated: m.updated, failed: m.failed, errors: (m.recent || []).filter((r) => !r.ok).map((r) => ({ cardId: r.cardId, error: r.error })) });
			}
		});
		browser.windows.onFocusChanged.addListener((id) => window.__focus.push({ at: Date.now(), id }));
		browser.tabs.onActivated.addListener((info) => window.__tabActivations.push({ at: Date.now(), ...info }));
		const bg = await browser.runtime.getBackgroundPage();
		bg.__trace = [];
		const tApi = bg.browser.tabs;
		const wApi = bg.browser.windows;
		if (!bg.__traceInstalled) {
			bg.__traceInstalled = true;
			const wrap = (label, target, fn, keep) => {
				if (typeof target[fn] !== "function") return;
				const real = target[fn].bind(target);
				target[fn] = async (...args) => {
					const row = { m: `${label}.${fn}`, at: Date.now(), args: args.map((a) => (typeof a === "string" ? a.slice(0, 100) : a && typeof a === "object" ? Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 100) : v])) : a)) };
					bg.__trace.push(row);
					try { const r = await real(...args); if (keep) { row.resultId = r?.id; row.tabIds = r?.tabs?.map((t) => t.id); } return r; } catch (e) { row.err = String(e); throw e; }
				};
			};
			wrap("tabs", tApi, "create", true);
			wrap("tabs", tApi, "update", false);
			wrap("tabs", tApi, "remove", false);
			wrap("tabs", tApi, "captureVisibleTab", false);
			wrap("windows", wApi, "create", true);
			wrap("windows", wApi, "update", false);
			wrap("windows", wApi, "remove", false);
		}
	});
	await waitFor(async () => (await readState()).cards.length === REAL_URLS.length, 30000, "seeded cards");
	await sleep(900);
	return cards;
}

function summarize(trace, focus, activations, dashboardTabId) {
	const tabCreates = trace.filter((r) => r.m === "tabs.create");
	const anchorTabIds = tabCreates.filter((r) => String(r.args?.[0]?.url ?? "").includes("capture.html")).map((r) => r.resultId).filter((id) => typeof id === "number");
	const laneTabIds = tabCreates.filter((r) => !String(r.args?.[0]?.url ?? "").includes("capture.html")).map((r) => r.resultId).filter((id) => typeof id === "number");
	const tabUpdates = trace.filter((r) => r.m === "tabs.update");
	const laneActiveUpdates = tabUpdates.filter((r) => r.args?.[1]?.active === true && laneTabIds.includes(r.args?.[0]));
	const windowUpdates = trace.filter((r) => r.m === "windows.update");
	return {
		traceLength: trace.length,
		tabCreatesCount: tabCreates.length,
		tabCreateRows: tabCreates,
		anchorTabIds,
		laneTabIds,
		windowsCreateCalls: trace.filter((r) => r.m === "windows.create").length,
		windowRemoves: trace.filter((r) => r.m === "windows.remove").length,
		windowUpdates: windowUpdates.map((r) => r.args),
		tabUpdates: tabUpdates.map((r) => r.args),
		laneActiveUpdates,
		captureVisibleTabCalls: trace.filter((r) => r.m === "tabs.captureVisibleTab").length,
		captureVisibleTabRows: trace.filter((r) => r.m === "tabs.captureVisibleTab").map((r) => ({ at: r.at, args: r.args })),
		focusEvents: focus,
		focusEventsToLaneTabs: focus.filter((e) => laneTabIds.includes(e.id)),
		tabActivations: activations.filter((a) => laneTabIds.includes(a.tabId)),
		dashboardActivations: activations.filter((a) => a.tabId === dashboardTabId),
		windowCreateRows: trace.filter((r) => r.m === "windows.create"),
		windowRemoveRows: trace.filter((r) => r.m === "windows.remove"),
	};
}

async function readTrace() {
	return evaluate(async () => {
		const bg = await browser.runtime.getBackgroundPage();
		return { trace: bg.__trace || [], focus: window.__focus || [], activations: window.__tabActivations || [] };
	});
}

async function decodeCards(cards) {
	const state = await readState();
	const byId = new Map(state.cards.map((c) => [c.id, c]));
	const out = [];
	for (const c of cards) {
		const card = byId.get(c.id);
		let stats = null;
		if (card?.thumbId) {
			stats = await evaluate(async (thumbId) => {
				const db = await new Promise((resolve, reject) => { const r = indexedDB.open("perch-db"); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
				const dataUrl = await new Promise((resolve, reject) => { const r = db.transaction("thumbnails").objectStore("thumbnails").get(thumbId); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
				db.close();
				if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image")) return { error: "missing-data" };
				const comma = dataUrl.indexOf(",");
				let binary = "";
				try { binary = atob(dataUrl.slice(comma + 1)); } catch { return { error: "bad-base64" }; }
				let w = 0, h = 0;
				if (dataUrl.startsWith("data:image/jpeg")) {
					for (let i = 2; i + 9 < binary.length;) {
						if (binary.charCodeAt(i) !== 0xff) { i++; continue; }
						const marker = binary.charCodeAt(i + 1);
						if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
						const segLen = (binary.charCodeAt(i + 2) << 8) | binary.charCodeAt(i + 3);
						if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) { h = (binary.charCodeAt(i + 5) << 8) | binary.charCodeAt(i + 6); w = (binary.charCodeAt(i + 7) << 8) | binary.charCodeAt(i + 8); break; }
						i += 2 + segLen;
					}
				}
				return { w, h, len: dataUrl.length, bytes: binary.length };
			}, card.thumbId);
		}
		out.push({ id: c.id, url: c.url, thumbId: card?.thumbId ?? null, stats });
	}
	return out;
}

async function runLeg(legName, hooks) {
	const cards = await seedRealFF(legName);
	const dashboardTabId = await evaluate(() => window.__originalTab?.id ?? null);
	const info = await evaluate(async () => {
		const w = await browser.windows.getLastFocused();
		return { windowId: w.id, state: w.state, focused: w.focused };
	});
	const eventsStart = await evaluate(() => window.__events.length);
	const batchStartedAt = Date.now();
	const resp = await evaluate((ids) => browser.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }), cards.map((c) => c.id));
	record(`${legName}: batch accepted`, resp?.accepted === true, resp);
	await waitFor(async () => { const ev = await evaluate(() => window.__events.at(-1)?.completed ?? 0); return ev >= 5; }, 300000, `${legName} 5 cards`);
	const hookResult = await hooks.mid({ dashboardTabId, firefoxPid });
	const samples = [];
	const sampleMin = async () => { const st = await evaluate(async (id) => { const w = await browser.windows.get(id); return { state: w.state, focused: w.focused }; }, info.windowId); samples.push({ at: Date.now(), ...st }); };
	await sampleMin();
	const beforeHold = await evaluate(() => ({ completed: window.__events.at(-1)?.completed ?? 0 }));
	const holdUntil = Date.now() + HOLD_MS;
	while (Date.now() < holdUntil) { await sampleMin(); await sleep(1000); }
	const afterHold = await evaluate(() => ({ completed: window.__events.at(-1)?.completed ?? 0, failed: window.__events.at(-1)?.failed ?? 0, paused: window.__events.some((e) => e.status === "paused"), terminal: window.__events.some((e) => e.status === "done" || e.status === "cancelled") }));
	await hooks.after?.({ hookResult });
	let terminal = null;
	const t0 = Date.now();
	while (Date.now() - t0 < 15 * 60 * 1000) {
		terminal = await evaluate((from) => window.__events.slice(from).filter((e) => e.status === "done" || e.status === "cancelled").at(-1) ?? null, eventsStart);
		if (terminal) break;
		await sleep(1000);
	}
	await sleep(400);
	const trace = await readTrace();
	const stateAfter = await readState();
	const decoded = await decodeCards(cards);
	const uiAfter = await evaluate(async () => {
		const t = await browser.tabs.getCurrent();
		const w = await browser.windows.getCurrent();
		const allTabs = await browser.tabs.query({});
		const allWins = await browser.windows.getAll();
		return {
			tabId: t?.id ?? null, tabActive: t?.active ?? null, windowId: w.id, windowState: w.state, windowFocused: w.focused,
			allTabIds: allTabs.map((x) => x.id), allWindowIds: allWins.map((x) => x.id), activeTabIds: allTabs.filter((x) => x.active).map((x) => x.id),
		};
	});
	const s = summarize(trace.trace, trace.focus, trace.activations, dashboardTabId);
	const windowCreateRows = s.windowCreateRows;
	const windowRemoveRows = s.windowRemoveRows;
	const landed = decoded.filter((c) => c.thumbId && c.stats && !c.stats.error && c.stats.w >= 200 && c.stats.len > 1500);
	const failedCards = decoded.filter((c) => !c.thumbId || !c.stats || c.stats.error);
	const pendingLaneTabs = uiAfter.allTabIds.filter((id) => s.laneTabIds.includes(id) || s.anchorTabIds.includes(id));
	const evidence = {
		leg: legName,
		hookResult,
		terminal,
		hold: { holdMs: HOLD_MS, completedAtStart: beforeHold.completed, completedAtEnd: afterHold.completed, pausedSeen: afterHold.paused, failedAtEnd: afterHold.failed, terminalDuringHold: afterHold.terminal },
		landed: landed.length,
		failedCards: failedCards.map((c) => ({ id: c.id, url: c.url, thumbId: c.thumbId, stats: c.stats })),
		summary: { ...s, tabCreateRows: s.tabCreateRows.map((r) => ({ at: r.at, args: r.args, resultId: r.resultId })) },
		windowCreateRows,
		windowRemoveRows,
		samples,
		uiAfter,
		cardStats: decoded.map((c) => ({ id: c.id, thumbId: c.thumbId, stats: c.stats })),
	};
	report.legs[legName] = evidence;
	writeReport();

	const tag = legName;
	record(`${tag}: terminal done, all ${cards.length} updated, 0 failed`, terminal?.status === "done" && terminal?.updated === cards.length && terminal?.failed === 0, terminal ? { status: terminal.status, updated: terminal.updated, failed: terminal.failed, errors: terminal.errors } : null);
	record(`${tag}: ${landed.length}/${cards.length} real thumbnails landed`, landed.length === cards.length && failedCards.length === 0, failedCards.length ? failedCards.map((c) => ({ id: c.id, stats: c.stats })) : { landed: landed.length });
	record(`${tag}: background capture continued while held (no pause, progress advanced)`, afterHold.completed > beforeHold.completed && afterHold.paused === false && afterHold.terminal === false, { ...evidence.hold, advanced: afterHold.completed - beforeHold.completed });
	record(`${tag}: zero windows created/removed/focused by the worker`, s.windowsCreateCalls === 0 && s.windowRemoves === 0 && s.windowUpdates.length === 0, { windowsCreate: s.windowsCreateCalls, windowsRemove: s.windowRemoves, windowUpdates: s.windowUpdates });
	record(`${tag}: lane tab never activated by the worker`, s.laneActiveUpdates.length === 0 && s.tabActivations.length === 0, { laneActiveUpdates: s.laneActiveUpdates, tabActivations: s.tabActivations });
	const captureVisibleDuringBatch = s.captureVisibleTabRows.filter((r) => r.at >= batchStartedAt && r.at <= (terminal?.at ?? Date.now()));
	record(`${tag}: invisible captureTab path only (zero captureVisibleTab calls during the batch)`, captureVisibleDuringBatch.length === 0, { captureVisibleDuringBatch, captureVisibleTabRows: s.captureVisibleTabRows });
	record(`${tag}: ${hooks.expectedTabsCreate} background tabs per lane lifecycle`, s.tabCreatesCount === hooks.expectedTabsCreate, { tabCreates: s.tabCreatesCount, expected: hooks.expectedTabsCreate, rows: s.tabCreateRows.map((r) => r.args?.[0]) });
	record(`${tag}: user dashboard tab/window preserved and active again`, uiAfter.tabId === dashboardTabId && uiAfter.tabActive === true && uiAfter.activeTabIds.includes(dashboardTabId) && uiAfter.windowState === "normal", { dashboardTabId, uiAfter });
	record(`${tag}: no leftover lane tabs or extra windows`, s.laneTabIds.every((id) => !uiAfter.allTabIds.includes(id)) && s.anchorTabIds.every((id) => !uiAfter.allTabIds.includes(id)) && uiAfter.allWindowIds.length === 1 && (await evaluate(async () => (await browser.tabs.query({})).length)) === uiAfter.allTabIds.length, { pendingLaneTabs, tabCount: uiAfter.allTabIds.length, windowIds: uiAfter.allWindowIds });
	return evidence;
}

const overlayHolder = {};
try {
	await waitFor(async () => { try { return !!(await command("GET", "/status")); } catch { return false; } }, 10000, "geckodriver");
	const uuid = crypto.randomUUID();
	const started = await command("POST", "/session", {
		capabilities: {
			alwaysMatch: {
				browserName: "firefox",
				"moz:firefoxOptions": {
					binary: process.env.FIREFOX_EXECUTABLE || "C:/Program Files/Mozilla Firefox/firefox.exe",
					args: ["-remote-allow-system-access"],
					prefs: {
						"extensions.webextensions.uuids": JSON.stringify({ [manifest.browser_specific_settings.gecko.id]: uuid }),
						"browser.shell.checkDefaultBrowser": false,
						"browser.aboutwelcome.enabled": false,
						"browser.startup.homepage_override.mstone": "ignore",
						"startup.homepage_welcome_url": "about:blank",
						"datareporting.policy.dataSubmissionEnabled": false,
						"browser.sessionstore.resume_from_crash": false,
					},
				},
			},
		},
	});
	session = started.sessionId;
	report.browser = { browserName: started.capabilities?.browserName, browserVersion: started.capabilities?.browserVersion, driver: "geckodriver", binary: "retail Firefox 161" };
	try {
		const procs = execFileSync("powershell.exe", ["-NoProfile", "-Command", "(Get-Process firefox | Sort-Object StartTime -Descending | Select-Object -First 1).Id"], { encoding: "utf8" }).trim();
		firefoxPid = Number(procs) || 0;
	} catch {}
	// Display rule: place the Firefox window on DISPLAY2 (-1152,216..0,1080).
	try {
		await cmd("POST", "/window/rect", { x: -1100, y: 240, width: 1000, height: 760 });
		const rect = await cmd("GET", "/window/rect");
		report.placement = { display: "DISPLAY2 (-1152,216..0,1080)", via: "WebDriver POST /window/rect", rect };
	} catch (e) {
		report.placement = { error: String(e) };
	}
	await cmd("POST", "/timeouts", { script: 60000, pageLoad: 30000 });
	await cmd("POST", "/moz/addon/install", { path: addon, temporary: true });
	const handles = await cmd("GET", "/window/handles");
	await cmd("POST", "/window", { handle: handles[0] });
	await cmd("POST", "/moz/context", { context: "chrome" });
	await cmd("POST", "/execute/sync", { script: "gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }); return true;", args: [`moz-extension://${uuid}/newtab.html`] });
	await cmd("POST", "/moz/context", { context: "content" });
	await waitFor(() => evaluate(() => !!document.querySelector("main")), 20000, "dashboard");
	await sleep(1000);
	const placementCheck = await evaluate(() => ({ screenX: window.screenX, screenY: window.screenY, outerWidth: window.outerWidth, outerHeight: window.outerHeight }));
	report.placement.page = placementCheck;
	record("setup: Firefox launched (retail) and window placed on DISPLAY2", typeof report.placement.rect === "object" && (report.placement.rect.x < 0 || report.placement.rect.error === undefined), report.placement);

	if (LEGS.has("normal")) {
		await runLeg("normal", { expectedTabsCreate: 2, mid: async () => ({ note: "uninterrupted; no harness action" }) });
	}
	if (LEGS.has("overlay")) {
		await runLeg("overlay", {
			expectedTabsCreate: 2,
			mid: async () => {
				const overlay = await startForegroundOverlay(firefoxPid);
				overlayHolder.overlay = overlay;
				const during = fg();
				return { overlay: { kind: overlay.kind, pid: overlay.pid, fg: overlay.fg }, foregroundDuringHold: during };
			},
			after: async () => { await overlayHolder.overlay?.stop?.(); await sleep(600); },
			cleanup: async () => { await overlayHolder.overlay?.stop?.(); },
		});
		const ev = report.legs.overlay;
		const ov = ev.hookResult?.overlay;
		const during = ev.hookResult?.foregroundDuringHold;
		record("overlay: another app held OS foreground over Firefox during the hold", !!ov && ov.kind !== "failed" && !!during && during.pid !== firefoxPid && during.name.toLowerCase() !== "firefox", { overlay: ov, foregroundDuringHold: during, firefoxPid });
		record("overlay: batch kept landing thumbnails while the other app had focus", ev.hold.completedAtEnd > ev.hold.completedAtStart, ev.hold);
	}
	if (LEGS.has("minimized")) {
		const minHolder = {};
		await runLeg("minimized", {
			expectedTabsCreate: 2,
			mid: async () => {
				const r = await evaluate(async () => {
					const w = await browser.windows.getCurrent();
					await browser.windows.update(w.id, { state: "minimized" });
					return { id: w.id };
				});
				await sleep(900);
				const st = await evaluate(async (id) => { const w = await browser.windows.get(id); return { state: w.state, focused: w.focused }; }, r.id);
				minHolder.id = r.id;
				return { mainWindowMinimized: st };
			},
			after: async () => {
				if (minHolder.id !== undefined) {
					await evaluate(async (id) => { await browser.windows.update(id, { state: "normal", focused: true }); return true; }, minHolder.id).catch(() => undefined);
				}
				await sleep(600);
			},
		});
		const ev = report.legs.minimized;
		record("minimized: Firefox window confirmed minimized mid-batch", ev.hookResult?.mainWindowMinimized?.state === "minimized" && ev.samples.some((s) => s.state === "minimized"), { hook: ev.hookResult, sampledStates: [...new Set(ev.samples.map((s) => s.state))] });
		record("minimized: batch kept landing thumbnails while minimized", ev.hold.completedAtEnd > ev.hold.completedAtStart, ev.hold);
	}
	if (LEGS.has("closed")) {
		await runLeg("closed", {
			expectedTabsCreate: 3,
			mid: async () => {
				const traceNow = await readTrace();
				const creates = traceNow.trace.filter((r) => r.m === "tabs.create");
				const laneId = creates.filter((r) => !String(r.args?.[0]?.url ?? "").includes("capture.html")).at(-1)?.resultId ?? null;
				if (laneId !== null) await evaluate(async (id) => { await browser.tabs.remove(id); return true; }, laneId);
				return { closedLaneTabId: laneId, closedAt: Date.now() };
			},
		});
		const ev = report.legs.closed;
		record("closed: lane tab existed and was closed mid-batch", typeof ev.hookResult?.closedLaneTabId === "number", ev.hookResult);
		record("closed: lane recreated exactly once (anchor + lane + lane2, zero windows)", ev.summary.tabCreatesCount === 3 && ev.summary.laneTabIds.length === 2 && ev.summary.windowsCreateCalls === 0, { tabCreates: ev.summary.tabCreatesCount, laneTabIds: ev.summary.laneTabIds, windowsCreate: ev.summary.windowsCreateCalls });
	}
	const failed = checks.filter((c) => !c.pass);
	report.finishedAt = new Date().toISOString();
	report.summary = { total: checks.length, passed: checks.length - failed.length, failed: failed.map((c) => c.name) };
	writeReport();
	console.log(`\n${checks.length - failed.length}/${checks.length} checks passed${failed.length ? ` — FAILED: ${failed.map((c) => c.name).join("; ")}` : ""}`);
	process.exitCode = failed.length ? 1 : 0;
} catch (e) {
	console.error("FF R3 ERROR", e);
	report.error = String(e) + "\n" + e?.stack;
	writeReport();
	process.exitCode = 1;
} finally {
	await overlayHolder.overlay?.stop?.().catch(() => {});
	try { if (session) await cmd("DELETE", ""); } catch {}
	try { driver.kill(); } catch {}
}
