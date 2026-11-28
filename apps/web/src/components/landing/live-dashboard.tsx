"use client";

import { cn } from "@ktab/ui/lib/utils";
import { AnimatePresence, animate, motion, useMotionValue } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SectionHeading } from "./section-heading";
import {
	DashCard,
	FolderCard,
	FolderIconTile,
	IconTile,
	type StageSite,
} from "./stage/kit";

/* =========================================================
   The live dashboard — the real interface, embedded.
   =========================================================
   Unlike the staged demos, this one is fluid and interactive:
   drag cards to arrange them, drop one on the folder to nest it,
   open the folder, switch views, and search. Cards follow the
   pointer through motion values (no re-render per frame), and
   spring into their slot on release. On touch pointers the drag
   is disabled and the folder stays tap-to-open. */

const CARD_W = 160;
const CARD_H = 176;
const GAP = 22;
const COMPACT_CARD_W = 132;
const COMPACT_CARD_H = 148;
const COMPACT_GAP = 16;

const ALL_SITES: readonly StageSite[] = [
	{ id: "figma", title: "Figma", domain: "figma.com" },
	{ id: "linear", title: "Linear", domain: "linear.app" },
	{ id: "github", title: "GitHub", domain: "github.com" },
	{ id: "vercel", title: "Vercel", domain: "vercel.com" },
	{ id: "notion", title: "Notion", domain: "notion.so" },
	{ id: "spotify", title: "Spotify", domain: "spotify.com" },
	{ id: "arc", title: "Arc", domain: "arc.net" },
];

const FOLDER_START: readonly StageSite[] = [
	{ id: "github", title: "GitHub", domain: "github.com" },
	{ id: "vercel", title: "Vercel", domain: "vercel.com" },
	{ id: "arc", title: "Arc", domain: "arc.net" },
];

type SlotId = string | "folder";

interface SlotGrid {
	cardW: number;
	cardH: number;
	gap: number;
	positions: { x: number; y: number }[];
	height: number;
}

