import { ext } from "./extension-api";

export interface MediaSessionSnapshot {
	tabId: number;
	updatedAt: number;
	title: string;
	artist: string;
	album: string;
	artwork: string | null;
	artworkSource?: "youtube" | "favicon" | "media-session";
	playing: boolean;
	currentTime: number;
	duration: number;
	canNext: boolean;
	canPrevious: boolean;
	/** Tab URL, kept so a paused/last player can be resumed after a restart. */
	url?: string;
}

export type MediaControlAction = "play" | "pause" | "next" | "previous";

export interface MediaOutputResult {
	ok: boolean;
	reason?:
		| "unsupported"
		| "no-media"
		| "blocked"
		| "permission-denied"
		| "failed";
}

export interface MediaAudioOutputDevice {
	deviceId: string;
	label: string;
}

export interface MediaProgress {
	currentTime: number;
	duration: number;
	playing: boolean;
}

type MediaPageRequest =
	| { type: "control"; action: MediaControlAction }
	| { type: "progress" }
	| { type: "seek"; fraction: number }
	| { type: "list-outputs" }
	| { type: "request-output-labels" }
	| { type: "set-output"; deviceId: string };

/**
 * This function is serialized into one tab only after a direct user action:
 * transport click, opening the output picker, or choosing an output.
 * Keep it self-contained so executeScript can run it in the page's MAIN world.
 */
export async function mediaPageRequest(
	request: MediaPageRequest,
): Promise<unknown> {
	const mediaElements = Array.from(
		document.querySelectorAll<HTMLMediaElement>("audio,video"),
	);
	const media =
		mediaElements.find((element) => !element.paused && !element.ended) ??
		mediaElements.find(
			(element) =>
				Boolean(element.currentSrc) || Number.isFinite(element.duration),
		) ??
		null;

	if (request.type === "progress") {
		if (!media || !Number.isFinite(media.duration) || media.duration <= 0) {
			return null;
		}
		return {
			currentTime: media.currentTime,
			duration: media.duration,
			playing: !media.paused && !media.ended,
		};
	}

	if (request.type === "seek") {
		if (!media || !Number.isFinite(media.duration) || media.duration <= 0) {
			return false;
		}
		media.currentTime = Math.min(
			media.duration,
			Math.max(0, request.fraction * media.duration),
		);
		return true;
	}

	if (request.type === "list-outputs") {
		const mediaDevices = navigator.mediaDevices;
		if (!mediaDevices || typeof mediaDevices.enumerateDevices !== "function") {
			return { ok: false, devices: [], reason: "unsupported" };
		}
		try {
			const devices = (await mediaDevices.enumerateDevices())
				.filter((device) => device.kind === "audiooutput")
				.map((device) => ({
					deviceId: device.deviceId,
					label: device.label.trim(),
				}));
			return { ok: true, devices };
		} catch {
			return { ok: false, devices: [], reason: "failed" };
		}
	}

	if (request.type === "request-output-labels") {
		const mediaDevices = navigator.mediaDevices;
		if (!mediaDevices || typeof mediaDevices.getUserMedia !== "function") {
			return { ok: false, reason: "unsupported" };
		}
		let stream: MediaStream | null = null;
		try {
			stream = await mediaDevices.getUserMedia({ audio: true });
			return { ok: true };
		} catch (error) {
			const name =
				typeof error === "object" &&
				error !== null &&
				"name" in error &&
				typeof error.name === "string"
					? error.name
					: "";
			return {
				ok: false,
				reason:
					name === "NotAllowedError" || name === "PermissionDeniedError"
						? "permission-denied"
						: "failed",
			};
		} finally {
			for (const track of stream?.getTracks() ?? []) {
				track.stop();
			}
		}
	}

	if (request.type === "set-output") {
		if (!media) return { ok: false, reason: "no-media" };
		const sinkable = media as HTMLMediaElement & {
			setSinkId?: (deviceId: string) => Promise<void>;
			sinkId?: string;
		};
		if (typeof sinkable.setSinkId !== "function") {
			return { ok: false, reason: "unsupported" };
		}
		if (
			sinkable.sinkId === request.deviceId ||
			(request.deviceId === "" &&
				(!sinkable.sinkId || sinkable.sinkId === "default"))
		) {
			return { ok: true };
		}
		try {
			await sinkable.setSinkId(request.deviceId);
			return { ok: true };
		} catch (error) {
			const name =
				typeof error === "object" &&
				error !== null &&
				"name" in error &&
				typeof error.name === "string"
					? error.name
					: "";
			return {
				ok: false,
				reason: name === "NotAllowedError" ? "blocked" : "failed",
			};
		}
	}

	if (request.action === "play" || request.action === "pause") {
		if (media) {
			if (request.action === "play") {
				try {
					await media.play();
				} catch {
					return false;
				}
			} else {
				media.pause();
			}
			return true;
		}
		const selector =
			request.action === "play"
				? "button[aria-label*='play' i]"
				: "button[aria-label*='pause' i]";
		const button = document.querySelector<HTMLElement>(selector);
		button?.click();
		return Boolean(button);
	}

	const selectors =
		request.action === "next"
			? [
					"#movie_player .ytp-next-button",
					"button[data-testid='control-button-skip-forward']",
					"button[aria-label*='next track' i]",
					"button[aria-label*='next song' i]",
					"button[title*='next track' i]",
					"button[aria-label='Next' i]",
				]
			: [
					"#movie_player .ytp-prev-button",
					"button[data-testid='control-button-skip-back']",
					"button[aria-label*='previous track' i]",
					"button[aria-label*='previous song' i]",
					"button[title*='previous track' i]",
					"button[aria-label='Previous' i]",
				];
	const button = selectors
		.flatMap((selector) => Array.from(document.querySelectorAll(selector)))
		.find((candidate) => !candidate.hasAttribute("disabled"));
	if (!(button instanceof HTMLElement)) return false;
	button.click();
	return true;
}

