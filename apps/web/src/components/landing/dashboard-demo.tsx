"use client";

import { LiquidGlass } from "@ktab/ui/components/liquid-glass";
import { liquidTileStyles } from "@ktab/ui/lib/glass-variants";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { LayoutGrid, Rows3 } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import {
	type CSSProperties,
	type KeyboardEvent,
	useCallback,
	useMemo,
	useState,
} from "react";

/** Anything that carries a viewport point: React or native pointer events. */
type PointEvent = { clientX: number; clientY: number };

import {
	DEMO_FOLDERS,
	DEMO_SITES,
	type DemoFolderId,
	type DemoSite,
	demoHue,
	siteIconUrl,
} from "./showcase-data";

type ViewMode = "cards" | "icons";

/**
 * A live miniature of the kTab dashboard.
 *
 * Every behaviour shown here is the product's own: folder pills filter the
 * grid, cards reorder by direct manipulation, and Card/Icon view swap the
 * same items. Reordering also has a keyboard path (←/→ on a focused card)
 * with a polite announcement — pointer drag is never the only route.
 */
export function DashboardDemo() {
	const [view, setView] = useState<ViewMode>("cards");
	const [folder, setFolder] = useState<DemoFolderId>("all");
	const [order, setOrder] = useState<string[]>(() =>
		DEMO_SITES.map((site) => site.id),
	);
	const [announcement, setAnnouncement] = useState("");

	const visibleSites = useMemo(() => {
		return order
			.map((id) => DEMO_SITES.find((site) => site.id === id))
			.filter((site): site is DemoSite => site !== undefined)
			.filter((site) => folder === "all" || site.folder === folder);
	}, [folder, order]);

	const moveTo = useCallback((id: string, targetIndex: number) => {
		setOrder((previous) => {
			const from = previous.indexOf(id);
			if (from < 0) return previous;
			const clamped = Math.max(0, Math.min(previous.length - 1, targetIndex));
			if (clamped === from) return previous;
			const next = [...previous];
			next.splice(from, 1);
			next.splice(clamped, 0, id);
			return next;
		});
	}, []);

	const moveRelative = useCallback(
		(id: string, delta: number) => {
			const visibleIds = visibleSites.map((site) => site.id);
			const index = visibleIds.indexOf(id);
			const neighbourId = visibleIds[index + delta];
			if (!neighbourId) return;

			const neighbourGlobal = order.indexOf(neighbourId);
			moveTo(id, neighbourGlobal);

			const site = DEMO_SITES.find((entry) => entry.id === id);
			if (site) {
				setAnnouncement(
					`${site.title} moved to position ${index + delta + 1} of ${visibleIds.length}`,
				);
			}
		},
		[moveTo, order, visibleSites],
	);

	const handleDragEnd = useCallback(
		(id: string, event: PointEvent) => {
			const elements = document.elementsFromPoint(event.clientX, event.clientY);
			const target = elements.find(
				(element): element is HTMLElement =>
					element instanceof HTMLElement &&
					typeof element.dataset.cardId === "string" &&
					element.dataset.cardId !== id,
			);
			if (!target?.dataset.cardId) return;

			const targetId = target.dataset.cardId;
			moveTo(id, order.indexOf(targetId));

			const site = DEMO_SITES.find((entry) => entry.id === id);
			const position = visibleSites.findIndex((entry) => entry.id === targetId);
			if (site && position >= 0) {
				setAnnouncement(
					`${site.title} moved to position ${position + 1} of ${visibleSites.length}`,
				);
			}
		},
		[moveTo, order, visibleSites],
	);

	return (
		<div
			className={cn(
				"overflow-hidden bg-card",
				ktabShape("panel"),
				"shadow-panel ring-1 ring-foreground/[0.06] dark:ring-white/[0.08]",
			)}
		>
			{/* Demo controls — clearly separated from the canvas below. */}
			<div className="flex flex-wrap items-center justify-between gap-3 border-foreground/[0.06] border-b px-3 py-2.5 sm:px-4 dark:border-white/[0.08]">
				<fieldset
					aria-label="Dashboard view"
					className="m-0 flex min-w-0 items-center gap-0.5 rounded-full border-0 bg-foreground/[0.05] p-0.5 ring-1 ring-foreground/[0.06]"
				>
					<legend className="sr-only">Dashboard view</legend>
					{(
						[
							{ id: "cards", label: "Cards", Icon: Rows3 },
							{ id: "icons", label: "Icons", Icon: LayoutGrid },
						] as const
					).map(({ id, label, Icon }) => {
						const active = view === id;
						return (
							<button
								key={id}
								type="button"
								aria-pressed={active}
								onClick={() => setView(id)}
								className={cn(
									"relative inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-medium text-[12.5px]",
									"transition-[color] duration-150 ease-out active:scale-[0.96]",
									active
										? "text-foreground"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{active ? (
									<motion.span
										layoutId="dashboard-view-indicator"
										className="absolute inset-0 rounded-full bg-background shadow-control"
										transition={{
											type: "spring",
											stiffness: 520,
											damping: 38,
											mass: 0.6,
										}}
									/>
								) : null}
								<Icon
									aria-hidden
									className="relative size-3.5"
									strokeWidth={1.75}
								/>
								<span className="relative">{label}</span>
							</button>
						);
					})}
				</fieldset>

				<p className="hidden text-[11.5px] text-muted-foreground sm:block">
					Drag a card to reorder — or focus one and press{" "}
					<kbd className="rounded-[5px] bg-foreground/[0.06] px-1.5 py-0.5 font-sans text-[10.5px] text-foreground/70 ring-1 ring-foreground/10">
						←
					</kbd>{" "}
					<kbd className="rounded-[5px] bg-foreground/[0.06] px-1.5 py-0.5 font-sans text-[10.5px] text-foreground/70 ring-1 ring-foreground/10">
						→
					</kbd>
				</p>
			</div>

			{/* The dashboard canvas: a real kTab wallpaper, a real glass toolbar,
          and the same squircle geometry the extension renders. */}
			<div
				data-on-photo
				className="relative min-h-[24rem] overflow-hidden sm:min-h-[26rem]"
			>
				<Image
					src="/wallpapers/mountain-lake.avif"
					alt=""
					fill
					sizes="(max-width: 1024px) 100vw, 60vw"
					className="object-cover"
				/>
				<div aria-hidden className="absolute inset-0 bg-black/30" />

				<div className="relative z-10 flex h-full min-h-[24rem] flex-col gap-4 p-3 sm:min-h-[26rem] sm:p-5">
					<div className="flex justify-center">
						<LiquidGlass
							blur={8}
							saturation={1.35}
							shape="toolbar"
							className="max-w-full"
						>
							<fieldset className="m-0 flex min-w-0 max-w-full items-center gap-0.5 overflow-x-auto border-0 p-1">
								<legend className="sr-only">Folders</legend>
								{DEMO_FOLDERS.map(({ id, label }) => {
									const active = folder === id;
									return (
										<button
											key={id}
											type="button"
											aria-pressed={active}
											onClick={() => setFolder(id)}
											className={cn(
												"relative inline-flex h-7 shrink-0 items-center rounded-full px-3 font-medium text-[12px]",
												"transition-[color] duration-150 ease-out",
												active
													? "text-[var(--ktab-glass-foreground-primary)]"
													: "text-[var(--ktab-glass-foreground-muted)] hover:text-[var(--ktab-glass-foreground-primary)]",
											)}
										>
											{active ? (
												<motion.span
													layoutId="dashboard-folder-indicator"
													className="absolute inset-0 rounded-full bg-black/[0.28] dark:bg-white/[0.14]"
													transition={{
														type: "spring",
														stiffness: 520,
														damping: 38,
														mass: 0.6,
													}}
												/>
											) : null}
											<span className="relative">{label}</span>
										</button>
									);
								})}
							</fieldset>
						</LiquidGlass>
					</div>

					<div className="flex flex-col items-center gap-0.5 pt-1 text-center">
						<span className="font-semibold text-[11px] text-white/60 uppercase tracking-[0.14em]">
							Wednesday, November 11
						</span>
						<span className="font-semibold text-[clamp(2.2rem,5vw,3rem)] text-white tabular-nums leading-none tracking-[-0.05em]">
							09:41
						</span>
						<span className="mt-1 font-medium text-[13px] text-white/75">
							Good morning.
						</span>
					</div>

					<motion.ul
						layout
						aria-label="Demo dashboard cards"
						className={cn(
							"grid gap-2 sm:gap-2.5",
							view === "cards"
								? "grid-cols-3 sm:grid-cols-4"
								: "my-auto grid-cols-4 gap-3",
						)}
					>
						{visibleSites.map((site, index) => (
							<DemoCard
								key={site.id}
								site={site}
								index={index}
								total={visibleSites.length}
								view={view}
								onDragEnd={handleDragEnd}
								onMove={moveRelative}
							/>
						))}
					</motion.ul>

					<p className="sr-only" role="status">
						{announcement}
					</p>
				</div>
			</div>
		</div>
	);
}

function DemoCard({
	site,
	index,
	total,
	view,
	onDragEnd,
	onMove,
}: {
	site: DemoSite;
	index: number;
	total: number;
	view: ViewMode;
	onDragEnd: (id: string, event: PointEvent) => void;
	onMove: (id: string, delta: number) => void;
}) {
	const hue = demoHue(site.domain);

	function handleKeyDown(event: KeyboardEvent<HTMLLIElement>) {
		if (event.key === "ArrowLeft") {
			event.preventDefault();
			onMove(site.id, -1);
		} else if (event.key === "ArrowRight") {
			event.preventDefault();
			onMove(site.id, 1);
		}
	}

	return (
		<motion.li
			layout
			data-card-id={site.id}
			tabIndex={0}
			aria-roledescription="draggable card"
			aria-label={`${site.title}. Position ${index + 1} of ${total}. Use the left and right arrow keys to move it.`}
			drag
			dragSnapToOrigin
			dragElastic={0.12}
			dragMomentum={false}
			whileDrag={{ scale: 1.04, zIndex: 30 }}
			onDragEnd={(event) => {
				if ("clientX" in event) {
					onDragEnd(site.id, {
						clientX: event.clientX,
						clientY: event.clientY,
					});
				}
			}}
			onKeyDown={handleKeyDown}
			className={cn(
				"relative touch-none select-none rounded-[var(--shape-card)] outline-offset-4",
				view === "cards" ? "aspect-[4/3]" : "h-24",
			)}
		>
			{view === "cards" ? (
				<div
					className={cn(
						"relative flex h-full flex-col overflow-hidden",
						ktabShape("card"),
						liquidTileStyles,
					)}
				>
					<span
						aria-hidden
						className="demo-face absolute inset-0"
						style={{ "--demo-hue": hue } as CSSProperties}
					/>
					<span className="relative flex flex-1 items-center justify-center">
						<Image
							src={siteIconUrl(site.domain)}
							alt=""
							unoptimized
							draggable={false}
							width={44}
							height={44}
							className="size-9 rounded-[9px] shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)] sm:size-10"
						/>
					</span>
					<span className="relative flex items-center justify-between gap-1.5 px-2.5 pt-1 pb-2">
						<span className="truncate font-medium text-[12px] text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
							{site.title}
						</span>
						<span className="hidden truncate text-[10px] text-white/70 sm:block">
							{site.domain}
						</span>
					</span>
				</div>
			) : (
				<div className="flex h-full flex-col items-center justify-center gap-1.5 rounded-[var(--shape-thumb)] p-1 transition-colors duration-150 hover:bg-white/10">
					<Image
						src={siteIconUrl(site.domain)}
						alt=""
						unoptimized
						draggable={false}
						width={48}
						height={48}
						className="size-10 rounded-[10px] shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)] sm:size-11"
					/>
					<span className="max-w-full truncate rounded-full bg-black/30 px-2 py-0.5 font-medium text-[10.5px] text-white backdrop-blur-[3px] [text-shadow:0_1px_2px_rgb(0_0_0/0.45)]">
						{site.title}
					</span>
				</div>
			)}
		</motion.li>
	);
}
