"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { Check, ChevronDown, Folder, Search } from "lucide-react";
import { useId, useState } from "react";
import { DEMO_WALLPAPERS } from "../../showcase-data";
import { SiteIcon } from "../kit";

const SAVED_PAGES = [
	{
		title: "Readwise library",
		domain: "readwise.io",
		path: "Reading",
		query: "read",
	},
	{
		title: "Reading list",
		domain: "notion.so",
		path: "Reading",
		query: "read",
	},
	{ title: "Figma", domain: "figma.com", path: "Design", query: "fig" },
	{ title: "Linear", domain: "linear.app", path: "Design", query: "lin" },
] as const;

/** A working illustration of the extension's title, URL and folder search. */
export function SearchPreview() {
	const inputId = useId();
	const [query, setQuery] = useState("");
	const normalizedQuery = query.trim().toLowerCase();
	const results = SAVED_PAGES.filter((page) =>
		[page.title, page.domain, page.path].some((value) =>
			value.toLowerCase().includes(normalizedQuery),
		),
	);

	return (
		<div className="bento-visual relative flex min-h-[280px] flex-1 flex-col justify-center px-5 py-6 sm:px-7">
			<div
				className={cn(
					"demo-panel relative z-10 flex h-12 items-center gap-3 px-3.5",
					ktabShape("section"),
				)}
			>
				<Search
					aria-hidden
					className="size-4 shrink-0 text-(--demo-ink-muted)"
				/>
				<label htmlFor={inputId} className="sr-only">
					Search saved pages
				</label>
				<input
					id={inputId}
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Try “read” or “design”"
					autoComplete="off"
					className="min-w-0 flex-1 border-0 bg-transparent text-(--demo-ink) text-[14px] outline-none placeholder:text-(--demo-ink-muted)"
				/>
				<kbd className="demo-key shrink-0">Ctrl K</kbd>
			</div>

			<div className="mt-3 flex flex-col gap-1" aria-live="polite">
				{results.slice(0, 3).map((page, index) => (
					<div
						key={page.title}
						className={cn(
							"flex min-h-14 items-center gap-3 px-2.5 py-2",
							index === 0 && normalizedQuery && "demo-panel",
							ktabShape("control"),
						)}
					>
						<div
							className={cn(
								"flex size-9 shrink-0 items-center justify-center bg-(--demo-hover)",
								ktabShape("thumbnail"),
							)}
						>
							<SiteIcon domain={page.domain} size={20} />
						</div>
						<div className="min-w-0">
							<p className="truncate font-medium text-(--demo-ink) text-[13px]">
								{page.title}
							</p>
							<p className="truncate text-(--demo-ink-muted) text-[12px]">
								{page.domain} · {page.path}
							</p>
						</div>
						{index === 0 && normalizedQuery ? (
							<Check
								aria-hidden
								className="ml-auto size-4 shrink-0 text-[#249a4a]"
							/>
						) : null}
					</div>
				))}
				{results.length === 0 ? (
					<p className="px-3 py-4 text-(--demo-ink-muted) text-[13px]">
						No saved pages match “{query}”. Try a title, URL or folder.
					</p>
				) : null}
			</div>
		</div>
	);
}

/** The popup's actual save destination and confirmation, without a fake browser. */
export function SavePreview() {
	const [folder, setFolder] = useState("Design");
	const [saved, setSaved] = useState(false);

	return (
		<div className="bento-visual relative flex min-h-[280px] flex-1 items-center justify-center px-5 py-6 sm:px-7">
			<div
				className={cn(
					"demo-panel w-full max-w-[340px] p-4",
					ktabShape("section"),
				)}
			>
				<div className="flex items-center gap-3">
					<div
						className={cn(
							"flex size-11 shrink-0 items-center justify-center bg-(--demo-hover)",
							ktabShape("thumbnail"),
						)}
					>
						<SiteIcon domain="figma.com" size={26} />
					</div>
					<div className="min-w-0">
						<p className="truncate font-medium text-(--demo-ink) text-[14px]">
							Figma
						</p>
						<p className="truncate text-(--demo-ink-muted) text-[12px]">
							figma.com
						</p>
					</div>
				</div>
				<div className="my-4 h-px bg-(--demo-line)" />
				<div className="flex items-center justify-between gap-3">
					<span className="text-(--demo-ink-muted) text-[13px]">Save to</span>
					<div className="relative flex items-center">
						<Folder
							aria-hidden
							className="pointer-events-none absolute left-2 size-4 text-(--demo-ink-muted)"
						/>
						<select
							aria-label="Folder for the saved page"
							value={folder}
							onChange={(event) => {
								setFolder(event.target.value);
								setSaved(false);
							}}
							className="demo-control appearance-none bg-transparent pr-7 pl-8 font-medium text-(--demo-ink) text-[13px]"
						>
							<option>Dashboard</option>
							<option>Design</option>
							<option>Reading</option>
						</select>
						<ChevronDown
							aria-hidden
							className="pointer-events-none absolute right-2 size-3.5 text-(--demo-ink-muted)"
						/>
					</div>
				</div>
				<button
					type="button"
					onClick={() => setSaved(true)}
					className={cn(
						"demo-control mt-4 flex w-full items-center justify-center gap-2 bg-(--landing-accent) px-4 font-medium text-[14px] text-white hover:brightness-95",
						ktabShape("control"),
					)}
				>
					{saved ? <Check aria-hidden className="size-4" /> : null}
					{saved ? `Saved to ${folder}` : "Save page"}
				</button>
				<p className="mt-3 text-center text-(--demo-ink-muted) text-[12px]">
					Or press Alt + Shift + D
				</p>
			</div>
		</div>
	);
}

