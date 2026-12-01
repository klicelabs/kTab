"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useRef } from "react";

import { LandingImage } from "./landing-image";

type Panel = {
	caption: string;
	src: string;
	alt: string;
	width: number;
	height: number;
	fit: "cover" | "contain";
};

/** Seven real captures, no portraits and no invented quotes. The track is a
 *  native scroll-snap row: momentum belongs to the browser, captions stay
 *  pinned beside their panel, and the circular controls are secondary. */
const panels: Panel[] = [
	{
		caption: "A quiet first screen",
		src: "/landing/assets/hero-dark.webp",
		alt: "The kTab start page with a dark macOS wallpaper, folders, a frosted search field, widgets and real page cards.",
		width: 1440,
		height: 900,
		fit: "cover",
	},
	{
		caption: "Folders within folders",
		src: "/landing/assets/component-folders-nested-dark.webp",
		alt: "The Work folder open on the kTab dashboard, showing the nested Design folder.",
		width: 1440,
		height: 900,
		fit: "cover",
	},
	{
		caption: "Cards you recognise",
		src: "/landing/assets/component-cards-dark.webp",
		alt: "Six kTab cards showing real captures of Apple, GitHub, Figma, Notion, YouTube and Spotify.",
		width: 1100,
		height: 230,
		fit: "contain",
	},
	{
		caption: "Search that stays put",
		src: "/landing/assets/component-search-dark.webp",
		alt: "The frosted kTab search field over a dark macOS wallpaper.",
		width: 618,
		height: 57,
		fit: "contain",
	},
	{
		caption: "Your day, in view",
		src: "/landing/assets/component-widgets-dark.webp",
		alt: "kTab widgets: music playback and a market watch list with sparkline charts.",
		width: 790,
		height: 200,
		fit: "contain",
	},
	{
		caption: "Local, from the first open",
		src: "/landing/assets/component-settings-dark.webp",
		alt: "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search, Bookmarks and Advanced panes.",
		width: 1440,
		height: 900,
		fit: "cover",
	},
	{
		caption: "Save in one gesture",
		src: "/landing/assets/component-popup-save-dark.webp",
		alt: "The kTab save popup: new folder and save, with a page preview and a folder picker.",
		width: 420,
		height: 620,
		fit: "contain",
	},
];

const WALLPAPER_SIZES =
	"(max-width: 640px) 100vw, (max-width: 1220px) 100vw, 1172px";

export function StoryPanels() {
	const trackRef = useRef<HTMLDivElement | null>(null);
	const reduceMotion = useReducedMotion();

	const slide = (direction: 1 | -1) => {
		const track = trackRef.current;
		if (!track) return;
		track.scrollBy({
			left: direction * Math.min(track.clientWidth * 0.8, 680),
			behavior: reduceMotion ? "auto" : "smooth",
		});
	};

	return (
		<section
			id="details"
			className="landing-section landing-tile-dark relative isolate overflow-hidden"
			aria-labelledby="details-title"
		>
			<div aria-hidden className="pointer-events-none absolute inset-0 -z-10 opacity-15">
				{/* biome-ignore lint/performance/noImgElement: explicit responsive srcset, decorative */}
				<img
					alt=""
					className="landing-wallpaper landing-wallpaper-light"
					src="/landing/assets/wallpapers/macos-flow-light-1440.webp"
					srcSet="/landing/assets/wallpapers/macos-flow-light-1440.webp 1440w, /landing/assets/wallpapers/macos-flow-light-1920.webp 1920w, /landing/assets/wallpapers/macos-flow-light-2560.webp 2560w"
					sizes={WALLPAPER_SIZES}
				/>
				{/* biome-ignore lint/performance/noImgElement: explicit responsive srcset, decorative */}
				<img
					alt=""
					className="landing-wallpaper landing-wallpaper-dark"
					src="/landing/assets/wallpapers/macos-flow-dark-1440.webp"
					srcSet="/landing/assets/wallpapers/macos-flow-dark-1440.webp 1440w, /landing/assets/wallpapers/macos-flow-dark-1920.webp 1920w, /landing/assets/wallpapers/macos-flow-dark-2560.webp 2560w"
					sizes={WALLPAPER_SIZES}
				/>
			</div>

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
						className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-foreground underline underline-offset-4"
					>
						See the product <ArrowRight aria-hidden className="size-4" />
					</a>
				</div>
			</div>

			<div className="relative">
				<div
					ref={trackRef}
					role="region"
					aria-label="Product details"
					tabIndex={0}
					className="landing-story-track scrollbar-none flex gap-5 overflow-x-auto px-6 pb-2 focus-visible:outline-2 focus-visible:outline-offset-2"
				>
					{panels.map((panel) => (
						<article
							key={panel.caption}
							className="landing-story-panel relative w-[82vw] shrink-0 sm:w-[60vw] lg:w-[40vw] xl:w-[34vw]"
						>
							<div className="relative h-[300px] overflow-hidden rounded-lg bg-white/5 lg:h-[380px]">
								<LandingImage
									src={panel.src}
									alt={panel.alt}
									width={panel.width}
									height={panel.height}
									sizes="(max-width: 640px) 82vw, (max-width: 1024px) 60vw, 34vw"
									wrapperClassName="flex h-full w-full items-center justify-center"
									className={panel.fit === "cover" ? "h-full w-full object-cover" : "w-[86%] object-contain"}
								/>
							</div>
							<div className="landing-story-caption z-10 -mt-10 ml-6 w-[calc(100%-3rem)] max-w-md rounded-lg border border-white/10 bg-[#1d1d1f]/90 p-5 backdrop-blur-md">
								<h3 className="landing-card-title text-white">{panel.caption}</h3>
							</div>
						</article>
					))}
				</div>

				{/* Circular controls float over the imagery, never before it. */}
				<div className="absolute right-8 bottom-24 z-20 flex gap-2">
					<button
						type="button"
						onClick={() => slide(-1)}
						aria-label="Previous panel"
						className="flex size-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-opacity hover:opacity-80"
					>
						<ArrowLeft className="size-5" />
					</button>
					<button
						type="button"
						onClick={() => slide(1)}
						aria-label="Next panel"
						className="flex size-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md transition-opacity hover:opacity-80"
					>
						<ArrowRight className="size-5" />
					</button>
				</div>
			</div>
		</section>
	);
}
