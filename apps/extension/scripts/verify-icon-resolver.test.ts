import { readFileSync } from "node:fs";

// In-memory chrome.storage.local shim — mirrors verify-persistence-protocol.test.ts.
// bun test runs outside a browser, so the store's chrome path needs a `chrome`
// global before the modules under test load; the dynamic imports below keep
// that ordering honest down to the persist layer's first hydration read.
const mem = new Map<string, unknown>();
const storageArea = {
	async get(keys: string | string[] | Record<string, unknown>) {
		const wanted = Array.isArray(keys)
			? keys
			: typeof keys === "string"
				? [keys]
				: Object.keys(keys);
		const out: Record<string, unknown> = {};
		for (const key of wanted) {
			if (mem.has(key)) out[key] = mem.get(key);
		}
		return out;
	},
	async set(items: Record<string, unknown>) {
		for (const [key, value] of Object.entries(items)) mem.set(key, value);
	},
	async remove(keys: string | string[]) {
		for (const key of Array.isArray(keys) ? keys : [keys]) mem.delete(key);
	},
	async clear() {
		mem.clear();
	},
};
(globalThis as Record<string, unknown>).chrome = {
	storage: {
		local: storageArea,
		onChanged: {
			addListener: () => undefined,
			removeListener: () => undefined,
		},
	},
};
(globalThis as Record<string, unknown>).localStorage = {
	getItem: (k: string) => (mem.has(k) ? (mem.get(k) as string) : null),
	setItem: (k: string, v: string) => void mem.set(k, String(v)),
	removeItem: (k: string) => void mem.delete(k),
	clear: () => mem.clear(),
} as Storage;
(globalThis as Record<string, unknown>).window = {
	addEventListener: () => undefined,
	removeEventListener: () => undefined,
};

import { beforeEach, describe, expect, test } from "bun:test";
import { DOMParser } from "linkedom";

import type { DecodedAsset, ProbePlan } from "../src/lib/icon-resolver";

// linkedom supplies the DOMParser that the extraction step expects outside a
// browser page context (mirrors verify-bookmark-html-hierarchy.test.ts).
Object.assign(globalThis, { DOMParser });

const {
	assetFamilyKey,
	extractSiteIconCandidates,
	findSvgRoute,
	interpretTreatment,
	isUnsafeSvgGlyphPaint,
	manifestCandidates,
	iconBrandName,
	itunesSearchUrl,
	parsePurpose,
	parseSizes,
	pickITunesArtworkUrl,
	resolveIconForDomain,
	scoreCandidate,
} = await import("../src/lib/icon-resolver");
const { useIconCacheStore } = await import("../src/stores/icon-cache-store");
const { saveMacOSiconsSettings, searchMacOSicons } = await import(
	"../src/services/macosicons"
);

const OPAQUE_FULL: DecodedAsset = {
	naturalWidth: 180,
	naturalHeight: 180,
	opaqueEdgeRatio: 0.95,
};

const FULL_MEASURE = async () => ({ ...OPAQUE_FULL });

const NONE_MEASURE = async () => null;

function records(): Record<string, unknown> {
	return useIconCacheStore.getState().records as Record<string, unknown>;
}

function resetStore(): void {
	mem.clear();
	useIconCacheStore.setState({ records: {} });
}

const FALLBACK_FETCH = globalThis.fetch;

type FetchResult = {
	ok: boolean;
	status: number;
	url?: string;
	text: string;
};

function stubFetch(handler: (url: string) => FetchResult): void {
	// Response-shaped: the resolver calls await res.text() (method), reads
	// res.ok / res.status / res.url, and uses the no-body text fallback path.
	globalThis.fetch = (async (input: unknown) => {
		const url = String(input);
		const outcome = handler(url);
		return {
			ok: outcome.ok,
			status: outcome.status,
			url: outcome.url ?? url,
			body: null,
			text: () => Promise.resolve(outcome.text),
		};
	}) as unknown as typeof globalThis.fetch;
}

