import {
	createNavigationHistory,
	type NavigationHistory,
	pushNavigation,
	traverseBack,
	traverseForward,
} from "./navigation";

/**
 * One history rule for the browser's Back button, shared by the two bugs it
 * fixes:
 *
 * - Inside the extension, every folder visit owns one browser-history entry
 *   (`pushState`), so Back walks subfolder → folder → home instead of leaving
 *   the extension, and Back at the root entry keeps the browser's normal
 *   meaning (leave). This mirrors the compact Settings route
 *   (`settings-mobile-route.ts`), which owns entries only while it is on
 *   screen and unwinds them on close.
 * - Returning to the extension from an external site (Back in the same tab,
 *   a discarded tab reload, `pageshow`) restores the folder and the grid
 *   scroll the user left, from the per-tab session below. A brand-new tab
 *   has no session and starts at the first root folder.
 *
 * The folder stack itself stays owned by `navigation.ts`; this module only
 * ties it to the browser stack and to the per-tab session, so the in-app
 * Back/Forward buttons and the browser gesture are the same movement.
 */

export interface BackNavSession {
	folderId: string;
	history: NavigationHistory;
	/** Last grid scroll offset (logical `scrollTop`) left in each folder. */
	scrollByFolder: Record<string, number>;
}

/**
 * The `history.state` payload of every entry this module owns. `ktabDepth`
 * counts the owned entries above the root entry (root = 0), so a popstate
 * knows whether it moved back or forward and whether a forward entry is
 * still there. Settings entries carry `{ ktabSettings: true }` instead and
 * are never mistaken for folder entries.
 */
export interface BackNavEntryState {
	ktabBackNav: true;
	ktabDepth: number;
	folderId: string;
	back: string[];
	forward: string[];
}

export const BACK_NAV_SESSION_KEY = "ktab:back-nav-session:v1";

export function createBackNavSession(folderId: string): BackNavSession {
	return {
		folderId,
		history: createNavigationHistory(),
		scrollByFolder: {},
	};
}

function sanitizeScrollTop(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0
		? value
		: 0;
}

/** Record where a folder was left; the value is what Back later restores. */
export function recordFolderScroll(
	session: BackNavSession,
	folderId: string,
	scrollTop: number,
): BackNavSession {
	const next = sanitizeScrollTop(scrollTop);
	if ((session.scrollByFolder[folderId] ?? 0) === next) return session;
	return {
		...session,
		scrollByFolder: { ...session.scrollByFolder, [folderId]: next },
	};
}

export function scrollTopForFolder(
	session: BackNavSession,
	folderId: string,
): number {
	return sanitizeScrollTop(session.scrollByFolder[folderId]);
}

/** A manual folder change: one stack step, forward branch discarded. */
export function applyManualNavigation(
	session: BackNavSession,
	nextFolderId: string,
): BackNavSession {
	if (session.folderId === nextFolderId) return session;
	return {
		...session,
		folderId: nextFolderId,
		history: pushNavigation(session.history, session.folderId, nextFolderId),
	};
}

export function applySessionBack(
	session: BackNavSession,
	validFolderIds: ReadonlySet<string>,
): { session: BackNavSession; targetId: string | null } {
	const traversal = traverseBack(
		session.history,
		session.folderId,
		validFolderIds,
	);
	if (traversal.targetId === null) {
		return {
			session: { ...session, history: traversal.history },
			targetId: null,
		};
	}
	return {
		session: {
			...session,
			folderId: traversal.targetId,
			history: traversal.history,
		},
		targetId: traversal.targetId,
	};
}

export function applySessionForward(
	session: BackNavSession,
	validFolderIds: ReadonlySet<string>,
): { session: BackNavSession; targetId: string | null } {
	const traversal = traverseForward(
		session.history,
		session.folderId,
		validFolderIds,
	);
	if (traversal.targetId === null) {
		return {
			session: { ...session, history: traversal.history },
			targetId: null,
		};
	}
	return {
		session: {
			...session,
			folderId: traversal.targetId,
			history: traversal.history,
		},
		targetId: traversal.targetId,
	};
}

export function entryStateFor(
	session: BackNavSession,
	depth: number,
): BackNavEntryState {
	return {
		ktabBackNav: true,
		ktabDepth: Math.max(0, Math.floor(depth)),
		folderId: session.folderId,
		back: [...session.history.back],
		forward: [...session.history.forward],
	};
}

function isStringArray(value: unknown): value is string[] {
	return (
		Array.isArray(value) && value.every((item) => typeof item === "string")
	);
}

export function isBackNavEntryState(
	value: unknown,
): value is BackNavEntryState {
	if (typeof value !== "object" || value === null) return false;
	const state = value as Record<string, unknown>;
	return (
		state.ktabBackNav === true &&
		typeof state.ktabDepth === "number" &&
		Number.isInteger(state.ktabDepth) &&
		state.ktabDepth >= 0 &&
		typeof state.folderId === "string" &&
		state.folderId.length > 0 &&
		isStringArray(state.back) &&
		isStringArray(state.forward)
	);
}

/**
 * Rebuild the session a popstate landed on. The entry carries the exact
 * folder stack at its visit; the scroll map is not repeated per entry (it
 * would grow with every visit), so the caller passes the live map in.
 */
