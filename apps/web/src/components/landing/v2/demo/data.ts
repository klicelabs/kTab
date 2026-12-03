export type DemoApp = {
	slug: string;
	name: string;
	domain: string;
	icon: string;
	thumb: string;
};

/**
 * The sites used by the live start-page showcase. Icons are captured favicons
 * and thumbnails are real browser captures, both served locally.
 */
export const APPS = {
	apple: {
		slug: "apple",
		name: "Apple",
		domain: "apple.com",
		icon: "/landing/assets/apps/apple.png",
		thumb: "/landing/assets/thumbs/apple.webp",
	},
	stripe: {
		slug: "stripe",
		name: "Stripe",
		domain: "stripe.com",
		icon: "/landing/assets/apps/stripe.png",
		thumb: "/landing/assets/thumbs/stripe.webp",
	},
	github: {
		slug: "github",
		name: "GitHub",
		domain: "github.com",
		icon: "/landing/assets/apps/github.png",
		thumb: "/landing/assets/thumbs/github.webp",
	},
	linear: {
		slug: "linear",
		name: "Linear",
		domain: "linear.app",
		icon: "/landing/assets/apps/linear.png",
		thumb: "/landing/assets/thumbs/linear.webp",
	},
	notion: {
		slug: "notion",
		name: "Notion",
		domain: "notion.so",
		icon: "/landing/assets/apps/notion.png",
		thumb: "/landing/assets/thumbs/notion.webp",
	},
	raycast: {
		slug: "raycast",
		name: "Raycast",
		domain: "raycast.com",
		icon: "/landing/assets/apps/raycast.png",
		thumb: "/landing/assets/thumbs/raycast.webp",
	},
	react: {
		slug: "react",
		name: "React",
		domain: "react.dev",
		icon: "/landing/assets/apps/react.png",
		thumb: "/landing/assets/thumbs/react.webp",
	},
	bun: {
		slug: "bun",
		name: "Bun",
		domain: "bun.sh",
		icon: "/landing/assets/apps/bun.png",
		thumb: "/landing/assets/thumbs/bun.webp",
	},
	vite: {
		slug: "vite",
		name: "Vite",
		domain: "vite.dev",
		icon: "/landing/assets/apps/vite.png",
		thumb: "/landing/assets/thumbs/vite.webp",
	},
	vercel: {
		slug: "vercel",
		name: "Vercel",
		domain: "vercel.com",
		icon: "/landing/assets/apps/vercel.png",
		thumb: "/landing/assets/thumbs/vercel.webp",
	},
	tailwind: {
		slug: "tailwindcss",
		name: "Tailwind",
		domain: "tailwindcss.com",
		icon: "/landing/assets/apps/tailwindcss.png",
		thumb: "/landing/assets/thumbs/tailwind.webp",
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
			APPS.linear,
			APPS.notion,
			APPS.github,
			APPS.vercel,
			APPS.stripe,
			APPS.tailwind,
			APPS.react,
			APPS.bun,
			APPS.apple,
		],
		overflow: 4,
	},
	{
		id: "design",
		name: "Design",
		items: [
			APPS.apple,
			APPS.linear,
			APPS.raycast,
			APPS.tailwind,
			APPS.vite,
			APPS.stripe,
			APPS.notion,
			APPS.vercel,
			APPS.github,
		],
	},
	{
		id: "reading",
		name: "Reading",
		items: [APPS.notion, APPS.github, APPS.stripe, APPS.linear, APPS.react],
		overflow: 7,
	},
	{
		id: "weekly",
		name: "Weekly",
		items: [APPS.bun, APPS.vite, APPS.apple, APPS.raycast],
		overflow: 2,
	},
];

export const PINNED: DemoApp[] = [
	APPS.apple,
	APPS.stripe,
	APPS.github,
	APPS.linear,
	APPS.notion,
	APPS.raycast,
	APPS.bun,
	APPS.vite,
];

export type SavedPage = {
	id: string;
	title: string;
	app: DemoApp;
	folder: string;
};

export const SAVED_PAGES: SavedPage[] = [
	{ id: "apple", title: "MacBook Pro", app: APPS.apple, folder: "Work" },
	{ id: "stripe", title: "Stripe Payments", app: APPS.stripe, folder: "Work" },
	{
		id: "github",
		title: "klicelabs/ktab",
		app: APPS.github,
		folder: "Work",
	},
	{
		id: "linear",
		title: "Linear — Plan and build",
		app: APPS.linear,
		folder: "Work",
	},
	{ id: "notion", title: "Notion", app: APPS.notion, folder: "Reading" },
	{ id: "raycast", title: "Raycast", app: APPS.raycast, folder: "Design" },
	{ id: "bun", title: "Bun — Runtime", app: APPS.bun, folder: "Weekly" },
	{ id: "vite", title: "Vite — Tooling", app: APPS.vite, folder: "Design" },
];

export const WALLPAPERS = [
	{
		id: "flow",
		name: "Flow",
		src: "/landing/assets/wallpapers/macos-flow-dark-1920.webp",
	},
	{
		id: "violet",
		name: "Violet",
		src: "/landing/assets/wallpapers/product/violet-curves.webp",
	},
	{
		id: "tokyo",
		name: "Tokyo",
		src: "/landing/assets/wallpapers/product/tokyo-skyline.webp",
	},
	{
		id: "dusk",
		name: "Dusk",
		src: "/landing/assets/wallpapers/product/matterhorn-at-dusk.webp",
	},
	{
		id: "flow-light",
		name: "Flow, light",
		src: "/landing/assets/wallpapers/macos-flow-light-1920.webp",
	},
] as const;
