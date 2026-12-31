import {
	findBookmarkInFolder,
	findBookmarksByDomain,
	isThumbnailCaptureUrl,
} from "../src/lib/bookmark-match";
import { createCaptureScheduler } from "../src/lib/capture-scheduler";
import { ext } from "../src/lib/extension-api";
import { getChildren } from "../src/lib/folder-tree";
import { idbDelete, STORE_THUMBS, saveThumbnail } from "../src/lib/idb";
import {
	PENDING_SAVE_KEY,
	PENDING_SAVE_QUERY_PARAM,
	PENDING_SAVE_TTL_MS,
	parsePendingSave,
	pendingSaveId,
	pendingSaveThumbId,
} from "../src/lib/pending-save";
import {
	getResetGeneration,
	normalizeState,
	readSetupEnvelope,
	writeSetupEnvelope,
} from "../src/lib/storage";
import {
	applyCachedTabPreviews,
	cacheTabPreview,
	orderTabsByRecency,
	registerTabSwitcherSession,
	removeTabSwitcherSession,
	type SwitcherAppearance,
	type SwitcherPayload,
	type SwitcherTab,
	TAB_PREVIEW_MAX_CHARS,
	type TabSwitcherSession,
} from "../src/lib/tab-switcher";
import { hasThumbnailCapturePermission } from "../src/lib/thumbnail-permission";
import {
	emptyRefreshState,
	isRefreshMessage,
	isRefreshTargetUnchanged,
	isResumableRefreshState,
	REFRESH_CAPTURE_FRAME_SETTLE_MS,
	REFRESH_CAPTURE_QUALITY,
	REFRESH_DEBUGGER_PROTOCOL_VERSION,
	REFRESH_FOCUS_PAUSE_TIMEOUT_MS,
	REFRESH_FOCUS_POLL_MS,
	REFRESH_LANE_ARM_MS,
	REFRESH_MAX_ATTEMPTS,
	REFRESH_MIN_CAPTURE_CHARS,
	REFRESH_NAVIGATION_TIMEOUT_MS,
	REFRESH_PAGE_SETTLE_MS,
	REFRESH_SESSION_KEY,
	REFRESH_WINDOW_GEOMETRY,
	type RefreshBatchState,
	type RefreshCaptureMechanism,
	type RefreshMessage,
	type RefreshProgressEvent,
	refreshRetryBackoffMs,
} from "../src/lib/thumbnail-refresh";
import {
	autoCaptureHostKey,
	canonicalizeForAutoCapture,
	isAbsoluteHttpUrl,
} from "../src/lib/url";
import { uid } from "../src/lib/utils";
import type { Folder, Setup } from "../src/types";

// Persistent identifiers from the Perch era — kept verbatim so existing
// installs keep their data and context-menu registration after the rename.
const STORAGE_KEY = "perch-setup";
const MENU_ID = "add-to-perch";
const NEW_FOLDER_SEPARATOR_ID = "ktab-new-folder-separator";
const NEW_FOLDER_MENU_ID = "ktab-new-folder";
const TAB_RECENCY_KEY = "ktab-tab-switcher-recency";
const TAB_SWITCHER_SESSIONS_KEY = "ktab-tab-switcher-sessions";
const TAB_PREVIEW_CACHE_KEY = "ktab-tab-switcher-previews";
const tabRecency = new Map<number, number[]>();
const tabSwitcherSessions = new Map<number, TabSwitcherSession>();
const tabPreviewCache = new Map<number, string>();
let tabRecencyHydration: Promise<void> | undefined;
let tabRecencyWrite = Promise.resolve();
let tabSwitcherWrite = Promise.resolve();
let tabPreviewWrite = Promise.resolve();
const visiblePreviewTimers = new Map<number, ReturnType<typeof setTimeout>>();
const visiblePreviewCaptures = new Map<number, Promise<void>>();

async function hydrateTabRecency(): Promise<void> {
	if (!tabRecencyHydration) {
		tabRecencyHydration = (async () => {
			try {
				const stored = await ext.storage.session.get([
					TAB_RECENCY_KEY,
					TAB_SWITCHER_SESSIONS_KEY,
					TAB_PREVIEW_CACHE_KEY,
				]);
				const record = stored[TAB_RECENCY_KEY] as
					| Record<string, number[]>
					| undefined;
				for (const [windowId, ids] of Object.entries(record ?? {})) {
					if (Array.isArray(ids)) tabRecency.set(Number(windowId), ids);
				}
				const sessions = stored[TAB_SWITCHER_SESSIONS_KEY] as
					| Record<
							string,
							{
								windowId: number;
								activeTabId: number;
								excludeClientTabId?: boolean;
							}
					  >
					| undefined;
				for (const [clientTabId, session] of Object.entries(sessions ?? {})) {
					registerTabSwitcherSession(
						tabSwitcherSessions,
						Number(clientTabId),
						session.windowId,
						session.activeTabId,
						session.excludeClientTabId === true,
					);
				}
				const previews = stored[TAB_PREVIEW_CACHE_KEY] as
					| Record<string, string>
					| undefined;
				for (const [tabId, preview] of Object.entries(previews ?? {})) {
					cacheTabPreview(tabPreviewCache, Number(tabId), preview);
				}
			} catch {
				/* A cold or restricted storage session simply starts with the active tab. */
			}
		})();
	}
	await tabRecencyHydration;
}

function rememberTab(windowId: number, tabId: number): void {
	const ids = tabRecency.get(windowId) ?? [];
	tabRecency.set(
		windowId,
		[tabId, ...ids.filter((id) => id !== tabId)].slice(0, 100),
	);
	persistTabRecency();
}

function persistTabRecency(): void {
	tabRecencyWrite = tabRecencyWrite
		.then(() =>
			ext.storage.session.set({
				[TAB_RECENCY_KEY]: Object.fromEntries(tabRecency),
			}),
		)
		.catch(() => undefined);
}

function persistTabSwitcherSessions(): void {
	tabSwitcherWrite = tabSwitcherWrite
		.then(() =>
			ext.storage.session.set({
				[TAB_SWITCHER_SESSIONS_KEY]: Object.fromEntries(tabSwitcherSessions),
			}),
		)
		.catch(() => undefined);
}

function persistTabPreviewCache(): void {
	tabPreviewWrite = tabPreviewWrite
		.then(() =>
			ext.storage.session.set({
				[TAB_PREVIEW_CACHE_KEY]: Object.fromEntries(tabPreviewCache),
			}),
		)
		.catch(() => undefined);
}

function clearTabPreview(tabId: number): void {
	if (tabPreviewCache.delete(tabId)) persistTabPreviewCache();
}

const VISIBLE_PREVIEW_SETTLE_MS = 650;

// The switcher also previews the product's own newtab (a chrome-extension URL,
// which the bookmark pipeline's http(s)-only rule deliberately excludes).
const NEWTAB_PREVIEW_URL = ext.runtime.getURL("newtab.html");
function isSwitcherPreviewUrl(rawUrl: string): boolean {
	return isThumbnailCaptureUrl(rawUrl) || rawUrl === NEWTAB_PREVIEW_URL;
}

function scheduleVisiblePreviewCapture(
	tabId: number,
	windowId: number,
	expectedUrl?: string,
): void {
	const pending = visiblePreviewTimers.get(tabId);
	if (pending) clearTimeout(pending);
	const timer = setTimeout(() => {
		visiblePreviewTimers.delete(tabId);
		const capture = captureVisibleTabPreview(tabId, windowId, expectedUrl);
		visiblePreviewCaptures.set(tabId, capture);
		void capture.finally(() => {
			if (visiblePreviewCaptures.get(tabId) === capture)
				visiblePreviewCaptures.delete(tabId);
		});
	}, VISIBLE_PREVIEW_SETTLE_MS);
	visiblePreviewTimers.set(tabId, timer);
}

async function captureVisibleTabPreview(
	tabId: number,
	windowId: number,
	expectedUrl?: string,
): Promise<void> {
	await hydrateTabRecency();
	// Background tab changes have no activeTab gesture for their destination.
	// Passive gallery capture is therefore limited to the product's existing,
	// explicitly consented <all_urls> grant; the shortcut path captures only
	// its current tab below.
	if (!(await hasThumbnailCapturePermission())) return;
	const getEligibleTab = async () => {
		if (
			tabSwitcherSessions.has(tabId) ||
			refreshHiddenTabIds.has(tabId) ||
			refreshCaptureWindowIds.has(windowId)
		)
			return null;
		try {
			const [tab, window] = await Promise.all([
				ext.tabs.get(tabId),
				ext.windows.get(windowId),
			]);
			if (
				window.focused !== true ||
				tab.windowId !== windowId ||
				tab.active !== true ||
				tab.status !== "complete" ||
				!isSwitcherPreviewUrl(tab.url ?? "") ||
				(expectedUrl !== undefined && tab.url !== expectedUrl)
			)
				return null;
			return tab.url;
		} catch {
			return null;
		}
	};

	const initialUrl = await getEligibleTab();
	if (!initialUrl) return;
	let capturedUrl: string | null = null;
	const preview = await scheduleCapture(async () => {
		capturedUrl = (await getEligibleTab()) ?? null;
		if (!capturedUrl) return null;
		try {
			return await ext.tabs.captureVisibleTab(windowId, {
				format: "jpeg",
				quality: 42,
			});
		} catch {
			return null;
		}
	});
	if (
		!preview ||
		preview.length > TAB_PREVIEW_MAX_CHARS ||
		capturedUrl !== (await getEligibleTab())
	)
		return;
	if (cacheTabPreview(tabPreviewCache, tabId, preview))
		persistTabPreviewCache();
}

async function cancelOrWaitForVisiblePreview(tabId: number): Promise<void> {
	const pending = visiblePreviewTimers.get(tabId);
	if (pending) {
		clearTimeout(pending);
		visiblePreviewTimers.delete(tabId);
	}
	await visiblePreviewCaptures.get(tabId)?.catch(() => undefined);
}

/**
 * Resolve the overlay's Liquid Glass inputs from the persisted setup so the
 * switcher renders the same material family as the newtab toolbar. The `auto`
 * color scheme is resolved client-side against the live system preference.
 */
async function readSwitcherAppearance(): Promise<SwitcherAppearance> {
	const setup = (await readSetup()) ?? normalizeState(null);
	const { colorScheme, appearanceMode, accentColor } = setup.settings;
	return {
		colorScheme,
		liquid: appearanceMode === "liquid",
		// The Glass intensity setting was removed with the lib migration; the
		// overlay band keeps its calibrated mid value (60) as a constant.
		intensity: 60,
		accent: accentColor,
	};
}

/**
 * Build the switcher payload for the requesting tab: capture the active
 * preview if missing, order every window's tabs by recency, and attach the
 * shared appearance. The content script / newtab renders this in-page — there
 * is no synthetic popup window anymore.
 */
async function buildSwitcherPayload(
	activeTabId: number,
	activeWindowId: number,
	activeUrl: string,
): Promise<SwitcherPayload> {
	await hydrateTabRecency();
	await cancelOrWaitForVisiblePreview(activeTabId);
	if (!tabPreviewCache.has(activeTabId) && isSwitcherPreviewUrl(activeUrl)) {
		const preview = await scheduleCapture(async () => {
			try {
				const [current, window] = await Promise.all([
					ext.tabs.get(activeTabId),
					ext.windows.get(activeWindowId),
				]);
				if (
					window.focused !== true ||
					current.active !== true ||
					current.windowId !== activeWindowId ||
					current.url !== activeUrl
				)
					return null;
				return await ext.tabs.captureVisibleTab(activeWindowId, {
					format: "jpeg",
					quality: 42,
				});
			} catch {
				return null;
			}
		});
		if (preview && cacheTabPreview(tabPreviewCache, activeTabId, preview))
			persistTabPreviewCache();
	}
	rememberTab(activeWindowId, activeTabId);
	const allTabs = await ext.tabs.query({});
	const windows = await ext.windows.getAll({ populate: false });
	const windowOrder = [
		activeWindowId,
		...windows
			.map((window) => window.id)
			.filter((id): id is number => id !== undefined && id !== activeWindowId),
	];
	const tabs: SwitcherTab[] = [];
	for (const windowId of windowOrder) {
		const group = allTabs.flatMap((tab) => {
			if (tab.windowId !== windowId || tab.id === undefined) return [];
			return [
				{
					id: tab.id,
					windowId,
					title: tab.title ?? "",
					url: tab.url ?? "",
					favIconUrl: tab.favIconUrl,
					active: tab.id === activeTabId,
				},
			];
		});
		tabs.push(...orderTabsByRecency(group, tabRecency.get(windowId) ?? []));
	}
	return {
		tabs: applyCachedTabPreviews(tabs, tabPreviewCache),
		activeTabId,
		windowId: activeWindowId,
		appearance: await readSwitcherAppearance(),
	};
}

async function getSwitcherTabsForClient(
	requestedWindowId: number,
	requestedActiveTabId: number,
	excludeClientTabId?: number,
) {
	await hydrateTabRecency();
	const allTabs = (await ext.tabs.query({})).filter(
		(tab) => tab.id !== excludeClientTabId,
	);
	const windows = await ext.windows.getAll({ populate: false });
	const requestedWindowTabs = allTabs.filter(
		(tab) => tab.windowId === requestedWindowId && tab.id !== undefined,
	);
	const effectiveWindowId = requestedWindowTabs.length
		? requestedWindowId
		: (allTabs.find((tab) => tab.active)?.windowId ?? requestedWindowId);
	const effectiveWindowTabs = allTabs.filter(
		(tab) => tab.windowId === effectiveWindowId && tab.id !== undefined,
	);
	const effectiveActiveTabId = effectiveWindowTabs.some(
		(tab) => tab.id === requestedActiveTabId,
	)
		? requestedActiveTabId
		: (effectiveWindowTabs.find((tab) => tab.active)?.id ??
			effectiveWindowTabs[0]?.id ??
			requestedActiveTabId);
	const windowOrder = [
		effectiveWindowId,
		...windows
			.map((window) => window.id)
			.filter(
				(id): id is number => id !== undefined && id !== effectiveWindowId,
			),
	];
	const tabs: SwitcherTab[] = [];
	for (const windowId of windowOrder) {
		const group = allTabs.flatMap((tab) => {
			if (tab.windowId !== windowId || tab.id === undefined) return [];
			return [
				{
					id: tab.id,
					windowId,
					title: tab.title ?? "",
					url: tab.url ?? "",
					favIconUrl: tab.favIconUrl,
					active: tab.id === effectiveActiveTabId,
				},
			];
		});
		tabs.push(...orderTabsByRecency(group, tabRecency.get(windowId) ?? []));
	}
	return {
		tabs: applyCachedTabPreviews(tabs, tabPreviewCache),
		activeTabId: effectiveActiveTabId,
		windowId: effectiveWindowId,
		appearance: await readSwitcherAppearance(),
	};
}

