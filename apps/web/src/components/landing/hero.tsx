"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { motion } from "motion/react";
import { type CSSProperties, useEffect, useState } from "react";

import {
	BROWSER_NAMES,
	type BrowserId,
	type ResolvedBrowser,
	resolveBrowser,
} from "@/lib/browser";
import { GITHUB_URL } from "@/lib/install";
import { SOCIAL_PROOF } from "@/lib/social-proof";
import { BrandTile } from "./brand-tile";
import {
	HERO_LOGO_FLIGHT_ID,
	HERO_NAME_FLIGHT_ID,
	useHeroLogoFlight,
	useHeroNameFlight,
} from "./logo-flight";

/* =========================================================
   The hero.
   =========================================================
   A deliberate dark stage in both themes — pure graphite, the
   accent only on the action. The composition is compact by
   design, like the product itself: mark and name, statement,
   subhead, one action, then two quiet lines (proof, platforms)
   — and a real dashboard screenshot peeking at the fold.

   On scroll the mark flies into the navbar (logo-flight.ts). */

/**
 * The platform row: the four browsers kTab targets, in launch order, with
 * their official marks bundled from SVGL (scripts/fetch-svgl-icons.mjs).
 */
const PLATFORMS: ReadonlyArray<{ id: BrowserId; name: string }> = [
	{ id: "chrome", name: "Chrome" },
	{ id: "firefox", name: "Firefox" },
	{ id: "edge", name: "Edge" },
	{ id: "safari", name: "Safari" },
];

