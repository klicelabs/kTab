// Separate process so native-API shims and module caches cannot leak, like
// refresh-stale-owner.ts. Drives a real batch through the background worker
// against a fake tabs/windows surface and asserts per-item recovery:
//   flaky-capture: first captureVisibleTab throws -> retry must still land
//                  every card (no silent mass failure after item 1).
//   window-fail:   first windows.create throws -> the batch must recreate
//                  the surface and finish, not fail every remaining card.
//   lane-reuse:    20 cards; captureVisibleTab refuses unfocused/no-active
//                  windows (real-Chrome semantics), so only a lane that
//                  focuses+activates before every capture can land all 20
//                  while creating exactly 1 window and 1 lane tab.
//   focus-pause:   browser focus is blocked (overlay app) for the first
//                  seconds -> the batch must PAUSE (paused progress event,
//                  no per-item errors) and resume to completion on refocus.
//   window-closed: capture window is removed mid-batch -> the lane is
//                  recreated exactly once and the batch completes.
//   tabcapture-bridge: Firefox runtime whose background namespace predates
//                  the <all_urls> grant (no tabs.captureTab on the background
//                  object). The anchor capture.html bridge performs the real
//                  capture through runtime.sendMessage; zero windows, zero
//                  focus/activation updates, zero captureVisibleTab calls.
import { mock } from "bun:test";
import { strict as assert } from "node:assert";
import * as realIdb from "../../src/lib/idb";

const mode = process.argv[2] ?? "flaky-capture";
assert(
	mode === "flaky-capture" ||
		mode === "window-fail" ||
		mode === "lane-reuse" ||
		mode === "focus-pause" ||
		mode === "window-closed" ||
		mode === "debugger-lane" ||
		mode === "tabcapture-bridge",
	`unknown mode ${mode}`,
);
const CARD_COUNT = mode === "lane-reuse" ? 20 : 3;

mock.module("../../src/lib/idb", () => ({
	...realIdb,
	STORE_BG: "backgrounds",
	STORE_THUMBS: "thumbnails",
	idbDelete: async () => undefined,
	saveThumbnail: async () => "thumb-captured",
}));

const event = () => {
	const listeners: Array<(...args: unknown[]) => unknown> = [];
	return {
		addListener(fn: (...args: unknown[]) => unknown) {
			listeners.push(fn);
		},
		removeListener(fn: (...args: unknown[]) => unknown) {
			const at = listeners.indexOf(fn);
			if (at >= 0) listeners.splice(at, 1);
		},
		emit(...args: unknown[]) {
			return listeners.map((fn) => fn(...args));
		},
	};
};

type FakeTab = {
	id: number;
	windowId: number;
	active: boolean;
	status: string;
	url: string;
	openerTabId?: number;
	discarded?: boolean;
};
type FakeWindow = { id: number; focused: boolean };

const tabs = new Map<number, FakeTab>();
const wins = new Map<number, FakeWindow>();
let nextTabId = 100;
let nextWindowId = 50;
let captureCalls = 0;
let windowCreateCalls = 0;
let tabCreateCalls = 0;
let focusBlocked = false;
let sessionCleared = false;
let windowUpdateCalls = 0;
let debuggerAttachCalls = 0;
let screenshotCalls = 0;
let screencastCalls = 0;
let bridgeCaptureCalls = 0;
const bridgeErrors: string[] = [];
const activeUpdateTargets: number[] = [];
let setup: {
	cards: Array<{ id: string; url: string; thumbId: string | null }>;
} | null = null;
const progress: Array<Record<string, unknown>> = [];
const sessionStore = new Map<string, unknown>();

function addWindow(focused: boolean): FakeWindow {
	const w = { id: nextWindowId++, focused };
	wins.set(w.id, w);
	return w;
}
function addTab(init: Partial<FakeTab> & { windowId: number }): FakeTab {
	const tab: FakeTab = {
		id: nextTabId++,
		active: false,
		status: "complete",
		url: "",
		...init,
	};
	tabs.set(tab.id, tab);
	if (tab.active) {
		for (const other of tabs.values()) {
			if (other.windowId === tab.windowId && other.id !== tab.id)
				other.active = false;
		}
	}
	return tab;
}