describe("icon resolution ladder (parsers)", () => {
	test("parseSizes reads the widest declared size", () => {
		expect(parseSizes("192x192")).toBe(192);
		expect(parseSizes("512x512 256x256")).toBe(512);
		expect(parseSizes(null)).toBe(0);
		expect(parseSizes("")).toBe(0);
		expect(parseSizes("any")).toBe(0);
	});

	test("candidate scores follow the quality tiers, not a rigid rung order", () => {
		// apple-touch beats a sparse manifest; a big manifest beats svg; …
		expect(scoreCandidate("shadow-touch", 180, false)).toBe(90);
		expect(scoreCandidate("manifest", 192, false)).toBe(86);
		expect(scoreCandidate("rel-icon", 0, true)).toBe(82);
		expect(scoreCandidate("manifest", 96, false)).toBeLessThan(82);
		expect(scoreCandidate("rel-icon", 0 /* unknown raster */, false)).toBe(45);
	});

	test("manifest purpose decides what may ever be shown", () => {
		// A monochrome entry is an ALPHA MASK (the spec discards its colour):
		// it can never be the icon we render.
		expect(scoreCandidate("manifest", 512, false, "monochrome")).toBe(0);
		// "any" is the real icon; "maskable" is padded artwork, so it ranks
		// just below an "any" icon of the same size.
		expect(scoreCandidate("manifest", 512, false, "maskable")).toBeLessThan(
			scoreCandidate("manifest", 512, false, "any"),
		);
		expect(parsePurpose("any maskable")).toBe("any");
		expect(parsePurpose("maskable")).toBe("maskable");
		expect(parsePurpose("monochrome")).toBe("monochrome");
		expect(parsePurpose("fizzbuzz")).toBe("any");
		expect(parsePurpose(undefined)).toBe("any");
	});

	test("an apple-touch-icon file outranks a generic manifest raster", () => {
		const generic = scoreCandidate("manifest", 192, false, "any");
		const appIcon = scoreCandidate(
			"manifest",
			192,
			false,
			"any",
			"https://example.com/apple-touch-icon-192x192.png",
		);
		expect(appIcon).toBeGreaterThan(generic);
	});

	test("only app-scale rasters can become an app tile", () => {
		// A 32px favicon is a favicon, even when it is fully opaque.
		expect(
			interpretTreatment({
				naturalWidth: 32,
				naturalHeight: 32,
				opaqueEdgeRatio: 1,
			}),
		).toBe("glyph");
		// 96px+ and opaque → the artwork IS the icon.
		expect(
			interpretTreatment({
				naturalWidth: 96,
				naturalHeight: 96,
				opaqueEdgeRatio: 0.95,
			}),
		).toBe("full");
	});

	test("one artwork family is probed once, whatever sizes it ships", () => {
		expect(assetFamilyKey("https://x.dev/apple-touch-icon-256x256.png")).toBe(
			"apple-touch-icon",
		);
		expect(assetFamilyKey("https://x.dev/apple-touch-icon-57x57.png")).toBe(
			"apple-touch-icon",
		);
		expect(assetFamilyKey("https://x.dev/favicon_192x192_v2.png")).toBe(
			"favicon",
		);
		// Different artwork keeps its own key.
		expect(assetFamilyKey("https://x.dev/app-icon-512-abc123.png")).toBe(
			"app-icon-512-abc123",
		);
	});

	test("treatment classification: opaque large squares go full, small or hollow stay glyph", () => {
		expect(
			interpretTreatment({
				naturalWidth: 96,
				naturalHeight: 96,
				opaqueEdgeRatio: 0.9,
			}),
		).toBe("full");
		expect(
			interpretTreatment({
				naturalWidth: 96,
				naturalHeight: 96,
				opaqueEdgeRatio: 0.4,
			}),
		).toBe("glyph");
		expect(
			interpretTreatment({
				naturalWidth: 32,
				naturalHeight: 32,
				opaqueEdgeRatio: 0.99,
			}),
		).toBe("glyph");
	});

	test("svg glyph paint: adaptive-to-white and plain near-white are unsafe on the light plate", () => {
		// chatgpt.com's favicon.svg shape: black in the light scheme, white
		// under prefers-color-scheme: dark. As an <img> glyph on the always-
		// light tile face it flips invisible whenever the embedding scheme
		// is dark — the white-knot-on-white-plate defect.
		expect(
			isUnsafeSvgGlyphPaint(
				`<svg xmlns="http://www.w3.org/2000/svg"><style>:root{fill:#000}@media (prefers-color-scheme: dark){:root{fill:#fff}}</style><path d="M0 0"/></svg>`,
			),
		).toBe(true);
		// Plain monochrome near-white paint, no media query involved.
		expect(
			isUnsafeSvgGlyphPaint(`<svg><path fill="white" d="M0 0"/></svg>`),
		).toBe(true);
		expect(
			isUnsafeSvgGlyphPaint(
				`<svg fill="none"><path fill="#ffffff" d="M0 0"/></svg>`,
			),
		).toBe(true);
		// Dark paint stays safe.
		expect(
			isUnsafeSvgGlyphPaint(`<svg><path fill="#000" d="M0 0"/></svg>`),
		).toBe(false);
		// A dark variant that paints dark is a dark-on-dark design, not a
		// light-plate hazard: the light scheme still paints the brand mark.
		expect(
			isUnsafeSvgGlyphPaint(
				"<svg><style>:root{fill:#123456}@media (prefers-color-scheme: dark){:root{fill:#000}}</style></svg>",
			),
		).toBe(false);
		// Coloured marks with a white interior detail are not monochrome
		// near-white paint (the YC "y18" shape: orange field, white glyph).
		expect(
			isUnsafeSvgGlyphPaint(
				`<svg><rect fill="#f60"/><path fill="#fff"/></svg>`,
			),
		).toBe(false);
		// No declared fills: default painting is black, stays safe.
		expect(isUnsafeSvgGlyphPaint(`<svg><path d="M0 0"/></svg>`)).toBe(false);
	});

	test("extraction resolves hrefs and orders nothing (scoring stays pure)", () => {
		const doc = new DOMParser().parseFromString(
			`<html><head>
				<link rel="apple-touch-icon" sizes="180x180" href="/touch.png">
				<link rel="apple-touch-icon" href="/touch-120.png" sizes="120x120">
				<link rel="icon" type="image/svg+xml" href="icon.svg">
				<link rel="shortcut icon" href="/favicon.ico">
				<link rel="manifest" href="/site.webmanifest">
			</head><body></body></html>`,
			"text/html",
		);
		const plan: ProbePlan = extractSiteIconCandidates(
			doc as unknown as Document,
			"https://example.com/app/",
		);
		const hrefs = plan.candidates.map((c) => c.href);
		expect(hrefs).toContain("https://example.com/touch.png");
		// Relative hrefs resolve against the page's directory, not the origin.
		expect(hrefs).toContain("https://example.com/app/icon.svg");
		expect(hrefs).toContain("https://example.com/favicon.ico");
		expect(plan.manifestHref).toBe("https://example.com/site.webmanifest");
		const apple = plan.candidates.filter((c) => c.source === "shadow-touch");
		expect(apple).toHaveLength(2);
	});

	test("<base href> anchors relative icon URLs", () => {
		const doc = new DOMParser().parseFromString(
			`<html><head><base href="https://cdn.example.net/a/b/">
				<link rel="icon" href="mark.png" sizes="64x64">
			</head><body></body></html>`,
			"text/html",
		);
		const plan = extractSiteIconCandidates(
			doc as unknown as Document,
			"https://example.com/",
		);
		expect(plan.candidates[0]?.href).toBe(
			"https://cdn.example.net/a/b/mark.png",
		);
	});

	test("manifest candidates come out sorted widest-first with absolute URLs", () => {
		const list = manifestCandidates(
			"https://example.com/site.webmanifest",
			`{"icons":[
				{"src":"/a-192.png","sizes":"192x192"},
				{"src":"/a-512.png","sizes":"512x512"},
				{"src":"b.svg","type":"image/svg+xml"}
			]}`,
		);
		expect(list[0]?.href).toBe("https://example.com/a-512.png");
		expect(list[list.length - 1]?.isSvg).toBe(true);
		expect(list.every((c) => c.href.startsWith("https://"))).toBe(true);
	});
});

