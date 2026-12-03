export type DemoApp = {
	slug: string;
	name: string;
	domain: string;
	icon: string;
	thumb: string;
};

/**
 * The sites used by the live start-page showcase. Icons are real macOS app
 * artwork from macosicons (credited in public/landing/assets/apps/CREDITS.md)
 * and thumbnails are real browser captures, both served locally.
 */
export const APPS = {
	figma: {
		slug: "figma",
		name: "Figma",
		domain: "figma.com",
		icon: "/landing/assets/apps/figma.webp",
		thumb: "/landing/assets/thumbs/figma.webp",
	},
	slack: {
		slug: "slack",
		name: "Slack",
		domain: "slack.com",
		icon: "/landing/assets/apps/slack.webp",
		thumb: "/landing/assets/thumbs/slack.webp",
	},
	linear: {
		slug: "linear",
		name: "Linear",
		domain: "linear.app",
		icon: "/landing/assets/apps/linear.webp",
		thumb: "/landing/assets/thumbs/linear.webp",
	},
	notion: {
		slug: "notion",
		name: "Notion",
		domain: "notion.so",
		icon: "/landing/assets/apps/notion.webp",
		thumb: "/landing/assets/thumbs/notion.webp",
	},
	raycast: {
		slug: "raycast",
		name: "Raycast",
		domain: "raycast.com",
		icon: "/landing/assets/apps/raycast.webp",
		thumb: "/landing/assets/thumbs/raycast.webp",
	},
	github: {
		slug: "github",
		name: "GitHub",
		domain: "github.com",
		icon: "/landing/assets/apps/github.webp",
		thumb: "/landing/assets/thumbs/github.webp",
	},
	loom: {
		slug: "loom",
		name: "Loom",
		domain: "loom.com",
		icon: "/landing/assets/apps/loom.webp",
		thumb: "/landing/assets/thumbs/loom.webp",
	},
	spotify: {
		slug: "spotify",
		name: "Spotify",
		domain: "spotify.com",
		icon: "/landing/assets/apps/spotify.webp",
		thumb: "/landing/assets/thumbs/spotify.webp",
	},
	dropbox: {
		slug: "dropbox",
		name: "Dropbox",
		domain: "dropbox.com",
		icon: "/landing/assets/apps/dropbox.webp",
		thumb: "/landing/assets/thumbs/dropbox.webp",
	},
} satisfies Record<string, DemoApp>;

export type DemoFolder = {
	id: string;
	name: string;
	items: DemoApp[];
	/** Extra bookmarks beyond the nine shown in the 3x3 icon tile. */
	overflow?: number;
};

export const FOLDERS: DemoFolder[] = [
	{
		id: "work",
		name: "Work",
		items: [
			APPS.figma,
			APPS.linear,
			APPS.notion,
			APPS.slack,
			APPS.raycast,
			APPS.github,
			APPS.loom,
			APPS.spotify,
			APPS.dropbox,
		],
		overflow: 4,
	},
	{
		id: "design",
		name: "Design",
		items: [
			APPS.figma,
			APPS.linear,
			APPS.notion,
			APPS.raycast,
			APPS.dropbox,
			APPS.loom,
			APPS.spotify,
			APPS.slack,
			APPS.github,
		],
	},
	{
		id: "reading",
		name: "Reading",
		items: [APPS.notion, APPS.figma, APPS.github, APPS.linear, APPS.dropbox],
		overflow: 7,
	},
	{
		id: "weekly",
		name: "Weekly",
		items: [APPS.loom, APPS.spotify, APPS.slack, APPS.raycast],
		overflow: 2,
	},
];

export const PINNED: DemoApp[] = [
	APPS.figma,
	APPS.linear,
	APPS.notion,
	APPS.slack,
	APPS.raycast,
	APPS.github,
	APPS.loom,
	APPS.spotify,
];

export type SavedPage = {
	id: string;
	title: string;
	app: DemoApp;
	folder: string;
};

export const SAVED_PAGES: SavedPage[] = [
	{
		id: "figma",
		title: "kTab design system",
		app: APPS.figma,
		folder: "Design",
	},
	{
		id: "linear",
		title: "Linear — Plan and build",
		app: APPS.linear,
		folder: "Work",
	},
	{
		id: "github",
		title: "klicelabs/ktab",
		app: APPS.github,
		folder: "Work",
	},
	{
		id: "notion",
		title: "Notion — Product notes",
		app: APPS.notion,
		folder: "Reading",
	},
	{ id: "slack", title: "#design — kTab", app: APPS.slack, folder: "Work" },
	{ id: "raycast", title: "Raycast", app: APPS.raycast, folder: "Design" },
	{
		id: "loom",
		title: "Loom — Screen recorder",
		app: APPS.loom,
		folder: "Weekly",
	},
	{
		id: "spotify",
		title: "Spotify — Web Player",
		app: APPS.spotify,
		folder: "Weekly",
	},
	{
		id: "dropbox",
		title: "Dropbox — Brand assets",
		app: APPS.dropbox,
		folder: "Reading",
	},
];

export const WALLPAPERS = [
	{
		id: "flow",
		name: "Flow",
		dark: true,
		src: "/landing/assets/wallpapers/macos-flow-dark-1920.webp",
	},
	{
		id: "violet",
		name: "Violet",
		dark: true,
		src: "/landing/assets/wallpapers/product/violet-curves.webp",
	},
	{
		id: "tokyo",
		name: "Tokyo",
		dark: true,
		src: "/landing/assets/wallpapers/product/tokyo-skyline.webp",
	},
	{
		id: "dusk",
		name: "Dusk",
		dark: true,
		src: "/landing/assets/wallpapers/product/matterhorn-at-dusk.webp",
	},
	{
		id: "flow-light",
		name: "Flow, light",
		dark: false,
		src: "/landing/assets/wallpapers/macos-flow-light-1920.webp",
	},
] as const;