const userWindow = addWindow(true);
addTab({
	windowId: userWindow.id,
	active: true,
	url: "extension://id/newtab.html",
});

const onUpdated = event();
const onActivated = event();
const onRemovedTabs = event();
const onFocusChanged = event();

const api = {
	permissions: {
		contains: async () => true,
		request: async () => true,
		onAdded: event(),
		onRemoved: event(),
	},
	storage: {
		local: {
			get: async (key: string | string[]) => {
				const keys = Array.isArray(key) ? key : [key];
				const out: Record<string, unknown> = {};
				for (const k of keys) {
					if (k === "perch-setup")
						out[k] = setup
							? JSON.stringify({ state: setup, version: 0 })
							: undefined;
					if (k === "perch-reset-generation") out[k] = 0;
				}
				return out;
			},
			set: async (value: Record<string, unknown>) => {
				const raw = value["perch-setup"];
				if (typeof raw === "string")
					setup = JSON.parse(raw).state as typeof setup;
			},
			remove: async () => undefined,
		},
		session: {
			get: async (key: string) =>
				sessionStore.has(key) ? { [key]: sessionStore.get(key) } : {},
			set: async (value: Record<string, unknown>) => {
				for (const [k, v] of Object.entries(value)) sessionStore.set(k, v);
			},
			remove: async (key: string) => {
				sessionStore.delete(key);
				if (key === "ktab-refresh-batch") sessionCleared = true;
			},
		},
		onChanged: event(),
	},
	runtime: {
		...(mode === "tabcapture-bridge"
			? {
					getBrowserInfo: async () => ({
						name: "Firefox",
						version: "162.0",
						vendor: "Mozilla",
					}),
				}
			: {}),
		getURL: (part: string) => `extension://id/${part.replace(/^\//, "")}`,
		onInstalled: event(),
		onStartup: event(),
		onMessage: event(),
		lastError: undefined,
		sendMessage: async (message: Record<string, unknown>) => {
			if (
				mode === "tabcapture-bridge" &&
				message?.type === "ktab:capture-tab"
			) {
				bridgeCaptureCalls += 1;
				// Emulate capture.html#<token>: only the current anchor's
				// token may answer, and only for the loaded lane tab.
				const anchorToken =
					[...tabs.values()]
						.map((t) => t.url.split("#")[1] ?? "")
						.find(Boolean) ?? "";
				const lane = tabs.get(Number(message.tabId));
				if (!anchorToken || message.token !== anchorToken) {
					bridgeErrors.push("token mismatch");
					return { ok: false, error: "token mismatch" };
				}
				if (!lane || !lane.url.startsWith("https://example")) {
					bridgeErrors.push("lane not loaded");
					return { ok: false, error: "lane not loaded" };
				}
				return {
					ok: true,
					dataUrl: `data:image/jpeg;base64,${"A".repeat(12_000)}`,
				};
			}
			progress.push(message);
			return undefined;
		},
	},
	windows: {
		onRemoved: event(),
		onFocusChanged,
		onCreated: event(),
		create: async (opts: { url?: string; focused?: boolean }) => {
			windowCreateCalls += 1;
			if (mode === "window-fail" && windowCreateCalls === 1)
				throw new Error("window create denied once");
			const w = addWindow(opts.focused === true);
			const anchor = addTab({
				windowId: w.id,
				active: true,
				url: opts.url ?? "",
			});
			return { id: w.id, tabs: [{ ...anchor }] };
		},
		get: async (id: number, opts?: { populate?: boolean }) => {
			const w = wins.get(id);
			if (!w) throw new Error("No window with id");
			return {
				id: w.id,
				focused: w.focused,
				state: "normal",
				type: "normal",
				tabs: opts?.populate
					? [...tabs.values()]
							.filter((t) => t.windowId === id)
							.map((t) => ({ ...t }))
					: undefined,
			};
		},
		getAll: async () =>
			[...wins.values()].map((w) => ({
				id: w.id,
				focused: w.focused,
				type: "normal",
				state: "normal",
			})),
		getLastFocused: async () => {
			const w = [...wins.values()].find((win) => win.focused) ?? userWindow;
			return { id: w.id };
		},
		update: async (
			id: number,
			opts: { focused?: boolean; state?: string },
		) => {
			windowUpdateCalls += 1;
			const w = wins.get(id);
			if (!w) throw new Error("No window with id");
			// Overlay-app simulation: while focus is blocked, an extension
			// focus request simply does not take (OS foreground lock).
			if (focusBlocked && opts.focused === true) return { ...w };
			if (opts.focused !== undefined) {
				for (const other of wins.values()) other.focused = false;
				w.focused = opts.focused;
			}
			return { id: w.id, focused: w.focused };
		},
		remove: async (id: number) => {
			wins.delete(id);
			for (const tab of [...tabs.values()])
				if (tab.windowId === id) tabs.delete(tab.id);
		},
	},
	tabs: {
		onUpdated,
		onActivated,
		onRemoved: onRemovedTabs,
		create: async (opts: {
			windowId?: number;
			url?: string;
			active?: boolean;
			openerTabId?: number;
		}) => {
			tabCreateCalls += 1;
			const tab = addTab({
				windowId: opts.windowId ?? userWindow.id,
				url: opts.url ?? "",
				active: opts.active === true,
				openerTabId: opts.openerTabId,
			});
			return { ...tab };
		},
		get: async (id: number) => {
			const tab = tabs.get(id);
			if (!tab) throw new Error("No tab with id");
			return { ...tab };
		},
		query: async (query: {
			windowId?: number;
			active?: boolean;
			currentWindow?: boolean;
		}) => {
			let out = [...tabs.values()];
			if (query.windowId !== undefined)
				out = out.filter((t) => t.windowId === query.windowId);
			if (query.active !== undefined)
				out = out.filter((t) => t.active === query.active);
			if (query.currentWindow) out = out.filter((t) => t.active);
			return out.map((t) => ({ ...t }));
		},
		update: async (id: number, opts: { active?: boolean; url?: string }) => {
			const tab = tabs.get(id);
			if (!tab) throw new Error("No tab with id");
			if (opts.url !== undefined) {
				tab.url = opts.url;
				tab.status = "complete";
				tab.discarded = false;
				onUpdated.emit(
					tab.id,
					{ status: "complete", url: tab.url },
					{ ...tab },
				);
			}
			if (opts.active === true) {
				activeUpdateTargets.push(id);
				for (const other of tabs.values())
					if (other.windowId === tab.windowId) other.active = false;
				tab.active = true;
				onActivated.emit({ tabId: tab.id, windowId: tab.windowId });
			}
			return { ...tab };
		},
		remove: async (id: number) => {
			tabs.delete(id);
		},
		captureVisibleTab: async (windowId?: number) => {
			captureCalls += 1;
			// Real-Chrome semantics the round-1 code violated: a capture
			// against an unfocused window (or with no active tab in it) has
			// no rendered frame and fails. The lane must focus+activate
			// before every capture — a stub that always succeeds hides the
			// exact defect Joao hit manually.
			const win = typeof windowId === "number" ? wins.get(windowId) : undefined;
			const hasActiveTab = [...tabs.values()].some(
				(t) => (windowId === undefined || t.windowId === windowId) && t.active,
			);
			if (!win?.focused || !hasActiveTab)
				throw new Error(
					"captureVisibleTab: window not focused or no active tab",
				);
			if (mode === "flaky-capture" && captureCalls === 1)
				throw new Error("capture denied once");
			return "data:image/jpeg;base64,x";
		},
	},
	// Chromium-only debugger surface. Present only in debugger-lane mode so the
	// other fixtures keep exercising the focusedTab fallback path.
	...(mode === "debugger-lane"
		? {
				debugger: {
					onEvent: event(),
					onDetach: event(),
					attach: async () => {
						debuggerAttachCalls += 1;
					},
					detach: async () => undefined,
					sendCommand: async (
						_target: { tabId: number },
						method: string,
					) => {
						if (method === "Page.startScreencast") screencastCalls += 1;
						if (method === "Page.screencastFrameAck") return {};
						if (method === "Page.captureScreenshot") {
							screenshotCalls += 1;
							// Above REFRESH_MIN_CAPTURE_CHARS so no blank-frame retry.
							return { data: "A".repeat(12_000) };
						}
						return {};
					},
				},
			}
		: {}),
	contextMenus: {
		onClicked: event(),
		removeAll: async () => undefined,
		create: () => undefined,
	},
	commands: { onCommand: event() },
	webNavigation: { onCompleted: event() },
	action: {
		setBadgeBackgroundColor: async () => undefined,
		setBadgeText: async () => undefined,
	},
};
Object.assign(globalThis, {
	browser: api,
	chrome: api,
	defineBackground: (fn: () => void) => fn(),
});