describe("icon resolution ladder (end-to-end records)", () => {
	beforeEach(async () => {
		resetStore();
		await saveMacOSiconsSettings({ enabled: false, apiKey: "" });
		globalThis.fetch = FALLBACK_FETCH;
	});

	test("apple-touch icon wins and is recorded as a full tile", async () => {
		stubFetch((url) => ({
			ok: true,
			status: 200,
			text:
				url === "https://example.org/"
					? '<html><head><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"></head><body></body></html>'
					: "",
		}));
		await resolveIconForDomain(
			"example.org",
			"https://example.org/",
			FULL_MEASURE,
		);
		const record = records()["example.org"] as
			| { kind: string; source: string; treatment: string; src: string }
			| undefined;
		expect(record).toBeDefined();
		expect(record?.kind).toBe("image");
		expect(record?.source).toBe("shadow-touch");
		expect(record?.treatment).toBe("full");
		expect(record?.src).toBe("https://example.org/apple-touch-icon.png");
	});

	test("a dead-end site records a negative only after the provider verifies it", async () => {
		const ddgStatuses = new Map<string, number>();
		stubFetch((url) => {
			ddgStatuses.set(url, 404);
			return { ok: false, status: 404, text: "" };
		});
		await resolveIconForDomain(
			"bare.example",
			"https://bare.example/",
			NONE_MEASURE,
		);
		const record = records()["bare.example"] as
			| { kind: string; source: string }
			| undefined;
		expect(record).toBeDefined();
		expect(record?.kind).toBe("none");
		expect(record?.source).toBe("provider");
	});

	test("an unreachable site never gets a (false) negative record", async () => {
		stubFetch(() => {
			throw new Error("offline");
		});
		await resolveIconForDomain(
			"down.example",
			"https://down.example/",
			NONE_MEASURE,
		);
		expect(records()["down.example"]).toBeUndefined();
	});

	test("when the page has no links but /favicon.ico decodes, the direct rung wins", async () => {
		stubFetch((url) => ({
			ok: true,
			status: 200,
			text:
				url === "https://minimal.example/"
					? "<html><head><title>minimal</title></head></html>"
					: "",
		}));
		await resolveIconForDomain(
			"minimal.example",
			"https://minimal.example/",
			// favicon.ico measures via origin both as a 16px glyph-shaped asset
			// and ico path; use the full tile to confirm data flows through.
			FULL_MEASURE,
		);
		const record = records()["minimal.example"] as
			| { kind: string; source: string; src: string }
			| undefined;
		expect(record?.kind).toBe("image");
		expect(record?.source).toBe("probe");
		expect(record?.src).toBe("https://minimal.example/favicon.ico");
	});

	test("a manifest's monochrome mask is never selected, even at 512px", async () => {
		// YouTube's real manifest shape: a monochrome 512 logo, a maskable
		// 512 logo and the actual "any" 192 app icon. Only the "any" entry
		// may ever be shown.
		stubFetch((url) => {
			if (url === "https://mono.example/") {
				return {
					ok: true,
					status: 200,
					text: '<html><head><link rel="manifest" href="/app.webmanifest"></head><body></body></html>',
				};
			}
			if (url === "https://mono.example/app.webmanifest") {
				return {
					ok: true,
					status: 200,
					text: JSON.stringify({
						icons: [
							{
								src: "/logo_512x512.png",
								sizes: "512x512",
								purpose: "monochrome",
							},
							{
								src: "/maskable_512x512.png",
								sizes: "512x512",
								purpose: "maskable",
							},
							{ src: "/favicon_192x192.png", sizes: "192x192" },
						],
					}),
				};
			}
			return { ok: true, status: 200, text: "" };
		});
		await resolveIconForDomain(
			"mono.example",
			"https://mono.example/",
			FULL_MEASURE,
		);
		const record = records()["mono.example"] as
			| { kind: string; source: string; src: string; treatment: string }
			| undefined;
		expect(record?.src).toBe("https://mono.example/favicon_192x192.png");
		expect(record?.treatment).toBe("full");
	});

	test("ten apple-touch sizes do not starve the real app icon", async () => {
		// A site that ships the same artwork in ten sizes plus one manifest
		// app icon: the family dedup keeps the decode budget for the icon
		// that actually matters.
		const sizes = [57, 60, 72, 76, 114, 120, 144, 152, 180, 256];
		const links = sizes
			.map(
				(size) =>
					`<link rel="apple-touch-icon" sizes="${size}x${size}" href="/apple-touch-icon-${size}x${size}.png">`,
			)
			.join("");
		stubFetch((url) => {
			if (url === "https://many.example/") {
				return {
					ok: true,
					status: 200,
					text: `<html><head>${links}<link rel="manifest" href="/app.webmanifest"></head><body></body></html>`,
				};
			}
			if (url === "https://many.example/app.webmanifest") {
				return {
					ok: true,
					status: 200,
					text: JSON.stringify({
						icons: [{ src: "/app-icon-512.png", sizes: "512x512" }],
					}),
				};
			}
			return { ok: true, status: 200, text: "" };
		});
		await resolveIconForDomain(
			"many.example",
			"https://many.example/",
			// The apple-touch family is transparent (a mark, not a tile), so
			// only the manifest icon can be the app tile.
			async (assetUrl) =>
				assetUrl.includes("apple-touch-icon")
					? { naturalWidth: 256, naturalHeight: 256, opaqueEdgeRatio: 0.2 }
					: { naturalWidth: 512, naturalHeight: 512, opaqueEdgeRatio: 1 },
		);
		const record = records()["many.example"] as
			| { kind: string; source: string; src: string; treatment: string }
			| undefined;
		expect(record?.src).toBe("https://many.example/app-icon-512.png");
		expect(record?.treatment).toBe("full");
	});

	test("a provider hit fills the record when the site declares no icons", async () => {
		// Site is up, but page/doctype declares nothing and /favicon.ico is
		// dead (measure says no); DDG still has a verifiable glyph for it.
		stubFetch((url) => ({
			ok: true,
			status: 200,
			text:
				url === "https://ddg.example/"
					? "<html><head><title>ddg fallback</title></head></html>"
					: "",
		}));
		await resolveIconForDomain(
			"ddg.example",
			"https://ddg.example/",
			async (assetUrl) =>
				assetUrl === "https://icons.duckduckgo.com/ip3/ddg.example.ico"
					? { naturalWidth: 48, naturalHeight: 48, opaqueEdgeRatio: 0.3 }
					: null,
		);
		const record = records()["ddg.example"] as
			| { kind: string; source: string; src: string; treatment: string }
			| undefined;
		expect(record?.kind).toBe("image");
		expect(record?.source).toBe("provider");
		expect(record?.src).toBe(
			"https://icons.duckduckgo.com/ip3/ddg.example.ico",
		);
		expect(record?.treatment).toBe("glyph");
	});

	test("invalid URLs write nothing", async () => {
		await resolveIconForDomain("chrome", "chrome://settings/", FULL_MEASURE);
		await resolveIconForDomain("", "https://example.com/", FULL_MEASURE);
		expect(Object.keys(records()) ?? []).toHaveLength(0);
	});

	test("online provider URLs normalize common brand names", () => {
		expect(iconBrandName("github.com")).toBe("GitHub");
		expect(iconBrandName("chatgpt.com")).toBe("ChatGPT");
		// Subdomain services keep their own brand — music.youtube.com must
		// never collapse onto the YouTube root brand.
		expect(iconBrandName("music.youtube.com")).toBe("YouTube Music");
		expect(iconBrandName("mail.google.com")).toBe("Gmail");
		// drive.google.com is its own service — never the google.com brand.
		expect(iconBrandName("drive.google.com")).toBe("Google Drive");
		const search = new URL(itunesSearchUrl("ChatGPT"));
		expect(search.hostname).toBe("itunes.apple.com");
		expect(search.pathname).toBe("/search");
		expect(search.searchParams.get("term")).toBe("ChatGPT");
		expect(search.searchParams.get("entity")).toBe("software");
	});

	test("iTunes artwork picks only the brand's own app, never a fuzzy neighbour", () => {
		// Gmail's track name carries a subtitle: word-boundary prefix matches.
		expect(
			pickITunesArtworkUrl("Gmail", [
				{
					trackName: "Gmail - Email by Google",
					artworkUrl512: "https://is1.example/gmail.jpg",
				},
				{
					trackName: "YouTube",
					artworkUrl512: "https://is1.example/youtube.jpg",
				},
			]),
		).toBe("https://is1.example/gmail.jpg");
		// Vercel has no official app: fuzzy third-party matches are rejected.
		expect(
			pickITunesArtworkUrl("Vercel", [
				{
					trackName: "Rev for Vercel",
					artworkUrl512: "https://is1.example/rev.jpg",
				},
				{
					trackName: "v0",
					artworkUrl512: "https://is1.example/v0.jpg",
				},
			]),
		).toBeNull();
		// Exact normalized match beats an earlier prefix match.
		expect(
			pickITunesArtworkUrl("Threads", [
				{
					trackName: "Threads Studio",
					artworkUrl512: "https://is1.example/studio.jpg",
				},
				{
					trackName: "Threads",
					artworkUrl512: "https://is1.example/threads.jpg",
				},
			]),
		).toBe("https://is1.example/threads.jpg");
		// Insecure artwork URLs are never returned.
		expect(
			pickITunesArtworkUrl("ChatGPT", [
				{
					trackName: "ChatGPT",
					artworkUrl512: "http://is1.example/chatgpt.jpg",
				},
			]),
		).toBeNull();
	});

	test("macOSicons searches use the personal key and reject unsafe asset URLs", async () => {
		const requests: Array<{ url: string; init?: RequestInit }> = [];
		const hit = await searchMacOSicons("GitHub", "personal-key", (async (
			input,
			init,
		) => {
			requests.push({ url: String(input), init });
			return new Response(
				JSON.stringify({
					hits: [
						{ lowResPngUrl: "http://insecure.example/icon.png" },
						{
							appName: "GitHub",
							lowResPngUrl: "https://cdn.example/icon.png",
							credit: "Example Artist",
							creditUrl: "javascript:alert(1)",
							uploadedBy: "uploader",
						},
					],
				}),
				{ status: 200, headers: { "content-type": "application/json" } },
			);
		}) as typeof fetch);

		expect(requests).toHaveLength(1);
		expect(requests[0]?.url).toBe("https://api.macosicons.com/api/v1/search");
		expect(requests[0]?.init?.method).toBe("POST");
		expect(new Headers(requests[0]?.init?.headers).get("x-api-key")).toBe(
			"personal-key",
		);
		expect(requests[0]?.init?.body).toBe(JSON.stringify({ query: "GitHub" }));
		expect(hit).toMatchObject({
			lowResPngUrl: "https://cdn.example/icon.png",
			credit: "Example Artist",
			creditUrl: "",
			uploadedBy: "uploader",
		});
	});

	test("macOSicons picks the best name match, never a blind first hit", async () => {
		const fetcher = (hits: unknown[]) =>
			(async () =>
				new Response(JSON.stringify({ hits }), {
					status: 200,
					headers: { "content-type": "application/json" },
				})) as unknown as typeof fetch;

		// Fuzzy first hit (generic Google) must not win over an exact Gmail hit.
		const gmail = await searchMacOSicons(
			"Gmail",
			"personal-key",
			fetcher([
				{ appName: "Google", lowResPngUrl: "https://cdn.example/google.png" },
				{ appName: "Gmail", lowResPngUrl: "https://cdn.example/gmail.png" },
			]),
		);
		expect(gmail?.appName).toBe("Gmail");
		expect(gmail?.lowResPngUrl).toBe("https://cdn.example/gmail.png");

		// Containment counts when there is no exact hit.
		const music = await searchMacOSicons(
			"YouTube Music",
			"personal-key",
			fetcher([
				{ appName: "YouTube", lowResPngUrl: "https://cdn.example/yt.png" },
				{
					appName: "YouTube Music",
					lowResPngUrl: "https://cdn.example/ytmusic.png",
				},
			]),
		);
		expect(music?.appName).toBe("YouTube Music");

		// No name match at all -> no verdict (ladder continues instead of
		// caching a wrong app under this domain for the TTL).
		const miss = await searchMacOSicons(
			"Gmail",
			"personal-key",
			fetcher([
				{
					appName: "Google Maps",
					lowResPngUrl: "https://cdn.example/maps.png",
				},
			]),
		);
		expect(miss).toBeNull();
	});

	test("macOSicons prefers official app icons, falling back to non-official matches", async () => {
		const fetcher = (hits: unknown[]) =>
			(async () =>
				new Response(JSON.stringify({ hits }), {
					status: 200,
					headers: { "content-type": "application/json" },
				})) as unknown as typeof fetch;

		// Directory order is upload time: the community Threads upload comes
		// first, but the official Threads icon must win.
		const threads = await searchMacOSicons(
			"Threads",
			"personal-key",
			fetcher([
				{
					appName: "Threads",
					isOfficial: false,
					lowResPngUrl: "https://cdn.example/threads-community.png",
				},
				{
					appName: "Threads",
					isOfficial: true,
					lowResPngUrl: "https://cdn.example/threads-official.png",
				},
			]),
		);
		expect(threads?.lowResPngUrl).toBe(
			"https://cdn.example/threads-official.png",
		);
		expect(threads?.isOfficial).toBe(true);

		// Official artwork outranks a non-official exact match even when its
		// name is only a containment match.
		const drive = await searchMacOSicons(
			"Google Drive",
			"personal-key",
			fetcher([
				{
					appName: "Google Drive",
					isOfficial: false,
					lowResPngUrl: "https://cdn.example/drive-custom.png",
				},
				{
					appName: "Google Drive (Official)",
					isOfficial: true,
					lowResPngUrl: "https://cdn.example/drive-official.png",
				},
			]),
		);
		expect(drive?.lowResPngUrl).toBe("https://cdn.example/drive-official.png");

		// No official icon exists for ChatGPT/Vercel: fall back to the best
		// name-matching community icon instead of dropping the provider.
		const chatgpt = await searchMacOSicons(
			"ChatGPT",
			"personal-key",
			fetcher([
				{
					appName: "ChatGPT",
					isOfficial: false,
					lowResPngUrl: "https://cdn.example/chatgpt.png",
				},
			]),
		);
		expect(chatgpt?.lowResPngUrl).toBe("https://cdn.example/chatgpt.png");
		expect(chatgpt?.isOfficial).toBe(false);

		// An official icon for an unrelated app never beats a name match.
		const gmail = await searchMacOSicons(
			"Gmail",
			"personal-key",
			fetcher([
				{
					appName: "Google Maps",
					isOfficial: true,
					lowResPngUrl: "https://cdn.example/maps-official.png",
				},
				{
					appName: "Gmail",
					isOfficial: false,
					lowResPngUrl: "https://cdn.example/gmail.png",
				},
			]),
		);
		expect(gmail?.lowResPngUrl).toBe("https://cdn.example/gmail.png");
		expect(gmail?.isOfficial).toBe(false);
	});

	test("SVGL lookup prefers exact host, then curated brand, then parent host", async () => {
		const FALLBACK = globalThis.fetch;
		globalThis.fetch = (async (input: unknown) => {
			const url = String(input);
			if (url.includes("api.svgl.app")) {
				return new Response(
					JSON.stringify([
						{
							title: "Google",
							url: "https://www.google.com/",
							route: {
								dark: "https://svgl.app/google-dark.svg",
								light: "https://svgl.app/google-light.svg",
							},
						},
						{
							title: "Gmail",
							url: "https://www.gmail.com/",
							route: {
								dark: "https://svgl.app/gmail-dark.svg",
								light: "https://svgl.app/gmail-light.svg",
							},
						},
						{
							// Real SVGL shape: the Drive item is catalogued
							// under google.com/drive/, NOT drive.google.com.
							title: "Google Drive",
							url: "https://www.google.com/drive/",
							route: "https://svgl.app/drive.svg",
						},
						{
							title: "YouTube",
							url: "https://www.youtube.com/",
							route: "https://svgl.app/youtube.svg",
						},
						{
							title: "YouTube Music",
							url: "https://music.youtube.com/",
							route: "https://svgl.app/ytmusic.svg",
						},
					]),
					{ status: 200, headers: { "content-type": "application/json" } },
				);
			}
			return new Response("", { status: 404 });
		}) as unknown as typeof globalThis.fetch;
		try {
			// Curated brand beats the google.com parent suffix (no generic "G").
			expect(await findSvgRoute("https://mail.google.com/mail/u/0/")).toBe(
				"https://svgl.app/gmail-dark.svg",
			);
			// drive.google.com is its own service: the exact-host curated
			// entry must win over the google.com parent suffix, or every
			// surface (loose, folder page, folder preview) renders the
			// generic Google "G" instead of Drive.
			expect(
				await findSvgRoute("https://drive.google.com/drive/my-drive"),
			).toBe("https://svgl.app/drive.svg");
			// ...while the google.com root keeps its own "G".
			expect(await findSvgRoute("https://www.google.com/")).toBe(
				"https://svgl.app/google-dark.svg",
			);
			// Exact hostname beats the youtube.com parent item.
			expect(await findSvgRoute("https://music.youtube.com/")).toBe(
				"https://svgl.app/ytmusic.svg",
			);
			expect(await findSvgRoute("https://www.youtube.com/watch?v=x")).toBe(
				"https://svgl.app/youtube.svg",
			);
			expect(await findSvgRoute("https://www.google.com/search")).toBe(
				"https://svgl.app/google-dark.svg",
			);
		} finally {
			globalThis.fetch = FALLBACK;
		}
	});

	test("cache generation stamps new records and drops pre-generation ones", async () => {
		const { ICON_CACHE_GENERATION, readIconCacheSnapshot } = await import(
			"../src/stores/icon-cache-store"
		);
		// Generation 5 exists to drop generation-4 verdicts at read time —
		// records written by the old Simple Icons/Google-favicon ladder — so
		// they re-probe lazily on next sight instead of pinning the removed
		// sources for the whole TTL. (Generation 4 dropped cached white
		// favicon.svg glyphs; generation 3 dropped the drive.google.com "G".)
		expect(ICON_CACHE_GENERATION).toBe(5);
		const entry = {
			kind: "image",
			source: "shadow-touch",
			src: "https://example.com/apple-touch-icon.png",
			treatment: "full",
			width: 180,
			height: 180,
			fetchedAt: Date.now(),
		};
		useIconCacheStore.getState().model("gen.example", entry as never);
		const stamped = records()["gen.example"] as { v?: number } | undefined;
		expect(stamped?.v).toBe(ICON_CACHE_GENERATION);

		// A persisted pre-generation record (no v) is dropped on read.
		mem.set(
			"ktab-icon-cache-snapshot",
			JSON.stringify({ "old.example": entry }),
		);
		expect(readIconCacheSnapshot()).toEqual({});

		// Generation-2, -3 and -4 records (written before the bump) are
		// dropped too, while a current-generation record survives the same
		// read path.
		mem.set(
			"ktab-icon-cache-snapshot",
			JSON.stringify({
				"drive.google.com": { ...entry, v: 2 },
				"chatgpt.com": { ...entry, v: 3 },
				"github.com": { ...entry, v: 4 },
				"gen.example": { ...entry, v: ICON_CACHE_GENERATION },
			}),
		);
		const snapshot = readIconCacheSnapshot();
		expect(snapshot["drive.google.com"]).toBeUndefined();
		expect(snapshot["chatgpt.com"]).toBeUndefined();
		expect(snapshot["github.com"]).toBeUndefined();
		expect(snapshot["gen.example"]).toBeDefined();
		mem.delete("ktab-icon-cache-snapshot");
	});

	test("site app icon always wins, ahead of iTunes and macOSicons", async () => {
		await saveMacOSiconsSettings({ enabled: true, apiKey: "personal-key" });
		const calls: string[] = [];
		globalThis.fetch = (async (input: unknown) => {
			calls.push(String(input));
			return new Response(
				'<html><head><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"></head><body></body></html>',
				{ status: 200, headers: { "content-type": "text/html" } },
			);
		}) as typeof fetch;
		await resolveIconForDomain(
			"site.example",
			"https://site.example/",
			FULL_MEASURE,
		);
		expect(calls).toEqual(["https://site.example/"]);
		expect(records()["site.example"]).toMatchObject({
			kind: "image",
			source: "shadow-touch",
			treatment: "full",
			src: "https://site.example/apple-touch-icon.png",
		});
	});

	test("online sources stay off without opt-in: no iTunes call", async () => {
		await saveMacOSiconsSettings({ enabled: false, apiKey: "" });
		const calls: string[] = [];
		stubFetch((url) => {
			calls.push(url);
			if (url === "https://github.com/")
				return { ok: true, status: 200, text: "<html><head></head></html>" };
			return { ok: false, status: 404, text: "" };
		});
		await resolveIconForDomain(
			"github.com",
			"https://github.com/",
			NONE_MEASURE,
		);
		expect(calls.some((url) => url.includes("itunes.apple.com"))).toBe(false);
		expect(records()["github.com"]).toMatchObject({
			kind: "none",
			source: "provider",
		});
	});

	test("iTunes official App Store artwork resolves when the site has no app icon", async () => {
		await saveMacOSiconsSettings({ enabled: true, apiKey: "" });
		const calls: string[] = [];
		const artwork = "https://is1.example/threads-official.png";
		stubFetch((url) => {
			calls.push(url);
			if (url === "https://threads.net/")
				return { ok: true, status: 200, text: "<html><head></head></html>" };
			if (url.startsWith("https://itunes.apple.com/search"))
				return {
					ok: true,
					status: 200,
					text: JSON.stringify({
						results: [
							{ trackName: "Threads", artworkUrl512: artwork },
							{
								trackName: "Threads Studio",
								artworkUrl512: "https://is1.example/wrong.png",
							},
						],
					}),
				};
			return { ok: false, status: 404, text: "" };
		});
		await resolveIconForDomain(
			"threads.net",
			"https://threads.net/",
			async (src) =>
				src === artwork
					? { naturalWidth: 512, naturalHeight: 512, opaqueEdgeRatio: 1 }
					: null,
		);
		const searchCall = calls.find((url) =>
			url.startsWith("https://itunes.apple.com/search"),
		);
		expect(searchCall).toBeDefined();
		expect(new URL(searchCall ?? "").searchParams.get("term")).toBe("Threads");
		expect(records()["threads.net"]).toMatchObject({
			kind: "image",
			source: "itunes",
			treatment: "full",
			src: artwork,
			width: 512,
			height: 512,
		});
	});

	test("macOSicons runs after site app icon and iTunes miss when a user key is configured", async () => {
		await saveMacOSiconsSettings({ enabled: true, apiKey: "personal-key" });
		const calls: string[] = [];
		globalThis.fetch = (async (input: unknown) => {
			const url = String(input);
			calls.push(url);
			if (url === "https://github.com/")
				return new Response("<html><head></head><body></body></html>", {
					status: 200,
				});
			if (url.startsWith("https://itunes.apple.com/search"))
				return new Response(JSON.stringify({ results: [] }), {
					status: 200,
					headers: { "content-type": "application/json" },
				});
			if (url === "https://api.macosicons.com/api/v1/search")
				return new Response(
					JSON.stringify({
						hits: [
							{
								appName: "GitHub",
								lowResPngUrl: "https://cdn.example/github.png",
								credit: "Creator",
								creditUrl: "https://creator.example/",
								uploadedBy: "Uploader",
							},
						],
					}),
					{ status: 200, headers: { "content-type": "application/json" } },
				);
			return new Response("", { status: 404 });
		}) as typeof fetch;
		await resolveIconForDomain(
			"github.com",
			"https://github.com/",
			async (src) =>
				src === "https://cdn.example/github.png"
					? { naturalWidth: 512, naturalHeight: 512, opaqueEdgeRatio: 1 }
					: null,
		);
		expect(calls[0]).toBe("https://github.com/");
		expect(calls[1]).toContain("https://itunes.apple.com/search");
		expect(calls[2]).toBe("https://api.macosicons.com/api/v1/search");
		expect(records()["github.com"]).toMatchObject({
			kind: "image",
			source: "macosicons",
			credit: "Creator",
			creditUrl: "https://creator.example/",
			uploadedBy: "Uploader",
		});
	});

	test("an adaptive-to-white SVG favicon loses to the site's raster glyph", async () => {
		// The chatgpt.com shape that produced the white-knot verdict: the
		// site ships a transparent app-scale raster (black knot) plus an
		// adaptive favicon.svg (black in light scheme, white in dark). The
		// vector used to win sight-unseen and painted white on the light
		// tile face in dark embeddings; the raster mark is the verdict now.
		const adaptiveSvg =
			'<svg xmlns="http://www.w3.org/2000/svg"><style>:root{fill:#000}@media (prefers-color-scheme: dark){:root{fill:#fff}}</style><path d="M0 0"/></svg>';
		stubFetch((url) => {
			if (url === "https://chatlike.example/")
				return {
					ok: true,
					status: 200,
					text: '<html><head><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="icon" type="image/svg+xml" href="/favicon.svg"></head><body></body></html>',
				};
			if (url === "https://chatlike.example/favicon.svg")
				return { ok: true, status: 200, text: adaptiveSvg };
			return { ok: true, status: 200, text: "" };
		});
		await resolveIconForDomain(
			"chatlike.example",
			"https://chatlike.example/",
			async (src) =>
				src.includes("apple-touch-icon")
					? { naturalWidth: 180, naturalHeight: 180, opaqueEdgeRatio: 0.2 }
					: null,
		);
		const record = records()["chatlike.example"] as
			| { kind: string; source: string; treatment: string; src: string }
			| undefined;
		expect(record?.kind).toBe("image");
		expect(record?.source).toBe("shadow-touch");
		expect(record?.treatment).toBe("glyph");
		expect(record?.src).toBe("https://chatlike.example/apple-touch-icon.png");
	});

	test("a light-safe SVG favicon still wins over the raster glyph", async () => {
		// Same site shape, but the vector paints dark in every scheme: the
		// crisp vector keeps its precedence over the raster mark.
		stubFetch((url) => {
			if (url === "https://chatlike.example/")
				return {
					ok: true,
					status: 200,
					text: '<html><head><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="icon" type="image/svg+xml" href="/favicon.svg"></head><body></body></html>',
				};
			if (url === "https://chatlike.example/favicon.svg")
				return {
					ok: true,
					status: 200,
					text: '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#000" d="M0 0"/></svg>',
				};
			return { ok: true, status: 200, text: "" };
		});
		await resolveIconForDomain(
			"chatlike.example",
			"https://chatlike.example/",
			async (src) =>
				src.includes("apple-touch-icon")
					? { naturalWidth: 180, naturalHeight: 180, opaqueEdgeRatio: 0.2 }
					: null,
		);
		const record = records()["chatlike.example"] as
			| { kind: string; source: string; treatment: string; src: string }
			| undefined;
		expect(record?.source).toBe("rel-icon");
		expect(record?.treatment).toBe("glyph");
		expect(record?.src).toBe("https://chatlike.example/favicon.svg");
	});

	test("an adaptive SVG with no raster alternative still records (only mark)", async () => {
		// Conservative floor: with nothing else decoded, the vector stays
		// the verdict instead of degrading to a letter-mark.
		stubFetch((url) => {
			if (url === "https://onlysvg.example/")
				return {
					ok: true,
					status: 200,
					text: '<html><head><link rel="icon" type="image/svg+xml" href="/favicon.svg"></head><body></body></html>',
				};
			if (url === "https://onlysvg.example/favicon.svg")
				return {
					ok: true,
					status: 200,
					text: '<svg xmlns="http://www.w3.org/2000/svg"><style>:root{fill:#000}@media (prefers-color-scheme: dark){:root{fill:#fff}}</style><path d="M0 0"/></svg>',
				};
			return { ok: true, status: 200, text: "" };
		});
		await resolveIconForDomain(
			"onlysvg.example",
			"https://onlysvg.example/",
			NONE_MEASURE,
		);
		const record = records()["onlysvg.example"] as
			| { kind: string; source: string; src: string }
			| undefined;
		expect(record?.source).toBe("rel-icon");
		expect(record?.src).toBe("https://onlysvg.example/favicon.svg");
	});

	test("macOSicons exact ChatGPT match wins for chatgpt.com when keyed", async () => {
		// With a personal key configured, rung 1 must resolve the original
		// ChatGPT artwork for chatgpt.com — the exact normalised name beats
		// fuzzy neighbours instead of caching the wrong app for the TTL.
		const fetcher = (async () =>
			new Response(
				JSON.stringify({
					hits: [
						{
							appName: "OpenAI",
							lowResPngUrl: "https://cdn.example/openai.png",
						},
						{
							appName: "ChatGPT",
							lowResPngUrl: "https://cdn.example/chatgpt.png",
						},
					],
				}),
				{ status: 200, headers: { "content-type": "application/json" } },
			)) as unknown as typeof fetch;
		const hit = await searchMacOSicons(
			iconBrandName("chatgpt.com"),
			"personal-key",
			fetcher,
		);
		expect(iconBrandName("chatgpt.com")).toBe("ChatGPT");
		expect(hit?.appName).toBe("ChatGPT");
		expect(hit?.lowResPngUrl).toBe("https://cdn.example/chatgpt.png");
	});

	test("iTunes fuzzy miss falls through to the site glyph without Simple Icons or Google favicon", async () => {
		await saveMacOSiconsSettings({ enabled: true, apiKey: "" });
		const calls: string[] = [];
		stubFetch((url) => {
			calls.push(url);
			if (url === "https://vercel.com/")
				return {
					ok: true,
					status: 200,
					text: '<html><head><link rel="apple-touch-icon" sizes="180x180" href="/touch.png"></head></html>',
				};
			if (url.startsWith("https://itunes.apple.com/search"))
				return {
					ok: true,
					status: 200,
					text: JSON.stringify({
						results: [
							{
								trackName: "Rev for Vercel",
								artworkUrl512: "https://is1.example/third-party.png",
							},
						],
					}),
				};
			if (url.includes("api.svgl.app"))
				return { ok: true, status: 200, text: "[]" };
			return { ok: false, status: 404, text: "" };
		});
		await resolveIconForDomain(
			"vercel.com",
			"https://vercel.com/",
			async (src) =>
				src === "https://vercel.com/touch.png"
					? { naturalWidth: 180, naturalHeight: 180, opaqueEdgeRatio: 0.2 }
					: null,
		);
		expect(
			calls.some(
				(url) => url.includes("simpleicons") || url.includes("s2/favicons"),
			),
		).toBe(false);
		expect(records()["vercel.com"]).toMatchObject({
			kind: "image",
			source: "shadow-touch",
			treatment: "glyph",
			src: "https://vercel.com/touch.png",
		});
	});
});

