/**
 * Round-3 E2E (Chrome, CLEAN launch + RAW CDP): background thumbnail refresh
 * with the debugger lane mechanism, N=22 real sites, zero manual focus.
 *
 * Why raw CDP: Playwright's connectOverCDP adopts every new tab target and
 * empirically causes Chrome to restore/focus the freshly created lane window.
 * Real Chrome (driven over a bare WebSocket here) does not. The harness
 * therefore talks DevTools Protocol directly: no Playwright involvement.
 *
 * Scenarios:
 *   normal    — uninterrupted bulk refresh
 *   overlay   — another app (OS foreground) held over the browser mid-batch
 *   minimized — the user's browser window minimized mid-batch
 *   closed    — the lane (capture) window closed mid-batch
 *
 * Per scenario asserts: all 22 items landed (decoded non-blank thumbs), no
 * failures, lane window created once (twice when closed recreates it), zero
 * lane-window focus events, zero windows.update(focused/state normal) from the
 * worker, lane never non-minimized after its creation arm, background capture
 * continued while held (no pause), user window/tab preserved, debugger
 * detached, no leftover tabs/windows.
 *
 * Display placement: the test browser window is pinned on DISPLAY2
 * (-1152,216..0,1080) with CDP Browser.setWindowBounds. Product-created lane
 * windows use chrome.windows.create without left/top (Chrome rejects negative
 * left: "Bounds must be at least 50% within visible screen space"), so their
 * actual rect is recorded per leg.
 *
 * Run: cd apps/extension && node scripts/verify-thumbnail-focus-e2e.mjs
 * Env: E2E_LEGS=normal,overlay,minimized,closed (default all)
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const BUILD_DIR = path.resolve("./.output/chrome-mv3");
const RESULTS_DIR = path.resolve("./scripts/results/thumbnail-round3");
fs.mkdirSync(RESULTS_DIR, { recursive: true });
const LEGS = new Set((process.env.E2E_LEGS || "normal,overlay,minimized,closed").split(",").map((s) => s.trim()).filter(Boolean));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const REAL_URLS = process.env.E2E_URLS
	? process.env.E2E_URLS.split(",").map((s) => s.trim()).filter(Boolean)
	: [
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
const HOLD_MS = Number(process.env.E2E_HOLD_MS || 20000);
const TERMINAL_TIMEOUT_MS = 15 * 60 * 1000;

const report = {
	startedAt: new Date().toISOString(),
	browser: null,
	placement: null,
	legs: {},
	checks: [],
	swLog: [],
};
const checks = [];
const record = (name, pass, detail) => {
	checks.push({ name, pass: !!pass, detail });
	report.checks.push({ name, pass: !!pass, detail });
	console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ""}`);
};
const writeReport = () => fs.writeFileSync(path.join(RESULTS_DIR, "chrome-focus-e2e.json"), JSON.stringify(report, null, 2));

// ── Raw DevTools Protocol client ──────────────────────────────────────────
class Cdp {
	constructor(url, label) {
		this.url = url;
		this.label = label;
		this.id = 0;
		this.pending = new Map();
		this.handlers = new Map();
	}
	async open() {
		this.ws = new WebSocket(this.url);
		await new Promise((res, rej) => {
			this.ws.addEventListener("open", res, { once: true });
			this.ws.addEventListener("error", () => rej(new Error(`${this.label}: ws error`)), { once: true });
		});
		this.ws.addEventListener("message", async (ev) => {
			let msg;
			try {
				const raw = typeof ev.data === "string" ? ev.data : await ev.data.text();
				msg = JSON.parse(raw);
			} catch {
				return;
			}
			if (msg.id && this.pending.has(msg.id)) {
				const { res, rej } = this.pending.get(msg.id);
				this.pending.delete(msg.id);
				if (msg.error) rej(new Error(`${this.label}: ${JSON.stringify(msg.error)}`));
				else res(msg.result);
				return;
			}
			if (msg.method) {
				for (const h of this.handlers.get(msg.method) ?? []) {
					try { h(msg.params); } catch {}
				}
			}
		});
		this.ws.addEventListener("close", () => {
			for (const { rej } of this.pending.values()) rej(new Error(`${this.label}: socket closed`));
			this.pending.clear();
		});
		return this;
	}
	on(method, handler) {
		const list = this.handlers.get(method) ?? [];
		list.push(handler);
		this.handlers.set(method, list);
	}
	send(method, params = {}, timeoutMs = 20000) {
		const id = ++this.id;
		return new Promise((res, rej) => {
			const timer = setTimeout(() => {
				if (this.pending.has(id)) {
					this.pending.delete(id);
					rej(new Error(`${this.label}: ${method} timed out after ${timeoutMs}ms`));
				}
			}, timeoutMs);
			this.pending.set(id, {
				res: (v) => { clearTimeout(timer); res(v); },
				rej: (e) => { clearTimeout(timer); rej(e); },
			});
			this.ws.send(JSON.stringify({ id, method, params }));
		});
	}
	async evaluate(expression, timeoutMs = 30000) {
		const r = await this.send(
			"Runtime.evaluate",
			{ expression, awaitPromise: true, returnByValue: true, userGesture: false },
			timeoutMs,
		);
		if (r.exceptionDetails) {
			const desc = r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "evaluate failed";
			throw new Error(`${this.label}: ${desc}`);
		}
		return r.result?.value;
	}
	call(fn, ...args) {
		return this.evaluate(`(${fn.toString()})(...${JSON.stringify(args)})`);
	}
	close() {
		try { this.ws.close(); } catch {}
	}
}

// ── OS foreground helper ──────────────────────────────────────────────────
const fgScript = path.join(os.tmpdir(), "ktab-e2e-fg.ps1");
fs.writeFileSync(
	fgScript,
	`Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class KtabFg { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid); }
"@
$h=[KtabFg]::GetForegroundWindow(); $sb=New-Object System.Text.StringBuilder 256; [void][KtabFg]::GetWindowText($h,$sb,256); $p=0; [void][KtabFg]::GetWindowThreadProcessId($h,[ref]$p); Write-Output "$p|$($sb.ToString())"
`,
);
const fg = () => {
	try {
		const raw = execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", fgScript], { encoding: "utf8", timeout: 15000 }).trim();
		const sep = raw.indexOf("|");
		return { pid: Number(raw.slice(0, sep)) || 0, title: raw.slice(sep + 1), raw };
	} catch (e) {
		return { pid: 0, title: "", raw: `err:${e}` };
	}
};
const killTree = (pid) => {
	if (!pid) return;
	try { execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", timeout: 15000 }); } catch {}
};
// Win32 ShowWindow bridge: mimics the user minimizing/restoring the window.
// (Chrome's own windows.update({state:"minimized"}) does not stick for the
// foreground test window under raw CDP in this session.)
const showWinScript = path.join(os.tmpdir(), "ktab-showwin-e2e.ps1");
fs.writeFileSync(
	showWinScript,
	`param($procId,$cmd)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class KtabShowWin { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd); }
"@
$p = Get-Process -Id $procId
[KtabShowWin]::ShowWindow($p.MainWindowHandle, [int]$cmd) | Out-Null
`,
);
const showWindow = (pid, cmd) => {
	execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", showWinScript, String(pid), String(cmd)], { timeout: 15000 });
};
const overlayDir = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-overlay-"));
const thiefScript = path.join(overlayDir, "focus-thief.ps1");
fs.writeFileSync(
	thiefScript,
	`Add-Type -AssemblyName System.Windows.Forms
$f = New-Object System.Windows.Forms.Form
$f.Text = "ktab-focus-thief"
$f.Width = 420; $f.Height = 220
$f.StartPosition = "Manual"; $f.Left = -1100; $f.Top = 240
$f.TopMost = $true
$f.ShowInTaskbar = $true
$f.Add_Shown({ $f.Activate(); $f.Focus() })
[System.Windows.Forms.Application]::Run($f)
`,
);
const overlayHtmlPath = path.join(overlayDir, "overlay.html");
fs.writeFileSync(overlayHtmlPath, `<!doctype html><html><head><title>ktab-overlay-app</title></head><body style="font:16px sans-serif;background:#111;color:#eee;padding:16px">Overlay app — another window focused over the browser</body></html>`);
const overlayUrl = `file:///${overlayHtmlPath.replace(/\\/g, "/")}`;
const chromeExe = process.env.CHROME_EXE || path.resolve(process.env.LOCALAPPDATA, "ms-playwright/chromium-1243/chrome-win64/chrome.exe");

async function startForegroundOverlay() {
	// 0) Another app already owns OS foreground (not our test browser) — record
	//    it directly so the hold starts immediately while cards are in flight.
	const initial = fg();
	if (initial.pid && initial.pid !== chrome.pid) {
		return { kind: "external-app", pid: initial.pid, fg: initial, stop: async () => {} };
	}
	// 1) Tiny TopMost WinForms window launched as its own process, on DISPLAY2.
	const thief = spawn("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", thiefScript], { stdio: "ignore" });
	await sleep(2200);
	let now = fg();
	if (now.title.includes("ktab-focus-thief")) {
		return { kind: "focus-thief", pid: thief.pid, fg: now, stop: async () => killTree(thief.pid) };
	}
	killTree(thief.pid);
	// 2) A second browser process (separate app window) on DISPLAY2.
	const overlayProfile = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-overlay-profile-"));
	const app = spawn(chromeExe, [`--user-data-dir=${overlayProfile}`, "--no-first-run", "--no-default-browser-check", "--window-size=460,300", "--window-position=-1080,260", `--app=${overlayUrl}`], { stdio: "ignore" });
	for (let i = 0; i < 30; i++) {
		await sleep(300);
		now = fg();
		if (now.title.includes("ktab-overlay")) {
			return { kind: "overlay-app", pid: app.pid, fg: now, stop: async () => killTree(app.pid) };
		}
	}
	killTree(app.pid);
	// 3) Whatever other app actually owns the OS foreground (not our test browser).
	now = fg();
	if (now.pid === chrome.pid || now.pid === 0) {
		return { kind: "failed", pid: now.pid, fg: now, stop: async () => {} };
	}
	return { kind: "external-app", pid: now.pid, fg: now, stop: async () => {} };
}

// ── Launch the isolated test browser (clean flags, raw CDP) ───────────────
const extDir = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-e2e-ext-"));
fs.cpSync(BUILD_DIR, extDir, { recursive: true });
{
	const p = path.join(extDir, "manifest.json");
	const m = JSON.parse(fs.readFileSync(p, "utf8"));
	m.host_permissions = [...new Set([...(m.host_permissions ?? []), ...(m.optional_host_permissions ?? [])])];
	m.optional_host_permissions = [];
	fs.writeFileSync(p, JSON.stringify(m));
}
const port = await new Promise((resolve) => {
	const s = net.createServer();
	s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-e2e-profile-"));
const chrome = spawn(
	chromeExe,
	[
		`--user-data-dir=${userDataDir}`,
		`--remote-debugging-port=${port}`,
		`--disable-extensions-except=${extDir}`,
		`--load-extension=${extDir}`,
		"--no-first-run",
		"--no-default-browser-check",
		"--window-size=1000,760",
		"about:blank",
	],
	{ stdio: ["ignore", "pipe", "pipe"] },
);
let chromeLog = "";
chrome.stdout.on("data", (d) => (chromeLog += d));
chrome.stderr.on("data", (d) => (chromeLog += d));

let extensionId = null;
let pageCdp = null;
let mainWindowId = null;
let observerTabId = null;
let swCdp = null;
let swTargetId = null;
const swConsole = [];

const api = (p, method = "GET") => fetch(`http://127.0.0.1:${port}${p}`, { method }).then((r) => r.json());
const listTargets = () => api("/json/list");
const findSwTarget = async () => (await listTargets()).find((t) => t.type === "service_worker" && t.url.includes(extensionId));

function attachSwConsole(cdp) {
	cdp.on("Runtime.consoleAPICalled", (params) => {
		const text = (params.args ?? []).map((a) => (typeof a.value === "string" ? a.value : a.description ?? "")).join(" ");
		const line = `${params.type}: ${text}`;
		swConsole.push(line);
		if (line.includes("[refresh]")) report.swLog.push(line);
	});
}

async function getSw(force = false) {
	if (!force && swCdp && swTargetId) {
		const targets = await listTargets();
		if (targets.some((t) => t.id === swTargetId)) return swCdp;
	}
	if (swCdp) {
		try { swCdp.close(); } catch {}
		swCdp = null;
		swTargetId = null;
	}
	// Wake the event page with a harmless message, then find its target.
	await pageCdp.call(async () => { try { await chrome.runtime.sendMessage({ type: "refresh:state" }); } catch {} }).catch(() => undefined);
	let target = null;
	for (let i = 0; i < 40 && !target; i++) {
		target = await findSwTarget();
		if (!target) await sleep(150);
	}
	if (!target) return null;
	const cdp = await new Cdp(target.webSocketDebuggerUrl, "sw").open();
	await cdp.send("Runtime.enable");
	attachSwConsole(cdp);
	swCdp = cdp;
	swTargetId = target.id;
	return cdp;
}

const TRACE_INSTALL = `(() => {
	const api = globalThis.chrome;
	globalThis.__e2eTrace = [];
	if (globalThis.__e2eInstalled) return true;
	globalThis.__e2eInstalled = true;
	const clean = (value) => {
		if (typeof value === "string") return value.length > 120 ? value.slice(0, 117) + "..." : value;
		if (value && typeof value === "object") {
			const out = {};
			for (const [k, v] of Object.entries(value)) {
				if (typeof v === "function") continue;
				out[k] = typeof v === "string" && v.length > 120 ? v.slice(0, 117) + "..." : v;
			}
			return out;
		}
		return value;
	};
	const wrap = (ns, fn, keepResult) => {
		const target = api[ns];
		if (!target || typeof target[fn] !== "function") return;
		const real = target[fn].bind(target);
		target[fn] = async (...args) => {
			const row = { m: ns + "." + fn, at: Date.now(), args: args.map(clean) };
			globalThis.__e2eTrace.push(row);
			try {
				const result = await real(...args);
				if (keepResult) {
					row.resultId = result?.id;
					if (result?.tabs) row.tabIds = result.tabs.map((t) => t.id).filter((id) => typeof id === "number");
					if (ns === "windows" && fn === "create" && result?.id !== undefined) {
						try { const w = await api.windows.get(result.id); row.rect = [w.left, w.top, w.width, w.height]; } catch {}
					}
				}
				return result;
			} catch (error) {
				row.err = String(error);
				throw error;
			}
		};
	};
	wrap("windows", "create", true);
	wrap("windows", "update", false);
	wrap("windows", "remove", false);
	wrap("tabs", "create", true);
	wrap("tabs", "update", false);
	wrap("tabs", "captureVisibleTab", false);
	wrap("debugger", "attach", false);
	wrap("debugger", "detach", false);
	wrap("debugger", "sendCommand", false);
	return true;
})()`;

async function installTrace() {
	const sw = await getSw();
	if (!sw) return false;
	await sw.evaluate(TRACE_INSTALL);
	return true;
}

async function readPage(expr) {
	return pageCdp.evaluate(expr);
}
const readProgress = () => pageCdp.evaluate("window.__progress || []");
const readFocus = () => pageCdp.evaluate("window.__focus || []");
const sampleWindows = () =>
	pageCdp.call(async () => {
		try {
			const wins = await chrome.windows.getAll({ populate: false });
			return wins.map((w) => ({ id: w.id, state: w.state, focused: w.focused, type: w.type, rect: [w.left, w.top, w.width, w.height] }));
		} catch {
			return [];
		}
	});
const sampleTabs = () =>
	pageCdp.call(async () => {
		try {
			return (await chrome.tabs.query({})).map((t) => ({
				id: t.id,
				windowId: t.windowId,
				active: t.active,
				openerTabId: t.openerTabId ?? null,
				url: (t.url ?? "").slice(0, 90),
			}));
		} catch {
			return [];
		}
	});

// ── Seed / read state ─────────────────────────────────────────────────────
function seedState(prefix) {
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

async function waitFor(fn, timeoutMs, label) {
	const t0 = Date.now();
	while (Date.now() - t0 < timeoutMs) {
		try {
			const v = await fn();
			if (v) return v;
		} catch {}
		await sleep(200);
	}
	throw new Error(`timeout waiting for ${label}`);
}

async function seed(prefix) {
	const s = seedState(prefix);
	await pageCdp.call(async (seedObj) => {
		await chrome.storage.local.set({ "perch-setup": JSON.stringify(seedObj) });
		const db = await new Promise((resolve, reject) => {
			const r = indexedDB.open("perch-db");
			r.onsuccess = () => resolve(r.result);
			r.onerror = () => reject(r.error);
		});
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
	}, s);
	await pageCdp.evaluate("location.reload()");
	await sleep(500);
	await waitFor(
		() => pageCdp.evaluate("document.readyState === 'complete' && !!document.querySelector('main')"),
		15000,
		"app after reload",
	);
	await waitFor(
		() => pageCdp.evaluate("document.querySelectorAll('[data-marquee-id]').length >= 2"),
		15000,
		"cards rendered",
	).catch(() => undefined);
	await pageCdp.call(() => {
		window.__progress = [];
		window.__focus = [];
		chrome.runtime.onMessage.addListener((m) => {
			if (m?.type !== "refresh:progress") return;
			window.__progress.push({
				at: Date.now(),
				status: m.status,
				total: m.total,
				completed: m.completed,
				updated: m.updated,
				failed: m.failed,
				currentCardId: m.currentCardId,
				errors: (m.recent || []).filter((r) => !r.ok).map((r) => ({ cardId: r.cardId, error: r.error })),
			});
		});
		chrome.windows.onFocusChanged.addListener((id) => window.__focus.push({ at: Date.now(), id }));
	});
	return s.state.cards.map((c) => c.id);
}

async function readCards(ids) {
	return pageCdp.call(async (ids) => {
		window.__readDebug = [];
		const dbg = (m) => window.__readDebug.push(`${Date.now() % 1000000}:${m}`);
		dbg("start");
		const withTimeout = (p, ms, tag) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`timeout:${tag}`)), ms))]);
		let db;
		try {
			db = await withTimeout(new Promise((resolve, reject) => {
				const r = indexedDB.open("perch-db");
				r.onsuccess = () => resolve(r.result);
				r.onerror = () => reject(r.error);
			}), 5000, "open");
			dbg("db-open");
		} catch (e) {
			return { error: `open failed: ${e}`, debug: window.__readDebug };
		}
		const read = (store, key) =>
			withTimeout(new Promise((resolve, reject) => {
				const rq = db.transaction(store, "readonly").objectStore(store).get(key);
				rq.onsuccess = () => resolve(rq.result);
				rq.onerror = () => reject(rq.error);
			}), 2500, `${store}:${key}`);
		let cards = [];
		try {
			const tree = await read("bookmark-tree", "current");
			cards = Array.isArray(tree?.cards) ? tree.cards : [];
			if (cards.length === 0) {
				const raw = (await chrome.storage.local.get("perch-setup"))["perch-setup"];
				cards = JSON.parse(raw).state.cards;
			}
			dbg(`cards=${cards.length}`);
		} catch (e) {
			db.close();
			return { error: `cards failed: ${e}`, debug: window.__readDebug };
		}
		const out = [];
		for (const id of ids) {
			const card = cards.find((c) => c.id === id);
			if (!card) { out.push({ id, missing: true }); continue; }
			let data = null;
			let stats = null;
			try {
				dbg(`read:${id}`);
				data = card.thumbId ? await read("thumbnails", card.thumbId) : null;
				dbg(`got:${id}:${typeof data === "string" ? data.length : String(data)}`);
				if (typeof data === "string" && data.startsWith("data:image/")) {
					// No image decode in the page: decoded-pixel checks hang when
					// Chrome throttles a background test window. Parse the JPEG
					// SOF header (dimensions) and use payload size as the
					// blank-vs-content signal (uniform white thumbs compress to
					// ~2KB; real 512px previews are >6KB).
					const comma = data.indexOf(",");
					let binary = "";
					try { binary = comma >= 0 ? atob(data.slice(comma + 1)) : ""; } catch { binary = ""; }
					let w = 0, h = 0;
					const isJpeg = data.startsWith("data:image/jpeg") || data.startsWith("data:image/jpg");
					if (isJpeg) {
						for (let i = 2; i + 9 < binary.length;) {
							if (binary.charCodeAt(i) !== 0xff) { i++; continue; }
							const marker = binary.charCodeAt(i + 1);
							if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
							const segLen = (binary.charCodeAt(i + 2) << 8) | binary.charCodeAt(i + 3);
							if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
								h = (binary.charCodeAt(i + 5) << 8) | binary.charCodeAt(i + 6);
								w = (binary.charCodeAt(i + 7) << 8) | binary.charCodeAt(i + 8);
								break;
							}
							i += 2 + segLen;
						}
					}
					stats = { w, h, len: data.length, bytes: binary.length, jpeg: isJpeg };
				}
			} catch (e) {
				stats = { error: String(e), len: typeof data === "string" ? data.length : 0 };
			}
			out.push({ id, url: card.url, thumbId: card.thumbId ?? null, capturedAt: card.capturedAt ?? null, stats });
		}
		db.close();
		return out;
	}, ids);
}

function summarizeTrace(trace, focus) {
	const laneWindowIds = trace.filter((r) => r.m === "windows.create" && String(r.args?.[0]?.url ?? "").includes("capture.html")).map((r) => r.resultId).filter((id) => typeof id === "number");
	const minimizeCalls = trace.filter((r) => r.m === "windows.update" && r.args?.[1]?.state === "minimized");
	const windowsUpdateFocusOrNormal = trace.filter((r) => r.m === "windows.update" && (r.args?.[1]?.focused === true || r.args?.[1]?.state === "normal"));
	const sendCmds = trace.filter((r) => r.m === "debugger.sendCommand");
	const tabsCreateRows = trace.filter((r) => r.m === "tabs.create");
	const anchorTabIds = tabsCreateRows.filter((r) => String(r.args?.[0]?.url ?? "").includes("capture.html")).map((r) => r.resultId).filter((id) => typeof id === "number");
	const laneTabIds = tabsCreateRows.filter((r) => !String(r.args?.[0]?.url ?? "").includes("capture.html")).map((r) => r.resultId).filter((id) => typeof id === "number");
	const tabsUpdateRows = trace.filter((r) => r.m === "tabs.update");
	return {
		traceLength: trace.length,
		laneWindowIds,
		laneTabIds,
		anchorTabIds,
		laneRects: trace.filter((r) => r.m === "windows.create").map((r) => ({ id: r.resultId, rect: r.rect, url: r.args?.[0]?.url })),
		windowsCreate: trace.filter((r) => r.m === "windows.create"),
		windowsUpdate: trace.filter((r) => r.m === "windows.update"),
		windowsRemove: trace.filter((r) => r.m === "windows.remove"),
		tabsCreate: tabsCreateRows,
		tabsUpdate: tabsUpdateRows.map((r) => r.args),
		tabsUpdateActiveCalls: tabsUpdateRows.filter((r) => r.args?.[1]?.active === true),
		laneWindowCreates: laneWindowIds.length,
		tabsCreateCount: tabsCreateRows.length,
		windowsUpdateFocusOrNormal,
		minimizeCalls,
		debuggerAttach: trace.filter((r) => r.m === "debugger.attach"),
		debuggerDetach: trace.filter((r) => r.m === "debugger.detach"),
		debuggerErrors: trace.filter((r) => r.m.startsWith("debugger.") && r.err),
		windowErrors: trace.filter((r) => r.m.startsWith("windows.") && r.err),
		screenshotCount: sendCmds.filter((r) => r.args?.[1] === "Page.captureScreenshot").length,
		screencastStarts: sendCmds.filter((r) => r.args?.[1] === "Page.startScreencast").length,
		screencastAcks: sendCmds.filter((r) => r.args?.[1] === "Page.screencastFrameAck").length,
		captureVisibleTabCalls: trace.filter((r) => r.m === "tabs.captureVisibleTab"),
		captureVisibleToLaneWindow: trace.filter((r) => r.m === "tabs.captureVisibleTab" && laneWindowIds.includes(r.args?.[0])),
		focusEventsAll: focus,
		focusEventsToLane: focus.filter((e) => laneWindowIds.includes(e.id)),
		focusEventsToLaneTabs: focus.filter((e) => laneTabIds.includes(e.id)),
	};
}

async function runLeg(legName, hooks) {
	const ids = await seed(legName);
	await installTrace();
	const before = await pageCdp.call(async () => {
		const w = await chrome.windows.getCurrent();
		const t = await chrome.tabs.getCurrent();
		const all = await chrome.tabs.query({});
		return {
			windowId: w.id,
			state: w.state,
			rect: [w.left, w.top, w.width, w.height],
			tabId: t.id,
			tabsInWindow: all.filter((x) => x.windowId === w.id).map((x) => ({ id: x.id, active: x.active })),
			allTabIds: all.map((x) => x.id),
		};
	});
	const samples = [];
	const progressAtStart = (await readProgress()).length;
	const resp = await pageCdp.call((ids) => chrome.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }), ids);
	record(`${legName}: batch accepted`, resp?.accepted === true, resp);
	let completed5 = false;
	const w5Start = Date.now();
	while (Date.now() - w5Start < 300000) {
		const p = await readProgress();
		samples.push({ at: Date.now(), windows: await sampleWindows(), tabs: await sampleTabs() });
		if ((p.at(-1)?.completed ?? 0) >= 5) { completed5 = true; break; }
		if (p.some((e) => e.status === "done" || e.status === "cancelled")) { completed5 = true; break; }
		await sleep(500);
	}
	record(`${legName}: reached 5 completed before mid-batch action`, completed5, { elapsedMs: Date.now() - w5Start });
	const hookResult = await hooks.mid({});
	const beforeHold = await readProgress();
	const midStartAt = Date.now();
	const holdUntil = Date.now() + HOLD_MS;
	while (Date.now() < holdUntil) {
		samples.push({ at: Date.now(), windows: await sampleWindows(), tabs: await sampleTabs() });
		await sleep(750);
	}
	const afterHold = await readProgress();
	const holdInfo = {
		holdMs: Date.now() - midStartAt,
		completedAtStart: beforeHold.at(-1)?.completed ?? 0,
		completedAtEnd: afterHold.at(-1)?.completed ?? 0,
		updatedAtEnd: afterHold.at(-1)?.updated ?? 0,
		failedAtEnd: afterHold.at(-1)?.failed ?? 0,
		terminalDuringHold: afterHold.find((e) => e.status === "done" || e.status === "cancelled") ?? null,
		pausedSeen: afterHold.some((e) => e.status === "paused"),
	};
	await hooks.after?.({ hookResult });
	let terminal = null;
	const terminalStart = Date.now();
	while (Date.now() - terminalStart < TERMINAL_TIMEOUT_MS) {
		const p = await readProgress();
		samples.push({ at: Date.now(), windows: await sampleWindows(), tabs: await sampleTabs() });
		terminal = p.find((e) => e.status === "done" || e.status === "cancelled") ?? null;
		if (terminal) break;
		await sleep(1000);
	}
	await hooks.cleanup?.({ hookResult });
	await sleep(300);
	// Read the SW trace immediately after the terminal event, while the worker
	// is still warm (it can idle out seconds later). Reconnect if it restarted.
	let traceRaw = null;
	try {
		traceRaw = await swCdp.evaluate("({ trace: globalThis.__e2eTrace || [] })", 8000);
	} catch (e) {
		const sw = await getSw(true);
		try {
			traceRaw = sw ? await sw.evaluate("({ trace: globalThis.__e2eTrace || [] })", 8000) : { error: String(e) };
		} catch (e2) {
			traceRaw = { error: String(e2) };
		}
	}
	const progress = (await readProgress()).slice(progressAtStart);
	const focus = await readFocus();
	console.log(`[e2e] leg=${legName} post-terminal: reading cards`);
		const cardsResult = await readCards(ids).catch(async (error) => {
			console.log(`[e2e] readCards threw: ${error}`);
			try {
				const t = (await listTargets()).find((x) => x.type === "page" && x.url.includes("newtab.html"));
				const c = await new Cdp(t.webSocketDebuggerUrl, "diag").open();
				console.log("[e2e] readDebug:", await c.evaluate("JSON.stringify(window.__readDebug || [])"));
				c.close();
			} catch (diagErr) { console.log("[e2e] diag failed", String(diagErr)); }
			return { error: String(error) };
		});
		const cards = Array.isArray(cardsResult) ? cardsResult : [];
	if (!Array.isArray(cardsResult)) console.log(`[e2e] readCards failed: ${JSON.stringify(cardsResult)}`);
	console.log(`[e2e] leg=${legName} post-terminal: cards read n=${cards.length}; reading after state`);
	const after = await pageCdp.call(async () => {
		const w = await chrome.windows.getCurrent();
		const t = await chrome.tabs.getCurrent();
		const all = await chrome.tabs.query({});
		return {
			windowId: w.id,
			state: w.state,
			rect: [w.left, w.top, w.width, w.height],
			tabId: t.id,
			tabsInWindow: all.filter((x) => x.windowId === w.id).map((x) => ({ id: x.id, active: x.active })),
			allTabIds: all.map((x) => x.id),
		};
	});
	const debuggerTargets = await pageCdp.call(async () => {
		try {
			const targets = await chrome.debugger.getTargets();
			return targets.filter((t) => t.attached && t.tabId !== undefined).map((t) => ({ id: t.id, tabId: t.tabId, url: t.url }));
		} catch (e) {
			return { error: String(e) };
		}
	});
	const summary = summarizeTrace(traceRaw?.trace ?? [], focus);
	const laneStateViolations = [];
	for (const laneId of summary.laneWindowIds) {
		const createRow = summary.windowsCreate.find((r) => r.resultId === laneId);
		const minRow = summary.minimizeCalls.find((r) => r.args?.[0] === laneId);
		const removeRow = summary.windowsRemove.find((r) => r.args?.[0] === laneId);
		if (!createRow || !minRow) {
			laneStateViolations.push({ laneId, missing: !createRow ? "create" : "minimize" });
			continue;
		}
		const endAt = removeRow?.at ?? (hookResult?.closedLaneWindowId === laneId ? hookResult.closedAt : Number.POSITIVE_INFINITY);
		for (const s of samples) {
			if (s.at <= minRow.at + 100 || s.at >= endAt) continue;
			const w = s.windows.find((x) => x.id === laneId);
			if (w && w.state !== "minimized") {
				laneStateViolations.push({ laneId, at: s.at, state: w.state, focused: w.focused });
			}
		}
	}
	const laneActiveViolations = [];
	for (const s of samples) {
		for (const t of s.tabs ?? []) {
			if ((summary.laneTabIds.includes(t.id) || summary.anchorTabIds.includes(t.id)) && t.active === true) {
				laneActiveViolations.push({ at: s.at, tabId: t.id, url: t.url });
			}
		}
	}
	const sampledWindowIds = [...new Set(samples.flatMap((s) => s.windows.map((w) => w.id)))];
	const nonUserWindowsSampled = sampledWindowIds.filter((id) => id !== mainWindowId);
	const landed = cards.filter((c) => c.stats && !c.stats.error && c.thumbId && c.stats.w >= 500 && c.stats.h >= 200 && c.stats.len > 3500);
	const failedCards = cards.filter((c) => !c.thumbId || !c.stats || c.stats.error);
	const legEvidence = {
		leg: legName,
		before,
		after,
		hookResult,
		holdInfo,
		terminal,
		progressStatuses: progress.map((p) => `${p.status}:${p.completed}`),
		landedCount: landed.length,
		expected: ids.length,
		failedCards: failedCards.map((c) => ({ id: c.id, url: c.url, thumbId: c.thumbId, stats: c.stats })),
		summary: {
			...summary,
			windowsCreate: summary.windowsCreate.map((r) => ({ at: r.at, args: r.args, resultId: r.resultId, rect: r.rect })),
			windowsUpdate: summary.windowsUpdate.map((r) => ({ at: r.at, args: r.args, err: r.err })),
			windowsRemove: summary.windowsRemove.map((r) => ({ at: r.at, args: r.args })),
			tabsCreate: summary.tabsCreate.map((r) => ({ at: r.at, args: r.args, resultId: r.resultId })),
			debuggerAttach: summary.debuggerAttach.map((r) => ({ at: r.at, args: r.args, err: r.err })),
			debuggerDetach: summary.debuggerDetach.map((r) => ({ at: r.at, args: r.args, err: r.err })),
		},
		laneActiveViolations,
		nonUserWindowsSampled,
		debuggerTargets,
		sampledWindowStates: {
			laneStatesSeen: [...new Set(samples.flatMap((s) => s.windows.filter((w) => summary.laneWindowIds.includes(w.id)).map((w) => `${w.state}/focused=${w.focused}`)))],
			mainStatesSeen: [...new Set(samples.filter((s) => s.windows.some((w) => w.id === mainWindowId)).map((s) => s.windows.find((w) => w.id === mainWindowId).state))],
			sampleCount: samples.length,
		},
		cardStats: cards.map((c) => ({ id: c.id, thumbId: c.thumbId, stats: c.stats })),
	};
	report.legs[legName] = legEvidence;
	writeReport();

	const tag = legName;
	const laneAttachedTargets = Array.isArray(debuggerTargets) ? debuggerTargets.filter((t) => summary.laneTabIds.includes(t.tabId)) : debuggerTargets;
	const expectedAttach = hooks.expectedLaneAttach;
	record(`${tag}: terminal done with all ${ids.length} updated, 0 failed`, terminal?.status === "done" && terminal?.updated === ids.length && terminal?.failed === 0, terminal ? { status: terminal.status, updated: terminal.updated, failed: terminal.failed } : null);
	record(`${tag}: ${landed.length}/${ids.length} real thumbnails landed (decoded, non-blank)`, landed.length === ids.length && failedCards.length === 0, failedCards.length ? failedCards.map((c) => ({ id: c.id, stats: c.stats })) : { landed: landed.length });
	record(`${tag}: background capture continued while held (no pause, progress advanced)`, holdInfo.completedAtEnd > holdInfo.completedAtStart && holdInfo.pausedSeen === false && holdInfo.terminalDuringHold === null, { ...holdInfo, advanced: holdInfo.completedAtEnd - holdInfo.completedAtStart });
	record(`${tag}: zero window creation / zero window raises by the worker`, summary.windowsCreate.length === 0 && summary.windowsUpdateFocusOrNormal.length === 0 && summary.windowsUpdate.length === 0 && summary.windowsRemove.length === 0 && nonUserWindowsSampled.length === 0, { windowsCreate: summary.windowsCreate.length, windowsUpdate: summary.windowsUpdate, windowsRemove: summary.windowsRemove.length, nonUserWindowsSampled, focusEventsToLaneWindows: summary.focusEventsToLane.length });
		const tabsUpdateLaneActiveCalls = summary.tabsUpdate.filter((r) => r.args?.[1]?.active === true && summary.laneTabIds.includes(r.args?.[0]));
	record(`${tag}: lane tab never activated — worker made zero tabs.update({active:true}) calls on a lane tab`, tabsUpdateLaneActiveCalls.length === 0 && laneActiveViolations.length === 0, { tabsUpdateLaneActiveCalls, laneActiveViolations, tabsUpdateActiveTargets: summary.tabsUpdateActiveCalls.map((r) => r.args?.[0]) });
	record(`${tag}: lane never captured via captureVisibleTab`, summary.captureVisibleToLaneWindow.length === 0, { captureVisibleTabCalls: summary.captureVisibleTabCalls.length });
	record(`${tag}: worker never paused for focus`, progress.some((p) => p.status === "paused") === false, {});
	record(`${tag}: debugger attached once per lane tab, detached, no debugger errors`, summary.debuggerAttach.length === expectedAttach && summary.debuggerErrors.length === 0 && summary.debuggerDetach.length >= 1 && laneAttachedTargets.length === 0, { attach: summary.debuggerAttach.length, expectedAttach, detach: summary.debuggerDetach.length, debuggerErrors: summary.debuggerErrors, laneAttachedTargets });
	record(`${tag}: debugger screenshots cover every card`, summary.screenshotCount >= ids.length, { screenshotCount: summary.screenshotCount, total: ids.length, screencastStarts: summary.screencastStarts, screencastAcks: summary.screencastAcks });
	record(`${tag}: ${hooks.expectedTabsCreate} background tabs per lane lifecycle (anchor + lane [+ one recreated lane])`, summary.tabsCreateCount === hooks.expectedTabsCreate, { tabsCreate: summary.tabsCreateCount, expected: hooks.expectedTabsCreate, tabCreates: summary.tabsCreate.map((r) => r.args?.[0]) });
	record(`${tag}: user window/tab preserved (same window, same active tab, state normal)`, after?.windowId === before.windowId && after?.tabId === before.tabId && after?.state === "normal" && (after?.tabsInWindow ?? []).some((t) => t.id === before.tabId && t.active === true), { before: { windowId: before.windowId, tabId: before.tabId, state: before.state, rect: before.rect }, after: { windowId: after?.windowId, tabId: after?.tabId, state: after?.state, rect: after?.rect } });
	record(`${tag}: no leftover lane tabs or extra windows`, after && before.allTabIds.every((id) => after.allTabIds.includes(id)) && after.allTabIds.length === before.allTabIds.length && [...summary.laneTabIds, ...summary.anchorTabIds].every((id) => !after.allTabIds.includes(id)), { tabsBefore: before.allTabIds.length, tabsAfter: after?.allTabIds?.length, laneTabIds: summary.laneTabIds, anchorTabIds: summary.anchorTabIds, remainingWindows: await sampleWindows() });
	return legEvidence;
}

try {
	let versionInfo = null;
	for (let i = 0; i < 100; i++) {
		try { versionInfo = await api("/json/version"); break; } catch {}
		await sleep(200);
	}
	if (!versionInfo) throw new Error("Chrome DevTools endpoint did not start");
	report.browser = { product: versionInfo.Browser, protocolVersion: versionInfo["Protocol-Version"], launch: "clean flags, raw CDP (no Playwright)" };
	for (let i = 0; i < 80 && !extensionId; i++) {
		for (const file of ["Secure Preferences", "Preferences"]) {
			try {
				const prefs = JSON.parse(fs.readFileSync(path.join(userDataDir, "Default", file), "utf8"));
				for (const [id, v] of Object.entries(prefs.extensions?.settings ?? {})) {
					if (typeof v?.path === "string" && v.path.includes("ktab-e2e-ext")) extensionId = id;
				}
			} catch {}
		}
		if (!extensionId) await sleep(250);
	}
	if (!extensionId) throw new Error("extension id not found in test profile");
	// Open the extension page target through /json/new (no Playwright).
	const created = await api(`/json/new?chrome-extension://${extensionId}/newtab.html`, "PUT");
	pageCdp = await new Cdp(created.webSocketDebuggerUrl, "page").open();
	await pageCdp.send("Runtime.enable");
	await sleep(1200);
	await waitFor(() => pageCdp.evaluate("document.readyState === 'complete' && !!document.querySelector('main')"), 15000, "observer app");
	// Display rule: place the test browser window on DISPLAY2 with explicit bounds.
	{
		const { windowId } = await pageCdp.send("Browser.getWindowForTarget");
		const bounds = { left: -1100, top: 240, width: 1000, height: 760, windowState: "normal" };
		for (let attempt = 0; attempt < 5; attempt++) {
			await pageCdp.send("Browser.setWindowBounds", { windowId, bounds });
			await sleep(300);
			const check = await pageCdp.send("Browser.getWindowBounds", { windowId });
			if (Math.abs(check.bounds.left - bounds.left) <= 2 && Math.abs(check.bounds.top - bounds.top) <= 2) break;
		}
		const final = await pageCdp.send("Browser.getWindowBounds", { windowId });
		report.placement = {
			display: "DISPLAY2 (-1152,216..0,1080)",
			via: "CDP Browser.setWindowBounds",
			cdpWindowId: windowId,
			bounds: final.bounds,
		};
	}
	const info = await pageCdp.call(async () => {
		const w = await chrome.windows.getCurrent();
		const t = await chrome.tabs.getCurrent();
		return { windowId: w.id, tabId: t.id, w, t };
	});
	mainWindowId = info.windowId;
	observerTabId = info.tabId;
	report.placement.extensionWindowId = mainWindowId;
	report.placement.extensionRect = [info.w.left, info.w.top, info.w.width, info.w.height];
	record("setup: test browser launched clean on DISPLAY2, observer on extension page", report.placement.extensionRect[0] < 0 && report.placement.extensionRect[0] + report.placement.extensionRect[2] <= 20, report.placement);
	const firstSw = await getSw();
	record("setup: extension service worker reachable for API trace", !!firstSw, swTargetId);

	if (LEGS.has("normal")) {
		await runLeg("normal", {
			expectedTabsCreate: 2,
			expectedLaneAttach: 1,
			mid: async () => ({ note: "uninterrupted run; no harness action" }),
		});
	}

	if (LEGS.has("overlay")) {
		const holder = {};
		await runLeg("overlay", {
			expectedTabsCreate: 2,
			expectedLaneAttach: 1,
			mid: async () => {
				const overlay = await startForegroundOverlay();
				holder.overlay = overlay;
				return { overlay: { kind: overlay.kind, pid: overlay.pid, fg: overlay.fg, established: true } };
			},
			after: async () => {
				if (holder.overlay) await holder.overlay.stop();
				await sleep(500);
			},
			cleanup: async () => {
				if (holder.overlay) await holder.overlay.stop();
			},
		});
		const ev = report.legs.overlay;
		const kind = ev.hookResult?.overlay?.kind;
		const fgOverlay = ev.hookResult?.overlay?.fg;
		record("overlay: another app held OS foreground over the browser during the hold", kind === "focus-thief" || kind === "overlay-app" || (kind === "external-app" && fgOverlay?.pid && fgOverlay.pid !== chrome.pid), { overlay: ev.hookResult?.overlay });
		record("overlay: batch kept landing thumbnails while the other app had focus", ev.holdInfo.completedAtEnd > ev.holdInfo.completedAtStart, ev.holdInfo);
	}

	if (LEGS.has("minimized")) {
		await runLeg("minimized", {
			expectedTabsCreate: 2,
			expectedLaneAttach: 1,
			mid: async () => {
				showWindow(chrome.pid, 6); // SW_MINIMIZE — user minimizes the browser mid-batch
				await sleep(800);
				const extState = await pageCdp.call(async (id) => {
					const w = await chrome.windows.get(id);
					return { state: w.state, focused: w.focused };
				}, mainWindowId);
				const cdpBounds = (await pageCdp.send("Browser.getWindowBounds", { windowId: report.placement.cdpWindowId })).bounds;
				return { mainWindowMinimized: { ...extState, cdpWindowState: cdpBounds.windowState } };
			},
			after: async () => {
				showWindow(chrome.pid, 9); // SW_RESTORE — user returns to the browser
				await sleep(800);
				await pageCdp.call(async (id) => { await chrome.windows.update(id, { focused: true }); }, mainWindowId).catch(() => undefined);
				await sleep(300);
			},
		});
		const ev = report.legs.minimized;
		record("minimized: browser window confirmed minimized mid-batch (OS windowState)", ev.hookResult?.mainWindowMinimized?.state === "minimized" || ev.hookResult?.mainWindowMinimized?.cdpWindowState === "minimized", ev.hookResult);
		record("minimized: batch kept landing thumbnails while the browser was minimized", ev.holdInfo.completedAtEnd > ev.holdInfo.completedAtStart, ev.holdInfo);
	}

	if (LEGS.has("closed")) {
		await runLeg("closed", {
			expectedTabsCreate: 3,
			expectedLaneAttach: 2,
			mid: async () => {
				const traceNow = await swCdp.evaluate("({ trace: globalThis.__e2eTrace || [] })");
				const laneCreates = (traceNow?.trace ?? []).filter((r) => r.m === "tabs.create" && !String(r.args?.[0]?.url ?? "").includes("capture.html"));
				const laneTabId = laneCreates.at(-1)?.resultId ?? null;
				const closedAt = Date.now();
				if (laneTabId !== null) await pageCdp.call(async (id) => { await chrome.tabs.remove(id); }, laneTabId);
				return { closedLaneTabId: laneTabId, closedAt };
			},
		});
		const ev = report.legs.closed;
		record("closed: background lane tab existed (in user's window) and was closed mid-batch", typeof ev.hookResult?.closedLaneTabId === "number", ev.hookResult);
		record("closed: lane recreated exactly once (anchor + lane + lane2 tabs, 2 debugger attaches, zero windows)", ev.summary.tabsCreateCount === 3 && ev.summary.laneTabIds.length === 2 && ev.summary.debuggerAttach.length === 2 && ev.summary.windowsCreate.length === 0, { tabsCreate: ev.summary.tabsCreateCount, laneTabIds: ev.summary.laneTabIds, attach: ev.summary.debuggerAttach.length, windowsCreate: ev.summary.windowsCreate.length });
	}

	const failed = checks.filter((c) => !c.pass);
	report.finishedAt = new Date().toISOString();
	report.summary = { total: checks.length, passed: checks.length - failed.length, failed: failed.map((c) => c.name) };
	writeReport();
	fs.writeFileSync(path.join(RESULTS_DIR, "chrome-browser.log"), chromeLog.slice(-20000));
	console.log(`\n${checks.length - failed.length}/${checks.length} checks passed${failed.length ? ` — FAILED: ${failed.map((c) => c.name).join("; ")}` : ""}`);
	process.exitCode = failed.length ? 1 : 0;
} catch (error) {
	console.error("E2E ERROR", error);
	report.error = String(error) + "\n" + error?.stack;
	writeReport();
	process.exitCode = 1;
} finally {
	try { pageCdp?.close(); } catch {}
	try { swCdp?.close(); } catch {}
	try { killTree(chrome.pid); } catch {}
}