const { normalizeState } = await import("../../src/lib/storage");
const initial = normalizeState(null);
const cardIds = Array.from({ length: CARD_COUNT }, (_, i) => `c${i + 1}`);
initial.cards = cardIds.map((id, i) => ({
	id,
	folderId: initial.activeFolderId,
	title: `Card ${id}`,
	url: `https://example${i}.com/page`,
	order: i,
	thumbId: null,
	favicon: null,
}));
setup = initial as unknown as typeof setup;

await import("../../entrypoints/background");

if (mode === "focus-pause") {
	// Overlay app over the browser: no browser window focused, and
	// extension focus requests do not take until the overlay closes.
	for (const w of wins.values()) w.focused = false;
	focusBlocked = true;
	setTimeout(() => {
		focusBlocked = false;
		userWindow.focused = true;
	}, 6_000);
}

const responses: unknown[] = [];
api.runtime.onMessage.emit(
	{ type: "refresh:batch", cardIds },
	{},
	(result: unknown) => responses.push(result),
);

if (mode === "window-closed") {
	// Close the capture window right after the first card lands.
	const poll = setInterval(async () => {
		if (!progress.some((e) => e.status === "card-done")) return;
		clearInterval(poll);
		const captureWin = [...wins.values()].find(
			(w) => w.id !== userWindow.id,
		);
		if (captureWin) await api.windows.remove(captureWin.id);
	}, 50);
}