async function refreshTabSwitcherSessions(): Promise<void> {
	await hydrateTabRecency();
	await Promise.all(
		[...tabSwitcherSessions].map(async ([clientTabId, session]) => {
			try {
				const payload = await getSwitcherTabsForClient(
					session.windowId,
					session.activeTabId,
					session.excludeClientTabId ? clientTabId : undefined,
				);
				if (payload.activeTabId >= 0) {
					tabSwitcherSessions.set(clientTabId, {
						windowId: payload.windowId,
						activeTabId: payload.activeTabId,
						...(session.excludeClientTabId ? { excludeClientTabId: true } : {}),
					});
				}
				await ext.tabs.sendMessage(clientTabId, {
					type: "tab-switcher:update",
					payload,
				});
			} catch {
				tabSwitcherSessions.delete(clientTabId);
			}
		}),
	);
	persistTabSwitcherSessions();
}

/**
 * Read and normalize the persisted setup, or null when nothing is stored.
 * N1: routes through the shared generation protocol — an envelope older
 * than the current reset generation reads as "nothing stored", so a save
 * never builds on dead state.
 */
function readSetup(): Promise<Setup | null> {
	return readSetupEnvelope(STORAGE_KEY);
}

/**
 * N1: persist with the current generation stamped and the shared write
 * chain honored. Post-reset, the next quick-save reads null (fresh setup),
 * writes with the new stamp — the badge "✓" finally means the data landed.
 */
function writeSetup(setup: Setup): Promise<void> {
	return writeSetupEnvelope(STORAGE_KEY, setup);
}

// Context menu: "Save page to kTab" is a parent item with one entry
// per kTab folder (nested folders become nested submenus).
const FOLDER_MENU_PREFIX = "ktab-folder:";
const MAX_MENU_TITLE_LENGTH = 60;

/** Menu id for a folder item; stable across restarts and updates. */
function folderMenuId(folderId: string): string {
	return `${FOLDER_MENU_PREFIX}${folderId}`;
}

/**
 * Escape "&" (contextMenus treats it as a mnemonic accelerator on some
 * platforms) and truncate very long names so submenus stay usable.
 */
function menuTitle(name: string): string {
	const trimmed = name.trim() || "Untitled";
	const short =
		trimmed.length > MAX_MENU_TITLE_LENGTH
			? `${trimmed.slice(0, MAX_MENU_TITLE_LENGTH)}…`
			: trimmed;
	return short.replaceAll("&", "&&");
}

/**
 * Create one menu item per folder, mirroring the folder hierarchy.
 * Parents are created before their children so every parentId resolves,
 * and siblings follow the app's folder-tree ordering (order, then name —
 * see getChildren). normalizeState already repaired orphans and cycles,
 * so walking parentId chains always terminates at a root.
 */
function createFolderMenuItems(folders: Folder[]): void {
	const createLevel = (parentId: string | null, parentMenuId: string): void => {
		for (const folder of getChildren(folders, parentId)) {
			const id = folderMenuId(folder.id);
			safeCreateMenuItem({
				id,
				parentId: parentMenuId,
				title: menuTitle(folder.name),
				contexts: ["page"],
			});
			createLevel(folder.id, id);
		}
	};
	createLevel(null, MENU_ID);
}

/**
 * contextMenus.create reports duplicate-id errors asynchronously through
 * runtime.lastError (and can throw synchronously), so swallow both: a
 * duplicate here is harmless because rebuildMenus always removeAll()s first.
 */
function safeCreateMenuItem(
	properties: Parameters<typeof ext.contextMenus.create>[0],
): void {
	try {
		ext.contextMenus.create(properties, () => {
			void ext.runtime.lastError;
		});
	} catch {
		// Duplicate id or invalid properties — safe to ignore, see above.
	}
}

/**
 * Rebuild the whole context menu from the persisted setup. removeAll-then-
 * create is the race-safe pattern: no stale or duplicate items can survive
 * restarts, resets, or folder changes.
 */
async function rebuildMenus(): Promise<void> {
	await ext.contextMenus.removeAll();

	// Parent item. It has children, so it can never receive a click itself —
	// every folder leaf handles its own click.
	safeCreateMenuItem({
		id: MENU_ID,
		title: "Save page to kTab",
		contexts: ["page"],
	});

	const setup = (await readSetup()) ?? normalizeState(null);
	const folders = setup.folders;

	if (folders.length === 0) {
		// Should be unreachable — normalizeState guarantees a default Home
		// folder — but never ship an empty submenu.
		safeCreateMenuItem({
			id: folderMenuId("default"),
			parentId: MENU_ID,
			title: "Save to Home",
			contexts: ["page"],
		});
	} else {
		createFolderMenuItems(folders);
	}

	safeCreateMenuItem({
		id: NEW_FOLDER_SEPARATOR_ID,
		parentId: MENU_ID,
		type: "separator",
		contexts: ["page"],
	});
	safeCreateMenuItem({
		id: NEW_FOLDER_MENU_ID,
		parentId: MENU_ID,
		title: "New Folder…",
		contexts: ["page"],
	});
}

// Serialize rebuilds so overlapping triggers never interleave their
// removeAll/create sequences.
let rebuildChain: Promise<void> = Promise.resolve();
function scheduleRebuild(): void {
	rebuildChain = rebuildChain.then(rebuildMenus).catch(() => {
		// A failed rebuild is retried by the next trigger.
	});
}

// Context-menu and keyboard saves share one read-modify-write lane. This keeps
// two quick save gestures from both observing an empty destination and adding
// the same URL before either write reaches storage.
let bookmarkSaveChain: Promise<void> = Promise.resolve();
function enqueueBookmarkSave(task: () => Promise<void>): Promise<void> {
	const next = bookmarkSaveChain.catch(() => undefined).then(task);
	bookmarkSaveChain = next.catch(() => undefined);
	return next;
}

// Trailing debounce for storage.onChanged: zustand persist coalesces writes
// but can still fire several changes in a row; keep a single pending timer.
let rebuildTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleRebuildDebounced(): void {
	clearTimeout(rebuildTimer);
	rebuildTimer = setTimeout(scheduleRebuild, 150);
}

/**
 * Capture the visible tab. windowId is optional in the API (defaults to the
 * current window), so we only pass it when we actually have one.
 */
const scheduleCapture = createCaptureScheduler();

type TabCaptureFn = (
	tabId: number,
	options: { format: "jpeg"; quality: number },
) => Promise<string>;

/**
 * Firefox only exposes tabs.captureTab once the literal `<all_urls>` host
 * permission is granted. That permission is optional and granted from the
 * Refresh click / Settings consent while the background document is already
 * alive — so reading `ext.tabs.captureTab` once at module load (as the old
 * `directTabCapture` const did) caches `undefined` for the whole worker life
 * and silently drops Firefox onto the visible focused-window path. Resolve it
 * at call time instead. If the background namespace still lacks it (a worker
 * whose document predates the grant), the anchor capture.html page created
 * after the grant has it and runs the call through a message bridge.
 */
function getTabCaptureApi(): TabCaptureFn | undefined {
	const capture = (ext.tabs as typeof ext.tabs & { captureTab?: TabCaptureFn })
		.captureTab;
	return typeof capture === "function" ? capture : undefined;
}

function isFirefoxRuntime(): boolean {
	return (
		typeof (
			ext.runtime as typeof ext.runtime & { getBrowserInfo?: unknown }
		).getBrowserInfo === "function"
	);
}

interface CaptureTabBridgeResponse {
	ok?: boolean;
	dataUrl?: string;
	error?: string;
}

async function captureTabInPage(
	state: RefreshBatchState,
	tabId: number,
	cardId: string,
): Promise<string> {
	const options = { format: "jpeg" as const, quality: REFRESH_CAPTURE_QUALITY };
	const direct = getTabCaptureApi();
	if (direct) {
		const dataUrl = await direct.call(ext.tabs, tabId, options);
		console.info(`[refresh] capture-tabCapture card=${cardId} via=api len=${dataUrl.length}`);
		return dataUrl;
	}
	const anchorTabId = state.captureAnchorTabId;
	const token = state.captureOwnerToken;
	if (
		anchorTabId === null ||
		anchorTabId === undefined ||
		!token
	) {
		throw new Error("tabCapture: anchor tab missing");
	}
	// runtime.sendMessage reaches every extension context; the bridge answers
	// only when its own URL hash carries this batch's token, so no tab id is
	// needed and a reloaded/newtab page can never answer for the anchor.
	const response = (await ext.runtime.sendMessage({
		type: "ktab:capture-tab",
		token,
		tabId,
		options,
	})) as CaptureTabBridgeResponse | undefined;
	if (!response?.ok || typeof response.dataUrl !== "string") {
		throw new Error(
			`tabCapture: bridge failed (${response?.error ?? "no response"})`,
		);
	}
	console.info(
		`[refresh] capture-tabCapture card=${cardId} via=bridge len=${response.dataUrl.length}`,
	);
	return response.dataUrl;
}
function captureVisible(
	windowId: number | undefined,
	quality: number,
): Promise<string> {
	const options = { format: "jpeg" as const, quality };
	return scheduleCapture(() =>
		typeof windowId === "number"
			? ext.tabs.captureVisibleTab(windowId, options)
			: ext.tabs.captureVisibleTab(options),
	);
}

/**
 * Chromium-only debugger capture. Attached once per inactive lane tab for the
 * whole batch; Page.captureScreenshot photographs that tab without activating
 * it or touching window focus, even while the user's window is minimized or
 * another app owns the foreground. Chrome's own GlobalConfirmInfoBar
 * ("kTab started debugging this browser") is shown across tabs while the
 * debugger is attached; its Cancel button detaches and switches the remaining
 * batch to the focusedTab fallback.
 */
interface RefreshDebuggerApi {
	attach(target: { tabId: number }, requiredVersion: string): Promise<void>;
	detach(target: { tabId: number }): Promise<void>;
	sendCommand(
		target: { tabId: number },
		method: string,
		params?: Record<string, unknown>,
	): Promise<Record<string, unknown> | undefined>;
	onEvent?: {
		addListener(
			fn: (
				source: { tabId?: number },
				method: string,
				params?: Record<string, unknown>,
			) => void,
		): void;
	};
	onDetach?: {
		addListener(fn: (source: { tabId?: number }, reason: string) => void): void;
	};
}

// SAFETY: chrome.debugger exists only in Chromium builds; Firefox has no
// debugger API and uses tabs.captureTab instead.
const debuggerApi = (ext as unknown as { debugger?: RefreshDebuggerApi })
	.debugger;
const refreshDebuggerTabs = new Set<number>();
const refreshScreencastTabs = new Set<number>();
let refreshDebuggerEventsInstalled = false;

function supportsDebuggerCapture(): boolean {
	return (
		typeof debuggerApi?.attach === "function" &&
		typeof debuggerApi.sendCommand === "function" &&
		typeof debuggerApi.detach === "function"
	);
}

/**
 * Mechanism this browser can run; persisted on the batch for a resumed worker.
 * Chrome/Chromium ships the debugger API; Firefox has no debugger API and uses
 * its invisible tabs.captureTab lane (directly when the background namespace
 * has it, otherwise through the anchor-page bridge). The focusedTab fallback
 * remains for contexts without either background mechanism (and unit shims).
 */
function initialCaptureMechanism(): RefreshCaptureMechanism {
	if (supportsDebuggerCapture()) return "debugger";
	if (isFirefoxRuntime() || typeof getTabCaptureApi() === "function")
		return "tabCapture";
	return "focusedTab";
}

function installRefreshDebuggerEvents(): void {
	if (refreshDebuggerEventsInstalled || !debuggerApi) return;
	refreshDebuggerEventsInstalled = true;
	debuggerApi.onEvent?.addListener((source, method, params) => {
		if (method !== "Page.screencastFrame") return;
		const tabId = source.tabId;
		const sessionId = params?.sessionId;
		if (typeof tabId !== "number" || !refreshScreencastTabs.has(tabId))
			return;
		if (typeof sessionId !== "number") return;
		// Ack every frame so the CDP screencast keeps the hidden renderer
		// producing frames (Page.captureScreenshot then answers in ms instead
		// of stalling on a suspended background renderer).
		void debuggerApi
			?.sendCommand({ tabId }, "Page.screencastFrameAck", { sessionId })
			.catch(() => undefined);
	});
	debuggerApi.onDetach?.addListener((source, reason) => {
		if (typeof source.tabId === "number") {
			refreshDebuggerTabs.delete(source.tabId);
			refreshScreencastTabs.delete(source.tabId);
		}
		// Clicking Chrome's "Cancel" on the debugging infobar is an explicit
		// user opt-out: do not re-attach and re-show the bar. Remaining cards
		// finish through the focused capture path (pause-on-focus-loss).
		if (
			reason === "canceled_by_user" &&
			refreshLiveState?.captureMechanism === "debugger"
		) {
			refreshLiveState.captureMechanism = "focusedTab";
			void writeRefreshState(refreshLiveState);
		}
	});
}

async function attachRefreshDebugger(tabId: number): Promise<boolean> {
	if (!supportsDebuggerCapture() || !debuggerApi) return false;
	if (refreshDebuggerTabs.has(tabId)) return true;
	installRefreshDebuggerEvents();
	try {
		await debuggerApi.attach(
			{ tabId },
			REFRESH_DEBUGGER_PROTOCOL_VERSION,
		);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (!/already attached/i.test(message)) {
			console.warn(`[refresh] debugger attach failed tab=${tabId}: ${message}`);
			return false;
		}
		// A stale attachment (previous worker lifetime or a leftover debugger)
		// blocks attach; this is our own minimized lane tab, so replace it.
		try {
			await debuggerApi.detach({ tabId });
			await debuggerApi.attach(
				{ tabId },
				REFRESH_DEBUGGER_PROTOCOL_VERSION,
			);
		} catch (retryError) {
			const retryMessage =
				retryError instanceof Error ? retryError.message : String(retryError);
			console.warn(
				`[refresh] debugger reattach failed tab=${tabId}: ${retryMessage}`,
			);
			return false;
		}
	}
	refreshDebuggerTabs.add(tabId);
	// Minimized windows suspend frame production; the screencast keeps the
	// renderer painting so screenshots stay fast without ever showing a window.
	try {
		await debuggerApi.sendCommand({ tabId }, "Page.startScreencast", {
			format: "jpeg",
			quality: 40,
			everyNthFrame: 2,
		});
		refreshScreencastTabs.add(tabId);
	} catch {
		// Capture still works without the screencast; it is just slower.
	}
	return true;
}

async function detachRefreshDebugger(
	tabId: number | null | undefined,
): Promise<void> {
	if (tabId == null || !debuggerApi) return;
	if (!refreshDebuggerTabs.has(tabId) && !refreshScreencastTabs.has(tabId))
		return;
	if (refreshScreencastTabs.has(tabId)) {
		refreshScreencastTabs.delete(tabId);
		await debuggerApi
			.sendCommand({ tabId }, "Page.stopScreencast", {})
			.catch(() => undefined);
	}
	if (refreshDebuggerTabs.has(tabId)) {
		refreshDebuggerTabs.delete(tabId);
		await debuggerApi.detach({ tabId }).catch(() => undefined);
	}
}

