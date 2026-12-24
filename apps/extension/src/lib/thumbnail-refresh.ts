/**
 * Shared contract for the thumbnail refresh layer (single + batch).
 *
 * Both the background service worker (queue processor) and the newtab UI
 * (progress toast, card overlays) import from here — message names, timing
 * constants, persisted state shape, and user-facing strings live in exactly
 * one place so the two sides can never drift apart.
 */

// ── Timing ────────────────────────────────────────────────────────────────

/**
 * Minimum gap between two captureVisibleTab calls. The platform quota is
 * 2 calls/second (MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND); 1500ms runs at
 * ~0.67 captures/second, comfortably inside the limit even on slow devices
 * where Chromium's quota window behaves conservatively.
 */
export const REFRESH_THROTTLE_MS = 1500;

/** How long an inactive target tab waits for the page to settle per card. */
export const REFRESH_PAGE_SETTLE_MS = 1800;

/** Allow an activated, background-window tab's first composited frame to reach captureVisibleTab. */
export const REFRESH_CAPTURE_FRAME_SETTLE_MS = 500;

/** A target tab that does not finish navigation is failed, never captured stale. */
export const REFRESH_NAVIGATION_TIMEOUT_MS = 12_000;

/**
 * How long a capture waits for the browser to regain focus before the
 * attempt fails normally. Focus loss (any other app window over the
 * browser) is a pause, not a failure: the queue waits, then resumes.
 */
export const REFRESH_FOCUS_PAUSE_TIMEOUT_MS = 10 * 60 * 1000;

/** Poll cadence while paused waiting for browser focus. */
export const REFRESH_FOCUS_POLL_MS = 250;

/**
 * Attempts per card before it is marked failed. Real pages fail transiently
 * (slow load, discarded background tab, a capture window that lost its
 * footing); one retry of the whole per-card attempt — fresh target tab,
 * same card guards — recovers most of those without masking permanent
 * failures, which still surface per item after the last attempt.
 */
export const REFRESH_MAX_ATTEMPTS = 3;

/** Backoff before retry attempt 2, 3, … (index 0 = first retry). */
export const REFRESH_RETRY_BACKOFF_MS = [800, 2_000] as const;

export function refreshRetryBackoffMs(attempt: number): number {
	const index = attempt - 2;
	if (index < 0) return 0;
	return REFRESH_RETRY_BACKOFF_MS[
		Math.min(index, REFRESH_RETRY_BACKOFF_MS.length - 1)
	];
}

/**
 * A persisted "running" batch older than this is considered stale (crashed
 * worker, closed browser) and will not auto-resume — it is marked cancelled
 * instead so a new batch can start clean.
 */
export const REFRESH_BATCH_STALE_MS = 10 * 60 * 1000;

/**
 * Raw data-URL length under which a debugger screenshot is almost certainly
 * an unpainted/blank white frame (a uniform 1000x760 JPEG at q82 is ~5-9k
 * chars; real content previews are >40k). Below this the queue waits and
 * re-shoots before committing, so throttled hidden pages get time to paint.
 */
export const REFRESH_MIN_CAPTURE_CHARS = 10_000;

/**
 * How long the freshly created Chrome lane window stays unminimized before
 * minimizing it. Chrome activates a new unfocused window roughly 0.6-0.8s
 * after creation when its first page finishes painting; minimizing before
 * that window raises it, so a minimized lane is created without any focus
 * steal (empirically verified on Chromium 153). A slow machine that misses
 * this window falls back to restoring focus once.
 */
export const REFRESH_LANE_ARM_MS = 250;

/** Chrome debugger protocol version for Page.captureScreenshot. */
export const REFRESH_DEBUGGER_PROTOCOL_VERSION = "1.3";

/** CDP screenshot quality (matches the visible-capture quality). */
export const REFRESH_CAPTURE_QUALITY = 82;

/**
 * How the background worker photographs a page:
 * - "debugger": Chrome CDP Page.captureScreenshot on a lane tab in one
 *   minimized owned window, attached once per lane tab. No focus needed.
 * - "tabCapture": Firefox tabs.captureTab on a background lane tab in the
 *   user's window. No focus needed.
 * - "focusedTab": legacy focus-the-window captureVisibleTab path (fallback
 *   when neither background mechanism is available or both fail).
 */
export type RefreshCaptureMechanism = "debugger" | "tabCapture" | "focusedTab";

/** chrome.storage.session key for the crash-resumable batch state. */
export const REFRESH_SESSION_KEY = "ktab-refresh-batch";

