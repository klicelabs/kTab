/**
 * Browser-Back folder navigation (Notion #1 + #11): every folder visit owns
 * one browser-history entry, Back at the root entry keeps the browser's
 * normal meaning, and returning from an external site restores the folder
 * and its grid scroll — while a brand-new tab starts at the first root.
 *
 * The test drives the pure session module through a small model of the
 * browser stack (push truncates the forward branch, popstate lands on the
 * entry state), which is exactly the surface App.tsx wires to History.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import {
	applyManualNavigation,
	applySessionBack,
	applySessionForward,
	type BackNavEntryState,
	createBackNavSession,
	entryStateFor,
	isBackNavEntryState,
	isFreshTabNavigation,
	parseBackNavSession,
	readBackNavSession,
	recordFolderScroll,
	resolveBootFolder,
	scrollTopForFolder,
	serializeBackNavSession,
	sessionFromEntryState,
	writeBackNavSession,
} from "../src/lib/back-nav-session";

const validIds = new Set(["home", "design", "ui", "figma", "work"]);

/** Minimal browser-stack model: entries plus the current index. */
class FakeHistoryStack {
	entries: BackNavEntryState[] = [];
	index = -1;

	push(state: BackNavEntryState) {
		this.entries = this.entries.slice(0, this.index + 1);
		this.entries.push(state);
		this.index += 1;
	}

	replace(state: BackNavEntryState) {
		if (this.index < 0) this.push(state);
		else this.entries[this.index] = state;
	}

	back(): BackNavEntryState | null {
		if (this.index <= 0) return null;
		this.index -= 1;
		return this.entries[this.index];
	}

	forward(): BackNavEntryState | null {
		if (this.index >= this.entries.length - 1) return null;
		this.index += 1;
		return this.entries[this.index];
	}
}

function fakeStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
	};
}

test("walking folders pushes one entry per visit and Back returns through them to the root", () => {
	const stack = new FakeHistoryStack();
	let session = createBackNavSession("home");
	stack.replace(entryStateFor(session, 0));

	const visit = (nextId: string, scrollTop: number) => {
		session = recordFolderScroll(session, session.folderId, scrollTop);
		session = applyManualNavigation(session, nextId);
		stack.push(entryStateFor(session, stack.index + 1));
	};
	visit("design", 120);
	visit("ui", 480);
	visit("figma", 64);
	expect(stack.entries.map((entry) => entry.ktabDepth)).toEqual([0, 1, 2, 3]);

	// Browser Back three times: figma -> ui -> design -> home, each landing
	// on the exact folder stack recorded in that entry.
	for (const expected of ["ui", "design", "home"]) {
		const landed = stack.back();
		expect(landed).not.toBeNull();
		session = sessionFromEntryState(
			landed as BackNavEntryState,
			session.scrollByFolder,
		);
		expect(session.folderId).toBe(expected);
	}

	// At the root entry there is no owned entry below: Back keeps its normal
	// browser meaning (leave the extension), and the internal stack agrees.
	expect(stack.back()).toBeNull();
	const atRoot = applySessionBack(session, validIds);
	expect(atRoot.targetId).toBeNull();
});

test("Back and Forward restore the scroll each folder was left at", () => {
	let session = createBackNavSession("home");
	session = recordFolderScroll(session, "home", 40);
	session = applyManualNavigation(session, "design");
	session = recordFolderScroll(session, "design", 720);
	session = applyManualNavigation(session, "ui");
	session = recordFolderScroll(session, "ui", 240);

	const back = applySessionBack(session, validIds);
	expect(back.targetId).toBe("design");
	expect(scrollTopForFolder(back.session, "design")).toBe(720);

	const forward = applySessionForward(back.session, validIds);
	expect(forward.targetId).toBe("ui");
	expect(scrollTopForFolder(forward.session, "ui")).toBe(240);

	// Unknown folders and invalid offsets read as the top.
	expect(scrollTopForFolder(session, "figma")).toBe(0);
	expect(
		recordFolderScroll(session, "home", Number.NaN).scrollByFolder.home,
	).toBe(0);
	expect(recordFolderScroll(session, "home", -50).scrollByFolder.home).toBe(0);
});