/** Real bundled wallpapers and the extension's card/icon layouts. */
export function WallpaperPreview() {
	const [wallpaperIndex, setWallpaperIndex] = useState(1);
	const [layout, setLayout] = useState<"cards" | "icons">("icons");

	return (
		<div className="bento-visual relative flex min-h-[320px] flex-1 flex-col justify-end">
			<div className="ktab-squircle absolute inset-x-5 top-5 bottom-[92px] overflow-hidden rounded-(--shape-section) [--squircle-r:var(--shape-section-fallback)] sm:inset-x-7">
				{DEMO_WALLPAPERS.map((item, index) => (
					// biome-ignore lint/performance/noImgElement: bundled product wallpaper in a fixed stage
					<img
						key={item.id}
						src={item.src}
						alt=""
						aria-hidden={index !== wallpaperIndex}
						className={cn(
							"absolute inset-0 h-full w-full object-cover transition-opacity duration-200",
							index === wallpaperIndex ? "opacity-100" : "opacity-0",
						)}
						loading="lazy"
						draggable={false}
					/>
				))}
				<div className="absolute inset-0 bg-black/12" />
				<div className="absolute inset-x-4 top-4 flex items-center justify-between gap-3 text-white">
					<div>
						<p className="font-medium text-[13px] [text-shadow:0_1px_8px_rgb(0_0_0/0.4)]">
							Good morning
						</p>
						<p className="mt-1 font-semibold text-[32px] tabular-nums leading-none tracking-[-0.04em] [text-shadow:0_1px_12px_rgb(0_0_0/0.4)]">
							9:41
						</p>
					</div>
					<fieldset
						className="m-0 flex min-w-0 rounded-full border-0 bg-black/24 p-1 ring-1 ring-white/20 backdrop-blur-md"
						aria-label="Preview layout"
					>
						{(["icons", "cards"] as const).map((option) => (
							<button
								key={option}
								type="button"
								aria-pressed={layout === option}
								onClick={() => setLayout(option)}
								className={cn(
									"min-h-8 rounded-full px-3 font-medium text-[12px] capitalize transition-colors duration-150 active:scale-[0.97]",
									layout === option ? "bg-white text-black" : "text-white/80",
								)}
							>
								{option}
							</button>
						))}
					</fieldset>
				</div>
				<div className="absolute inset-x-4 bottom-6 flex items-end justify-center gap-4">
					{["figma.com", "linear.app", "notion.so"].map((domain) => (
						<div key={domain} className="flex flex-col items-center gap-2">
							<div
								className={cn(
									"ktab-squircle flex items-center justify-center bg-white shadow-[0_8px_20px_-10px_rgb(0_0_0/0.5)]",
									layout === "icons" ? "size-14" : "h-16 w-20",
								)}
								style={{
									borderRadius: layout === "icons" ? 18 : 14,
								}}
							>
								<SiteIcon domain={domain} size={layout === "icons" ? 30 : 26} />
							</div>
							<span className="text-[11px] text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.65)]">
								{domain === "figma.com"
									? "Figma"
									: domain === "linear.app"
										? "Linear"
										: "Notion"}
							</span>
						</div>
					))}
				</div>
			</div>

			<div className="relative flex items-center justify-between gap-3 px-5 pb-5 sm:px-7">
				<fieldset
					className="m-0 flex min-w-0 gap-2 border-0 p-0"
					aria-label="Choose a wallpaper"
				>
					{DEMO_WALLPAPERS.slice(0, 4).map((item, index) => (
						<button
							key={item.id}
							type="button"
							onClick={() => setWallpaperIndex(index)}
							aria-label={`Use ${item.label} wallpaper`}
							aria-pressed={index === wallpaperIndex}
							className={cn(
								"wallpaper-choice ktab-squircle h-9 w-12 overflow-hidden rounded-(--shape-thumb) [--squircle-r:var(--shape-thumb-fallback)]",
								index === wallpaperIndex
									? "ring-(--landing-accent) ring-2 ring-offset-(--landing-card) ring-offset-2"
									: "ring-1 ring-black/10 dark:ring-white/15",
							)}
						>
							{/* biome-ignore lint/performance/noImgElement: bundled wallpaper thumbnail */}
							<img
								src={item.src}
								alt=""
								className="size-full object-cover"
								loading="lazy"
							/>
						</button>
					))}
				</fieldset>
				<span className="hidden text-(--demo-ink-muted) text-[12px] min-[420px]:block">
					Your image, too
				</span>
			</div>
		</div>
	);
}