describe("folder icon-mode previews resolve through the same verdict", () => {
	const folderPreviewSource = readFileSync(
		new URL(
			"../src/components/newtab/folders/folder-preview-card.tsx",
			import.meta.url,
		),
		"utf8",
	);

	test("mini tiles never receive the stored favicon as an override", () => {
		// Any scheme freezes or short-circuits the ladder (data: overrides,
		// http pins the baseline). Minis pass "" always, so the hook decides
		// from the full ladder exactly like the loose tile.
		expect(folderPreviewSource).toContain(
			'<IconAppTile url={card.url} favicon="" mini />',
		);
	});

	test("folder minis follow the macOS proportions: smaller, inset, breathing room", () => {
		const css = readFileSync(
			new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
			"utf8",
		);
		const folderBlock = css.match(/\.icon-folder-tile \{[^}]+\}/)?.[0] ?? "";
		// macOS Utilities reference proportions, as fractions of the tile:
		// card padding 13%, inter-mini gap 7%, derived mini 20%.
		expect(folderBlock).toContain(
			"--icon-folder-pad: calc(var(--icon-size) * 0.13);",
		);
		expect(folderBlock).toContain(
			"--icon-folder-gap: calc(var(--icon-size) * 0.07);",
		);
		const pad = Number(
			folderBlock.match(
				/--icon-folder-pad: calc\(var\(--icon-size\) \* ([\d.]+)\)/,
			)?.[1],
		);
		const gap = Number(
			folderBlock.match(
				/--icon-folder-gap: calc\(var\(--icon-size\) \* ([\d.]+)\)/,
			)?.[1],
		);
		expect((1 - 2 * pad - 2 * gap) / 3).toBeCloseTo(0.2, 6);
	});

	test("mini glyph inset matches the loose tile at any size (no zoom crop)", () => {
		const css = readFileSync(
			new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
			"utf8",
		).replace(/\r\n/g, "\n");
		// The loose optical cap is 64% for raster glyphs and vectors alike.
		expect(css).toContain(".icon-app-tile .icon-media-glyph {");
		expect(css).toMatch(
			/\.icon-app-tile \.icon-media-glyph \{[^}]*width: min\(64%,/,
		);
		expect(css).toMatch(
			/\.icon-app-tile \.icon-media-vector \{[^}]*width: 64%;/,
		);
		// No mini-specific cap may override it (the old 86%/82% zoom).
		expect(css).not.toMatch(
			/\.icon-app-tile\[data-mini="true"\] \.icon-media-(glyph|vector)/,
		);
		expect(css).not.toContain("86%");
		expect(css).not.toContain("width: 82%");
		// Letter-marks share the loose proportion (0.42 of the plate).
		const looseLetter = css.match(
			/\.icon-fallback-letter \{[^}]*font-size: calc\(var\(--icon-size, 76px\) \* ([\d.]+)\)/,
		)?.[1];
		const miniLetter = css.match(
			/\.icon-app-tile\[data-mini="true"\] \.icon-fallback-letter \{[^}]*font-size: calc\(var\(--icon-mini-size\) \* ([\d.]+)\)/,
		)?.[1];
		expect(looseLetter).toBeDefined();
		expect(miniLetter).toBe(looseLetter);
	});

	test("minis carry the squircle geometry at their own scale", () => {
		const css = readFileSync(
			new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
			"utf8",
		);
		const miniBlock =
			css.match(/\.icon-app-tile\[data-mini="true"] \{[^}]+\}/)?.[0] ?? "";
		// Same corner-scale ratios as the loose tile, scaled to the mini —
		// Chromium renders corner-shape: squircle from the radius, Gecko
		// swaps in the calibrated --squircle-r fallback.
		expect(miniBlock).toContain(
			"border-radius: calc(var(--icon-mini-size) * var(--icon-radius-ratio));",
		);
		expect(miniBlock).toContain(
			"--squircle-r: calc(var(--icon-mini-size) * var(--icon-radius-fallback-ratio));",
		);
		// The squircle class itself rides on every IconAppTile.
		const tileSource = readFileSync(
			new URL("../src/components/newtab/icon-app-tile.tsx", import.meta.url),
			"utf8",
		);
		expect(tileSource).toContain("squircle icon-app-tile");
	});

	test("mini presentation matches the loose tile face; preview anchors top-left", () => {
		const css = readFileSync(
			new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
			"utf8",
		);
		const miniBlock =
			css.match(/\.icon-app-tile\[data-mini="true"\] \{[^}]+\}/)?.[0] ?? "";
		expect(miniBlock).not.toContain("background: transparent");
		const previewBlock =
			css.match(/\.icon-folder-preview \{[^}]+\}/)?.[0] ?? "";
		expect(previewBlock).toContain("display: grid");
		expect(previewBlock).toContain("justify-content: start");
		expect(previewBlock).not.toContain("justify-content: center");
		expect(previewBlock).not.toContain("align-content: center");
	});

	test("previews render exactly the real items — zero placeholder cells", () => {
		expect(folderPreviewSource).not.toContain("icon-folder-preview-empty");
		expect(folderPreviewSource).not.toContain("iconFolderPreviewSlots");
		expect(folderPreviewSource).not.toContain("empty-");
	});

	test("card-mode footer and thumbnails are untouched by the mini fix", () => {
		// Card-mode minis still render screenshots (FolderMiniTile), and the
		// card footer keeps its own favicon path in dial-card.
		expect(folderPreviewSource).toContain("FolderMiniTile");
		expect(folderPreviewSource).not.toContain("footerFavicon");
	});
});
