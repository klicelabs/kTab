/**
 * Round-4 E2E (Firefox retail via geckodriver/Marionette): background
 * thumbnail refresh with the invisible tabs.captureTab lane, N=22 real sites,
 * zero manual focus.
 *
 * Uses the REAL built manifest (optional_host_permissions: ["<all_urls>"]) and
 * grants <all_urls> through Firefox's own permission prompt — the exact flow
 * the product's Refresh click / Settings consent uses. It no longer folds
 * <all_urls> into host_permissions (round 3 did, which masked the production
 * failure: Firefox has no tabs.captureTab until the literal <all_urls> grant,
 * so reading it once at background module load cached undefined and dropped
 * Firefox onto the visible focused-window path). After the grant the
 * background either exposes captureTab or reaches it through the anchor
 * capture.html bridge.
 *
 * Scenarios: normal / overlay (another app holds OS foreground mid-batch) /
 * minimized (browser window minimized mid-batch) / closed (lane tab closed
 * mid-batch) + auto-capture (user visits a saved thumb-less site). Asserts per
 * scenario: all 22 landed, no failures; anchor + one lane tab in the user's
 * window, zero windows created/removed/updated, zero lane-tab activations,
 * zero focus events to any other browser window, invisible tabCapture path
 * only (SW logs prove capture-ready(tabCapture), zero focused-fallback rounds,
 * zero refresh-quality captureVisibleTab during the batch, and via=api|bridge
 * per shot), background work continues while overlay/minimized,
 * closed lane recreated once, user window/tab preserved, no leftovers.
 *
 * Window-visibility instrumentation (real evidence, no fixtures):
 * - extension event log: windows.onCreated/onRemoved/onFocusChanged,
 *   tabs.onCreated/onRemoved/onActivated;
 * - background API trace: windows.create/update/remove, tabs.create/update/
 *   remove, tabs.captureVisibleTab;
 * - background console log: capture mechanism per card (tabCapture vs
 *   focused round=) and via=api|bridge;
 * - OS-level watcher (Win32 EnumWindows/GetForegroundWindow, 40 ms poll, logs
 *   every visible-window or foreground change): any new/removed Firefox
 *   MozillaWindowClass window, foreground pid changes and whether the Firefox
 *   window stays minimized during the hold.
 *
 * Run: cd apps/extension && node scripts/verify-thumbnail-firefox-round3.mjs
 * Env: FF_LEGS=normal,overlay,minimized,closed  FF_HOLD_MS=20000
 *      FF_FORCE_BRIDGE_LEGS=closed (default; reproduces the stale-background
 *      case where the background document predates the grant and the anchor
 *      bridge has to perform tabs.captureTab; pass "" to disable)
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
const FORCE_BRIDGE_LEGS = new Set((process.env.FF_FORCE_BRIDGE_LEGS ?? "closed").split(",").map((s) => s.trim()).filter(Boolean));
const AUTO_URL = "https://www.python.org/";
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

const report = { startedAt: new Date().toISOString(), browser: null, placement: null, manifest: null, legs: {}, checks: [] };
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
// IMPORTANT: use the REAL manifest (optional_host_permissions: ["<all_urls>"],
// NOT folded into host_permissions). Firefox has no tabs.captureTab before the
// literal <all_urls> grant, so this harness grants it through Firefox's own
// permission prompt and exercises the production captureTab path (background
// API when present, anchor capture.html bridge when the background namespace
// predates the grant).
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ktab-ff-r3-"));
const addon = path.join(temp, "addon");
fs.cpSync(path.resolve("./.output/firefox-mv3"), addon, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(addon, "manifest.json"), "utf8"));
report.manifest = {
	host_permissions: manifest.host_permissions ?? [],
	optional_host_permissions: manifest.optional_host_permissions ?? [],
	permissions: manifest.permissions ?? [],
	note: "real built Firefox manifest, unmodified; <all_urls> granted through Firefox's prompt",
};

// ── OS-level visibility watcher (~40ms sampling, logs only on change) ─────
const OS_LOG = path.join(RESULTS_DIR, "firefox-os-windows.jsonl");
const STOP_FILE = path.join(RESULTS_DIR, "firefox-os-stop");
fs.rmSync(OS_LOG, { force: true });
fs.rmSync(STOP_FILE, { force: true });
const watcherPs = path.join(os.tmpdir(), "ktab-winwatch-ff.mjs.ps1");
fs.writeFileSync(
	watcherPs,
	`param($outFile,$stopFile)
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text; using System.Collections.Generic;
public class KtabWatchFf {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  public static string Describe(IntPtr h) {
    if (h == IntPtr.Zero) return "none";
    uint pid; GetWindowThreadProcessId(h, out pid);
    var t = new StringBuilder(160); GetWindowText(h, t, 160);
    var c = new StringBuilder(120); GetClassName(h, c, 120);
    return h.ToInt64() + "|pid=" + pid + "|vis=" + (IsWindowVisible(h)?1:0) + "|min=" + (IsIconic(h)?1:0) + "|" + c + "|" + t;
  }
  public static List<string> VisibleWindows() {
    var list = new List<string>();
    EnumWindows((h, l) => { if (IsWindowVisible(h) || IsIconic(h)) list.Add(Describe(h)); return true; }, IntPtr.Zero);
    return list;
  }
}
"@
$last = ""
while (-not (Test-Path $stopFile)) {
  $wins = [KtabWatchFf]::VisibleWindows()
  $fg = [KtabWatchFf]::Describe([KtabWatchFf]::GetForegroundWindow())
  $snap = ($wins -join " || ")
  if ($snap -ne $last -or $fg -ne $script:lastFg) {
    $ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    Add-Content -Path $outFile -Value ("T=" + $ts + " FG=" + $fg + " || " + $snap)
    $last = $snap
    $script:lastFg = $fg
  }
  Start-Sleep -Milliseconds 40
}
`,
);
const watcher = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", watcherPs, OS_LOG, STOP_FILE], { stdio: "ignore" });
const stopWatcher = async () => {
	try { fs.writeFileSync(STOP_FILE, "stop"); } catch {}
	await sleep(400);
	try { watcher.kill(); } catch {}
};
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
		const v = await Promise.resolve().then(() => fn()).catch(() => null);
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

async function seedRealFF(prefix, options = {}) {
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
	await evaluate(async (options) => {
		window.__events = [];
		window.__focus = [];
		window.__tabActivations = [];
		window.__winEvents = [];
		window.__originalTab = await browser.tabs.getCurrent();
		window.__originalWindows = (await browser.windows.getAll()).map((w) => ({ id: w.id, state: w.state, focused: w.focused }));
		browser.runtime.onMessage.addListener((m) => {
			if (m?.type === "refresh:progress") {
				window.__events.push({ at: Date.now(), status: m.status, completed: m.completed, updated: m.updated, failed: m.failed, errors: (m.recent || []).filter((r) => !r.ok).map((r) => ({ cardId: r.cardId, error: r.error })) });
			}
		});
		browser.windows.onFocusChanged.addListener((id) => { window.__focus.push({ at: Date.now(), id }); window.__winEvents.push({ at: Date.now(), ev: "focusChanged", id }); });
		browser.windows.onCreated.addListener((w) => window.__winEvents.push({ at: Date.now(), ev: "windowCreated", id: w.id, state: w.state, type: w.type }));
		browser.windows.onRemoved.addListener((id) => window.__winEvents.push({ at: Date.now(), ev: "windowRemoved", id }));
		browser.tabs.onCreated.addListener((t) => window.__winEvents.push({ at: Date.now(), ev: "tabCreated", id: t.id, windowId: t.windowId, active: t.active }));
		browser.tabs.onRemoved.addListener((id, info) => window.__winEvents.push({ at: Date.now(), ev: "tabRemoved", id, windowId: info.windowId }));
		browser.tabs.onActivated.addListener((info) => window.__tabActivations.push({ at: Date.now(), ...info }));
		const bg = await browser.runtime.getBackgroundPage();
		bg.__trace = [];
		bg.__logs = [];
		const tApi = bg.browser.tabs;
		const wApi = bg.browser.windows;
		if (!bg.__logInstalled) {
			bg.__logInstalled = true;
			for (const level of ["info", "warn", "error", "log"]) {
				const orig = bg.console[level].bind(bg.console);
				bg.console[level] = (...args) => {
					bg.__logs.push({ at: Date.now(), level, text: args.map(String).join(" ") });
					orig(...args);
				};
			}
		}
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
		// Production Firefox can either have tabs.captureTab in the background
		// (fresh document after the <all_urls> grant) or lack it (background
		// document predating the grant), in which case capture.html#token's
		// bridge performs the call. The closed leg reproduces the stale-
		// background case by shadowing the background's captureTab when it is
		// present; the bridge itself runs in its real page and uses the real
		// native tabs.captureTab.
		const before = typeof tApi.captureTab;
		if (options?.forceBridge && before === "function") {
			tApi.captureTab = undefined;
		}
		window.__bgCaptureTab = { before, after: typeof bg.browser.tabs.captureTab, forceBridge: !!options?.forceBridge };
	}, options);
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
		return { trace: bg.__trace || [], focus: window.__focus || [], activations: window.__tabActivations || [], logs: bg.__logs || [], winEvents: window.__winEvents || [] };
	});
}

/**
 * Analyze OS top-level windows (MozillaWindowClass) and foreground changes
 * logged by the Win32 watcher during [startAt,endAt]. The log is change-only
 * (every change of the visible-window set or foreground window), so the state
 * at hold start persists until the next logged change: the hold timeline is
 * [last line <= holdStartAt, ...lines in (holdStartAt, holdEndAt]].
 */