async function captureDebuggerScreenshot(tabId: number): Promise<string> {
	if (!debuggerApi || !supportsDebuggerCapture())
		throw new Error("debugger: unavailable");
	if (!(await attachRefreshDebugger(tabId)))
		throw new Error("debugger: attach failed");
	const result = await debuggerApi.sendCommand(
		{ tabId },
		"Page.captureScreenshot",
		{ format: "jpeg", quality: REFRESH_CAPTURE_QUALITY },
	);
	const data = typeof result?.data === "string" ? result.data : "";
	if (!data) throw new Error("capture: empty debugger result");
	return `data:image/jpeg;base64,${data}`;
}

// Settle delay before an automatic capture. 1600ms sits inside the
// 1500–2000ms debounce window: long enough for fonts/hero images to paint
// after onCompleted, short enough that the user's own delayMs setting
// (default 1200) still reads as "extra patience" rather than a no-op.
const THUMBNAIL_SETTLE_DELAY_MS = 1600;
const THUMBNAIL_FAILURE_COOLDOWN_MS = 10_000;

interface PendingThumbnailCapture {
	timer: ReturnType<typeof setTimeout>;
	expectedUrl: string;
	expectedKey: string;
	navigationGeneration: number;
}

interface InFlightThumbnailCapture {
	expectedKey: string;
	navigationGeneration: number;
}

// These maps contain only transient scheduling state. The bookmark and image
// records remain in extension storage/IndexedDB, so a worker restart cannot
// lose user data. The guards prevent repeated onUpdated/onActivated events
// from starting parallel captures for the same navigation.
const pendingThumbnailCaptures = new Map<number, PendingThumbnailCapture>();
const inFlightThumbnailCaptures = new Map<number, InFlightThumbnailCapture>();

/**
 * In-memory card index for the cheap per-navigation pre-filter:
 * origin → every thumbless-or-not card stored under it (multiple cards may
 * share a site across folders and paths). Keys use canonicalizeForAutoCapture
 * — the same domain identity the capture-time matcher
 * (findBookmarksByDomain) uses — so index hits and capture-time matches
 * agree by construction. The manual re-save path intentionally keeps its own
 * exact identity (canonicalUrl in findBookmarkInFolder) and never consults
 * this index.
 *
 * The index is advisory only — it can skip work that would no-op, never
 * approve work the fresh-state check in captureMissingThumbnail would
 * reject. A stale "no thumb" entry costs one extra scheduled attempt that
 * then finds nothing to update; a stale "has thumb" entry self-heals on the
 * next perch-setup change because every write refreshes the index.
 */
interface CardIndexEntry {
	id: string;
	thumbId: string | null;
}

let cardIndex = new Map<string, CardIndexEntry[]>();
let cardHostIndex = new Map<string, CardIndexEntry[]>();
let cardIndexReady: Promise<void> = Promise.resolve();

async function refreshCardIndex(): Promise<void> {
	const setup = await readSetup();
	const next = new Map<string, CardIndexEntry[]>();
	const nextByHost = new Map<string, CardIndexEntry[]>();
	if (setup) {
		for (const card of setup.cards) {
			const key = canonicalizeForAutoCapture(card.url);
			if (!key) continue;
			const entry: CardIndexEntry = { id: card.id, thumbId: card.thumbId };
			const entries = next.get(key);
			if (entries) entries.push(entry);
			else next.set(key, [entry]);
			// Host-only twin index for the scheme/www-insensitive fallback
			// (see autoCaptureHostKey): an https://www. visit must still find
			// a card saved as http://apex, or auto-capture silently skips
			// every upgraded/redirected visit.
			const hostKey = autoCaptureHostKey(card.url);
			if (hostKey) {
				const hostEntries = nextByHost.get(hostKey);
				if (hostEntries) hostEntries.push(entry);
				else nextByHost.set(hostKey, [entry]);
			}
		}
	}
	cardIndex = next;
	cardHostIndex = nextByHost;
}

/** Serialized rebuilds: a burst of setup writes converges to one fresh read. */
function scheduleCardIndexRefresh(): void {
	cardIndexReady = cardIndexReady.then(refreshCardIndex).catch(() => undefined);
}

/**
 * True when at least one card on this URL's ORIGIN still lacks a thumbnail.
 * Any path on a saved site can satisfy any thumbless card on that origin.
 * Cards that already have one never block the capture — the pipeline
 * attaches the shot to thumbless matches only — but an origin whose every
 * card already has a thumb skips scheduling entirely.
 */
function hasCardWithoutThumbnail(rawUrl: string): boolean {
	const key = canonicalizeForAutoCapture(rawUrl);
	if (!key) return false;
	const exact = cardIndex.get(key);
	if (exact?.some((entry) => !entry.thumbId)) return true;
	const hostKey = autoCaptureHostKey(rawUrl);
	if (!hostKey) return false;
	const byHost = cardHostIndex.get(hostKey);
	if (!byHost) return false;
	return byHost.some((entry) => !entry.thumbId);
}
const recentThumbnailAttempts = new Map<string, number>();
/** One capture can satisfy every card that points at the same URL. */
const inFlightThumbnailKeys = new Set<string>();
const navigationStartUrls = new Map<number, string>();
const navigationGenerations = new Map<number, number>();
const tabActivationRevisions = new Map<number, number>();
let refreshStartupReady: Promise<void> = Promise.resolve();

function cancelPendingThumbnailCapture(tabId: number): void {
	const pending = pendingThumbnailCaptures.get(tabId);
	if (!pending) return;
	clearTimeout(pending.timer);
	pendingThumbnailCaptures.delete(tabId);
}

function nextNavigationGeneration(tabId: number): number {
	const next = (navigationGenerations.get(tabId) ?? 0) + 1;
	navigationGenerations.set(tabId, next);
	return next;
}

function thumbnailAttemptKey(expectedKey: string): string {
	return expectedKey;
}

function isWithinThumbnailFailureCooldown(attemptKey: string): boolean {
	const attemptedAt = recentThumbnailAttempts.get(attemptKey);
	if (attemptedAt === undefined) return false;
	if (Date.now() - attemptedAt >= THUMBNAIL_FAILURE_COOLDOWN_MS) {
		recentThumbnailAttempts.delete(attemptKey);
		return false;
	}
	return true;
}

function tabCanBeCaptured(
	tab: { active?: boolean; status?: string; url?: string },
	tabId: number,
	navigationGeneration: number,
): boolean {
	return (
		tab.active === true &&
		tab.status === "complete" &&
		navigationGenerations.get(tabId) === navigationGeneration &&
		!!tab.url &&
		isThumbnailCaptureUrl(tab.url)
	);
}

export default defineBackground(() => {
	if (supportsDebuggerCapture()) installRefreshDebuggerEvents();
	// Drop page-polling media snapshots saved by older widget builds.
	void ext.storage.local
		.remove?.("ktab.media-sessions.v1")
		?.catch(() => undefined);
	// Older dev builds registered these MAIN-world scripts dynamically.
	void ext.scripting
		?.unregisterContentScripts?.({
			ids: [
				"wxt:content-scripts/media-session-bridge.js",
				"wxt:content-scripts/media-session-main.js",
			],
		})
		?.catch(() => undefined);
	ext.windows.onFocusChanged?.addListener((windowId) => {
		refreshFocusEventSequence += 1;
		refreshFocusEventLog.push({
			sequence: refreshFocusEventSequence,
			windowId,
		});
		if (refreshFocusEventLog.length > 64) refreshFocusEventLog.shift();
		if (refreshCaptureWindowIds.has(windowId)) {
			// A background-mechanism lane window must never keep focus. Chrome
			// can still run its fresh-window activation once (~0.6-1s after
			// creation on some runs) and un-minimize it; put it straight back
			// to minimized and hand focus to the user's last window. Re-check
			// the window's actual state first so a spurious focus event for an
			// already-minimized lane never ping-pongs windows.update calls.
			void guardBackgroundCaptureFocus(windowId);
			return;
		}
		refreshFocusRevision += 1;
		if (windowId >= 0) {
			void ext.tabs.query({ active: true, windowId }).then((tabs) => {
				const active = tabs[0];
				if (active?.id !== undefined && active.url)
					scheduleVisiblePreviewCapture(active.id, windowId, active.url);
			});
		}
		// WINDOW_ID_NONE can be the first half of a window-manager transition.
		// Keep the last concrete target; restoration still checks current focus.
		if (windowId >= 0) refreshLastNonCaptureWindowId = windowId;
	});
	ext.windows.onRemoved?.addListener((windowId) => {
		void hydrateTabRecency().then(() => {
			tabRecency.delete(windowId);
			persistTabRecency();
		});
		tabActivationRevisions.delete(windowId);
		refreshCaptureWindowIds.delete(windowId);
		if (refreshHiddenWindowId === windowId) refreshHiddenWindowId = null;
	});

	// Worker startup: read the persisted setup once and warm the card index.
	// Every later change flows through storage.onChanged above, so the index
	// stays current without re-reading per navigation.
	scheduleCardIndexRefresh();
	// A batch interrupted by a worker restart resumes its remaining cards.
	refreshStartupReady = resumeRefreshBatchIfNeeded();

	// Refresh control plane: single, batch, cancel. Progress flows back as
	// refresh:progress events (no polling). Unknown messages return false so
	// other listeners in this worker stay unaffected.
	ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
		const request = message as {
			type?: string;
			tabId?: number;
			activeTabId?: number;
			windowId?: number;
			url?: string;
		} | null;
		if (request?.type === "tab-switcher:opened") {
			if (
				typeof sender.tab?.id === "number" &&
				typeof request.windowId === "number" &&
				typeof request.activeTabId === "number"
			) {
				registerTabSwitcherSession(
					tabSwitcherSessions,
					sender.tab.id,
					request.windowId,
					request.activeTabId,
				);
				persistTabSwitcherSessions();
			}
			return false;
		}
		if (request?.type === "tab-switcher:closed") {
			if (typeof sender.tab?.id === "number") {
				removeTabSwitcherSession(tabSwitcherSessions, sender.tab.id);
				persistTabSwitcherSessions();
			}
			return false;
		}
		if (request?.type === "tab-switcher:request") {
			const tab = sender.tab;
			if (typeof tab?.id !== "number" || typeof tab.windowId !== "number") {
				sendResponse({ ok: false });
				return false;
			}
			buildSwitcherPayload(tab.id, tab.windowId, tab.url ?? "").then(
				(payload) => sendResponse({ ok: true, payload }),
				() => sendResponse({ ok: false }),
			);
			return true;
		}
		if (request?.type === "tab-switcher:activate") {
			const targetTabId = request.tabId;
			const targetWindowId = request.windowId;
			// Activation always ends the requesting overlay, even if its
			// "closed" message was lost while the tab was being switched.
			if (typeof sender.tab?.id === "number") {
				if (removeTabSwitcherSession(tabSwitcherSessions, sender.tab.id)) {
					persistTabSwitcherSessions();
				}
			}
			if (
				typeof targetTabId === "number" &&
				typeof targetWindowId === "number"
			) {
				void ext.windows
					.update(targetWindowId, { focused: true })
					.then(() => ext.tabs.update(targetTabId, { active: true }));
			}
			sendResponse({ ok: true });
			return false;
		}
		if (request?.type === "tab-switcher:new-tab") {
			const targetWindowId = request.windowId;
			// An active tab on the browser's new-tab page: for this build that page
			// is the dashboard, which is exactly what the card's "+" means.
			void ext.tabs
				.create({
					...(typeof targetWindowId === "number"
						? { windowId: targetWindowId }
						: {}),
					active: true,
				})
				.then(
					() => sendResponse({ ok: true }),
					() => sendResponse({ ok: false }),
				);
			return true;
		}
		if (request?.type === "tab-switcher:close") {
			if (typeof request.tabId !== "number") return false;
			// tabs.onRemoved clears recency and the preview cache; this only
			// performs the removal itself.
			void ext.tabs.remove(request.tabId).then(
				() => sendResponse({ ok: true }),
				() => sendResponse({ ok: false }),
			);
			return true;
		}
		if (!isRefreshMessage(message)) return false;
		handleRefreshMessage(message).then(
			(result) => sendResponse({ ok: true, ...(result as object) }),
			(error: unknown) =>
				sendResponse({
					ok: false,
					error: error instanceof Error ? error.message : String(error),
				}),
		);
		return true;
	});

	ext.runtime.onInstalled.addListener(() => {
		scheduleRebuild();
	});

	// Covers browser restarts: the service worker's menu registrations persist,
	// but rebuilding guarantees they match the current setup.
	ext.runtime.onStartup.addListener(() => {
		scheduleRebuild();
	});

	// Keep the menu in sync with folder create/delete/rename/move, import,
	// reset, and cross-tab writes — everything persists to this one key.
	ext.storage.onChanged.addListener((changes, area) => {
		if (area !== "local" || !(STORAGE_KEY in changes)) return;
		scheduleRebuildDebounced();
		// Same single key owns the cards: import, manual saves, resets, and
		// the background's own capture writes all invalidate the index here.
		scheduleCardIndexRefresh();
	});

	ext.contextMenus.onClicked.addListener((info, tab) => {
		if (!tab) return;
		const menuItemId = info.menuItemId;
		if (menuItemId === NEW_FOLDER_MENU_ID) {
			void captureAndOpenPendingSave(tab);
			return;
		}
		if (
			typeof menuItemId === "string" &&
			menuItemId.startsWith(FOLDER_MENU_PREFIX)
		) {
			void captureAndAdd(tab, menuItemId.slice(FOLDER_MENU_PREFIX.length));
		}
	});

	ext.commands.onCommand.addListener((command) => {
		if (command === "add-current-page") {
			ext.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
				if (tabs[0]) captureAndAdd(tabs[0]);
			});
		}
	});

	ext.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
		if (changeInfo.status === "loading") {
			const previewTimer = visiblePreviewTimers.get(tabId);
			if (previewTimer) clearTimeout(previewTimer);
			visiblePreviewTimers.delete(tabId);
			void hydrateTabRecency().then(() => clearTabPreview(tabId));
		}
		// Refresh-owned tabs are loaded and captured by the queue; the visit
		// pipeline must never schedule an automatic capture for them.
		if (changeInfo.status === "loading") {
			const startUrl = changeInfo.url ?? tab.url;
			if (startUrl) navigationStartUrls.set(tabId, startUrl);
			else navigationStartUrls.delete(tabId);
			nextNavigationGeneration(tabId);
			cancelPendingThumbnailCapture(tabId);
		} else if (changeInfo.url && !navigationStartUrls.has(tabId)) {
			// Some browser navigation paths report the URL before the loading
			// status. Treat the first URL event as the navigation start while
			// preserving it through redirects.
			navigationStartUrls.set(tabId, changeInfo.url);
			nextNavigationGeneration(tabId);
			cancelPendingThumbnailCapture(tabId);
		}
		if (refreshHiddenTabIds.has(tabId)) return;
		if (changeInfo.status !== "complete") return;
		const currentUrl = tab.url ?? changeInfo.url;
		if (!currentUrl) return;
		if (tab.active === true && tab.windowId !== undefined)
			scheduleVisiblePreviewCapture(tabId, tab.windowId, currentUrl);
		queueMissingThumbnailCapture(
			tabId,
			{ ...tab, url: currentUrl },
			navigationStartUrls.get(tabId) ?? currentUrl,
		);
	});

	ext.tabs.onActivated.addListener(async ({ tabId, windowId }) => {
		tabActivationRevisions.set(
			windowId,
			(tabActivationRevisions.get(windowId) ?? 0) + 1,
		);
		if (refreshHiddenTabIds.has(tabId)) return;
		await hydrateTabRecency();
		rememberTab(windowId, tabId);
		try {
			const tab = await ext.tabs.get(tabId);
			if (tab.url) {
				// Activation is a fresh opportunity for an already-settled tab;
				// do not reuse a stale redirect candidate from an old navigation.
				navigationStartUrls.delete(tabId);
				scheduleVisiblePreviewCapture(tabId, windowId, tab.url);
				// onActivated is authoritative about the active tab, even if the
				// immediately-following tabs.get snapshot still reports old state.
				queueMissingThumbnailCapture(tabId, { ...tab, active: true }, tab.url);
			}
		} catch {
			// Tab may not exist anymore
		}
	});

	ext.tabs.onRemoved.addListener((tabId, removeInfo) => {
		refreshDebuggerTabs.delete(tabId);
		refreshScreencastTabs.delete(tabId);
		const previewTimer = visiblePreviewTimers.get(tabId);
		if (previewTimer) clearTimeout(previewTimer);
		visiblePreviewTimers.delete(tabId);
		void hydrateTabRecency().then(() => {
			const ids = tabRecency.get(removeInfo.windowId);
			if (ids) {
				tabRecency.set(
					removeInfo.windowId,
					ids.filter((id) => id !== tabId),
				);
				persistTabRecency();
			}
			clearTabPreview(tabId);
		});
		void refreshTabSwitcherSessions();
	});

	// webNavigation.onCompleted is the precise visit signal: it fires once per
	// top-frame navigation for http(s) URLs only (url filter below), even when
	// the tabs.onUpdated status stream skips or reorders events. It shares the
	// same capture pipeline as tabs.onUpdated — queueMissingThumbnailCapture
	// dedupes by origin and navigation generation, so a navigation that
	// both listeners observe schedules exactly one capture.
	ext.webNavigation.onCompleted.addListener(
		(details) => {
			void handleNavigationCompleted(details);
		},
		{ url: [{ schemes: ["http", "https"] }] },
	);

	ext.tabs.onRemoved.addListener((tabId) => {
		refreshDebuggerTabs.delete(tabId);
		refreshScreencastTabs.delete(tabId);
		cancelPendingThumbnailCapture(tabId);
		navigationStartUrls.delete(tabId);
		navigationGenerations.delete(tabId);
		inFlightThumbnailCaptures.delete(tabId);
		refreshHiddenTabIds.delete(tabId);
	});
});

