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

/** Seven real captures. The track is a native scroll-snap
 *  row: momentum belongs to the browser, each caption sits with its panel,
 *  and the only controls are a quiet pair of steps below the row. Captions
 *  describe a moment of use; the mechanics are told by the sections above. */
const panels: Panel[] = [
	{
		caption: "The first open",
		src: "/landing/assets/joao/main-page.png",
		alt: "The kTab start page with a large clock, app icons, widgets and page cards over a dark wallpaper.",
		width: 1891,
		height: 877,
		fit: "cover",
	},
	{
		caption: "Folder by folder",
		src: "/landing/assets/joao/subfolders.png",
		alt: "Nested kTab folders with their saved page cards inside.",
		width: 436,
		height: 192,
		fit: "contain",
	},
	{
		caption: "The capture does the remembering",
		src: "/landing/assets/joao/cards-strip.png",
		alt: "A row of kTab page cards showing live captures of saved websites.",
		width: 1530,
		height: 153,
		fit: "contain",
	},
	{
		caption: "Say the first letters",
		src: "/landing/assets/joao/clock-search.png",
		alt: "The kTab clock above a frosted search field with a saved page suggestion.",
		width: 770,
		height: 270,
		fit: "contain",
	},
	{
		caption: "A glance, then back to work",
		src: "/landing/assets/joao/widgets.png",
		alt: "kTab widgets showing weather, music playback, market quotes and a habit grid.",
		width: 787,
		height: 217,
		fit: "contain",
	},
	{
		caption: "Every switch, in reach",
		src: "/landing/assets/joao/settings-panel.png",
		alt: "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search and Bookmarks panes.",
		width: 1889,
		height: 878,
		fit: "cover",
	},
	{
		caption: "Filed on the way out",
		src: "/landing/assets/joao/save-website.png",
		alt: "The kTab save panel over a website, with a folder picker and a Save page button.",
		width: 583,
		height: 468,
		fit: "contain",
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
			className="landing-section landing-tile-dark relative isolate overflow-hidden"
			aria-labelledby="details-title"
		>
			<div className="container">
				<div className="landing-section-head max-w-2xl">
					<h2 id="details-title" className="landing-title">
						The little details add up.
					</h2>
					<p className="landing-body-copy mt-5">
						A start page should help you settle in, not ask for attention. The
						useful things stay close; everything else stays out of the way.
					</p>
					<a
						href="/#feature-modern-teams"
						className="mt-6 inline-flex min-h-11 items-center gap-2 font-medium text-foreground text-sm underline underline-offset-4"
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
					className="landing-story-track scrollbar-none flex gap-6 overflow-x-auto pb-4"
				>
					{panels.map((panel) => (
						<article
							key={panel.caption}
							data-panel
							className="landing-story-panel w-[88vw] shrink-0 sm:w-[78vw] lg:w-[64vw] xl:w-[56vw] xl:max-w-[860px]"
						>
							<div className="flex h-[clamp(200px,34vw,500px)] items-center justify-center overflow-hidden rounded-[18px]">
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
							<div className="flex items-baseline justify-between gap-6 pt-5">
								<h3 className="landing-card-title text-white">
									{panel.caption}
								</h3>
							</div>
						</article>
					))}
				</section>

				{/* The controls live below the row, never over the imagery. */}
				<div className="container mt-8 flex items-center gap-4">
					<div className="flex gap-2">
						<button
							type="button"
							onClick={() => slide(-1)}
							disabled={active === 0}
							aria-label="Previous panel"
							className="flex size-11 items-center justify-center rounded-full border border-white/20 text-white transition-[opacity,border-color] duration-[160ms] ease-[var(--ease-out-expo)] hover:border-white/50 disabled:opacity-30 motion-reduce:transition-none"
						>
							<ArrowLeft className="size-5" />
						</button>
						<button
							type="button"
							onClick={() => slide(1)}
							disabled={active === panels.length - 1}
							aria-label="Next panel"
							className="flex size-11 items-center justify-center rounded-full border border-white/20 text-white transition-[opacity,border-color] duration-[160ms] ease-[var(--ease-out-expo)] hover:border-white/50 disabled:opacity-30 motion-reduce:transition-none"
						>
							<ArrowRight className="size-5" />
						</button>
					</div>
					<span className="landing-utility-copy text-white/60 tabular-nums">
						{String(active + 1).padStart(2, "0")} /{" "}
						{String(panels.length).padStart(2, "0")}
					</span>
				</div>
			</div>
		</section>
	);
}
