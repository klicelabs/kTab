/**
 * Downloads the landing's software logos from the SVGL library
 * (https://svgl.app) and stores them as static assets.
 *
 * Why static files, same reasoning as the old fetch-macos-icons.mjs:
 * runtime fetching flashes a fallback while it resolves, so the logos are
 * fetched once here and committed. The API exposes one entry per brand
 * with light/dark routes; this script prefers the dark variant when one
 * exists, because every surface that renders these logos (hero platform
 * row, install CTA, demo stage) is the dark stage. Re-run it to refresh
 * the set; commit the results.
 *
 * Domains the library does not cover (readwise.io, developer.mozilla.org,
 * wxt.dev) stay on the DuckDuckGo favicon fallback in showcase-data.ts.
 *
 * Usage: bun run fetch-svgl-icons.mjs (from apps/web)
 */
import { mkdirSync, writeFileSync } from "node:fs";

const LOGOS = [
	{ slug: "chrome", title: "Chrome" },
	{ slug: "firefox", title: "Firefox" },
	{ slug: "edge", title: "Edge" },
	{ slug: "safari", title: "Safari" },
	{ slug: "figma", title: "Figma" },
	{ slug: "linear", title: "Linear" },
	{ slug: "github", title: "GitHub" },
	{ slug: "vercel", title: "Vercel" },
	{ slug: "notion", title: "Notion" },
	{ slug: "spotify", title: "Spotify" },
	{ slug: "arc", title: "Arc" },
	{ slug: "bun", title: "Bun" },
	{ slug: "npm", title: "NPM" },
	{ slug: "vite", title: "Vite" },
];

const API_URL = "https://api.svgl.app";
const OUT_DIR = new URL("../public/logos", import.meta.url);

function resolveRoute(entry) {
	const route = entry.route;
	if (typeof route === "string") return route;
	return route.dark ?? route.light ?? null;
}

mkdirSync(OUT_DIR, { recursive: true });

const response = await fetch(API_URL);
if (!response.ok) throw new Error(`SVGL catalog ${response.status}`);
const catalog = await response.json();
if (!Array.isArray(catalog)) throw new Error("Unexpected SVGL catalog shape");

let written = 0;
for (const logo of LOGOS) {
	try {
		const entry = catalog.find(
			(candidate) => candidate.title.toLowerCase() === logo.title.toLowerCase(),
		);
		if (!entry) throw new Error("not in SVGL catalog");
		const route = resolveRoute(entry);
		if (!route) throw new Error("no route");
		const file = await fetch(route);
		if (!file.ok) throw new Error(`download ${file.status}`);
		const body = await file.text();
		if (!body.includes("<svg")) throw new Error("not an SVG payload");
		writeFileSync(
			new URL(`../public/logos/${logo.slug}.svg`, import.meta.url),
			body,
		);
		written += 1;
		console.log(`✓ ${logo.slug} ← ${route}`);
	} catch (error) {
		console.warn(`✗ ${logo.slug}: ${error.message}`);
	}
}

console.log(`\nWrote ${written}/${LOGOS.length} logos to public/logos.`);