function analyzeOsVisibility(startAt, endAt, holdStartAt, holdEndAt) {
	const lines = fs.existsSync(OS_LOG) ? fs.readFileSync(OS_LOG, "utf8").split(/\r?\n/).filter(Boolean) : [];
	const parsed = [];
	for (const line of lines) {
		const tm = line.match(/^T=(\d+)\s/);
		if (!tm) continue;
		const t = Number(tm[1]);
		const fgMatch = line.match(/FG=([^|]*)\|pid=(\d+)/);
		const fg = fgMatch ? { hwnd: fgMatch[1], pid: Number(fgMatch[2]) } : null;
		const wins = line.split(" || ").slice(1).map((seg) => {
			const parts = seg.split("|");
			const hwnd = parts[0];
			const pid = Number((parts[1] ?? "").replace("pid=", ""));
			const min = /min=1/.test(parts[3] ?? "");
			const cls = parts[4] ?? "";
			const title = parts.slice(5).join("|");
			return { hwnd, pid, min, cls, title };
		});
		parsed.push({ t, fg, wins });
	}
	const uniqueFirefox = (p) => {
		const byHwnd = new Map();
		for (const w of p.wins) {
			if (w.cls === "MozillaWindowClass") byHwnd.set(w.hwnd, w);
		}
		return [...byHwnd.values()];
	};
	let baseline = null;
	for (const p of parsed) { if (p.t <= startAt) baseline = p; else break; }
	const inLeg = parsed.filter((p) => p.t > startAt && p.t <= endAt);
	const timeline = baseline ? [baseline, ...inLeg] : inLeg;
	const baselineFirefox = baseline ? uniqueFirefox(baseline) : [];
	const baselineHandles = new Set(baselineFirefox.map((w) => w.hwnd));
	const newFirefoxWindows = [];
	const ffWindowCounts = [];
	const fgSequence = [];
	let prevHandles = new Set(baselineHandles);
	let lastFg = null;
	for (const p of timeline) {
		const ff = uniqueFirefox(p);
		for (const w of ff) if (!prevHandles.has(w.hwnd)) newFirefoxWindows.push({ t: p.t, hwnd: w.hwnd, title: w.title, pid: w.pid, min: w.min });
		for (const h of prevHandles) if (!ff.some((w) => w.hwnd === h)) newFirefoxWindows.push({ t: p.t, hwnd: h, removed: true });
		prevHandles = new Set(ff.map((w) => w.hwnd));
		ffWindowCounts.push(ff.length);
		const key = p.fg ? `${p.fg.pid}:${p.fg.hwnd}` : "none";
		if (key !== lastFg) { fgSequence.push({ t: p.t, pid: p.fg?.pid ?? 0, hwnd: p.fg?.hwnd ?? "" }); lastFg = key; }
	}
	// Hold state: last logged state at/before holdStartAt, then every logged
	// change up to holdEndAt.
	let atHoldStart = null;
	for (const p of parsed) { if (p.t <= holdStartAt) atHoldStart = p; else break; }
	const holdEvents = parsed.filter((p) => p.t > holdStartAt && p.t <= holdEndAt);
	const holdTimeline = atHoldStart ? [atHoldStart, ...holdEvents] : holdEvents;
	const firefoxPid = baselineFirefox[0]?.pid ?? null;
	const holdStates = holdTimeline.map((p) => {
		const ff = uniqueFirefox(p);
		return {
			t: p.t,
			ffCount: ff.length,
			allMinimized: ff.length > 0 && ff.every((w) => w.min),
			anyNonMinimized: ff.some((w) => !w.min),
			fgPid: p.fg?.pid ?? 0,
			fgHwnd: p.fg?.hwnd ?? "",
			fgIsFirefox: firefoxPid !== null && p.fg?.pid === firefoxPid,
		};
	});
	return {
		osLinesTotal: lines.length,
		baselineFirefoxWindows: baselineFirefox.map((w) => ({ hwnd: w.hwnd, min: w.min, pid: w.pid, title: w.title })),
		baselineForeground: baseline?.fg ?? null,
		firefoxPid,
		newFirefoxWindows,
		ffWindowCounts,
		fgSequence,
		osSnapshotsInLeg: inLeg.length,
		osSnapshotsTotal: parsed.length,
		holdStateEntries: holdStates.length,
		holdStates,
		holdAllMinimized: holdStates.length > 0 && holdStates.every((s) => s.allMinimized),
		holdNonMinimizedTransitions: holdStates.filter((s) => s.anyNonMinimized).length,
		holdForegroundFirefoxSnapshots: holdStates.filter((s) => s.fgIsFirefox).length,
		holdForegroundOtherSnapshots: holdStates.filter((s) => !s.fgIsFirefox).length,
	};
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
	const forceBridge = FORCE_BRIDGE_LEGS.has(legName);
	const cards = await seedRealFF(legName, { forceBridge });
	const bgCaptureTab = await evaluate(() => window.__bgCaptureTab ?? null);
	const dashboardTabId = await evaluate(() => window.__originalTab?.id ?? null);
	const info = await evaluate(async () => {
		const w = await browser.windows.getLastFocused();
		return { windowId: w.id, state: w.state, focused: w.focused };
	});
	const eventsStart = await evaluate(() => window.__events.length);
	const legStartedAt = Date.now();
	const batchStartedAt = legStartedAt;
	const resp = await evaluate((ids) => browser.runtime.sendMessage({ type: "refresh:batch", cardIds: ids }), cards.map((c) => c.id));
	record(`${legName}: batch accepted`, resp?.accepted === true, resp);
	await waitFor(async () => { const ev = await evaluate(() => window.__events.at(-1)?.completed ?? 0); return ev >= 5; }, 300000, `${legName} 5 cards`);
	const hookResult = await hooks.mid({ dashboardTabId, firefoxPid });
	const samples = [];
	const sampleMin = async () => { const st = await evaluate(async (id) => { const w = await browser.windows.get(id); return { state: w.state, focused: w.focused }; }, info.windowId); samples.push({ at: Date.now(), ...st }); };
	await sampleMin();
	const beforeHold = await evaluate(() => ({ completed: window.__events.at(-1)?.completed ?? 0 }));
	const holdStartedAt = Date.now();
	const holdUntil = holdStartedAt + HOLD_MS;
	while (Date.now() < holdUntil) { await sampleMin(); await sleep(1000); }
	const holdEndedAt = Date.now();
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
	const legEndedAt = Date.now();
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
	const logRows = trace.logs || [];
	const tabCaptureReady = logRows.filter((l) => l.text.includes("capture-ready(tabCapture)"));
	const focusedReady = logRows.filter((l) => l.text.includes("capture-ready round="));
	const debuggerReady = logRows.filter((l) => l.text.includes("capture-ready(debugger)"));
	const tabCaptureShots = logRows.filter((l) => l.text.includes("capture-tabCapture"));
	const viaApi = tabCaptureShots.filter((l) => l.text.includes("via=api"));
	const viaBridge = tabCaptureShots.filter((l) => l.text.includes("via=bridge"));
	const captureWarns = logRows.filter((l) => l.level === "warn" && /capture|tabCapture/i.test(l.text));
	const winEventRows = trace.winEvents || [];
	const windowEvents = winEventRows.filter((e) => e.ev === "windowCreated" || e.ev === "windowRemoved");
	const foreignFocusEvents = (trace.focus || []).filter((f) => typeof f.id === "number" && f.id >= 0 && f.id !== info.windowId);
	const os = analyzeOsVisibility(legStartedAt, legEndedAt, holdStartedAt, holdEndedAt);
	const evidence = {
		leg: legName,
		bgCaptureTab,
		hookResult,
		terminal,
		hold: { holdMs: HOLD_MS, holdStartedAt, holdEndedAt, completedAtStart: beforeHold.completed, completedAtEnd: afterHold.completed, pausedSeen: afterHold.paused, failedAtEnd: afterHold.failed, terminalDuringHold: afterHold.terminal },
		landed: landed.length,
		failedCards: failedCards.map((c) => ({ id: c.id, url: c.url, thumbId: c.thumbId, stats: c.stats })),
		summary: { ...s, tabCreateRows: s.tabCreateRows.map((r) => ({ at: r.at, args: r.args, resultId: r.resultId })) },
		windowCreateRows,
		windowRemoveRows,
		logs: { captureReadyTabCapture: tabCaptureReady.length, captureReadyFocused: focusedReady.length, captureReadyDebugger: debuggerReady.length, shotsViaApi: viaApi.length, shotsViaBridge: viaBridge.length, captureWarns: captureWarns.map((l) => ({ at: l.at, text: l.text })) },
		winEvents: winEventRows,
		os,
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
	record(`${tag}: zero windows created/removed/updated by the worker`, s.windowsCreateCalls === 0 && s.windowRemoves === 0 && s.windowUpdates.length === 0 && windowEvents.length === 0, { windowsCreate: s.windowsCreateCalls, windowsRemove: s.windowRemoves, windowUpdates: s.windowUpdates, windowEvents });
	record(`${tag}: lane tab never activated by the worker (zero tab activation events)`, s.laneActiveUpdates.length === 0 && s.tabActivations.length === 0 && foreignFocusEvents.length === 0, { laneActiveUpdates: s.laneActiveUpdates, tabActivations: s.tabActivations, focusEvents: trace.focus, foreignFocusEvents });
	record(`${tag}: Firefox resolved the invisible tabCapture mechanism (no focused fallback, no debugger)`, tabCaptureReady.length >= cards.length && focusedReady.length === 0 && debuggerReady.length === 0, { captureReadyTabCapture: tabCaptureReady.length, captureReadyFocused: focusedReady.length, captureReadyDebugger: debuggerReady.length });
	record(`${tag}: all ${cards.length} captures went through tabCapture (${forceBridge ? "stale-background bridge" : "background/bridge path"})`, viaApi.length + viaBridge.length === cards.length && (!forceBridge || viaBridge.length === cards.length), { viaApi: viaApi.length, viaBridge: viaBridge.length, bgCaptureTab, captureWarns: captureWarns.map((l) => l.text) });
	const captureVisibleDuringBatch = s.captureVisibleTabRows.filter((r) => r.at >= batchStartedAt && r.at <= (terminal?.at ?? Date.now()));
	// Bulk refresh's focused fallback captures with quality 82 (see
	// captureVisible(windowId, 82)); the tab-switcher gallery preview also uses
	// captureVisibleTab on the user's active dashboard tab, with quality 42, and
	// can land inside the batch window when the dashboard re-activates mid-leg.
	// Only refresh-quality captures count as a fallback escape here.
	const refreshCaptureVisibleDuringBatch = captureVisibleDuringBatch.filter((r) => r.args?.[1]?.quality === 82);
	const previewCaptureVisibleDuringBatch = captureVisibleDuringBatch.filter((r) => r.args?.[1]?.quality !== 82);
	record(`${tag}: invisible tabCapture path only (zero refresh-quality captureVisibleTab calls during the batch)`, refreshCaptureVisibleDuringBatch.length === 0, { refreshCaptureVisibleDuringBatch, previewCaptureVisibleDuringBatch, captureVisibleTabRows: s.captureVisibleTabRows });
	record(`${tag}: ${hooks.expectedTabsCreate} background tabs per lane lifecycle`, s.tabCreatesCount === hooks.expectedTabsCreate, { tabCreates: s.tabCreatesCount, expected: hooks.expectedTabsCreate, rows: s.tabCreateRows.map((r) => r.args?.[0]) });
	record(`${tag}: user dashboard tab/window preserved and active again`, uiAfter.tabId === dashboardTabId && uiAfter.tabActive === true && uiAfter.activeTabIds.includes(dashboardTabId) && uiAfter.windowState === "normal", { dashboardTabId, uiAfter });
	record(`${tag}: no leftover lane tabs or extra windows`, s.laneTabIds.every((id) => !uiAfter.allTabIds.includes(id)) && s.anchorTabIds.every((id) => !uiAfter.allTabIds.includes(id)) && uiAfter.allWindowIds.length === 1 && (await evaluate(async () => (await browser.tabs.query({})).length)) === uiAfter.allTabIds.length, { pendingLaneTabs, tabCount: uiAfter.allTabIds.length, windowIds: uiAfter.allWindowIds });
	// OS-level evidence: no new/removed top-level Firefox window during the leg.
	record(`${tag}: OS watcher — zero new/removed Firefox top-level windows during the leg`, os.baselineFirefoxWindows.length === 1 && os.newFirefoxWindows.length === 0 && os.ffWindowCounts.every((n) => n === os.baselineFirefoxWindows.length), { baseline: os.baselineFirefoxWindows, newFirefoxWindows: os.newFirefoxWindows, ffWindowCounts: os.ffWindowCounts, osSnapshotsInLeg: os.osSnapshotsInLeg, osLinesTotal: os.osLinesTotal });
	const holdStates = os.holdStates;
	if (hooks.holdFocus === "other") {
		record(`${tag}: OS watcher — Firefox never held OS foreground during the hold`, holdStates.length > 0 && os.holdForegroundFirefoxSnapshots === 0, { holdStates, firefoxPid: os.firefoxPid, baselineForeground: os.baselineForeground });
	} else {
		record(`${tag}: OS watcher — OS foreground stayed on the same window through the hold (no steal)`, holdStates.length > 0 && holdStates.every((st) => st.fgPid === holdStates[0].fgPid && st.fgHwnd === holdStates[0].fgHwnd), { holdStates });
	}
	return evidence;
}

async function runAutoLeg() {
	// Harness setup: make sure the browser window is normal+focused before the
	// visit. The background API trace is reset afterwards, so this focus call is
	// not attributed to the auto-capture pipeline.
	await evaluate(async () => {
		const w = await browser.windows.getCurrent();
		if (w.state !== "normal" || w.focused !== true) {
			await browser.windows.update(w.id, { state: "normal", focused: true }).catch(() => undefined);
		}
		return true;
	}).catch(() => undefined);
	await sleep(800);
	const cards = await seedRealFF("auto");
	const dashboardTabId = await evaluate(() => window.__originalTab?.id ?? null);
	const info = await evaluate(async () => {
		const w = await browser.windows.getLastFocused();
		return { windowId: w.id, state: w.state, focused: w.focused };
	});
	const startedAt = Date.now();
	// The user's own visit: an active tab in the focused window. No refresh
	// batch is started; the auto-capture pipeline must pick up the saved
	// thumb-less site by itself.
	const opened = await evaluate(async (url) => {
		const t = await browser.tabs.create({ url, active: true });
		return { id: t.id, windowId: t.windowId, active: t.active };
	}, AUTO_URL);
	const landedCard = await waitFor(async () => {
		const state = await readState();
		return state.cards.find((c) => c.thumbId) ?? null;
	}, 60000, "auto-capture thumbnail").catch(() => null);
	await sleep(500);
	const endedAt = Date.now();
	const trace = await readTrace();
	const decoded = landedCard ? await decodeCards([{ id: landedCard.id, url: landedCard.url }]) : [];
	const stats = decoded[0]?.stats ?? null;
	const autoTrace = trace.trace;
	const captureCalls = autoTrace.filter((r) => r.m === "tabs.captureVisibleTab");
	const windowApiCalls = autoTrace.filter((r) => r.m.startsWith("windows."));
	const os = analyzeOsVisibility(startedAt, endedAt, startedAt, endedAt);
	// Cleanup: close the user-visit tab; the dashboard tab becomes active again.
	await evaluate(async (id) => { await browser.tabs.remove(id).catch(() => undefined); return true; }, opened?.id);
	await sleep(500);
	const uiAfter = await evaluate(async () => {
		const t = await browser.tabs.getCurrent();
		const allTabs = await browser.tabs.query({});
		return { tabId: t?.id ?? null, tabActive: t?.active ?? null, allTabIds: allTabs.map((x) => x.id), activeTabIds: allTabs.filter((x) => x.active).map((x) => x.id) };
	});
	const evidence = {
		url: AUTO_URL,
		opened,
		landedCard: landedCard ? { id: landedCard.id, url: landedCard.url, thumbId: landedCard.thumbId } : null,
		stats,
		info,
		captureVisibleTabCalls: captureCalls.map((r) => ({ at: r.at, args: r.args, err: r.err ?? null })),
		windowApiCalls,
		traceLength: autoTrace.length,
		os,
		uiAfter,
	};
	report.auto = evidence;
	writeReport();
	record("auto-capture: visited thumb-less saved site gains a real thumbnail (no manual steps)", !!landedCard && !!stats && !stats.error && stats.w >= 200 && stats.len > 1500, { landedCard: evidence.landedCard, stats });
	record("auto-capture: captured the visited active tab via captureVisibleTab in its focused window", captureCalls.length >= 1 && captureCalls.every((r) => r.args?.[0] === info.windowId && !r.err) && info.focused === true, { windowId: info.windowId, focused: info.focused, calls: evidence.captureVisibleTabCalls });
	record("auto-capture: zero window create/update/remove calls during the visit", windowApiCalls.length === 0, { windowApiCalls });
	record("auto-capture: OS watcher — zero new/removed Firefox top-level windows during the visit", os.baselineFirefoxWindows.length === 1 && os.newFirefoxWindows.length === 0 && os.ffWindowCounts.every((n) => n === os.baselineFirefoxWindows.length), { baseline: os.baselineFirefoxWindows, newFirefoxWindows: os.newFirefoxWindows, ffWindowCounts: os.ffWindowCounts });
	record("auto-capture: dashboard tab restored after closing the visit tab", uiAfter.tabId === dashboardTabId && uiAfter.tabActive === true && uiAfter.activeTabIds.includes(dashboardTabId), { dashboardTabId, uiAfter });
	return evidence;
}

const overlayHolder = {};
try {
	await waitFor(async () => { try { return !!(await command("GET", "/status")); } catch { return false; } }, 10000, "geckodriver");
	await waitFor(() => fs.existsSync(OS_LOG) && fs.readFileSync(OS_LOG, "utf8").trim().length > 0, 15000, "OS watcher first snapshot");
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
	report.browser = { browserName: started.capabilities?.browserName, browserVersion: started.capabilities?.browserVersion, driver: "geckodriver", binary: process.env.FIREFOX_EXECUTABLE || "C:/Program Files/Mozilla Firefox/firefox.exe" };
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
	// Real optional host-permission grant through Firefox's own prompt (same
	// flow as the product's Refresh click -> permissions.request).
	if (process.env.FF_PREGRANTED !== "1") {
		await evaluate(() => {
			const b = document.createElement("button");
			b.id = "grant-btn";
			b.textContent = "grant";
			b.style.cssText = "position:fixed;left:10px;top:10px;z-index:2147483647;width:120px;height:40px;font-size:16px";
			b.onclick = () => {
				window.__grantResult = "pending";
				browser.permissions
					.request({ origins: ["<all_urls>"] })
					.then((v) => { window.__grantResult = v; }, (e) => { window.__grantResult = "err:" + e; });
			};
			document.body.appendChild(b);
			return true;
		});
		const grantEl = (await cmd("POST", "/element", { using: "css selector", value: "#grant-btn" }))["element-6066-11e4-a52e-4f735466cecf"];
		await cmd("POST", `/element/${grantEl}/click`, {});
		await sleep(1300);
		await cmd("POST", "/moz/context", { context: "chrome" });
		const allowClick = await cmd("POST", "/execute/async", {
			script: `const done = arguments[arguments.length-1];
(async () => {
  const out = { clicked: false, label: null, err: null };
  try {
    const win = Services.wm.getMostRecentWindow("navigator:browser");
    const n = win.document.getElementById("addon-webext-permissions-notification");
    const btn = n && (n.button || n.querySelector(".popup-notification-primary-button"));
    out.label = btn ? btn.getAttribute("label") : null;
    if (btn) { btn.click(); out.clicked = true; }
  } catch (e) { out.err = String(e); }
  done(out);
})().catch((e) => done({ fatal: String(e) }));`,
			args: [],
		});
		await sleep(1500);
		await cmd("POST", "/moz/context", { context: "content" });
		const grantState = await evaluate(async () => {
			const bg = await browser.runtime.getBackgroundPage();
			return {
				result: window.__grantResult,
				contains: await browser.permissions.contains({ origins: ["<all_urls>"] }),
				// Before the grant both pre-grant documents lack captureTab; a
				// module-load capture (the old bug) stayed undefined. The live
				// values here show what Firefox exposes once consent lands.
				pageCaptureTab: typeof browser.tabs.captureTab,
				bgCaptureTab: typeof bg.browser.tabs.captureTab,
			};
		});
		await evaluate(() => { document.getElementById("grant-btn")?.remove(); return true; }).catch(() => undefined);
		report.grant = { allowClick, grantState };
		record("setup: optional <all_urls> granted through real Firefox prompt", allowClick.clicked === true && grantState.result === true && grantState.contains === true, report.grant);
	}

	if (LEGS.has("normal")) {
		await runLeg("normal", { expectedTabsCreate: 2, holdFocus: "stable", mid: async () => ({ note: "uninterrupted; no harness action" }) });
	}
	if (LEGS.has("overlay")) {
		await runLeg("overlay", {
			expectedTabsCreate: 2,
			holdFocus: "other",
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
			holdFocus: "other",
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
		record("minimized: OS watcher — Firefox window stayed minimized through the whole hold (zero un-minimize transitions)", ev.os.holdStateEntries > 0 && ev.os.holdAllMinimized === true && ev.os.holdNonMinimizedTransitions === 0, { holdStateEntries: ev.os.holdStateEntries, holdAllMinimized: ev.os.holdAllMinimized, holdNonMinimizedTransitions: ev.os.holdNonMinimizedTransitions, holdStates: ev.os.holdStates });
	}
	if (LEGS.has("closed")) {
		await runLeg("closed", {
			expectedTabsCreate: 3,
			holdFocus: "stable",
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
	if (LEGS.size > 0) {
		await runAutoLeg();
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
	await stopWatcher();
}
