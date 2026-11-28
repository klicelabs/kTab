"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { motion } from "motion/react";
import type { CSSProperties } from "react";

import { GITHUB_URL } from "@/lib/install";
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
   subhead, one action, one honest note — and a real dashboard
   screenshot peeking at the fold.

   On scroll the mark flies into the navbar (logo-flight.ts). */

export function Hero() {
	const { armed, x, scale, opacity, zIndex } = useHeroLogoFlight();
	const {
		armed: nameArmed,
		x: nameX,
		scale: nameScale,
		opacity: nameOpacity,
		zIndex: nameZIndex,
	} = useHeroNameFlight();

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
				<div id={HERO_LOGO_FLIGHT_ID} className="relative mx-auto h-20 w-20">
					<motion.div
						style={armed ? { x, scale, opacity, zIndex } : { zIndex: 0 }}
						className="absolute inset-0"
					>
						<div
							className="wake-scale relative flex h-full w-full items-center justify-center"
							style={{ "--wake-delay": "0s" } as CSSProperties}
						>
							<BrandTile size={80} />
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
						className="inline-block font-semibold text-[17px] tracking-[-0.02em]"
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
					className="wake mx-auto mt-5 max-w-[22ch] text-center font-semibold text-[clamp(2.25rem,1.1rem+2.6vw,3.5rem)] leading-[1.06] tracking-[-0.03em]"
					style={{ "--wake-delay": "0.06s" } as CSSProperties}
				>
					Your new tab,
					<br />
					finally yours.
				</h1>

				<p
					className="wake mx-auto mt-4 max-w-[52ch] text-center text-[clamp(1.03125rem,1rem+0.2vw,1.15625rem)] text-white/64 leading-[1.55] tracking-[-0.005em]"
					style={{ "--wake-delay": "0.12s" } as CSSProperties}
				>
					Organize your favorite sites with folders, custom wallpapers,
					and instant search—all stored locally on your device.
				</p>

				{/* One action, one way back, one honest note. */}
				<div
					className="wake mt-7 flex flex-wrap items-center justify-center gap-3"
					style={{ "--wake-delay": "0.18s" } as CSSProperties}
				>
					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="inline-flex h-11 items-center rounded-full bg-(--landing-accent) px-6 font-medium text-[14.5px] text-white transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96]"
						style={{
							boxShadow:
								"0 12px 30px -10px color-mix(in oklch, var(--landing-accent) 55%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.22)",
						}}
					>
						Get kTab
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

				<p
					className="wake mt-3 text-center text-[12.5px] text-white/45"
					style={{ "--wake-delay": "0.22s" } as CSSProperties}
				>
					Free · No account required · Chrome & Firefox
				</p>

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