export function sessionFromEntryState(
	state: BackNavEntryState,
	scrollByFolder: Record<string, number>,
): BackNavSession {
	return {
		folderId: state.folderId,
		history: { back: [...state.back], forward: [...state.forward] },
		scrollByFolder,
	};
}

export type BootFolderSource = "session" | "fresh-home" | "persisted";

/**
 * Where a fresh document load starts:
 *
 * - This tab already ran the extension (a session survives in
 *   `sessionStorage` across reloads and back/forward returns, but never
 *   crosses into a new tab): restore its folder.
 * - A brand-new tab (`freshTab`): start at the first root folder.
 * - Anything else (a restored tab whose session is gone): keep the
 *   persisted active folder, as cold start always has.
 */
export function resolveBootFolder(input: {
	sessionFolderId: string | null;
	persistedFolderId: string;
	firstRootFolderId: string;
	freshTab: boolean;
}): { folderId: string; source: BootFolderSource } {
	if (input.sessionFolderId) {
		return { folderId: input.sessionFolderId, source: "session" };
	}
	if (input.freshTab && input.firstRootFolderId) {
		return { folderId: input.firstRootFolderId, source: "fresh-home" };
	}
	return { folderId: input.persistedFolderId, source: "persisted" };
}

export function serializeBackNavSession(session: BackNavSession): string {
	return JSON.stringify(session);
}

export function parseBackNavSession(
	raw: string | null | undefined,
): BackNavSession | null {
	if (!raw) return null;
	try {
		const parsed = JSON.parse(raw) as Record<string, unknown>;
		if (typeof parsed.folderId !== "string" || parsed.folderId.length === 0) {
			return null;
		}
		const history = parsed.history as Record<string, unknown> | undefined;
		if (
			!history ||
			!isStringArray(history.back) ||
			!isStringArray(history.forward)
		) {
			return null;
		}
		const scrollByFolder: Record<string, number> = {};
		const rawScroll = parsed.scrollByFolder;
		if (typeof rawScroll === "object" && rawScroll !== null) {
			for (const [folderId, value] of Object.entries(
				rawScroll as Record<string, unknown>,
			)) {
				const scrollTop = sanitizeScrollTop(value);
				if (scrollTop > 0) scrollByFolder[folderId] = scrollTop;
			}
		}
		return {
			folderId: parsed.folderId,
			history: { back: [...history.back], forward: [...history.forward] },
			scrollByFolder,
		};
	} catch {
		return null;
	}
}

type SessionStorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultSessionStorage(): SessionStorageLike | null {
	if (typeof window === "undefined") return null;
	try {
		return window.sessionStorage;
	} catch {
		return null;
	}
}

/** Per-tab session read. Guarded: a sandbox without Web Storage reads as a new tab. */
export function readBackNavSession(
	storage: SessionStorageLike | null = defaultSessionStorage(),
): BackNavSession | null {
	if (!storage) return null;
	try {
		return parseBackNavSession(storage.getItem(BACK_NAV_SESSION_KEY));
	} catch {
		return null;
	}
}

export function writeBackNavSession(
	session: BackNavSession,
	storage: SessionStorageLike | null = defaultSessionStorage(),
): boolean {
	if (!storage) return false;
	try {
		storage.setItem(BACK_NAV_SESSION_KEY, serializeBackNavSession(session));
		return true;
	} catch {
		// Quota or a blocked store: the in-memory session still drives this
		// document; only a later reload loses the restore.
		return false;
	}
}

/**
 * Whether this document load opened a tab. The Navigation Timing entry
 * reports `reload` and `back_forward` for returns, so only a first
 * `navigate` in a tab with no session is a fresh start.
 */
export function isFreshTabNavigation(): boolean {
	if (typeof window === "undefined") return false;
	try {
		const entry = window.performance?.getEntriesByType("navigation").at(0) as
			| PerformanceNavigationTiming
			| undefined;
		return entry?.type === "navigate";
	} catch {
		return false;
	}
}

/**
 * Push one owned entry. Returns whether an entry was actually added, so the
 * caller only ever counts entries the browser accepted (Firefox throws when
 * a page pushes too many states in a burst; the route still moves).
 */
export function pushBackNavEntry(state: BackNavEntryState): boolean {
	if (typeof window === "undefined") return false;
	try {
		window.history.pushState(state, "");
		return true;
	} catch {
		return false;
	}
}

/** Stamp the entry the document loaded on as the owned root (depth 0). */
export function replaceBackNavEntry(state: BackNavEntryState): boolean {
	if (typeof window === "undefined") return false;
	try {
		window.history.replaceState(state, "");
		return true;
	} catch {
		return false;
	}
}

export function readCurrentBackNavEntry(): BackNavEntryState | null {
	if (typeof window === "undefined") return null;
	try {
		const state: unknown = window.history.state;
		return isBackNavEntryState(state) ? state : null;
	} catch {
		return null;
	}
}

/** Ask the browser to walk its own stack; the popstate handler commits. */
export function stepBackNavHistory(direction: "back" | "forward"): boolean {
	if (typeof window === "undefined") return false;
	try {
		if (direction === "back") window.history.back();
		else window.history.forward();
		return true;
	} catch {
		return false;
	}
}