async function deletePendingThumbnail(thumbId: string | null): Promise<void> {
	if (!thumbId) return;
	try {
		await idbDelete(STORE_THUMBS, thumbId);
	} catch {
		// Cleanup is best effort; the pending record remains the source of truth.
	}
}

async function clearPendingSave(
	expectedId: string,
	deleteThumb: boolean,
	fallbackThumbId: string | null = null,
): Promise<void> {
	const data = await ext.storage.local.get(PENDING_SAVE_KEY);
	const raw = data[PENDING_SAVE_KEY];
	if (pendingSaveId(raw) !== expectedId) return;
	const thumbId = deleteThumb
		? pendingSaveThumbId(raw) || fallbackThumbId
		: null;
	await ext.storage.local.remove(PENDING_SAVE_KEY);
	if (thumbId) await deletePendingThumbnail(thumbId);
}

async function captureAndOpenPendingSave(tab: {
	id?: number;
	url?: string;
	title?: string;
	windowId?: number;
	favIconUrl?: string;
}): Promise<void> {
	if (!tab.url || !isAbsoluteHttpUrl(tab.url)) {
		flashBadge("✕", "#FF453A");
		return;
	}

	const id = uid();
	const createdAt = Date.now();
	let thumbId: string | null = null;
	try {
		const dataUrl = await captureVisible(tab.windowId, 85);
		thumbId = await saveThumbnail(dataUrl);
	} catch {
		// A page can still be saved when the browser denies the screenshot.
	}

	const pending = {
		id,
		url: tab.url.trim(),
		title: tab.title?.trim() || tab.url.trim(),
		favicon: tab.favIconUrl || "",
		thumbId,
		sourceTabId: typeof tab.id === "number" ? tab.id : null,
		sourceWindowId: typeof tab.windowId === "number" ? tab.windowId : null,
		createdAt,
		expiresAt: createdAt + PENDING_SAVE_TTL_MS,
	};
	const validated = parsePendingSave(pending, id, createdAt);
	if (!validated) {
		await deletePendingThumbnail(thumbId);
		flashBadge("✕", "#FF453A");
		return;
	}

	let stored = false;
	try {
		const existing = await ext.storage.local.get(PENDING_SAVE_KEY);
		const previousThumbId = pendingSaveThumbId(existing[PENDING_SAVE_KEY]);
		await ext.storage.local.set({ [PENDING_SAVE_KEY]: validated });
		stored = true;
		if (previousThumbId) await deletePendingThumbnail(previousThumbId);

		const popupUrl = ext.runtime.getURL(
			`/popup.html?${PENDING_SAVE_QUERY_PARAM}=${encodeURIComponent(id)}`,
		);
		await ext.windows.create({
			url: popupUrl,
			type: "popup",
			width: 360,
			height: 500,
			focused: true,
		});
	} catch {
		if (stored) {
			await clearPendingSave(id, true, thumbId).catch(() =>
				deletePendingThumbnail(thumbId),
			);
		} else {
			await deletePendingThumbnail(thumbId);
		}
		flashBadge("✕", "#FF453A");
	}
}

function captureAndAdd(
	tab: {
		id?: number;
		url?: string;
		title?: string;
		windowId?: number;
		favIconUrl?: string;
	},
	targetFolderId?: string,
): Promise<void> {
	return enqueueBookmarkSave(() => captureAndAddNow(tab, targetFolderId));
}

async function captureAndAddNow(
	tab: {
		id?: number;
		url?: string;
		title?: string;
		windowId?: number;
		favIconUrl?: string;
	},
	targetFolderId?: string,
) {
	const pageUrl = tab?.url?.trim();
	if (!pageUrl || !isAbsoluteHttpUrl(pageUrl)) {
		flashBadge("✕", "#FF453A");
		return;
	}

	let thumbId: string | null = null;
	let persisted = false;
	try {
		// Capture and persist the thumbnail BEFORE re-reading state, so the
		// read-modify-write window that could clobber a concurrent newtab write
		// is as small as possible.
		try {
			const dataUrl = await captureVisible(tab.windowId, 85);
			thumbId = await saveThumbnail(dataUrl);
		} catch {
			// Saving a bookmark remains useful when the browser denies a capture.
		}

		const setup = (await readSetup()) ?? normalizeState(null);
		// Context-menu clicks pass an explicit folder; fall back to the
		// active/default folder when it is absent or was deleted since the
		// menu was rendered.
		const targetFolder = targetFolderId
			? setup.folders.find((f) => f.id === targetFolderId)
			: undefined;
		const folderId =
			targetFolder?.id ||
			setup.activeFolderId ||
			setup.folders[0]?.id ||
			"default";
		const cardsInFolder = setup.cards.filter((c) => c.folderId === folderId);
		const existingCard = findBookmarkInFolder(setup.cards, folderId, pageUrl);

		if (existingCard) {
			const previousThumbId = existingCard.thumbId;
			existingCard.title = tab.title?.trim() || existingCard.title;
			if (thumbId) existingCard.thumbId = thumbId;
			if (tab.favIconUrl) existingCard.favicon = tab.favIconUrl;
			await writeSetup(setup);
			persisted = true;
			if (thumbId && previousThumbId && previousThumbId !== thumbId) {
				await deleteUnreferencedThumbnails([previousThumbId]).catch(
					() => undefined,
				);
			}
		} else {
			setup.cards.push({
				id: uid(),
				folderId,
				title: tab.title?.trim() || pageUrl,
				url: pageUrl,
				favicon: tab.favIconUrl || "",
				thumbId,
				order: cardsInFolder.length,
				origin: "local",
				capturedAt: null,
			});
			await writeSetup(setup);
			persisted = true;
		}
		flashBadge("✓", "#34C759");
	} catch {
		if (!persisted && thumbId) await deletePendingThumbnail(thumbId);
		flashBadge("✕", "#FF453A");
	}
}

async function deleteUnreferencedThumbnails(
	thumbIds: readonly (string | null)[],
): Promise<void> {
	const candidates = [...new Set(thumbIds.filter((id): id is string => !!id))];
	if (candidates.length === 0) return;
	const setup = await readSetup();
	if (!setup) return;
	const referenced = new Set(
		setup.cards.flatMap((card) => (card.thumbId ? [card.thumbId] : [])),
	);
	for (const thumbId of candidates) {
		if (!referenced.has(thumbId)) await deletePendingThumbnail(thumbId);
	}
}

/**
 * webNavigation.onCompleted handler: the cheap synchronous gates run first so
 * ordinary browsing that cannot produce a capture never pays for an async
 * permission roundtrip. Anything that survives is handed to
 * queueMissingThumbnailCapture, which owns the settle debounce, the
 * active-tab/generation guards, and the capture itself — the same pipeline
 * the tabs.onUpdated path uses (one implementation, two visit signals).
 */
async function handleNavigationCompleted(details: {
	frameId: number;
	tabId: number;
	url: string;
}): Promise<void> {
	// Sub-frames never own the visible surface captureVisibleTab photographs;
	// only a top-frame completed load can match a card.
	if (details.frameId !== 0) return;
	// Refresh-owned tabs are driven by the queue, never the visit pipeline
	// (same guard as tabs.onUpdated above).
	if (refreshHiddenTabIds.has(details.tabId)) return;
	const url = details.url;
	if (!url || !isThumbnailCaptureUrl(url)) return;
	// The newtab override and any other extension page must never capture
	// themselves. The url filter already excludes chrome:// and
	// chrome-extension:// schemes; this guard keeps that guarantee explicit
	// and future-proof against filter changes.
	if (url.startsWith(ext.runtime.getURL("/"))) return;
	// Cheap index pre-filter: no card for this URL, or every matching card
	// already has a thumbnail — nothing this visit could update. Await the
	// startup read first so a cold worker's first navigation cannot consult
	// an empty index and silently skip a real match.
	await cardIndexReady;
	if (!hasCardWithoutThumbnail(url)) return;
	// An automatic background capture has no user gesture, so only a granted
	// optional "<all_urls>" (permissions.contains) may proceed — see
	// thumbnail-permission.ts for why the http/https host grants do not
	// qualify. Silent skip: an unconsented user gets no capture, never an
	// error, and the Settings pane's "Allow access" flow offers the one-time
	// consent that lets the next visit capture.
	if (!(await hasThumbnailCapturePermission())) return;
	queueMissingThumbnailCapture(details.tabId, { url }, url);
}

function queueMissingThumbnailCapture(
	tabId: number,
	tab: { active?: boolean; url?: string },
	expectedUrl = tab.url,
) {
	const url = tab.url;
	if (tab.active === false || !url || !isThumbnailCaptureUrl(url)) {
		cancelPendingThumbnailCapture(tabId);
		return;
	}
	const candidateUrl =
		expectedUrl && isThumbnailCaptureUrl(expectedUrl) ? expectedUrl : url;
	// Domain identity: any path on the origin shares one attempt key and one
	// cooldown, so back-to-back visits to sibling pages do not double-capture.
	const expectedKey = canonicalizeForAutoCapture(candidateUrl);
	if (!expectedKey) {
		cancelPendingThumbnailCapture(tabId);
		return;
	}

	const navigationGeneration = navigationGenerations.get(tabId) ?? 0;
	const inFlight = inFlightThumbnailCaptures.get(tabId);
	if (inFlight?.navigationGeneration === navigationGeneration) return;
	const attemptKey = thumbnailAttemptKey(expectedKey);
	if (inFlightThumbnailKeys.has(attemptKey)) return;
	if (isWithinThumbnailFailureCooldown(attemptKey)) return;

	cancelPendingThumbnailCapture(tabId);

	const timeoutId = setTimeout(() => {
		const pending = pendingThumbnailCaptures.get(tabId);
		if (!pending || pending.timer !== timeoutId) return;
		pendingThumbnailCaptures.delete(tabId);
		void captureMissingThumbnail(
			tabId,
			pending.expectedUrl,
			pending.expectedKey,
			pending.navigationGeneration,
		).catch(() => {});
	}, THUMBNAIL_SETTLE_DELAY_MS);

	pendingThumbnailCaptures.set(tabId, {
		timer: timeoutId,
		expectedUrl: candidateUrl,
		expectedKey,
		navigationGeneration,
	});
}

