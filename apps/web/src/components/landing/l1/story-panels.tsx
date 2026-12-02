"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useRef, useState } from "react";

import { LandingImage } from "./landing-image";

type Panel = {
	caption: string;
	src: string;
	alt: string;
	width: number;
	height: number;
	fit: "cover" | "contain";
};

/** Eight real captures. The track is a native scroll-snap row: momentum
 *  belongs to the browser, each caption sits with its panel, and the only
 *  controls are a quiet pair of steps below the row. Captions name a moment
 *  of use; the mechanics are told by the sections above. */
const panels: Panel[] = [
	{
		caption: "The first open",
		src: "/landing/assets/joao/new-hero-photo.webp",
		alt: "The kTab start page over a dark Golden Gate wallpaper, with the folder bar, clock, search field, widgets and page cards.",
		width: 1477,
		height: 940,
		fit: "cover",
	},
	{
		caption: "Folder by folder",
		src: "/landing/assets/joao/card-folder.webp",
		alt: "A kTab folder in card mode, its pages held inside one place.",
		width: 454,
		height: 401,
		fit: "contain",
	},
	{
		caption: "Cards you recognise at a glance",
		src: "/landing/assets/joao/card-mode.webp",
		alt: "Page cards in card mode, each showing a live capture of its site.",
		width: 1363,
		height: 839,
		fit: "contain",
	},
	{
		caption: "Search starts with a few letters",
		src: "/landing/assets/joao/tab-to-search.webp",
		alt: "The kTab clock above a frosted search field with a saved page suggestion.",
		width: 733,
		height: 218,
		fit: "contain",
	},
	{
		caption: "A glance, then back to work",
		src: "/landing/assets/joao/wt-exp-wgt.webp",
		alt: "The kTab weather widget expanded, with today's temperature and a five-day forecast.",
		width: 616,
		height: 574,
		fit: "contain",
	},
	{
		caption: "Every setting, in reach",
		src: "/landing/assets/joao/setting-new.webp",
		alt: "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search and Bookmarks panes.",
		width: 1148,
		height: 823,
		fit: "cover",
	},
	{
		caption: "Save the page you are on",
		src: "/landing/assets/joao/save-website.webp",
		alt: "The kTab save panel over a website, with a folder picker and a Save page button.",
		width: 583,
		height: 468,
		fit: "contain",
	},
	{
		caption: "Switch tabs with Alt+Q",
		src: "/landing/assets/joao/switch-tabs.webp",
		alt: "The kTab open-tab switcher listing every open tab.",
		width: 1887,
		height: 865,
		fit: "cover",
	},
];

export function StoryPanels() {
	const trackRef = useRef<HTMLDivElement | null>(null);
	const reduceMotion = useReducedMotion();
	const [active, setActive] = useState(0);

	const step = () => {
		const track = trackRef.current;
		const panel = track?.querySelector<HTMLElement>("[data-panel]");
		if (!track || !panel) return panel?.offsetWidth ?? 0;
		const gap = Number.parseFloat(getComputedStyle(track).columnGap || "0");
		return panel.offsetWidth + gap;
	};

	const slide = (direction: 1 | -1) => {
		const track = trackRef.current;
		if (!track) return;
		track.scrollBy({
			left: direction * step(),
			behavior: reduceMotion ? "auto" : "smooth",
		});
	};

	const onScroll = () => {
		const track = trackRef.current;
		if (!track) return;
		const index = Math.round(track.scrollLeft / step());
		setActive(Math.min(panels.length - 1, Math.max(0, index)));
	};

	return (
		<section
			id="details"
			className="landing-section landing-tile-soft relative isolate overflow-hidden"
			aria-labelledby="details-title"
		>
			<div className="container">
				<div className="landing-section-head max-w-2xl">
					<h2 id="details-title" className="landing-title">
						The little details add up.
					</h2>
					<p className="landing-body-copy mt-[var(--landing-space-md)]">
						A start page should help you settle in, not ask for attention. The
						useful things stay close; everything else stays out of the way.
					</p>
					<a
						href="/#feature-modern-teams"
						className="mt-[var(--landing-space-md)] inline-flex min-h-11 items-center gap-2 font-medium text-foreground text-sm underline underline-offset-4"
					>
						See the product <ArrowRight aria-hidden className="size-4" />
					</a>
				</div>
			</div>

			<div className="relative">
				<section
					ref={trackRef}
					onScroll={onScroll}
					aria-label="Product details"
					className="landing-story-track scrollbar-none flex gap-[var(--landing-space-md)] overflow-x-auto pb-[var(--landing-space-sm)]"
				>
					{panels.map((panel) => (
						<article
							key={panel.caption}
							data-panel
							className="landing-story-panel w-[88vw] shrink-0 sm:w-[78vw] lg:w-[64vw] xl:w-[56vw] xl:max-w-[860px]"
						>
							<div className="landing-media ktab-squircle flex h-[clamp(200px,34vw,500px)] items-center justify-center overflow-hidden">
								<LandingImage
									src={panel.src}
									alt={panel.alt}
									width={panel.width}
									height={panel.height}
									sizes="(max-width: 640px) 88vw, (max-width: 1024px) 78vw, 56vw"
									wrapperClassName="h-full w-full"
									className={
										panel.fit === "cover"
											? "h-full w-full object-cover"
											: "h-full w-full object-contain"
									}
								/>
							</div>
							<div className="flex items-baseline justify-between gap-[var(--landing-space-md)] pt-[var(--landing-space-md)]">
								<h3 className="landing-card-title text-foreground">
									{panel.caption}
								</h3>
							</div>
						</article>
					))}
				</section>

				{/* The controls live below the row, never over the imagery. */}
				<div className="container mt-[var(--landing-space-lg)] flex items-center gap-[var(--landing-space-sm)]">
					<div className="flex gap-[var(--landing-space-2xs)]">
						<button
							type="button"
							onClick={() => slide(-1)}
							disabled={active === 0}
							aria-label="Previous panel"
							className="flex size-11 items-center justify-center rounded-full border border-foreground/20 text-foreground transition-[opacity,border-color] duration-[160ms] ease-[var(--ease-out-expo)] hover:border-foreground/50 disabled:opacity-30 motion-reduce:transition-none"
						>
							<ArrowLeft className="size-5" />
						</button>
						<button
							type="button"
							onClick={() => slide(1)}
							disabled={active === panels.length - 1}
							aria-label="Next panel"
							className="flex size-11 items-center justify-center rounded-full border border-foreground/20 text-foreground transition-[opacity,border-color] duration-[160ms] ease-[var(--ease-out-expo)] hover:border-foreground/50 disabled:opacity-30 motion-reduce:transition-none"
						>
							<ArrowRight className="size-5" />
						</button>
					</div>
					<span className="landing-utility-copy text-muted-foreground tabular-nums">
						{`${String(active + 1).padStart(2, "0")} / ${String(panels.length).padStart(2, "0")}`}
					</span>
				</div>
			</div>
		</section>
	);
}