export function Hero() {
	const { armed, x, scale, opacity, zIndex } = useHeroLogoFlight();
	const {
		armed: nameArmed,
		x: nameX,
		scale: nameScale,
		opacity: nameOpacity,
		zIndex: nameZIndex,
	} = useHeroNameFlight();
	const [resolved, setResolved] = useState<ResolvedBrowser | null>(null);

	// Detection runs in an effect (never during render) so server and first
	// client paint agree; the button then names the visitor's browser.
	useEffect(() => {
		setResolved(resolveBrowser());
	}, []);

	// Only browsers that can actually take the extension get named — Safari
	// has no listing and other engines fall back to the generic label.
	const ctaBrowser =
		resolved?.selected === "chrome" ||
		resolved?.selected === "firefox" ||
		resolved?.selected === "edge"
			? resolved.selected
			: null;
	const ctaLabel = ctaBrowser
		? `Install kTab for ${BROWSER_NAMES[ctaBrowser]}`
		: "Install kTab";

	return (
		<section
			className="relative bg-[#0d0d0f] pt-36 pb-10 text-white sm:pt-40"
			aria-labelledby="hero-title"
		>
			<div className="relative mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				{/* The mark: the symbol sits on the product's own icon tile.
				    On scroll it flies into the navbar's logo slot (see
				    logo-flight.ts). The wordmark rides under it and docks
				    beside the mark. */}
				<div
					id={HERO_LOGO_FLIGHT_ID}
					className="relative mx-auto h-[106px] w-[106px]"
				>
					<motion.div
						style={armed ? { x, scale, opacity, zIndex } : { zIndex: 0 }}
						className="absolute inset-0"
					>
						<div
							className="wake-scale relative flex h-full w-full items-center justify-center"
							style={{ "--wake-delay": "0s" } as CSSProperties}
						>
							<BrandTile size={106} />
						</div>
					</motion.div>
				</div>

				{/* The wordmark makes the same trip as the mark: it flies to the
				    navbar beside it, shrinking 17px → 15px on arrival. The id
				    lives on a text-width span (the wrapper is full-width), and
				    the flight layer rides inside it. */}
				<div
					className="wake mt-3 text-center"
					style={{ "--wake-delay": "0.02s" } as CSSProperties}
				>
					<span
						id={HERO_NAME_FLIGHT_ID}
						className="inline-block font-heading font-semibold text-[17px] tracking-[-0.02em]"
					>
						<motion.span
							style={
								nameArmed
									? {
											x: nameX,
											scale: nameScale,
											opacity: nameOpacity,
											zIndex: nameZIndex,
										}
									: { zIndex: 0 }
							}
							className="inline-block"
						>
							kTab
						</motion.span>
					</span>
				</div>

				<h1
					id="hero-title"
					className="wake mx-auto mt-5 text-center font-heading font-semibold text-3xl leading-[1.12] tracking-tight sm:text-4xl md:text-5xl"
					style={{ "--wake-delay": "0.06s" } as CSSProperties}
				>
					The start page <br className="max-sm:hidden" />
					your browser was missing.
				</h1>

				{/* The subhead stays narrower than the headline's longest line. */}
				<p
					className="wake mx-auto mt-4 max-w-[52ch] text-center text-(--landing-muted) text-lg leading-[1.6]"
					style={{ "--wake-delay": "0.12s" } as CSSProperties}
				>
					kTab replaces the blank new tab with a fast, intentional space for
					your daily links, folders, and widgets—engineered to run locally at
					native speed.
				</p>

				{/* One action, one way back. Proof and platforms sit quietly below. */}
				<div
					className="wake mt-7 flex flex-wrap items-center justify-center gap-3"
					style={{ "--wake-delay": "0.18s" } as CSSProperties}
				>
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="inline-flex h-11 min-w-[15.5rem] items-center justify-center gap-2 rounded-full bg-(--landing-accent) px-6 font-medium text-[14.5px] text-white transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96]"
						style={{
							boxShadow:
								"0 12px 30px -10px color-mix(in oklch, var(--landing-accent) 55%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.22)",
						}}
					>
						{/* The detected browser rides in the button once known. The
						    glyph slot stays reserved and the label keeps one width, so
						    hydration and browser differences never shift the row. */}
						<span className="inline-flex size-4 items-center justify-center">
							{ctaBrowser ? (
								// biome-ignore lint/performance/noImgElement: bundled brand mark, fixed size
								<img
									src={`/logos/${ctaBrowser}.svg`}
									alt=""
									width={16}
									height={16}
									className="size-4"
									draggable={false}
								/>
							) : null}
						</span>
						<span>{ctaLabel}</span>
					</a>
					<a
						href="#product"
						className="inline-flex h-11 items-center gap-2 rounded-full bg-white/[0.07] px-5 font-medium text-[14.5px] text-white/86 ring-1 ring-white/[0.12] transition-[background-color,transform] duration-150 ease-out hover:bg-white/[0.11] active:scale-[0.96]"
					>
						See it in action
						{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
						<svg
							viewBox="0 0 14 14"
							aria-hidden
							className="size-3.5 text-white/56"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.6"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<path d="M7 3v8M3.5 7.5 7 11l3.5-3.5" />
						</svg>
					</a>
				</div>

				{/* Proof and platforms, one quiet line each. The rating is a
				    placeholder until the store listing is live — see
				    lib/social-proof.ts for the single value to flip. */}
				<div
					className="wake mt-4 flex flex-col items-center gap-2.5"
					style={{ "--wake-delay": "0.22s" } as CSSProperties}
				>
					<p className="flex flex-wrap items-center justify-center gap-x-1.5 text-(--landing-muted) text-[12.5px]">
						{/* Five filled stars, drawn in SVG so no system font can fall
						    back to an outline glyph. The viewBox is 1:1 with the rendered
						    12px height and the stars step by 12 integer units, so every
						    star rasterizes identically instead of drifting onto
						    different subpixels. */}
						{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative, the rating text conveys the value */}
						<svg
							aria-hidden
							viewBox="0 0 60 12"
							fill="currentColor"
							shapeRendering="geometricPrecision"
							className="h-3 w-[60px] text-[#fbbc04]"
						>
							{[0, 1, 2, 3, 4].map((index) => (
								<path
									key={index}
									transform={`translate(${index * 12} 0)`}
									d="M6 8.635 9.09 10.5l-.82-3.515L11 4.62l-3.595-.305L6 1 4.595 4.315 1 4.62l2.73 2.365L2.91 10.5z"
								/>
							))}
						</svg>
						<span>
							<span className="font-medium text-white/60">
								{SOCIAL_PROOF.rating}
							</span>{" "}
							on {SOCIAL_PROOF.store} · Free · No account required
						</span>
					</p>
					<ul
						aria-label="Supported browsers"
						className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-(--landing-muted) text-[12.5px]"
					>
						{PLATFORMS.map((platform) => (
							<li key={platform.id} className="flex items-center gap-1.5">
								{/* biome-ignore lint/performance/noImgElement: bundled brand mark, fixed size */}
								<img
									src={`/logos/${platform.id}.svg`}
									alt=""
									width={14}
									height={14}
									className="size-3.5"
									draggable={false}
								/>
								{platform.name}
							</li>
						))}
					</ul>
				</div>

				{/* The real product, peeking at the fold. */}
				<figure
					className="wake-scale relative mx-auto mt-12 w-full max-w-[calc(100vw-(2*var(--landing-gutter)))]"
					style={
						{
							"--wake-delay": "0.26s",
							"--wake-duration": "0.6s",
						} as CSSProperties
					}
				>
					<div
						className={`overflow-hidden ring-1 ring-white/12 ${ktabShape("panel")}`}
						style={{ boxShadow: "var(--elevation-dialog)" }}
					>
						{/* biome-ignore lint/performance/noImgElement: real screenshot in a stage composition */}
						<img
							src="/shots/visual-cards-app.png"
							alt="The kTab dashboard: a glass toolbar with folders, the clock and greeting, search, app icons, and cards with real page screenshots on a nebula wallpaper."
							width={1274}
							height={782}
							className="block h-auto w-full"
							draggable={false}
						/>
					</div>
				</figure>
			</div>
		</section>
	);
}