async function captureMissingThumbnail(
	tabId: number,
	expectedUrl: string,
	expectedKey: string,
	navigationGeneration: number,
) {
	if (refreshRunning || refreshHiddenTabIds.has(tabId)) return;
	if (inFlightThumbnailCaptures.has(tabId)) return;
	if (inFlightThumbnailKeys.has(expectedKey)) return;
	inFlightThumbnailCaptures.set(tabId, {
		expectedKey,
		navigationGeneration,
	});
	inFlightThumbnailKeys.add(expectedKey);

	let thumbId: string | null = null;
	let persisted = false;
	try {
		const state = await readSetup();
		if (!state?.settings.thumbnailCapture?.enabled) return;
		// An automatic background capture has no activeTab user gesture. Missing
		// optional access must not start a failure cooldown: granting access in
		// Settings should allow the next visit to capture immediately.
		if (!(await hasThumbnailCapturePermission())) return;

		let tab = await ext.tabs.get(tabId);
		if (!tabCanBeCaptured(tab, tabId, navigationGeneration)) return;

		// Domain match: any thumbless card on this origin qualifies, even
		// when the saved path differs from the visited one.
		let matches = findBookmarksByDomain(state.cards, [
			expectedUrl,
			tab.url ?? "",
		]);
		if (matches.length === 0) return;

		// Same focus discipline as the refresh lane, without stealing focus:
		// an active tab in an unfocused window has no rendered frame to
		// capture in real Chrome. Skip silently BEFORE the attempt timestamp
		// so no cooldown is burned — tabs.onActivated re-queues the visit
		// when the user actually focuses the tab.
		const visitWindow =
			typeof ext.windows.get === "function"
				? await ext.windows.get(tab.windowId).catch(() => null)
				: null;
		if (visitWindow && visitWindow.focused !== true) return;

		const attemptKey = thumbnailAttemptKey(expectedKey);
		if (isWithinThumbnailFailureCooldown(attemptKey)) return;
		recentThumbnailAttempts.set(attemptKey, Date.now());

		const delayMs = Number(state.settings.thumbnailCapture.delayMs) || 1200;
		if (delayMs > THUMBNAIL_SETTLE_DELAY_MS) {
			await new Promise<void>((resolve) =>
				setTimeout(resolve, delayMs - THUMBNAIL_SETTLE_DELAY_MS),
			);
		}

		// The user may have navigated, switched tabs, or explicitly saved the
		// bookmark while the settle delay was running. Re-read both before the
		// expensive capture so we never attach a stale frame or duplicate an
		// explicit refresh.
		if (navigationGenerations.get(tabId) !== navigationGeneration) return;
		tab = await ext.tabs.get(tabId);
		if (!tabCanBeCaptured(tab, tabId, navigationGeneration)) return;
		const beforeCaptureUrl = tab.url ?? "";
		const beforeCaptureState = await readSetup();
		if (!beforeCaptureState?.settings.thumbnailCapture?.enabled) return;
		matches = findBookmarksByDomain(beforeCaptureState.cards, [
			expectedUrl,
			beforeCaptureUrl,
		]);
		if (matches.length === 0) return;
		if (refreshRunning) return;
		let dataUrl: string;
		try {
			dataUrl = await captureVisible(tab.windowId, 82);
		} catch (firstError) {
			// One transient retry after a settle: a busy shared capture lane
			// or a still-compositing page can refuse the first capture
			// without the visit itself being lost. The failure cooldown
			// above still bounds later visits, so this cannot loop.
			await new Promise<void>((resolve) =>
				setTimeout(resolve, THUMBNAIL_SETTLE_DELAY_MS),
			);
			if (navigationGenerations.get(tabId) !== navigationGeneration)
				throw firstError;
			const retryTab = await ext.tabs.get(tabId).catch(() => null);
			if (
				!retryTab ||
				!tabCanBeCaptured(retryTab, tabId, navigationGeneration)
			)
				throw firstError;
			dataUrl = await captureVisible(retryTab.windowId, 82);
		}
		if (refreshRunning) return;
		thumbId = await saveThumbnail(dataUrl);
		const capturedAt = Date.now();

		if (navigationGenerations.get(tabId) !== navigationGeneration) return;
		tab = await ext.tabs.get(tabId);
		if (!tabCanBeCaptured(tab, tabId, navigationGeneration)) return;

		// Re-read fresh state right before writing to avoid clobbering concurrent
		// edits and to ensure an explicit save won the race while we captured.
		const fresh = await readSetup();
		if (!fresh) return;
		const finalMatches = findBookmarksByDomain(fresh.cards, [
			expectedUrl,
			tab.url ?? "",
		]);
		if (finalMatches.length === 0) return;
		const matchIds = new Set(finalMatches.map((card) => card.id));
		let changed = false;

		for (const card of fresh.cards) {
			if (!matchIds.has(card.id) || card.thumbId) continue;
			card.thumbId = thumbId;
			card.capturedAt = capturedAt;
			if (!card.favicon && tab.favIconUrl) card.favicon = tab.favIconUrl;
			changed = true;
		}

		if (!changed || refreshRunning) return;
		await writeSetup(fresh);
		persisted = true;
	} finally {
		const navigationChanged =
			navigationGenerations.get(tabId) !== navigationGeneration;
		if (thumbId && !persisted) await deletePendingThumbnail(thumbId);
		if (persisted) recentThumbnailAttempts.delete(expectedKey);
		const current = inFlightThumbnailCaptures.get(tabId);
		if (
			current?.expectedKey === expectedKey &&
			current.navigationGeneration === navigationGeneration
		) {
			inFlightThumbnailCaptures.delete(tabId);
		}
		inFlightThumbnailKeys.delete(expectedKey);
		if (navigationGenerations.get(tabId) === navigationGeneration) {
			navigationStartUrls.delete(tabId);
		}
		if (navigationChanged) {
			void ext.tabs
				.get(tabId)
				.then((currentTab) => {
					if (currentTab.active && currentTab.status === "complete") {
						queueMissingThumbnailCapture(tabId, currentTab, currentTab.url);
					}
				})
				.catch(() => undefined);
		}
	}
}

// ── Thumbnail refresh queue (single + batch) ─────────────────────────────
//
// A user-initiated best-effort background operation: pages load in inactive
// tabs inside one reused normal window, spaced REFRESH_THROTTLE_MS apart
// (well inside the platform's 2 captures/second quota).
//
// Keep-alive: every loop iteration calls extension APIs (tabs.update,
// storage.session.set, captureVisibleTab, runtime.sendMessage), and since
// Chrome 110 each such call resets the service worker's 30-second idle
// timer — the worker stays alive for the whole batch without any artificial
// heartbeat. If the worker still dies (crash, 5-minute task cap), the batch
// state persisted in chrome.storage.session lets the next worker start
// resume exactly the remaining cards (see resumeRefreshBatchIfNeeded).

let refreshRunning = false;
let refreshCancelRequested = false;
let refreshHiddenWindowId: number | null = null;
const refreshHiddenTabIds = new Set<number>();
const refreshCaptureWindowIds = new Set<number>();
const refreshWaitCancelers = new Set<() => void>();
const refreshFocusEventLog: Array<{ sequence: number; windowId: number }> = [];
let refreshFocusEventSequence = 0;
let refreshFocusRevision = 0;
let refreshLastNonCaptureWindowId: number | null = null;
let refreshLiveState: RefreshBatchState | null = null;
/** Set only while the focusedTab fallback is intentionally focusing the lane. */
let refreshFocusFallbackWindowId: number | null = null;

function sleep(ms: number): Promise<void> {
	if (refreshCancelRequested) return Promise.resolve();
	return new Promise<void>((resolve) => {
		const finish = () => {
			clearTimeout(timer);
			refreshWaitCancelers.delete(finish);
			resolve();
		};
		const timer = setTimeout(finish, ms);
		refreshWaitCancelers.add(finish);
	});
}

async function getFocusedWindowId(): Promise<number | null> {
	try {
		const windows = await ext.windows.getAll({ populate: false });
		return windows.find((window) => window.focused)?.id ?? null;
	} catch {
		return null;
	}
}

/**
 * A background-mechanism lane window must never keep focus. Chrome can run a
 * fresh-window activation (~0.6-1s after create) and un-minimize it; catch the
 * focus event, re-minimize the lane only if it is actually not minimized, and
 * hand focus back to the user's last non-capture window when Chrome reports
 * the lane as the focused window. Spurious events on an already-minimized lane
 * are ignored, so this can never ping-pong.
 */
async function guardBackgroundCaptureFocus(windowId: number): Promise<void> {
	const live = refreshLiveState;
	const backgroundMechanism =
		live?.captureMechanism === "debugger" ||
		live?.captureMechanism === "tabCapture";
	if (
		!live ||
		live.captureSurface !== "window" ||
		!backgroundMechanism ||
		live.captureWindowId !== windowId ||
		refreshFocusFallbackWindowId === windowId
	) {
		return;
	}
	try {
		const win = await ext.windows.get(windowId);
		if ((win as { state?: string }).state !== "minimized") {
			await ext.windows
				.update(windowId, { state: "minimized" })
				.catch(() => undefined);
		}
		const restoreWindowId = refreshLastNonCaptureWindowId;
		if (restoreWindowId === null || restoreWindowId === windowId) return;
		if ((await getFocusedWindowId()) === windowId) {
			await ext.windows
				.update(restoreWindowId, { focused: true })
				.catch(() => undefined);
		}
	} catch {
		// The lane window may already be gone with the batch.
	}
}

/**
 * Restore only when the capture window is still focused. If a focus event
 * arrived during our activation, prefer that newer window (or relinquish
 * focus) rather than pulling the user back to a stale window id.
 */
async function restoreFocusAfterCaptureActivation(
	captureWindowId: number,
	previousWindowId: number | null,
	focusRevisionBefore: number,
): Promise<void> {
	if ((await getFocusedWindowId()) !== captureWindowId) return;
	const targetWindowId =
		refreshFocusRevision === focusRevisionBefore
			? previousWindowId
			: refreshLastNonCaptureWindowId;
	if (targetWindowId === captureWindowId) return;
	if (targetWindowId !== null) {
		try {
			const target = await ext.windows.get(targetWindowId);
			if (target.state !== "minimized") {
				if ((await getFocusedWindowId()) !== captureWindowId) return;
				await ext.windows.update(targetWindowId, { focused: true });
				return;
			}
		} catch {
			// The prior window may have closed while the page loaded.
		}
	}
	try {
		if ((await getFocusedWindowId()) === captureWindowId) {
			await ext.windows.update(captureWindowId, { focused: false });
		}
	} catch {
		// Best effort; capture still works if the window manager denies focus.
	}
}

async function readRefreshState(): Promise<RefreshBatchState> {
	if (refreshRunning && refreshLiveState) return refreshLiveState;
	try {
		const data = await ext.storage.session.get(REFRESH_SESSION_KEY);
		const raw = data[REFRESH_SESSION_KEY] as unknown;
		if (isResumableRefreshState(raw)) {
			return { ...emptyRefreshState(), ...(raw as RefreshBatchState) };
		}
	} catch {
		// Session storage unavailable — run without resume support.
	}
	return emptyRefreshState();
}

async function writeRefreshState(state: RefreshBatchState): Promise<void> {
	state.lastActivityAt = Date.now();
	refreshLiveState = state;
	try {
		await ext.storage.session.set({ [REFRESH_SESSION_KEY]: state });
	} catch {
		// Best-effort: the batch continues in memory without resume support.
	}
}

async function clearRefreshState(): Promise<void> {
	refreshLiveState = null;
	try {
		await ext.storage.session.remove(REFRESH_SESSION_KEY);
	} catch {
		// Best-effort.
	}
}

/** Progress reaches the newtab UI as events; a closed newtab just drops them. */
function emitRefreshProgress(event: RefreshProgressEvent): void {
	try {
		const result = ext.runtime.sendMessage(event) as unknown;
		if (result && typeof (result as Promise<unknown>).catch === "function") {
			(result as Promise<unknown>).catch(() => undefined);
		}
	} catch {
		// No receiver (newtab closed) — the batch continues regardless.
	}
}

function refreshProgressBase(state: RefreshBatchState): RefreshProgressEvent {
	const finished = new Set([...state.doneIds, ...state.failedIds]);
	const activeSite = state.activeCardId
		? state.sites[state.activeCardId]
		: undefined;
	return {
		type: "refresh:progress",
		status: "capturing",
		total: state.cardIds.length,
		completed: finished.size,
		updated: state.doneIds.length,
		failed: state.failedIds.length,
		currentCardId: state.activeCardId ?? undefined,
		currentUrl: activeSite?.url,
		currentTitle: activeSite?.title,
		queuedIds: state.cardIds.filter((cardId) => !finished.has(cardId)),
		recent: state.cardIds.flatMap((cardId) => {
			if (!finished.has(cardId)) return [];
			const site = state.sites[cardId];
			return site ? [{ cardId, ...site }] : [];
		}),
	};
}

async function loadRefreshTabState(tabId: number) {
	return ext.tabs.get(tabId).catch(() => null);
}

function normalizeRefreshUrl(url: string): string {
	try {
		return new URL(url).href;
	} catch {
		return url;
	}
}

/**
 * Resolve true once the lane tab is showing the newly requested page and has
 * finished loading. Requires either an observed in-flight state (`loading` /
 * non-complete) or positive evidence the tab moved to the requested/redirected
 * URL — a cached page that loads between listener registration and the first
 * poll still resolves. A stale `complete` carrying the PREVIOUS URL is never
 * accepted. Timeout, removal, or cancellation resolve false.
 */
async function waitForRefreshTabComplete(
	tabId: number,
	timeoutMs: number,
	requestedUrl: string,
	previousUrl: string | null,
): Promise<boolean> {
	if (refreshCancelRequested) return false;
	const wanted = normalizeRefreshUrl(requestedUrl);
	return new Promise((resolve) => {
		let settled = false;
		let sawLoading = false;
		let timer: ReturnType<typeof setTimeout> | null = null;
		let poll: ReturnType<typeof setInterval> | null = null;
		let stableTimer: ReturnType<typeof setTimeout> | null = null;
		const finish = (loaded: boolean): void => {
			if (settled) return;
			settled = true;
			if (timer !== null) clearTimeout(timer);
			if (poll !== null) clearInterval(poll);
			if (stableTimer !== null) clearTimeout(stableTimer);
			refreshWaitCancelers.delete(cancel);
			try {
				ext.tabs.onUpdated.removeListener(listener);
			} catch {
				// Listener already gone.
			}
			resolve(loaded);
		};
		const cancel = (): void => finish(false);
		const accepted = (tab: { status?: string; url?: string }): boolean => {
			if (tab.status !== "complete") return false;
			const url = tab.url ?? "";
			const atTarget = !!url && url === wanted;
			const movedOffPrevious = previousUrl !== null && url !== previousUrl;
			return sawLoading || atTarget || movedOffPrevious;
		};
		const checkStable = (): void => {
			stableTimer = null;
			if (settled) return;
			void loadRefreshTabState(tabId).then((tab) => {
				if (settled) return;
				if (!tab) {
					finish(false);
					return;
				}
				if (accepted(tab)) finish(true);
				else if (tab.status !== "complete") sawLoading = true;
				// Otherwise the page went back to loading/changed while we
				// checked (multi-hop redirect or client reload): keep waiting.
			});
		};
		const inspect = (tab: { status?: string; url?: string } | null): void => {
			if (settled) return;
			if (!tab) {
				finish(false);
				return;
			}
			if (tab.status !== "complete") {
				sawLoading = true;
				return;
			}
			if (!accepted(tab)) return;
			// A multi-hop redirect / client reload shows a transient complete
			// between loads; require it to hold for 400ms before accepting.
			if (stableTimer === null) stableTimer = setTimeout(checkStable, 400);
		};
		const listener = (
			updatedTabId: number,
			changeInfo: { status?: string },
		): void => {
			if (updatedTabId !== tabId) return;
			if (changeInfo.status === "loading") sawLoading = true;
			if (changeInfo.status === "complete") {
				void loadRefreshTabState(tabId).then(inspect);
			}
		};
		try {
			ext.tabs.onUpdated.addListener(listener);
		} catch {
			finish(false);
			return;
		}
		refreshWaitCancelers.add(cancel);
		timer = setTimeout(() => finish(false), timeoutMs);
		const check = (): void => {
			void loadRefreshTabState(tabId).then(inspect);
		};
		poll = setInterval(check, 120);
		check();
	});
}

function refreshAnchorUrl(state: RefreshBatchState): string | null {
	return state.captureOwnerToken
		? `${ext.runtime.getURL("/capture.html")}#${state.captureOwnerToken}`
		: null;
}

/** Session IDs can be stale/reused. Only our inert token-bearing anchor
 * authorizes adopting or closing a window; never a dashboard or user tab. */