interface MediaTab {
	id?: number;
	title?: string;
	url?: string;
	favIconUrl?: string;
	audible?: boolean;
	lastAccessed?: number;
}

function hostForTab(url: string | undefined): string {
	if (!url) return "";
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return "";
	}
}

function safeArtwork(value: string | undefined): string | null {
	if (!value || value.length > 2048) return null;
	try {
		const url = new URL(value);
		return url.protocol === "https:" || url.protocol === "http:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

function youtubeArtwork(url: string | undefined): string | null {
	if (!url) return null;
	try {
		const parsed = new URL(url);
		const hostname = parsed.hostname.toLowerCase();
		let videoId: string | null = null;
		if (hostname === "youtu.be") {
			videoId = parsed.pathname.split("/").filter(Boolean)[0] ?? null;
		} else if (
			hostname === "youtube.com" ||
			hostname.endsWith(".youtube.com") ||
			hostname === "youtube-nocookie.com" ||
			hostname.endsWith(".youtube-nocookie.com")
		) {
			videoId = parsed.searchParams.get("v");
			if (!videoId) {
				videoId =
					parsed.pathname.match(/^\/(?:embed|live|shorts)\/([^/]+)/)?.[1] ??
					null;
			}
		}
		return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
			? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
			: null;
	} catch {
		return null;
	}
}

/** One-shot read called only from the music artwork affordance. */
export function readPageMediaArtwork(): string | null {
	const artwork = navigator.mediaSession?.metadata?.artwork;
	if (!artwork?.length) return null;
	const sources = Array.from(artwork)
		.map((item) => ({
			src: item.src,
			area: (item.sizes?.split(/\s+/) ?? [])
				.map((size) => {
					const [width, height] = size.split("x").map(Number);
					return Number.isFinite(width) && Number.isFinite(height)
						? width * height
						: 0;
				})
				.reduce((largest, current) => Math.max(largest, current), 0),
		}))
		.filter((item) => typeof item.src === "string" && item.src.length <= 2048)
		.sort((left, right) => right.area - left.area);
	return sources[0]?.src ?? null;
}

function snapshotFromTab(
	tab: MediaTab,
	playing: boolean,
): MediaSessionSnapshot | null {
	if (typeof tab.id !== "number") return null;
	const host = hostForTab(tab.url);
	const youtubeCover = youtubeArtwork(tab.url);
	const favicon = safeArtwork(tab.favIconUrl);
	return {
		tabId: tab.id,
		updatedAt: Date.now(),
		title: tab.title?.trim() || host || "Media playing",
		artist: host || "Browser tab",
		album: "",
		artwork: youtubeCover ?? favicon,
		artworkSource: youtubeCover ? "youtube" : favicon ? "favicon" : undefined,
		playing,
		currentTime: 0,
		duration: 0,
		// Capabilities are attempted only after an explicit transport click.
		canNext: true,
		canPrevious: true,
		url: tab.url,
	};
}

async function executeMediaPage(
	tabId: number,
	request: MediaPageRequest,
): Promise<unknown> {
	try {
		const results = await ext.scripting.executeScript({
			target: { tabId },
			world: "MAIN",
			func: mediaPageRequest,
			args: [request],
		});
		return results[0]?.result ?? null;
	} catch {
		return null;
	}
}

async function executeIsolatedArtworkRead(tabId: number): Promise<unknown> {
	try {
		const results = await ext.scripting.executeScript({
			target: { tabId },
			world: "ISOLATED",
			func: readPageMediaArtwork,
		});
		return results[0]?.result ?? null;
	} catch {
		return null;
	}
}

/** Read titles and favicons from the browser API without messaging into tabs. */
export async function queryMediaSessions(
	preferredTabId?: number,
): Promise<MediaSessionSnapshot[]> {
	let audibleTabs: MediaTab[] = [];
	try {
		audibleTabs = await ext.tabs.query({ audible: true });
	} catch {
		return [];
	}
	audibleTabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
	const sessions = audibleTabs
		.map((tab) => snapshotFromTab(tab, true))
		.filter((session): session is MediaSessionSnapshot => session !== null);
	if (sessions.length > 0 || preferredTabId === undefined) return sessions;

	try {
		const pausedTab = (await ext.tabs.get(preferredTabId)) as MediaTab;
		const pausedSession = snapshotFromTab(pausedTab, false);
		return pausedSession ? [pausedSession] : [];
	} catch {
		return [];
	}
}

/** Bring the tab that owns the current player to the front. */
export async function revealMediaTab(tabId: number): Promise<boolean> {
	try {
		const tab = await ext.tabs.get(tabId);
		if (typeof tab.windowId === "number") {
			await ext.windows.update(tab.windowId, { focused: true });
		}
		await ext.tabs.update(tabId, { active: true });
		return true;
	} catch {
		return false;
	}
}

export async function controlMediaSession(
	tabId: number,
	action: MediaControlAction,
): Promise<boolean> {
	return (await executeMediaPage(tabId, { type: "control", action })) === true;
}

/** Playback position of the page's media element; null when nothing is seekable. */
export async function readMediaSessionProgress(
	tabId: number,
): Promise<MediaProgress | null> {
	const result = await executeMediaPage(tabId, { type: "progress" });
	if (typeof result !== "object" || result === null) return null;
	const record = result as Partial<MediaProgress>;
	return typeof record.currentTime === "number" &&
		typeof record.duration === "number" &&
		typeof record.playing === "boolean"
		? {
				currentTime: record.currentTime,
				duration: record.duration,
				playing: record.playing,
			}
		: null;
}

/** Seek the page's media element to a 0–1 fraction of its duration. */
export async function seekMediaSession(
	tabId: number,
	fraction: number,
): Promise<boolean> {
	return (
		(await executeMediaPage(tabId, {
			type: "seek",
			fraction: Math.min(1, Math.max(0, fraction)),
		})) === true
	);
}

/** Read a page MediaSession artwork URL once after an explicit user click. */
export async function readMediaSessionArtwork(
	tabId: number,
): Promise<string | null> {
	const result = await executeIsolatedArtworkRead(tabId);
	return typeof result === "string" ? safeArtwork(result) : null;
}

/** Inject once, and only after the user chooses a device in the output picker. */
export async function setMediaSessionOutput(
	tabId: number,
	deviceId: string,
): Promise<MediaOutputResult> {
	const result: unknown = await executeMediaPage(tabId, {
		type: "set-output",
		deviceId,
	});
	return isMediaOutputResult(result) ? result : { ok: false, reason: "failed" };
}

/** Request microphone permission on the media site's origin to reveal device labels. */
export async function requestMediaSessionOutputLabels(
	tabId: number,
): Promise<MediaOutputResult> {
	const result: unknown = await executeMediaPage(tabId, {
		type: "request-output-labels",
	});
	return isMediaOutputResult(result) ? result : { ok: false, reason: "failed" };
}

/** Enumerate devices once when the user opens the output picker. */
export async function enumerateMediaSessionOutputs(tabId: number): Promise<{
	ok: boolean;
	devices: MediaAudioOutputDevice[];
	reason?: string;
}> {
	const result: unknown = await executeMediaPage(tabId, {
		type: "list-outputs",
	});
	if (typeof result !== "object" || result === null || !("devices" in result)) {
		return { ok: false, devices: [], reason: "failed" };
	}
	const record = result as {
		ok?: unknown;
		devices?: unknown;
		reason?: unknown;
	};
	const devices = Array.isArray(record.devices)
		? record.devices.filter(
				(device): device is MediaAudioOutputDevice =>
					typeof device === "object" &&
					device !== null &&
					"deviceId" in device &&
					typeof device.deviceId === "string" &&
					"label" in device &&
					typeof device.label === "string",
			)
		: [];
	return {
		ok: record.ok === true,
		devices,
		reason: typeof record.reason === "string" ? record.reason : undefined,
	};
}

function isMediaOutputResult(value: unknown): value is MediaOutputResult {
	return (
		typeof value === "object" &&
		value !== null &&
		"ok" in value &&
		typeof value.ok === "boolean"
	);
}

const LAST_MEDIA_KEY = "ktab-last-media";
let lastRemembered: string | null = null;

function safeMediaUrl(value: unknown): string | null {
	if (typeof value !== "string" || value.length > 2048) return null;
	try {
		const url = new URL(value);
		return url.protocol === "https:" || url.protocol === "http:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

/** Keep the most recent player outside the settings envelope, like the icon cache. */
export async function rememberLastMedia(
	session: MediaSessionSnapshot,
): Promise<void> {
	const url = safeMediaUrl(session.url);
	if (!url) return;
	const value = JSON.stringify({
		url,
		title: session.title,
		artist: session.artist,
		artwork: session.artwork,
		artworkSource: session.artworkSource,
		updatedAt: session.updatedAt,
	});
	if (value === lastRemembered) return;
	try {
		await ext.storage.local.set({ [LAST_MEDIA_KEY]: value });
		lastRemembered = value;
	} catch {
		// Storage quota or a denied write must never break playback controls.
	}
}

/** Last player, used when the widget is set to keep the cover after playback stops. */
export async function readLastMedia(): Promise<MediaSessionSnapshot | null> {
	try {
		const stored = (await ext.storage.local.get(LAST_MEDIA_KEY)) as Record<
			string,
			unknown
		>;
		const value = stored[LAST_MEDIA_KEY];
		if (typeof value !== "string") return null;
		const record = JSON.parse(value) as Record<string, unknown>;
		const url = safeMediaUrl(record.url);
		if (!url) return null;
		return {
			tabId: -1,
			updatedAt:
				typeof record.updatedAt === "number" ? record.updatedAt : Date.now(),
			title: typeof record.title === "string" ? record.title : hostForTab(url),
			artist: typeof record.artist === "string" ? record.artist : hostForTab(url),
			album: "",
			artwork: safeArtwork(
				typeof record.artwork === "string" ? record.artwork : undefined,
			),
			artworkSource:
				record.artworkSource === "youtube" ||
				record.artworkSource === "favicon" ||
				record.artworkSource === "media-session"
					? record.artworkSource
					: undefined,
			playing: false,
			currentTime: 0,
			duration: 0,
			canNext: true,
			canPrevious: true,
			url,
		};
	} catch {
		return null;
	}
}

/** Resume a live tab when possible; otherwise reopen the saved player URL. */
export async function resumeMediaSession(
	session: MediaSessionSnapshot,
): Promise<boolean> {
	if (session.tabId > 0 && (await controlMediaSession(session.tabId, "play"))) {
		return true;
	}
	const url = safeMediaUrl(session.url);
	if (!url) return false;
	try {
		// Open the player in the background: the dashboard stays put and the
		// page can start audio without stealing focus.
		await ext.tabs.create({ url, active: false });
		return true;
	} catch {
		return false;
	}
}