/**
 * Geometry for the Chrome lane window. Chrome rejects windows more than half
 * outside the visible work area and ignores/rejects state:"minimized" at
 * creation; create normal+unfocused with explicit bounds, then minimize once
 * the anchor tab has painted (before the new-window activation fires). The
 * lane window then stays minimized for the whole batch — capture runs through
 * the debugger API and never raises or focuses it.
 */
export const REFRESH_WINDOW_GEOMETRY = {
	width: 800,
	height: 600,
	focused: false,
} as const;

/**
 * Milliseconds to wait before the next capture given the last capture time.
 * Pure helper so the spacing rule is unit-testable without timers.
 */
export function captureDelayMs(
	lastCaptureAt: number | null,
	now: number,
): number {
	if (lastCaptureAt === null) return 0;
	const elapsed = now - lastCaptureAt;
	return elapsed >= REFRESH_THROTTLE_MS ? 0 : REFRESH_THROTTLE_MS - elapsed;
}

// ── Message API (runtime.sendMessage) ─────────────────────────────────────

export type RefreshMessageType =
	| "refresh:single"
	| "refresh:batch"
	| "refresh:cancel"
	| "refresh:state"
	| "refresh:progress";

export interface RefreshSingleMessage {
	type: "refresh:single";
	cardId: string;
}

export interface RefreshBatchMessage {
	type: "refresh:batch";
	cardIds: string[];
}

export interface RefreshCancelMessage {
	type: "refresh:cancel";
}

export interface RefreshStateMessage {
	type: "refresh:state";
}

export type RefreshMessage =
	| RefreshSingleMessage
	| RefreshBatchMessage
	| RefreshCancelMessage
	| RefreshStateMessage;

export type RefreshProgressStatus =
	| "started"
	| "capturing"
	| "paused"
	| "card-done"
	| "card-failed"
	| "done"
	| "cancelled"
	| "already-running"
	| "needs-permission";

export interface RefreshProgressEvent {
	type: "refresh:progress";
	status: RefreshProgressStatus;
	/** Total cards in this batch (1 for a single refresh). */
	total: number;
	/** Cards finished (done + failed) so far. */
	completed: number;
	updated: number;
	failed: number;
	/** Card currently being captured, if any. */
	currentCardId?: string;
	currentUrl?: string;
	currentTitle?: string;
	/** Remaining queue ids let a newly opened New Tab reconstruct progress. */
	queuedIds?: string[];
	/** Latest-first is a UI concern; the worker appends chronologically. */
	recent?: Array<{
		cardId: string;
		title: string;
		url: string;
		ok: boolean;
		/** Stage-tagged failure reason (e.g. "capture: …"). Absent on success. */
		error?: string;
	}>;
}

export function isRefreshMessage(value: unknown): value is RefreshMessage {
	if (typeof value !== "object" || value === null) return false;
	const message = value as {
		type?: unknown;
		cardId?: unknown;
		cardIds?: unknown;
	};
	if (message.type === "refresh:single")
		return typeof message.cardId === "string" && message.cardId.length > 0;
	if (message.type === "refresh:batch")
		return (
			Array.isArray(message.cardIds) &&
			message.cardIds.every((id) => typeof id === "string" && id.length > 0)
		);
	return message.type === "refresh:cancel" || message.type === "refresh:state";
}

// ── Persisted batch state (survives service-worker sleep) ────────────────

export interface RefreshBatchState {
	status: "running" | "idle";
	cardIds: string[];
	doneIds: string[];
	failedIds: string[];
	sites: Record<
		string,
		{ title: string; url: string; ok: boolean; error?: string }
	>;
	startedAt: number;
	/** Crash staleness follows activity, not the duration of a healthy batch. */
	lastActivityAt?: number;
	/** Identity of the page loaded into the pending tab, independent of UI progress. */
	pendingTarget?: {
		cardId: string;
		url: string;
		thumbId: string | null;
	} | null;
	/** Card currently being prepared/captured; null between cards. */
	activeCardId?: string | null;
	/** Owned window/tab ids let a resumed worker reuse or clean its surface. */
	captureWindowId?: number | null;
	/** The inert extension anchor proves ownership; numeric IDs alone do not. */
	captureAnchorTabId?: number | null;
	captureOwnerToken?: string | null;
	/** Firefox owns only two inactive tabs, never their containing user window. */
	captureSurface?: "window" | "tabs";
	captureTabId?: number | null;
	pendingCaptureTabId?: number | null;
	/** Firefox lane: user's tab/window to restore when the batch ends. */
	laneReturnTabId?: number | null;
	laneReturnWindowId?: number | null;
	/** Selected capture mechanism; persisted so a resumed worker matches. */
	captureMechanism?: RefreshCaptureMechanism;
}