async function getOwnedRefreshWindow(state: RefreshBatchState) {
	if (state.captureWindowId == null || state.captureAnchorTabId == null)
		return null;
	const anchorUrl = refreshAnchorUrl(state);
	if (!anchorUrl) return null;
	const window = await ext.windows
		.get(state.captureWindowId, { populate: true })
		.catch(() => null);
	return window?.tabs?.some(
		(tab) => tab.id === state.captureAnchorTabId && tab.url === anchorUrl,
	)
		? window
		: null;
}

/** Reuse one normal capture window for the batch; recreate it if it died. */
async function ensureRefreshWindow(
	state: RefreshBatchState,
): Promise<{ windowId: number; tabId: number }> {
	// The token is persisted before creation. If the worker died between
	// creating an anchor and saving its IDs, recover by marker, never by ID.
	if (state.captureOwnerToken && state.captureAnchorTabId == null) {
		const marker = refreshAnchorUrl(state);
		const anchor = (await ext.tabs.query({})).find((tab) => tab.url === marker);
		if (anchor?.id !== undefined) {
			state.captureWindowId = anchor.windowId;
			state.captureAnchorTabId = anchor.id;
			// Lane tab is (re)created below; the anchor is never navigated.
		}
	}
	const preferredWindowId = state.captureWindowId ?? refreshHiddenWindowId;
	if (preferredWindowId !== null && preferredWindowId !== undefined) {
		try {
			const existing = await getOwnedRefreshWindow(state);
			if (!existing) throw new Error("window: ownership lost");
			const tabs = existing.tabs ?? [];
			const ownTabs = tabs.filter(
				(tab) =>
					tab.id === state.captureAnchorTabId ||
					tab.id === state.captureTabId ||
					(tab.openerTabId === state.captureAnchorTabId &&
						isThumbnailCaptureUrl(tab.url ?? "")),
			);
			if (state.captureSurface !== "tabs" && ownTabs.length !== tabs.length)
				throw new Error("window: user adopted capture window");
			// The lane is ONE tab navigated per card. Reuse the persisted
			// lane tab, adopt an opener-linked survivor from a crashed
			// worker, otherwise create the lane exactly once for the batch.
			let laneTab =
				ownTabs.find((tab) => tab.id === state.captureTabId) ??
				ownTabs.find(
					(tab) =>
						tab.id !== state.captureAnchorTabId &&
						tab.openerTabId === state.captureAnchorTabId,
				);
			if (laneTab?.id === undefined) {
				const createdLane = await ext.tabs.create({
					windowId: preferredWindowId,
					url: "about:blank",
					active: false,
					openerTabId: state.captureAnchorTabId ?? undefined,
				});
				if (createdLane.id === undefined)
					throw new Error("window: capture lane denied");
				laneTab = createdLane;
			}
			if (laneTab?.id === undefined)
				throw new Error("window: capture lane denied");
			const laneTabId = laneTab.id;
			refreshHiddenWindowId = preferredWindowId;
			if (state.captureSurface !== "tabs")
				refreshCaptureWindowIds.add(preferredWindowId);
			// A recovered Chrome lane window must be minimized again (a worker
			// death can leave it restored) and its lane tab activated in place.
			if (
				state.captureSurface === "window" &&
				(existing as { state?: string }).state !== "minimized"
			) {
				await ext.windows
					.update(preferredWindowId, { state: "minimized" })
					.catch(() => undefined);
			}
			for (const tab of ownTabs) {
				if (tab.id !== undefined) refreshHiddenTabIds.add(tab.id);
			}
			refreshHiddenTabIds.add(laneTabId);
			state.captureWindowId = preferredWindowId;
			state.captureTabId = laneTabId;
			if (
				state.pendingCaptureTabId !== null &&
				state.pendingCaptureTabId !== undefined &&
				!tabs.some((tab) => tab.id === state.pendingCaptureTabId)
			) {
				state.pendingCaptureTabId = null;
			}
			await writeRefreshState(state);
			if (state.captureMechanism === "debugger") {
				// Re-attach if the lane tab was recreated or a worker restart
				// dropped the previous debugger session (never activates the tab).
				await attachRefreshDebugger(laneTabId).catch(() => false);
			}
			return { windowId: preferredWindowId, tabId: laneTabId };
		} catch {
			// The worker or user may have closed the previously owned window.
		}
		refreshCaptureWindowIds.delete(preferredWindowId);
		refreshHiddenWindowId = null;
		state.captureWindowId = null;
		state.captureTabId = null;
		state.pendingCaptureTabId = null;
		state.laneReturnTabId = null;
		state.laneReturnWindowId = null;
	}

	const focusEventCursor = refreshFocusEventSequence;
	const focusedBefore = await getFocusedWindowId();
	state.captureOwnerToken = uid();
	const anchorUrl = refreshAnchorUrl(state);
	if (!anchorUrl) throw new Error("window: missing capture owner");
	if (
		state.captureMechanism === "tabCapture" ||
		state.captureMechanism === "debugger"
	) {
		// Lane tabs in the user's last-focused window — NO secondary window is
		// ever created. Firefox captures with tabs.captureTab (directly or via
		// the anchor-page bridge); Chrome captures with chrome.debugger
		// Page.captureScreenshot (attach once per lane tab). Neither activates
		// or focuses the lane tab or the window, so the refresh is invisible
		// and keeps working while another app has focus or the browser is
		// minimized. The user's previous tab is restored on release.
		state.captureSurface = "tabs";
		await writeRefreshState(state);
		let host: { id?: number } | undefined;
		try {
			host = await ext.windows.getLastFocused({ windowTypes: ["normal"] });
		} catch {
			host = (await ext.windows.getAll({ populate: false })).find(
				(window) => window.type === "normal",
			);
		}
		if (host?.id === undefined) throw new Error("window: no browser window");
		const anchor = await ext.tabs.create({
			windowId: host.id,
			url: anchorUrl,
			active: false,
		});
		if (anchor.id === undefined)
			throw new Error("window: capture anchor denied");
		const returnTab = (
			await ext.tabs.query({ active: true, windowId: host.id })
		).find((tab) => tab.id !== undefined && tab.id !== anchor.id);
		const lane = await ext.tabs.create({
			windowId: host.id,
			url: "about:blank",
			active: false,
			openerTabId: anchor.id,
		});
		if (lane.id === undefined)
			throw new Error("window: capture lane denied");
		refreshHiddenWindowId = host.id;
		refreshHiddenTabIds.add(anchor.id);
		refreshHiddenTabIds.add(lane.id);
		state.captureWindowId = host.id;
		state.captureAnchorTabId = anchor.id;
		state.captureTabId = lane.id;
		state.pendingCaptureTabId = null;
		state.laneReturnTabId = returnTab?.id ?? null;
		state.laneReturnWindowId = host.id;
		await writeRefreshState(state);
		if (state.captureMechanism === "debugger") {
			await attachRefreshDebugger(lane.id).catch(() => false);
		}
		return { windowId: host.id, tabId: lane.id };
	}
	state.captureSurface = "window";
	await writeRefreshState(state);
	const created = await ext.windows.create({
		...REFRESH_WINDOW_GEOMETRY,
		url: anchorUrl,
	});
	if (!created || created.id === undefined)
		throw new Error("window: capture window denied");
	refreshHiddenWindowId = created.id;
	refreshCaptureWindowIds.add(created.id);
	// Chromium rejects/ignores state:"minimized" at create and raises a fresh
	// unfocused window ~0.6-0.8s after its first page paints. Minimizing
	// after REFRESH_LANE_ARM_MS (anchor page still loading) keeps the window
	// minimized for the rest of the batch with no focus steal; verified on
	// Chromium 153: 0 focus events for the lane window across the batch.
	await sleep(REFRESH_LANE_ARM_MS);
	await ext.windows
		.update(created.id, { state: "minimized" })
		.catch(() => undefined);
	// If the creation-time activation still won the race on a slow machine,
	// hand focus back to the user's window immediately — once per batch.
	let restoreWindowId = focusedBefore;
	for (const event of refreshFocusEventLog) {
		if (
			event.sequence > focusEventCursor &&
			event.windowId >= 0 &&
			event.windowId !== created.id
		) {
			restoreWindowId = event.windowId;
		}
	}
	await restoreFocusAfterCaptureActivation(
		created.id,
		restoreWindowId,
		refreshFocusRevision,
	);

	const tab = created.tabs?.[0];
	let tabId = tab?.id;
	if (tabId === undefined) {
		const fresh = await ext.tabs.query({ windowId: created.id });
		tabId = fresh[0]?.id;
	}
	if (tabId === undefined) throw new Error("capture tab denied");
	const lane = await ext.tabs.create({
		windowId: created.id,
		url: "about:blank",
		active: false,
		openerTabId: tabId,
	});
	if (lane.id === undefined) throw new Error("capture tab denied");
	refreshHiddenTabIds.add(tabId);
	refreshHiddenTabIds.add(lane.id);
	// The lane tab stays INACTIVE for the whole batch: activating a tab inside
	// the minimized lane window can make Chrome restore/focus the window. The
	// debugger screenshot (with a running screencast) captures the inactive
	// tab at the same speed (~0.3s).
	state.captureWindowId = created.id;
	state.captureAnchorTabId = tabId;
	state.captureTabId = lane.id;
	state.pendingCaptureTabId = null;
	await writeRefreshState(state);
	return { windowId: created.id, tabId: lane.id };
}

/**
 * Point the single capture lane tab at the next card's page. The lane tab
 * is created once per batch (see ensureRefreshWindow) and reused for every
 * card — never a fresh tab per item. A lane tab the user/browser closed or
 * discarded is recreated/revived here; tabs.update({url}) reloads a
 * discarded tab.
 */
async function navigateCaptureLaneTab(
	state: RefreshBatchState,
	windowId: number,
	url: string,
): Promise<number> {
	const laneId = state.captureTabId;
	const lane =
		laneId !== null && laneId !== undefined
			? await ext.tabs.get(laneId).catch(() => null)
			: null;
	let targetTabId: number;
	if (!lane || lane.id === undefined || lane.windowId !== windowId) {
		const created = await ext.tabs.create({
			windowId,
			url: "about:blank",
			active: false,
			openerTabId: state.captureAnchorTabId ?? undefined,
		});
		if (created.id === undefined)
			throw new Error("navigate: capture lane denied");
		targetTabId = created.id;
		state.captureTabId = targetTabId;
	} else {
		targetTabId = lane.id;
	}
	refreshHiddenTabIds.add(targetTabId);
	state.pendingCaptureTabId = null;
	state.pendingTarget = null;
	await writeRefreshState(state);
	await ext.tabs.update(targetTabId, { url });
	return targetTabId;
}

/** Supported fast path: no new window and no activation for an already-active page. */
async function findActiveRefreshTarget(
	url: string,
	ownedWindowId?: number | null,
) {
	let requestedUrl: string;
	try {
		requestedUrl = new URL(url).href;
	} catch {
		return undefined;
	}
	const tabs = await ext.tabs.query({ active: true });
	return tabs.find(
		(tab) =>
			tab.id !== undefined &&
			tab.windowId !== ownedWindowId &&
			!refreshHiddenTabIds.has(tab.id) &&
			tab.status === "complete" &&
			tab.url === requestedUrl,
	);
}

async function releaseRefreshSurface(state: RefreshBatchState): Promise<void> {
	// Detach the debugger before the lane tab/window disappears so Chrome drops
	// the infobar and stops the hidden screencast immediately.
	await detachRefreshDebugger(state.captureTabId);
	const owned = await getOwnedRefreshWindow(state);
	if (!owned) return;
	const tabs = owned.tabs ?? [];
	const ownTabs = tabs.filter(
		(tab) =>
			(tab.id === state.captureAnchorTabId &&
				tab.url === refreshAnchorUrl(state)) ||
			tab.id === state.captureTabId ||
			(tab.openerTabId === state.captureAnchorTabId &&
				isThumbnailCaptureUrl(tab.url ?? "")),
	);
	if (
		state.captureSurface === "window" &&
		ownTabs.length === tabs.length &&
		owned.id !== undefined
	) {
		await ext.windows.remove(owned.id).catch(() => undefined);
		return;
	}
	// A containing Firefox window (or a Chrome window adopted by the user)
	// is never ours. Remove only our opener-linked web tabs and inert anchor.
	for (const tab of ownTabs.reverse()) {
		if (tab.id !== undefined)
			await ext.tabs.remove(tab.id).catch(() => undefined);
	}
	if (state.captureSurface === "tabs") {
		// The lane lived in the user's window and held its active tab for the
		// batch; put the user's previous tab back in front INSIDE that window.
		// Never focus the window: the user may have switched to another app
		// while the invisible captureTab lane kept working in the background.
		if (state.laneReturnTabId !== null && state.laneReturnTabId !== undefined) {
			await ext.tabs
				.update(state.laneReturnTabId, { active: true })
				.catch(() => undefined);
		}
	}
}

async function closeRefreshWindow(): Promise<void> {
	try {
		if (refreshLiveState) await releaseRefreshSurface(refreshLiveState);
	} finally {
		refreshHiddenTabIds.clear();
		if (refreshHiddenWindowId !== null)
			refreshCaptureWindowIds.delete(refreshHiddenWindowId);
		refreshHiddenWindowId = null;
	}
}

async function discardRefreshState(state: RefreshBatchState): Promise<void> {
	const windowId = state.captureWindowId;
	if (windowId !== null && windowId !== undefined) {
		refreshCaptureWindowIds.delete(windowId);
		if (refreshHiddenWindowId === windowId) refreshHiddenWindowId = null;
		try {
			await releaseRefreshSurface(state);
		} catch {
			// The window may have closed with the browser already.
		}
	}
	await clearRefreshState();
}

interface RefreshStartResult {
	accepted: boolean;
	reason?: "already-running" | "needs-permission" | "empty";
	total?: number;
}

/**
 * Validate and launch a batch. The caller MUST have claimed `refreshRunning`
 * synchronously (see handleRefreshMessage) so two rapid starts can never
 * both enter. Resolves as soon as the batch is accepted — the capture loop
 * runs detached and reports through progress events, never through this
 * response. (Awaiting the loop here once froze the UI: the client's
 * optimistic beginLocal ran after completion and clobbered live progress.)
 */
