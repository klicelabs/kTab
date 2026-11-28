export interface DemoSite {
	readonly id: string;
	readonly title: string;
	readonly domain: string;
	readonly folder: "design" | "dev" | "reading";
}

/**
 * Demo cards paint the official brand logos from SVGL (https://svgl.app),
 * bundled at /logos by scripts/fetch-svgl-icons.mjs so the stage never
 * waits on the network. Domains the library does not cover fall back to
 * the DuckDuckGo favicon service kTab paints first. A deterministic hue
 * per domain keeps the fallback face stable — exactly how the product
 * degrades when a screenshot is not available yet. Nothing here is a
 * drawn imitation of a screenshot.
 */
export const DEMO_SITES: readonly DemoSite[] = [
	{ id: "figma", title: "Figma", domain: "figma.com", folder: "design" },
	{ id: "linear", title: "Linear", domain: "linear.app", folder: "design" },
	{ id: "github", title: "GitHub", domain: "github.com", folder: "dev" },
	{ id: "vercel", title: "Vercel", domain: "vercel.com", folder: "dev" },
	{ id: "notion", title: "Notion", domain: "notion.so", folder: "reading" },
	{
		id: "readwise",
		title: "Readwise",
		domain: "readwise.io",
		folder: "reading",
	},
	{ id: "spotify", title: "Spotify", domain: "spotify.com", folder: "reading" },
	{ id: "arc", title: "Arc", domain: "arc.net", folder: "dev" },
];

export const DEMO_FOLDERS = [
	{ id: "all", label: "All" },
	{ id: "design", label: "Design" },
	{ id: "dev", label: "Dev" },
	{ id: "reading", label: "Reading" },
] as const;

export type DemoFolderId = (typeof DEMO_FOLDERS)[number]["id"];

/** Domains with a bundled SVGL logo at /logos; anything else falls back to favicons. */
const SVGL_LOGOS: Record<string, string> = {
	"figma.com": "figma",
	"linear.app": "linear",
	"github.com": "github",
	"vercel.com": "vercel",
	"notion.so": "notion",
	"spotify.com": "spotify",
	"arc.net": "arc",
	"bun.sh": "bun",
	"npmjs.com": "npm",
	"vite.dev": "vite",
};

export function siteIconUrl(domain: string): string {
	const logo = SVGL_LOGOS[domain];
	return logo
		? `/logos/${logo}.svg`
		: `https://icons.duckduckgo.com/ip3/${domain}.ico`;
}

/** Stable hue per domain, so a card's face never changes between renders. */
export function demoHue(seed: string): number {
	let hash = 0;
	for (let index = 0; index < seed.length; index += 1) {
		hash = (hash * 31 + seed.charCodeAt(index)) | 0;
	}
	return Math.abs(hash) % 360;
}

/** Real bundled kTab wallpapers, used by the appearance demo. */
export const DEMO_WALLPAPERS = [
	{
		id: "matterhorn",
		label: "Matterhorn at dusk",
		src: "/wallpapers/matterhorn-at-dusk.avif",
	},
	{
		id: "blue-moon",
		label: "Blue moon mountains",
		src: "/wallpapers/blue-moon-mountains.avif",
	},
	{
		id: "mountain-lake",
		label: "Mountain lake",
		src: "/wallpapers/mountain-lake.avif",
	},
	{
		id: "purple-summit",
		label: "Purple mountain summit",
		src: "/wallpapers/purple-mountain-summit.avif",
	},
	{
		id: "alpine-lake",
		label: "Alpine lake sunbeams",
		src: "/wallpapers/alpine-lake-sunbeams.avif",
	},
	{
		id: "tokyo",
		label: "Tokyo skyline",
		src: "/wallpapers/tokyo-skyline.avif",
	},
] as const;