export function emptyRefreshState(): RefreshBatchState {
	return {
		status: "idle",
		cardIds: [],
		doneIds: [],
		failedIds: [],
		sites: {},
		startedAt: 0,
		activeCardId: null,
		captureWindowId: null,
		captureTabId: null,
		pendingCaptureTabId: null,
		laneReturnTabId: null,
		laneReturnWindowId: null,
	};
}

/** True when a persisted state is a fresh, resumable running batch. */
export function isResumableRefreshState(value: unknown): boolean {
	if (typeof value !== "object" || value === null) return false;
	const state = value as Partial<RefreshBatchState>;
	if (state.status !== "running") return false;
	if (!Array.isArray(state.cardIds) || state.cardIds.length === 0) return false;
	if (!state.cardIds.every((id) => typeof id === "string")) return false;
	if (!Array.isArray(state.doneIds) || !Array.isArray(state.failedIds))
		return false;
	if (
		!state.doneIds.every((id) => typeof id === "string") ||
		!state.failedIds.every((id) => typeof id === "string")
	)
		return false;
	if (
		!state.sites ||
		typeof state.sites !== "object" ||
		Array.isArray(state.sites)
	)
		return false;
	if (typeof state.startedAt !== "number" || !Number.isFinite(state.startedAt))
		return false;
	if (state.activeCardId != null && typeof state.activeCardId !== "string")
		return false;
	for (const id of [
		state.captureWindowId,
		state.captureAnchorTabId,
		state.captureTabId,
		state.pendingCaptureTabId,
		state.laneReturnTabId,
		state.laneReturnWindowId,
	]) {
		if (id != null && (!Number.isInteger(id) || id < 0)) return false;
	}
	// The ownership anchor authorizes every window adoption/closure; a state
	// with a broken surface contract must not be adopted or auto-resumed.
	if (
		state.captureSurface != null &&
		state.captureSurface !== "window" &&
		state.captureSurface !== "tabs"
	) {
		return false;
	}
	if (
		state.captureMechanism != null &&
		state.captureMechanism !== "debugger" &&
		state.captureMechanism !== "tabCapture" &&
		state.captureMechanism !== "focusedTab"
	) {
		return false;
	}
	if (
		state.captureOwnerToken != null &&
		(typeof state.captureOwnerToken !== "string" ||
			state.captureOwnerToken.length === 0)
	) {
		return false;
	}
	const activity = state.lastActivityAt ?? state.startedAt;
	return (
		typeof activity === "number" &&
		Number.isFinite(activity) &&
		Date.now() - activity < REFRESH_BATCH_STALE_MS
	);
}

export function isRefreshPendingTargetUnchanged(
	pending: RefreshBatchState["pendingTarget"],
	cardId: string,
	url: string,
	thumbId: string | null | undefined,
): boolean {
	return (
		!!pending &&
		pending.cardId === cardId &&
		isRefreshTargetUnchanged(pending.url, url, pending.thumbId, thumbId)
	);
}

export function isRefreshTargetUnchanged(
	initialUrl: string,
	currentUrl: string,
	initialThumbId: string | null | undefined,
	currentThumbId: string | null | undefined,
): boolean {
	return (
		initialUrl === currentUrl &&
		(initialThumbId ?? null) === (currentThumbId ?? null)
	);
}

// ── User-facing strings (single source; no copies in components) ─────────

export const REFRESH_STRINGS = {
	singleItem: "Refresh thumbnail",
	batchAction: (n: number) => `Refresh previews (${n})`,
	missingAction: (n: number) => `Refresh missing previews (${n})`,
	confirmMany: (n: number) =>
		`Refresh ${n} previews? Pages load in the background; you can keep working while previews update.`,
	alreadyRunning: "A refresh is already running.",
	needsPermission:
		"Site access was removed. Click refresh again to allow capture.",
	permissionDenied:
		"Refresh cancelled: site access was not granted. Your previews are unchanged.",
	permissionError: "Could not request site access. Click refresh to try again.",
	capturing: (done: number, total: number) =>
		`Capturing ${done + 1} of ${total}…`,
	pausedWaiting: "Paused — waiting for the browser to regain focus",
	cancelRefresh: "Cancel refresh",
	cancelledAt: (done: number, total: number) =>
		`Cancelled at ${done} of ${total}`,
	completeSummary: (updated: number, failed: number) =>
		failed === 0
			? `${updated} preview${updated === 1 ? "" : "s"} updated`
			: `${updated} updated, ${failed} failed`,
} as const;