async function startRefreshBatch(
	requestedIds: string[],
	resumeFrom?: RefreshBatchState,
): Promise<RefreshStartResult> {
	const snapshot = await readSetup();
	if (!snapshot) {
		if (resumeFrom) await discardRefreshState(resumeFrom);
		refreshRunning = false;
		return { accepted: false, reason: "empty" };
	}
	const snapshotById = new Map(snapshot.cards.map((card) => [card.id, card]));
	const candidates = [...new Set(requestedIds)].filter((id) => {
		const card = snapshotById.get(id);
		return !!card && isThumbnailCaptureUrl(card.url);
	});
	if (candidates.length === 0 && !resumeFrom) {
		refreshRunning = false;
		return { accepted: false, reason: "empty" };
	}

	// A manual refresh has the user's gesture behind it, but the capture
	// itself still needs the consented <all_urls> grant — the same gate the
	// auto-capture path uses. Fail loud (not silent): the UI offers the
	// Settings consent flow.
	if (!(await hasThumbnailCapturePermission())) {
		if (resumeFrom) await discardRefreshState(resumeFrom);
		refreshRunning = false;
		emitRefreshProgress({
			type: "refresh:progress",
			status: "needs-permission",
			total: candidates.length,
			completed: 0,
			updated: 0,
			failed: 0,
		});
		return { accepted: false, reason: "needs-permission" };
	}

	const alreadyDone = new Set(resumeFrom?.doneIds ?? []);
	const alreadyFailed = new Set(resumeFrom?.failedIds ?? []);
	const state: RefreshBatchState = {
		status: "running",
		cardIds: resumeFrom?.cardIds.length ? [...resumeFrom.cardIds] : candidates,
		doneIds: [...alreadyDone],
		failedIds: [...alreadyFailed],
		sites: { ...(resumeFrom?.sites ?? {}) },
		startedAt: resumeFrom?.startedAt ?? Date.now(),
		activeCardId: resumeFrom?.activeCardId ?? null,
		captureWindowId: resumeFrom?.captureWindowId ?? null,
		captureAnchorTabId: resumeFrom?.captureAnchorTabId ?? null,
		captureOwnerToken: resumeFrom?.captureOwnerToken ?? null,
		captureSurface: resumeFrom?.captureSurface,
		captureMechanism: resumeFrom?.captureMechanism ?? initialCaptureMechanism(),
		captureTabId: resumeFrom?.captureTabId ?? null,
		pendingCaptureTabId: resumeFrom?.pendingCaptureTabId ?? null,
		pendingTarget: resumeFrom?.pendingTarget ?? null,
		laneReturnTabId: resumeFrom?.laneReturnTabId ?? null,
		laneReturnWindowId: resumeFrom?.laneReturnWindowId ?? null,
	};
	if (state.captureWindowId != null) {
		refreshHiddenWindowId = state.captureWindowId;
		// Window ids are reused across browser restarts, so the surface is
		// registered only after the token-bearing anchor proves ownership.
		// ensureRefreshWindow re-verifies and re-registers on arrival anyway.
		if (state.captureSurface === "window") {
			const owned = await getOwnedRefreshWindow(state).catch(() => null);
			if (owned?.id !== undefined) refreshCaptureWindowIds.add(owned.id);
		}
	}
	const queue = state.cardIds.filter(
		(id) => !alreadyDone.has(id) && !alreadyFailed.has(id),
	);
	if (queue.length === 0) {
		await discardRefreshState(state);
		refreshRunning = false;
		emitRefreshProgress({ ...refreshProgressBase(state), status: "done" });
		return { accepted: true, total: state.cardIds.length };
	}

	await writeRefreshState(state);
	emitRefreshProgress({ ...refreshProgressBase(state), status: "started" });

	// Detached: progress (and the terminal done/cancelled) flows back as
	// events. The loop owns clearing `refreshRunning` in its finally.
	void runRefreshLoop(state, queue, snapshotById).catch(() => undefined);
	return { accepted: true, total: state.cardIds.length };
}

type RefreshAttemptOutcome =
	| { kind: "done" }
	| { kind: "cancelled" }
	| {
			kind: "failed";
			reason: string;
			retryable: boolean;
			concurrentChange: boolean;
	  };

/**
 * Drop a capture surface whose creation/recovery failed so the next attempt
 * (or the next card) builds a fresh one instead of inheriting the broken
 * IDs. The provably-owned window/tabs are released first; an adopted or
 * already-gone window is left alone.
 */
async function resetRefreshSurface(state: RefreshBatchState): Promise<void> {
	const windowId = state.captureWindowId;
	try {
		await releaseRefreshSurface(state);
	} catch {
		// Best effort: the surface fields are cleared below regardless.
	}
	if (windowId !== null && windowId !== undefined) {
		refreshCaptureWindowIds.delete(windowId);
		if (refreshHiddenWindowId === windowId) refreshHiddenWindowId = null;
	}
	state.captureWindowId = null;
	state.captureAnchorTabId = null;
	state.captureTabId = null;
	state.pendingCaptureTabId = null;
	state.captureOwnerToken = null;
	state.captureSurface = undefined;
	state.laneReturnTabId = null;
	state.laneReturnWindowId = null;
}

/**
 * Pause the queue while the browser has no focused window (any other app
 * over the browser). Progress is preserved in the persisted batch state;
 * the wait ends when any browser window regains focus, on cancel, or at
 * the pause timeout. Focus is never stolen while paused — the capture
 * loop's normal focus step runs only after this returns.
 */
async function waitForCaptureWindowFocus(
	state: RefreshBatchState,
	cardId: string,
): Promise<boolean> {
	console.info(`[refresh] paused waiting for browser focus card=${cardId}`);
	emitRefreshProgress({
		...refreshProgressBase(state),
		status: "paused",
		currentCardId: cardId,
		currentUrl: state.sites[cardId]?.url,
		currentTitle: state.sites[cardId]?.title,
	});
	const deadline = Date.now() + REFRESH_FOCUS_PAUSE_TIMEOUT_MS;
	let polls = 0;
	while (!refreshCancelRequested && Date.now() < deadline) {
		await sleep(REFRESH_FOCUS_POLL_MS);
		polls += 1;
		if (polls % 120 === 0) await writeRefreshState(state);
		if ((await getFocusedWindowId()) !== null) return true;
	}
	return false;
}

/**
 * One attempt at refreshing one card: load its page in the capture surface,
 * capture it, and commit the thumbnail under the same card guards as before
 * (a concurrent edit/delete/reset always wins over the screenshot). The
 * caller owns retry/backoff and failure marking; this function owns tab
 * cleanup for the attempt through its finally.
 */
async function attemptRefreshCard(
	state: RefreshBatchState,
	card: { id: string; title: string; url: string; thumbId: string | null },
	cardId: string,
	captureResetGeneration: number,
	snapshotById: Map<string, { id: string; title: string; url: string }>,
): Promise<RefreshAttemptOutcome> {
	// `stage` names the exact failure point for user-visible diagnosis.
	let stage = "window";
	let targetTabId: number | null = null;
	let previousUrlBeforeNavigate: string | null = null;
	let borrowedTarget = false;
	let newThumbId: string | null = null;
	let imageCommitted = false;
	// Focus bookkeeping: when this attempt focuses the capture window, the
	// finally restores the user's previous window after the capture.
	let focusedWindowId: number | null = null;
	let focusRestoreTarget: number | null = null;
	let focusRevisionBeforeFocus: number | undefined;
	// Chrome lane window is owned: minimized between captures, un-minimized
	// only for the capture instant. Borrowed/user windows are never minimized.
	let laneOwnsWindow = false;
	let unminimizedLaneWindow = false;
	const mechanism = state.captureMechanism ?? initialCaptureMechanism();
	const usesBackgroundCapture =
		mechanism === "debugger" || mechanism === "tabCapture";
	try {
		// Background mechanisms reuse their own lane tab only. Borrowing the
		// user's active tab would attach the debugger (and its infobar) to a tab
		// they are looking at, or activate/capture their tab instead of ours.
		const existing = usesBackgroundCapture
			? undefined
			: await findActiveRefreshTarget(card.url, state.captureWindowId);
		let windowId: number;
		if (existing?.id !== undefined) {
			windowId = existing.windowId;
			targetTabId = existing.id;
			borrowedTarget = true;
		} else {
			const owned = await ensureRefreshWindow(state);
			windowId = owned.windowId;
			laneOwnsWindow = state.captureSurface === "window";
			stage = "navigate";
			const previousLaneUrl =
				(await loadRefreshTabState(owned.tabId))?.url ?? null;
			targetTabId = await navigateCaptureLaneTab(state, windowId, card.url);
			previousUrlBeforeNavigate = previousLaneUrl;
		}
		stage = "navigate";
		if (!borrowedTarget) {
			// A borrowed tab already shows the requested page; only navigated
			// tabs must prove they went through a load of the new URL.
			const loaded = await waitForRefreshTabComplete(
				targetTabId,
				REFRESH_NAVIGATION_TIMEOUT_MS,
				card.url,
				previousUrlBeforeNavigate,
			);
			if (refreshCancelRequested) {
				state.activeCardId = null;
				state.pendingCaptureTabId = null;
				await writeRefreshState(state);
				return { kind: "cancelled" };
			}
			if (!loaded) throw new Error("navigate: page load timed out");
		}
		await sleep(REFRESH_PAGE_SETTLE_MS);
		if (refreshCancelRequested) {
			state.activeCardId = null;
			state.pendingCaptureTabId = null;
			await writeRefreshState(state);
			return { kind: "cancelled" };
		}

		const targetTab = await ext.tabs.get(targetTabId);
		if (
			targetTab.windowId !== windowId ||
			!isThumbnailCaptureUrl(targetTab.url ?? "")
		) {
			throw new Error("navigate: target tab left the web page");
		}
		const beforeCaptureSetup = await readSetup();
		const beforeCaptureCard = beforeCaptureSetup?.cards.find(
			(entry) => entry.id === cardId,
		);
		if (!beforeCaptureCard) {
			throw new Error("state: card removed before capture");
		}
		if (
			!isRefreshTargetUnchanged(
				card.url,
				beforeCaptureCard.url,
				card.thumbId,
				beforeCaptureCard.thumbId,
			)
		) {
			throw new Error("state: card edited before capture");
		}

		// Capture discipline:
		// - Chrome debugger lane: Page.captureScreenshot on the inactive lane
		//   tab in the user's window (attached once per lane tab). No window is
		//   created/focused; the batch keeps running while another app has focus
		//   or the browser is minimized.
		// - Firefox tabCapture lane: tabs.captureTab on the inactive lane tab in
		//   the user's window (directly or via the anchor capture.html bridge).
		//   Invisible and focus-free in the same states.
		// - focusedTab fallback (no background mechanism for this browser/
		//   context, or Chrome's debugger was cancelled): focus the window,
		//   activate the lane tab, settle a frame, and ASSERT focused+active+
		//   complete+not-discarded before captureVisibleTab; focus loss PAUSES
		//   the queue (never per-item error floods). Firefox's tabCapture
		//   mechanism never reaches this path (see the throw below).
		stage = "capture";
		const captureTabId = targetTabId;
		let dataUrl: string | undefined;
		let usedBackgroundCapture = false;
		const laneReadyFor = async () => {
			// Bounded wait: a heavy page can start one more client-side load
			// (StackOverflow /questions, consent refreshes) right after settle.
			// Wait until complete instead of failing the attempt instantly.
			let laneNow = await ext.tabs.get(captureTabId).catch(() => null);
			const readyDeadline = Date.now() + 6000;
			while (Date.now() < readyDeadline && !refreshCancelRequested) {
				const ready =
					!!laneNow &&
					laneNow.windowId === windowId &&
					laneNow.status === "complete" &&
					laneNow.discarded !== true &&
					isThumbnailCaptureUrl(laneNow.url ?? "");
				if (ready) return laneNow;
				await sleep(150);
				laneNow = await ext.tabs.get(captureTabId).catch(() => null);
			}
			console.warn(
				`[refresh] lane-not-ready card=${cardId} tab=${captureTabId} window=${windowId} status=${laneNow?.status ?? "missing"} discarded=${laneNow?.discarded === true} url=${laneNow?.url ?? ""}`,
			);
			throw new Error("capture: target tab is not ready");
		};
		if (mechanism === "debugger" && !borrowedTarget) {
			const laneNow = await laneReadyFor();
			console.info(
				`[refresh] capture-ready(debugger) card=${cardId} tab=${captureTabId} window=${windowId} active=${laneNow?.active === true} status=${laneNow?.status ?? "missing"} url=${laneNow?.url ?? ""}`,
			);
			try {
				// Up to three shots: a blank/unpainted frame (tiny data URL) is
				// re-shot after a short pause so a throttled hidden page can finish
				// painting instead of committing a white rectangle.
				for (let shot = 0; shot < 3; shot += 1) {
					if (shot > 0) await sleep(900);
					dataUrl = await scheduleCapture(() =>
						captureDebuggerScreenshot(captureTabId),
					);
					if (!dataUrl?.startsWith("data:image")) break;
					if (dataUrl.length >= REFRESH_MIN_CAPTURE_CHARS || shot === 2) break;
				}
				usedBackgroundCapture = dataUrl?.startsWith("data:image") === true;
				console.info(
					`[refresh] capture-debugger card=${cardId} tab=${captureTabId} window=${windowId} ok=${usedBackgroundCapture} len=${dataUrl?.length ?? 0}`,
				);
				if (!usedBackgroundCapture) dataUrl = undefined;
			} catch (error) {
				console.warn(
					`[refresh] debugger capture failed card=${cardId}: ${error instanceof Error ? error.message : String(error)}`,
				);
				dataUrl = undefined;
			}
		}
		const tabCapturePrimary = mechanism === "tabCapture" && !borrowedTarget;
		if (!usedBackgroundCapture && tabCapturePrimary) {
			const laneNow = await laneReadyFor();
			console.info(
				`[refresh] capture-ready(tabCapture) card=${cardId} tab=${captureTabId} window=${windowId} active=${laneNow?.active === true} status=${laneNow?.status ?? "missing"} discarded=${laneNow?.discarded === true} url=${laneNow?.url ?? ""}`,
			);
			try {
				dataUrl = await scheduleCapture(() =>
					captureTabInPage(state, captureTabId, cardId),
				);
				usedBackgroundCapture = dataUrl?.startsWith("data:image") === true;
				if (!usedBackgroundCapture) dataUrl = undefined;
			} catch (error) {
				console.warn(
					`[refresh] tabCapture capture failed card=${cardId}: ${error instanceof Error ? error.message : String(error)}`,
				);
				dataUrl = undefined;
			}
		}
		if (!usedBackgroundCapture && mechanism === "tabCapture") {
			// Firefox's tabCapture lane is the invisibility guarantee: if a shot
			// fails, fail this attempt (the queue retries the item on a fresh
			// lane tab) instead of falling through to the focused path, which
			// would activate the lane tab inside the user's window and swap the
			// page they are looking at.
			throw new Error("capture: tabCapture failed");
		}
		if (!usedBackgroundCapture) {
			// Focused fallback path: focus the window, activate the lane tab,
			// settle a frame, and ASSERT focused+active+complete+not-discarded on
			// a fresh read before capturing; focus loss pauses instead of failing
			// the item. Previous focus returns in finally.
			let captureReady = false;
			let focusRounds = 0;
			while (!captureReady) {
				focusRounds += 1;
				const focusRevisionBeforeQuery = refreshFocusRevision;
				const focusedBefore = await getFocusedWindowId();
				const restoreTarget =
					refreshFocusRevision === focusRevisionBeforeQuery
						? focusedBefore
						: refreshLastNonCaptureWindowId;
				if (focusedBefore !== windowId) {
					focusRestoreTarget = restoreTarget;
					focusRevisionBeforeFocus = refreshFocusRevision;
					refreshFocusFallbackWindowId = windowId;
					await ext.windows
						.update(
							windowId,
							laneOwnsWindow
								? { state: "normal", focused: true }
								: { focused: true },
						)
						.catch(() => undefined);
					focusedWindowId = windowId;
					unminimizedLaneWindow = laneOwnsWindow;
				}
				await ext.tabs.update(targetTabId, { active: true });
				if (!borrowedTarget) {
					state.captureTabId = targetTabId;
					state.pendingCaptureTabId = null;
					await writeRefreshState(state);
				}
				await sleep(REFRESH_CAPTURE_FRAME_SETTLE_MS);
				if (refreshCancelRequested) {
					state.activeCardId = null;
					state.pendingCaptureTabId = null;
					await writeRefreshState(state);
					return { kind: "cancelled" };
				}
				const readyTab = await ext.tabs.get(targetTabId).catch(() => null);
				const readyWindow =
					typeof ext.windows.get === "function"
						? await ext.windows.get(windowId).catch(() => null)
						: null;
				const windowFocused = readyWindow
					? readyWindow.focused === true
					: (await getFocusedWindowId()) === windowId;
				captureReady =
					!!readyTab &&
					readyTab.windowId === windowId &&
					readyTab.active === true &&
					readyTab.status === "complete" &&
					readyTab.discarded !== true &&
					isThumbnailCaptureUrl(readyTab.url ?? "") &&
					windowFocused;
				console.info(
					`[refresh] capture-ready round=${focusRounds} card=${cardId} tab=${targetTabId} window=${windowId} focused=${windowFocused} active=${readyTab?.active === true} status=${readyTab?.status ?? "missing"} discarded=${readyTab?.discarded === true} url=${readyTab?.url ?? ""}`,
				);
				if (captureReady) break;
				if (!windowFocused) {
					const resumed = await waitForCaptureWindowFocus(state, cardId);
					if (refreshCancelRequested) {
						state.activeCardId = null;
						state.pendingCaptureTabId = null;
						await writeRefreshState(state);
						return { kind: "cancelled" };
					}
					if (!resumed) {
						throw new Error("capture: target tab is not ready");
					}
					continue;
				}
				if (focusRounds >= 2) {
					throw new Error("capture: target tab is not ready");
				}
			}
			dataUrl = await scheduleCapture(async () => {
				// Re-verify inside the lane: the throttle wait must not let an
				// activation change slip a different tab under the capture.
				const activeTabs = await ext.tabs.query({ active: true, windowId });
				if (activeTabs[0]?.id !== captureTabId)
					throw new Error("capture: target tab lost activation");
				return ext.tabs.captureVisibleTab(windowId, {
					format: "jpeg",
					quality: 82,
				});
			});
		}
		if (!dataUrl?.startsWith("data:image")) {
			throw new Error(
				`capture: empty result (len=${dataUrl?.length ?? 0})`,
			);
		}
		if (refreshCancelRequested) {
			state.activeCardId = null;
			state.pendingCaptureTabId = null;
			await writeRefreshState(state);
			return { kind: "cancelled" };
		}
		stage = "persist-image";
		newThumbId = await saveThumbnail(dataUrl);
		if (refreshCancelRequested) {
			state.activeCardId = null;
			state.pendingCaptureTabId = null;
			await writeRefreshState(state);
			return { kind: "cancelled" };
		}
		const tabAfterCapture = await ext.tabs
			.get(targetTabId)
			.catch(() => null);
		if (
			!tabAfterCapture ||
			tabAfterCapture.windowId !== windowId ||
			tabAfterCapture.discarded === true ||
			!isThumbnailCaptureUrl(tabAfterCapture.url ?? "") ||
			(!usedBackgroundCapture &&
				(tabAfterCapture.active !== true ||
					tabAfterCapture.status !== "complete"))
		) {
			// Background mechanisms intentionally tolerate a page-initiated
			// reload started between the shot and this check (status may be
			// "loading" again while the URL is still the same site); the frame
			// just saved is valid for this card.
			console.warn(
				`[refresh] post-capture-invalid card=${cardId} tab=${targetTabId} window=${windowId} status=${tabAfterCapture?.status ?? "missing"} discarded=${tabAfterCapture?.discarded === true} url=${tabAfterCapture?.url ?? ""}`,
			);
			throw new Error("capture: target changed during capture");
		}
		const capturedAt = Date.now();

		// Re-read at commit time and preserve the capture's reset generation.
		// These guards reject observed edits/deletes; storage.local has no CAS
		// and direct writers in other contexts are not an atomic transaction.
		stage = "persist-state";
		const fresh = await readSetup();
		const target = fresh?.cards.find((entry) => entry.id === cardId);
		if (!fresh || !target) {
			throw new Error("state: card removed during refresh");
		}
		if (
			!isRefreshTargetUnchanged(
				card.url,
				target.url,
				card.thumbId,
				target.thumbId,
			)
		) {
			throw new Error("state: card edited during refresh");
		}
		const previousThumbId = target.thumbId;
		target.thumbId = newThumbId;
		target.capturedAt = capturedAt;
		await writeSetupEnvelope(STORAGE_KEY, fresh, captureResetGeneration);
		imageCommitted = true;
		snapshotById.set(cardId, target);
		if (previousThumbId && previousThumbId !== newThumbId) {
			await deleteUnreferencedThumbnails([previousThumbId]).catch(
				() => undefined,
			);
		}
		if (!state.doneIds.includes(cardId)) state.doneIds.push(cardId);
		state.activeCardId = null;
		state.pendingCaptureTabId = null;
		state.sites[cardId] = {
			title: target.title,
			url: target.url,
			ok: true,
		};
		await writeRefreshState(state);
		emitRefreshProgress({
			...refreshProgressBase(state),
			status: "card-done",
			currentCardId: cardId,
			currentUrl: target.url,
			currentTitle: target.title,
		});
		return { kind: "done" };
	} catch (error) {
		if (refreshCancelRequested) {
			state.activeCardId = null;
			state.pendingCaptureTabId = null;
			await writeRefreshState(state);
			return { kind: "cancelled" };
		}
		const detail = error instanceof Error ? error.message : String(error);
		const reason = detail.startsWith(`${stage}:`)
			? detail
			: `${stage}: ${detail}`;
		const concurrentChange =
			/^state: card (?:removed|edited) (?:before capture|during refresh)$/.test(
				detail,
			);
		if (stage === "window") {
			// A failed surface must not condemn the rest of the batch: drop
			// it so the next attempt (or card) recreates a fresh one.
			await resetRefreshSurface(state);
		}
		state.activeCardId = null;
		state.pendingCaptureTabId = null;
		await writeRefreshState(state);
		return {
			kind: "failed",
			reason,
			retryable: !concurrentChange,
			concurrentChange,
		};
	} finally {
		if (newThumbId && !imageCommitted) {
			await deletePendingThumbnail(newThumbId);
		}
		// The lane tab is reused for the next card — never removed per item.
		// Focus returns to the user's previous window now that the capture
		// (or the failed attempt) is done.
		if (focusedWindowId !== null) {
			try {
				await restoreFocusAfterCaptureActivation(
					focusedWindowId,
					focusRestoreTarget,
					focusRevisionBeforeFocus ?? refreshFocusRevision,
				);
			} catch {
				// Best effort: focus restoration must not mask the outcome.
			}
			if (unminimizedLaneWindow) {
				// Back to minimized: the owned capture window stays out of
				// the user's way between captures (taskbar icon only).
				await ext.windows
					.update(focusedWindowId, { state: "minimized" })
					.catch(() => undefined);
			}
		}
		refreshFocusFallbackWindowId = null;
	}
}