test("a manual branch after Back discards both forward stacks", () => {
	const stack = new FakeHistoryStack();
	let session = createBackNavSession("home");
	stack.replace(entryStateFor(session, 0));
	for (const nextId of ["design", "ui"]) {
		session = applyManualNavigation(session, nextId);
		stack.push(entryStateFor(session, stack.index + 1));
	}

	const landed = stack.back() as BackNavEntryState;
	session = sessionFromEntryState(landed, session.scrollByFolder);
	expect(session.folderId).toBe("design");

	session = applyManualNavigation(session, "work");
	stack.push(entryStateFor(session, stack.index + 1));

	expect(session.history.forward).toEqual([]);
	expect(stack.entries.map((entry) => entry.folderId)).toEqual([
		"home",
		"design",
		"work",
	]);
	expect(stack.forward()).toBeNull();
});

test("returning from an external site restores the left folder and scroll from the tab session", () => {
	const storage = fakeStorage();
	let session = createBackNavSession("design");
	session = applyManualNavigation(session, "ui");
	session = recordFolderScroll(session, "ui", 560);
	expect(writeBackNavSession(session, storage)).toBe(true);

	// The document reloads on return (discarded tab / bfcache miss): the
	// session still names the folder, so boot restores it over both the
	// persisted folder and the fresh-tab rule.
	const restored = readBackNavSession(storage);
	expect(restored?.folderId).toBe("ui");
	expect(restored && scrollTopForFolder(restored, "ui")).toBe(560);
	expect(
		resolveBootFolder({
			sessionFolderId: restored?.folderId ?? null,
			persistedFolderId: "home",
			firstRootFolderId: "home",
			freshTab: true,
		}),
	).toEqual({ folderId: "ui", source: "session" });
});

test("a brand-new tab starts at the first root; a session-less return keeps the persisted folder", () => {
	expect(
		resolveBootFolder({
			sessionFolderId: null,
			persistedFolderId: "ui",
			firstRootFolderId: "home",
			freshTab: true,
		}),
	).toEqual({ folderId: "home", source: "fresh-home" });
	expect(
		resolveBootFolder({
			sessionFolderId: null,
			persistedFolderId: "ui",
			firstRootFolderId: "home",
			freshTab: false,
		}),
	).toEqual({ folderId: "ui", source: "persisted" });
	// Fresh-tab detection is a browser-only probe; outside a browser it
	// must not claim a fresh tab.
	expect(isFreshTabNavigation()).toBe(false);
});

test("entry states validate strictly, so Settings entries are never read as folder entries", () => {
	expect(isBackNavEntryState({ ktabSettings: true })).toBe(false);
	expect(isBackNavEntryState(null)).toBe(false);
	expect(isBackNavEntryState("home")).toBe(false);

	const session = createBackNavSession("ui");
	const entry = entryStateFor(session, 2.9);
	expect(entry.ktabDepth).toBe(2);
	expect(isBackNavEntryState(entry)).toBe(true);
	expect(isBackNavEntryState({ ...entry, ktabDepth: -1 })).toBe(false);
	expect(isBackNavEntryState({ ...entry, back: ["home", 3] })).toBe(false);
	expect(isBackNavEntryState({ ...entry, folderId: "" })).toBe(false);
});

test("session serialization round-trips and corrupt payloads read as no session", () => {
	let session = createBackNavSession("design");
	session = applyManualNavigation(session, "ui");
	session = recordFolderScroll(session, "design", 300);

	const parsed = parseBackNavSession(serializeBackNavSession(session));
	expect(parsed).toEqual(session);
	expect(parseBackNavSession("not-json")).toBeNull();
	expect(parseBackNavSession(null)).toBeNull();
	expect(parseBackNavSession('{"folderId":7}')).toBeNull();
	expect(
		parseBackNavSession(
			'{"folderId":"ui","history":{"back":"home","forward":[]},"scrollByFolder":{}}',
		),
	).toBeNull();
	// Invalid scroll entries drop out instead of poisoning the restore.
	const tolerant = parseBackNavSession(
		'{"folderId":"ui","history":{"back":[],"forward":[]},"scrollByFolder":{"ui":-9,"design":"deep"}}',
	);
	expect(tolerant?.scrollByFolder).toEqual({});
});

test("no-op navigations and scroll writes keep the same session object", () => {
	const session = createBackNavSession("home");
	expect(applyManualNavigation(session, "home")).toBe(session);
	const scrolled = recordFolderScroll(session, "home", 200);
	expect(recordFolderScroll(scrolled, "home", 200)).toBe(scrolled);
	expect(scrolled.scrollByFolder.home).toBe(200);
});
