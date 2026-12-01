"use client";

import Image from "next/image";

import { InstallCtaLink } from "./install-cta";
import { LandingImage } from "./landing-image";

/** Decorative avatars: no user count or rating is implied. */
const AVATARS = [1, 2, 3, 4] as const;

/** The browser marks in the support line, in launch order. */
const SUPPORTED = [
	{ id: "chrome", name: "Chrome" },
	{ id: "firefox", name: "Firefox" },
	{ id: "edge", name: "Edge" },
] as const;

const WALLPAPER_SIZES =
	"(max-width: 640px) 100vw, (max-width: 1220px) 100vw, 1172px";

export function Hero() {
	return (
		<section
			className="landing-section landing-tile-light"
			aria-labelledby="l1-hero-title"
		>
			<div className="container flex flex-col items-center">
				<div className="flex flex-col items-center gap-6 text-center">
					<div className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-border/60 bg-background/60 py-1 pr-2.5 pl-2.5">
						<div className="flex items-center -space-x-1" aria-hidden>
							{AVATARS.map((index) => (
								<Image
									key={index}
									src={`/avatars/${index}.jpg`}
									alt=""
									width={24}
									height={24}
									className="-ml-1 size-6 rounded-full object-cover ring-1 ring-background"
								/>
							))}
						</div>

						{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative, no rating is rendered */}
						<svg
							aria-hidden
							viewBox="0 0 60 12"
							fill="currentColor"
							shapeRendering="geometricPrecision"
							className="h-3 w-[60px] shrink-0 text-foreground"
						>
							{[0, 1, 2, 3, 4].map((index) => (
								<path
									key={index}
									transform={`translate(${index * 12} 0)`}
									d="M6 8.635 9.09 10.5l-.82-3.515L11 4.62l-3.595-.305L6 1 4.595 4.315 1 4.62l2.73 2.365L2.91 10.5z"
								/>
							))}
						</svg>

						<span className="landing-utility-copy font-medium text-foreground">
							Free · No account.
						</span>
					</div>

					<h1 id="l1-hero-title" className="landing-hero-title max-w-4xl">
						<span className="text-foreground">The start page</span>
						<br />
						<span className="text-muted-foreground">
							your browser was missing.
						</span>
					</h1>

					<p className="landing-body-copy max-w-[56ch] text-balance">
						Your links, folders and widgets, ready the moment you open your
						browser. Everything stays on your device.
					</p>

					<InstallCtaLink />

					<div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
						<span className="landing-utility-copy text-muted-foreground">
							Works in
						</span>
						<ul
							aria-label="Supported browsers"
							className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5"
						>
							{SUPPORTED.map((platform) => (
								<li
									key={platform.id}
									className="landing-utility-copy flex items-center gap-1.5 text-muted-foreground"
								>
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
				</div>

				{/* The product stage uses the committed macOS flow wallpapers at
				    three widths; the dashboard rests on them with the one
				    permitted product shadow. */}
				<div className="relative mt-[var(--landing-image-air)] w-full overflow-hidden rounded-lg bg-[#1d1d1f]">
					{/* biome-ignore lint/performance/noImgElement: explicit responsive srcset, decorative */}
					<img
						aria-hidden
						alt=""
						className="landing-wallpaper landing-wallpaper-light"
						src="/landing/assets/wallpapers/macos-flow-light-1440.webp"
						srcSet="/landing/assets/wallpapers/macos-flow-light-1440.webp 1440w, /landing/assets/wallpapers/macos-flow-light-1920.webp 1920w, /landing/assets/wallpapers/macos-flow-light-2560.webp 2560w"
						sizes={WALLPAPER_SIZES}
					/>
					{/* biome-ignore lint/performance/noImgElement: explicit responsive srcset, decorative */}
					<img
						aria-hidden
						alt=""
						className="landing-wallpaper landing-wallpaper-dark"
						src="/landing/assets/wallpapers/macos-flow-dark-1440.webp"
						srcSet="/landing/assets/wallpapers/macos-flow-dark-1440.webp 1440w, /landing/assets/wallpapers/macos-flow-dark-1920.webp 1920w, /landing/assets/wallpapers/macos-flow-dark-2560.webp 2560w"
						sizes={WALLPAPER_SIZES}
					/>
					<div className="relative z-10 p-4 sm:p-6 lg:p-8">
						<LandingImage
							src="/landing/assets/dashboard-full-dark.webp"
							alt="The full kTab dashboard: Home, Work and Reading folders, a clock, search, music and market widgets, and six real page cards."
							width={1440}
							height={1250}
							priority
							sizes="(max-width: 1220px) 100vw, 1172px"
							className="landing-hero-shot landing-product-shadow w-full rounded-sm"
						/>
					</div>
				</div>
			</div>
		</section>
	);
}