const deadline = Date.now() + (mode === "lane-reuse" ? 180_000 : 45_000);
let terminal: Record<string, unknown> | undefined;
while (Date.now() < deadline) {
	terminal = [...progress]
		.reverse()
		.find((e) => e.status === "done" || e.status === "cancelled");
	if (terminal) break;
	await new Promise((resolve) => setTimeout(resolve, 200));
}

try {
	assert(terminal, "batch never reached a terminal progress event");
	assert.equal(terminal?.status, "done", JSON.stringify(terminal));
	assert.equal(terminal?.failed, 0, JSON.stringify(terminal));
	assert.equal(terminal?.updated, CARD_COUNT, JSON.stringify(terminal));
	assert(setup, "setup missing after batch");
	for (const card of setup?.cards ?? [])
		assert.equal(card.thumbId, "thumb-captured", `${card.id} thumb not set`);
	// One lane for the whole batch: 1 window (its anchor tab comes from
	// windows.create) + exactly 1 lane tab via tabs.create, however many
	// cards (retries included) — never a tab per item. window-closed
	// recreates the lane exactly once after the forced close.
	assert.equal(
		tabCreateCalls,
		mode === "window-closed" ||
			mode === "debugger-lane" ||
			mode === "tabcapture-bridge"
			? 2
			: 1,
		`tab creates=${tabCreateCalls}`,
	);
	assert.equal(tabs.size, 1, `tabs leaked: ${[...tabs.keys()].join(",")}`);
	if (mode === "debugger-lane") {
		// Invisible Chrome lane: background tabs in the user's own window, zero
		// windows created/focused/updated, zero lane activations, one debugger
		// attach and one screenshot per card.
		assert.equal(windowCreateCalls, 0, `window creates=${windowCreateCalls}`);
		assert.equal(tabCreateCalls, 2, `tab creates=${tabCreateCalls}`);
		assert.equal(windowUpdateCalls, 0, `window updates=${windowUpdateCalls}`);
		assert.equal(debuggerAttachCalls, 1, `attaches=${debuggerAttachCalls}`);
		assert.equal(screencastCalls, 1, `screencast starts=${screencastCalls}`);
		assert.equal(screenshotCalls, CARD_COUNT, `screenshots=${screenshotCalls}`);
		assert.equal(captureCalls, 0, `captureVisibleTab calls=${captureCalls}`);
		// Only the release restores the user's original active tab.
		assert.deepEqual(
			activeUpdateTargets,
			[100],
			`active tab updates=${activeUpdateTargets.join(",")}`,
		);
	}
	if (mode === "tabcapture-bridge") {
		// Firefox stale-background lane: the background lacks tabs.captureTab,
		// the anchor-page bridge performs every capture. Zero windows, zero
		// window updates, zero captureVisibleTab calls, zero lane activations;
		// only release restores the user's original active tab.
		assert.equal(windowCreateCalls, 0, `window creates=${windowCreateCalls}`);
		assert.equal(windowUpdateCalls, 0, `window updates=${windowUpdateCalls}`);
		assert.equal(captureCalls, 0, `captureVisibleTab calls=${captureCalls}`);
		assert.equal(
			bridgeCaptureCalls,
			CARD_COUNT,
			`bridge captures=${bridgeCaptureCalls}`,
		);
		assert.deepEqual(bridgeErrors, [], `bridge errors=${bridgeErrors.join("; ")}`);
		assert.deepEqual(
			activeUpdateTargets,
			[100],
			`active tab updates=${activeUpdateTargets.join(",")}`,
		);
		assert.equal(tabCreateCalls, 2, `tab creates=${tabCreateCalls}`);
	}
	if (mode === "flaky-capture") {
		assert.equal(captureCalls, 4, `capture calls=${captureCalls}`);
		assert.equal(windowCreateCalls, 1, `create calls=${windowCreateCalls}`);
	}
	if (mode === "window-fail") {
		assert.equal(windowCreateCalls, 2, `create calls=${windowCreateCalls}`);
		assert.equal(captureCalls, 3, `capture calls=${captureCalls}`);
	}
	if (mode === "lane-reuse") {
		assert.equal(windowCreateCalls, 1, `create calls=${windowCreateCalls}`);
		assert.equal(captureCalls, CARD_COUNT, `capture calls=${captureCalls}`);
	}
	if (mode === "focus-pause") {
		assert(
			progress.some((e) => e.status === "paused"),
			"paused progress event never emitted during focus loss",
		);
		assert.equal(windowCreateCalls, 1, `create calls=${windowCreateCalls}`);
		assert.equal(captureCalls, CARD_COUNT, `capture calls=${captureCalls}`);
	}
	if (mode === "window-closed") {
		assert.equal(windowCreateCalls, 2, `create calls=${windowCreateCalls}`);
		assert.equal(captureCalls, CARD_COUNT, `capture calls=${captureCalls}`);
	}
	assert(sessionCleared, "refresh session state not cleared");
	assert.equal(
		wins.size,
		1,
		`capture window leaked: ${[...wins.keys()].join(",")}`,
	);
} catch (error) {
	console.error(error);
	process.exit(1);
}
process.exit(0);