function useSlotGrid(
	containerRef: React.RefObject<HTMLDivElement | null>,
	coarse: boolean,
): SlotGrid {
	const [width, setWidth] = useState(752);

	useEffect(() => {
		const el = containerRef.current;
		if (!el) return;
		const measure = () => setWidth(el.clientWidth);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, [containerRef]);

	return useMemo(() => {
		// Compact sizes belong to narrow containers, not just touch pointers:
		// a narrow desktop window needs the same redesign, not a squeeze.
		const compact = coarse || width < 480;
		const cardW = compact ? COMPACT_CARD_W : CARD_W;
		const cardH = compact ? COMPACT_CARD_H : CARD_H;
		const gap = compact ? COMPACT_GAP : GAP;
		const cols = Math.max(
			2,
			Math.min(4, Math.floor((width - gap) / (cardW + gap))),
		);
		const gridW = cols * cardW + (cols - 1) * gap;
		const originX = Math.max(0, (width - gridW) / 2);
		const rows = Math.ceil(8 / cols);
		const positions = Array.from({ length: 8 }, (_, index) => ({
			x: originX + (index % cols) * (cardW + gap),
			y: Math.floor(index / cols) * (cardH + gap),
		}));
		return {
			cardW,
			cardH,
			gap,
			positions,
			height: rows * cardH + (rows - 1) * gap,
		};
	}, [width, coarse]);
}

function LiveSearch({
	value,
	onChange,
}: {
	value: string;
	onChange: (next: string) => void;
}) {
	return (
		<div className="ktab-squircle relative flex h-12 w-full items-center rounded-(--shape-search-collapsed) bg-white/14 ring-1 ring-white/22 backdrop-blur-xl [--squircle-r:var(--shape-section-fallback,13px)]">
			{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
			<svg
				aria-hidden
				viewBox="0 0 20 20"
				className="ml-4 size-4.5 shrink-0 text-white/80"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.75"
				strokeLinecap="round"
			>
				<circle cx="9" cy="9" r="6" />
				<path d="m13.5 13.5 3.5 3.5" />
			</svg>
			<input
				type="search"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				placeholder="Search your dashboard"
				aria-label="Search the demo dashboard"
				className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-white placeholder:text-white/55 focus:outline-none"
			/>
			{value ? (
				<button
					type="button"
					onClick={() => onChange("")}
					aria-label="Clear search"
					className="mr-2.5 flex size-6 items-center justify-center rounded-full bg-white/16 text-white/90"
				>
					{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
					<svg
						viewBox="0 0 12 12"
						aria-hidden
						className="size-2.5"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinecap="round"
					>
						<path d="m2.5 2.5 7 7M9.5 2.5l-7 7" />
					</svg>
				</button>
			) : null}
		</div>
	);
}

const SPRING = { type: "spring", stiffness: 480, damping: 38 } as const;

/**
 * One card in the grid. Position rides on two motion values so dragging
 * writes straight to the compositor; slots retarget with a spring.
 */
function GridCard({
	site,
	pos,
	width,
	height,
	draggable,
	lifted,
	mode,
	onLift,
	onDrop,
}: {
	site: StageSite;
	pos: { x: number; y: number };
	width: number;
	height: number;
	draggable: boolean;
	lifted: boolean;
	mode: "cards" | "icons";
	onLift: (id: string) => void;
	onDrop: (id: string, offset: { x: number; y: number }) => void;
}) {
	const x = useMotionValue(pos.x);
	const y = useMotionValue(pos.y);
	const scale = useMotionValue(1);
	const dragStart = useRef<{ x: number; y: number } | null>(null);
	const [dragging, setDragging] = useState(false);

	// Spring to the slot whenever it changes — but not while the pointer
	// owns the position.
	useEffect(() => {
		if (dragging) return;
		const xAnim = animate(x, pos.x, SPRING);
		const yAnim = animate(y, pos.y, SPRING);
		return () => {
			xAnim.stop();
			yAnim.stop();
		};
	}, [pos.x, pos.y, dragging, x, y]);

	useEffect(() => {
		const controls = animate(scale, lifted ? 1.06 : 1, {
			type: "spring",
			stiffness: 500,
			damping: 30,
		});
		return () => controls.stop();
	}, [lifted, scale]);

	const handlePointerDown = (event: React.PointerEvent) => {
		if (!draggable || dragStart.current) return;
		// Prevent native image drag / text selection without stealing clicks.
		event.preventDefault();
		dragStart.current = { x: event.clientX, y: event.clientY };
		setDragging(true);
		onLift(site.id);

		const onMove = (moveEvent: PointerEvent) => {
			const start = dragStart.current;
			if (!start) return;
			x.set(pos.x + (moveEvent.clientX - start.x));
			y.set(pos.y + (moveEvent.clientY - start.y));
		};
		const onUp = (upEvent: PointerEvent) => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			const start = dragStart.current;
			dragStart.current = null;
			setDragging(false);
			if (!start) return;
			onDrop(site.id, {
				x: upEvent.clientX - start.x,
				y: upEvent.clientY - start.y,
			});
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onUp);
	};

	return (
		<motion.div
			className={cn("absolute top-0 left-0", lifted ? "z-30" : "z-10")}
			style={{ width, height, x, y, scale }}
			initial={false}
			draggable={false}
			onPointerDown={handlePointerDown}
		>
			{mode === "cards" ? (
				<DashCard site={site} className="h-full w-full" />
			) : (
				<div className="flex h-full w-full items-start justify-center pt-2">
					<IconTile site={site} />
				</div>
			)}
		</motion.div>
	);
}

export function LiveDashboard() {
	const [coarse, setCoarse] = useState(false);
	useEffect(() => {
		const media = window.matchMedia("(pointer: coarse)");
		const apply = () => setCoarse(media.matches);
		apply();
		media.addEventListener("change", apply);
		return () => media.removeEventListener("change", apply);
	}, []);

	const gridRef = useRef<HTMLDivElement | null>(null);
	const grid = useSlotGrid(gridRef, coarse);

	// Slot order: "folder" holds a slot; sites fill the rest.
	const [order, setOrder] = useState<SlotId[]>([
		"folder",
		...ALL_SITES.map((site) => site.id),
	]);
	const [folderSites, setFolderSites] = useState<StageSite[]>([
		...FOLDER_START,
	]);
	const [lifted, setLifted] = useState<string | null>(null);
	const [touched, setTouched] = useState(false);
	const [folderOpen, setFolderOpen] = useState(false);
	const [mode, setMode] = useState<"cards" | "icons">("cards");
	const [query, setQuery] = useState("");

	const siteById = useMemo(() => {
		const map = new Map<string, StageSite>();
		for (const site of ALL_SITES) map.set(site.id, site);
		return map;
	}, []);

	const normalizedQuery = query.trim().toLowerCase();
	const folderVisible = !normalizedQuery || "dev".startsWith(normalizedQuery);
	const matchesQuery = useCallback(
		(site: StageSite) =>
			!normalizedQuery || site.title.toLowerCase().includes(normalizedQuery),
		[normalizedQuery],
	);

	const handleDrop = useCallback(
		(id: string, offset: { x: number; y: number }) => {
			const from = order.indexOf(id);
			if (from < 0) return;
			const pos = grid.positions[from];
			const cx = pos.x + grid.cardW / 2 + offset.x;
			const cy = pos.y + grid.cardH / 2 + offset.y;

			// Nesting: the drop lands inside the folder's rect, widened a touch.
			const folderIndex = order.indexOf("folder");
			if (folderIndex >= 0) {
				const folderPos = grid.positions[folderIndex];
				const insideFolder =
					Math.abs(folderPos.x + grid.cardW / 2 - cx) < grid.cardW / 2 + 24 &&
					Math.abs(folderPos.y + grid.cardH / 2 - cy) < grid.cardH / 2 + 24;
				if (insideFolder) {
					const site = siteById.get(id);
					if (site) setFolderSites((prev) => [...prev, site]);
					setOrder((prev) => prev.filter((slot) => slot !== id));
					return;
				}
			}

			// Otherwise: swap with the nearest site slot.
			let nearest = from;
			let best = Number.POSITIVE_INFINITY;
			order.forEach((slotId, index) => {
				if (slotId === "folder" || index === from) return;
				const slot = grid.positions[index];
				if (!slot) return;
				const d = Math.hypot(
					slot.x + grid.cardW / 2 - cx,
					slot.y + grid.cardH / 2 - cy,
				);
				if (d < best) {
					best = d;
					nearest = index;
				}
			});
			if (nearest === from) return;
			setOrder((prev) => {
				const next = [...prev];
				next[from] = prev[nearest];
				next[nearest] = id;
				return next;
			});
		},
		[order, grid, siteById],
	);

	const folderIndex = order.indexOf("folder");
	const folderPos =
		folderIndex >= 0 ? grid.positions[folderIndex] : grid.positions[0];
	const hint =
		mode === "icons"
			? "Switch back to cards to arrange them"
			: coarse
				? "Tap the folder to look inside"
				: normalizedQuery
					? "Search is filtering the grid"
					: "Drag a card, or drop one on the folder";

	const visibleCards = order.filter(
		(id): id is string => id !== "folder" && siteById.has(id),
	);

	return (
		<section
			id="product"
			className="relative scroll-mt-24 py-(--landing-section-gap)"
			aria-labelledby="product-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<SectionHeading
					eyebrow="The dashboard"
					title="Made for the pages you keep coming back to."
					description="Cards show the real page, not just a logo. Drag to arrange, drop one card on another to nest a folder, and switch views whenever you like."
					id="product-title"
				/>

				<div
					className="ktab-squircle relative mx-auto mt-12 overflow-hidden rounded-(--shape-panel) ring-1 ring-black/[0.08] [--squircle-r:var(--shape-panel-fallback,17px)] dark:ring-white/[0.08]"
					style={{ boxShadow: "var(--elevation-panel)" }}
				>
					{/* biome-ignore lint/performance/noImgElement: real screenshot in a stage composition */}
					<img
						src="/wallpapers/purple-mountain-summit.avif"
						alt=""
						className="absolute inset-0 h-full w-full object-cover"
						loading="lazy"
						draggable={false}
					/>
					<div className="absolute inset-0 bg-[radial-gradient(120%_100%_at_50%_0%,rgb(0_0_0/0.12),rgb(0_0_0/0)_60%)]" />

					<div className="relative px-4 pt-6 pb-4 sm:px-8">
						<LiveSearch value={query} onChange={setQuery} />

						{/* The interactive grid */}
						<div
							ref={gridRef}
							className="relative mx-auto mt-7 max-w-[47rem]"
							style={{ height: grid.height }}
						>
							{/* Folder slot */}
							{folderVisible ? (
								<motion.div
									className="absolute top-0 left-0"
									style={{ width: grid.cardW, height: grid.cardH }}
									animate={{ x: folderPos.x, y: folderPos.y }}
									transition={SPRING}
								>
									<button
										type="button"
										onClick={() => setFolderOpen(true)}
										aria-haspopup="dialog"
										aria-expanded={folderOpen}
										className="block h-full w-full text-left transition-transform duration-150 ease-out active:scale-[0.97]"
									>
										{mode === "cards" ? (
											<FolderCard
												label="Dev"
												sites={folderSites.slice(0, 4)}
												more={
													folderSites.length > 4
														? folderSites.length - 4
														: undefined
												}
												className="h-full w-full"
											/>
										) : (
											<div className="flex h-full w-full items-start justify-center pt-2">
												<FolderIconTile
													label="Dev"
													sites={folderSites.slice(0, 9)}
													more={
														folderSites.length > 9
															? folderSites.length - 9
															: undefined
													}
												/>
											</div>
										)}
									</button>
								</motion.div>
							) : null}

							{/* Cards */}
							<AnimatePresence initial={false}>
								{visibleCards
									.filter((id) =>
										matchesQuery(
											siteById.get(id) ?? { id: "", title: "", domain: "" },
										),
									)
									.map((id) => {
										const site = siteById.get(id);
										if (!site) return null;
										const slot = order.indexOf(id);
										const pos = grid.positions[slot] ?? { x: 0, y: 0 };
										return (
											<motion.div
												key={id}
												exit={{
													opacity: 0,
													scale: 0.92,
													transition: { duration: 0.16 },
												}}
											>
												<GridCard
													site={site}
													pos={pos}
													width={grid.cardW}
													height={grid.cardH}
													draggable={
														mode === "cards" && !normalizedQuery && !coarse
													}
													lifted={lifted === id}
													mode={mode}
													onLift={(cardId) => {
														setLifted(cardId);
														setTouched(true);
													}}
													onDrop={(cardId, offset) => {
														setLifted(null);
														handleDrop(cardId, offset);
													}}
												/>
											</motion.div>
										);
									})}
							</AnimatePresence>

							{/* Open folder overlay */}
							<AnimatePresence>
								{folderOpen ? (
									<motion.div
										className="ktab-squircle absolute inset-x-0 top-0 z-40 flex flex-col overflow-hidden rounded-(--shape-section) bg-black/52 ring-1 ring-white/16 backdrop-blur-2xl [--squircle-r:var(--shape-section-fallback,13px)]"
										style={{ height: Math.min(grid.height + 80, 430) }}
										initial={{ opacity: 0, scale: 0.965, y: 8 }}
										animate={{ opacity: 1, scale: 1, y: 0 }}
										exit={{
											opacity: 0,
											scale: 0.97,
											y: 6,
											transition: { duration: 0.16, ease: "easeOut" },
										}}
										transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
										role="dialog"
										aria-label="Folder: Dev"
									>
										<div className="flex h-12 shrink-0 items-center gap-2 px-3">
											<button
												type="button"
												onClick={() => setFolderOpen(false)}
												className="flex size-8 items-center justify-center rounded-full bg-white/14 text-white transition-transform duration-150 ease-out active:scale-[0.94]"
												aria-label="Back to the dashboard"
											>
												{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
												<svg
													viewBox="0 0 16 16"
													aria-hidden
													className="size-3.5"
													fill="none"
													stroke="currentColor"
													strokeWidth="1.8"
													strokeLinecap="round"
													strokeLinejoin="round"
												>
													<path d="m10 3-5 5 5 5" />
												</svg>
											</button>
											<span className="font-semibold text-[14px] text-white">
												Dev
											</span>
											<span className="ml-auto rounded-full bg-white/16 px-2 py-0.5 font-medium text-[11px] text-white/85">
												{folderSites.length} sites
											</span>
										</div>
										<div className="grid grow grid-cols-2 gap-3 px-3 pb-3 sm:grid-cols-4">
											{folderSites.map((site) => (
												<DashCard
													key={site.id}
													site={site}
													className="h-full min-h-28 w-full"
												/>
											))}
										</div>
									</motion.div>
								) : null}
							</AnimatePresence>
						</div>

						{/* Hint + view toggle */}
						<div className="mx-auto mt-6 flex max-w-[47rem] items-center gap-3">
							<span
								className="font-medium text-[12.5px] text-white/70 [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]"
								aria-live="polite"
							>
								{touched && !normalizedQuery ? "" : hint}
							</span>
							{/* biome-ignore lint/a11y/useSemanticElements: radiogroup of buttons is the shared pattern here */}
							<div
								role="radiogroup"
								aria-label="Dashboard view"
								className="face-segment ml-auto flex h-8.5 items-center gap-0.5 rounded-full p-0.5 ring-1 ring-black/[0.06] dark:ring-white/[0.08]"
							>
								{(["cards", "icons"] as const).map((value) => (
									// biome-ignore lint/a11y/useSemanticElements: role="radio" keeps the segmented control's keyboard semantics
									<button
										key={value}
										type="button"
										role="radio"
										aria-checked={mode === value}
										onClick={() => setMode(value)}
										className={cn(
											"relative h-full rounded-full px-3.5 font-medium text-[12.5px] transition-colors duration-150",
											mode === value
												? "text-foreground"
												: "text-foreground/55 hover:text-foreground",
										)}
									>
										{mode === value ? (
											<motion.span
												layoutId="view-pill"
												className="face-segment-selected absolute inset-0 rounded-full shadow-control"
												transition={{
													type: "spring",
													stiffness: 520,
													damping: 38,
												}}
											/>
										) : null}
										<span className="relative capitalize">{value}</span>
									</button>
								))}
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}