async function runRefreshLoop(
	state: RefreshBatchState,
	queue: string[],
	snapshotById: Map<string, { id: string; title: string; url: string }>,
): Promise<void> {
	try {
		for (let index = 0; index < queue.length; index += 1) {
			const cardId = queue[index];
			if (refreshCancelRequested) break;

			// Refresh the card record before each page load. A deleted or
			// invalid card is a completed failure, not a stale queue entry.
			const live = await readSetup();
			const captureResetGeneration = getResetGeneration();
			const card = live?.cards.find((entry) => entry.id === cardId);
			const known = snapshotById.get(cardId);
			if (!card || !isThumbnailCaptureUrl(card.url)) {
				const reason = card
					? "validate: unsupported URL"
					: "state: card removed";
				if (!state.failedIds.includes(cardId)) state.failedIds.push(cardId);
				state.activeCardId = null;
				state.pendingCaptureTabId = null;
				state.sites[cardId] = {
					title: known?.title ?? card?.title ?? cardId,
					url: known?.url ?? card?.url ?? "",
					ok: false,
					error: reason,
				};
				await writeRefreshState(state);
				emitRefreshProgress({
					...refreshProgressBase(state),
					status: "card-failed",
					currentCardId: cardId,
					currentUrl: state.sites[cardId].url,
					currentTitle: state.sites[cardId].title,
				});
				continue;
			}

			state.activeCardId = cardId;
			state.sites[cardId] = {
				title: card.title,
				url: card.url,
				ok: false,
			};
			await writeRefreshState(state);
			emitRefreshProgress({
				...refreshProgressBase(state),
				status: "capturing",
				currentCardId: cardId,
				currentUrl: card.url,
				currentTitle: card.title,
			});

			// Per-item attempts: transient failures (slow load, discarded
			// background tab, a lost capture surface) retry with backoff on a
			// fresh target tab; only the last failure marks the card failed.
			// A window-stage failure no longer condemns the rest of the batch.
			let itemDone = false;
			let itemCancelled = false;
			let lastFailure: Extract<
				RefreshAttemptOutcome,
				{ kind: "failed" }
			> | null = null;
			for (
				let attempt = 1;
				attempt <= REFRESH_MAX_ATTEMPTS;
				attempt += 1
			) {
				if (attempt > 1) await sleep(refreshRetryBackoffMs(attempt));
				if (refreshCancelRequested) {
					state.activeCardId = null;
					state.pendingCaptureTabId = null;
					await writeRefreshState(state);
					itemCancelled = true;
					break;
				}
				const outcome = await attemptRefreshCard(
					state,
					card,
					cardId,
					captureResetGeneration,
					snapshotById,
				);
				if (outcome.kind === "cancelled") {
					itemCancelled = true;
					break;
				}
				if (outcome.kind === "done") {
					itemDone = true;
					break;
				}
				lastFailure = outcome;
				if (!outcome.retryable) break;
			}
			if (itemCancelled) break;
			if (!itemDone) {
				const reason = lastFailure?.reason ?? "capture: unknown failure";
				if (!lastFailure?.concurrentChange) {
					console.error(`[refresh] card failed (${cardId}): ${reason}`);
				}
				if (!state.failedIds.includes(cardId)) state.failedIds.push(cardId);
				state.activeCardId = null;
				state.pendingCaptureTabId = null;
				state.sites[cardId] = {
					title: card.title,
					url: card.url,
					ok: false,
					error: reason,
				};
				await writeRefreshState(state);
				emitRefreshProgress({
					...refreshProgressBase(state),
					status: "card-failed",
					currentCardId: cardId,
					currentUrl: card.url,
					currentTitle: card.title,
				});
			}
		}
	} catch (error) {
		// Storage/read failures outside the per-card try must still deliver a
		// terminal event. Otherwise the UI keeps shimmering forever.
		if (!refreshCancelRequested) {
			const reason = `queue: ${error instanceof Error ? error.message : String(error)}`;
			for (const id of queue) {
				if (state.doneIds.includes(id) || state.failedIds.includes(id))
					continue;
				state.failedIds.push(id);
				const card = snapshotById.get(id);
				state.sites[id] = {
					title: card?.title ?? id,
					url: card?.url ?? "",
					ok: false,
					error: reason,
				};
			}
		}
		state.activeCardId = null;
	} finally {
		await closeRefreshWindow();
		await clearRefreshState();
		refreshRunning = false;
	}

	const cancelled = refreshCancelRequested;
	refreshCancelRequested = false;
	emitRefreshProgress({
		...refreshProgressBase(state),
		status: cancelled ? "cancelled" : "done",
		recent: state.cardIds.map((id) => ({
			cardId: id,
			title: state.sites[id]?.title ?? snapshotById.get(id)?.title ?? id,
			url: state.sites[id]?.url ?? snapshotById.get(id)?.url ?? "",
			ok: state.doneIds.includes(id),
			error: state.sites[id]?.error,
		})),
	});
}

async function handleRefreshMessage(message: RefreshMessage): Promise<unknown> {
	await refreshStartupReady;
	if (message.type === "refresh:state") {
		return readRefreshState().then(async (state) => {
			if (state.status === "running" && !isResumableRefreshState(state)) {
				await discardRefreshState(state);
				return { state: emptyRefreshState() };
			}
			return { state };
		});
	}
	if (message.type === "refresh:cancel") {
		if (refreshRunning) {
			refreshCancelRequested = true;
			for (const cancelWait of refreshWaitCancelers) cancelWait();
		}
		return Promise.resolve({ cancelled: true });
	}
	if (refreshRunning) {
		void readRefreshState().then(
			(state) => {
				emitRefreshProgress({
					...refreshProgressBase(
						state.status === "running" ? state : emptyRefreshState(),
					),
					status: "already-running",
				});
			},
			() => undefined,
		);
		return Promise.resolve({ accepted: false, reason: "already-running" });
	}
	// Synchronous claim: two rapid starts can never both enter the async
	// validation below. Every failure path in startRefreshBatch releases it.
	refreshRunning = true;
	refreshCancelRequested = false;
	const ids =
		message.type === "refresh:single" ? [message.cardId] : [...message.cardIds];
	return startRefreshBatch(ids).catch((error: unknown) => {
		refreshRunning = false;
		refreshCancelRequested = false;
		throw error;
	});
}

/** A crashed worker's "running" batch resumes; a stale one is discarded. */
async function resumeRefreshBatchIfNeeded(): Promise<void> {
	let raw: unknown = null;
	try {
		const data = await ext.storage.session.get(REFRESH_SESSION_KEY);
		raw = (data[REFRESH_SESSION_KEY] as unknown) ?? null;
	} catch {
		return;
	}
	if (!isResumableRefreshState(raw)) {
		if (
			raw &&
			typeof raw === "object" &&
			(raw as { status?: unknown }).status === "running"
		) {
			await discardRefreshState(raw as RefreshBatchState);
		}
		return;
	}
	if (refreshRunning) return;
	refreshRunning = true;
	refreshCancelRequested = false;
	await startRefreshBatch(
		(raw as RefreshBatchState).cardIds,
		raw as RefreshBatchState,
	).catch(async () => {
		await discardRefreshState(raw as RefreshBatchState);
		refreshRunning = false;
	});
}

function flashBadge(text: string, color: string) {
	ext.action.setBadgeBackgroundColor({ color });
	ext.action.setBadgeText({ text });
	setTimeout(() => ext.action.setBadgeText({ text: "" }), 1400);
}
