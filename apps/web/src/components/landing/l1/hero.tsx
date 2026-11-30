"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import {
	BROWSER_NAMES,
	type BrowserId,
	type ResolvedBrowser,
	resolveBrowser,
} from "@/lib/browser";
import { GITHUB_URL } from "@/lib/install";
import { SOCIAL_PROOF } from "@/lib/social-proof";

/**
 * The L1 frame and screenshot slot stay. The text above the screenshot is
 * the approved kTab hero copy (title, subhead and browser-aware CTA), set in
 * the L2 family with the L1 type scale. Only the avatar pill and dark pill
 * treatment come from the L2 reference.
 */
const AVATARS = [1, 2, 3, 4] as const;

/** The browsers kTab targets, in launch order, with their bundled marks. */
const PLATFORMS: ReadonlyArray<{ id: BrowserId; name: string }> = [
	{ id: "chrome", name: "Chrome" },
	{ id: "firefox", name: "Firefox" },
	{ id: "edge", name: "Edge" },
	{ id: "safari", name: "Safari" },
];

export function Hero() {
	const [resolved, setResolved] = useState<ResolvedBrowser | null>(null);

	// Detection runs in an effect so server and first client paint agree.
	useEffect(() => {
		setResolved(resolveBrowser());
	}, []);

	const ctaBrowser: BrowserId | null =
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
			className="py-28 lg:py-32 lg:pt-44"
			aria-labelledby="l1-hero-title"
		>
			<div className="container flex flex-col items-center justify-between gap-8 md:gap-14">
				<div className="flex flex-col items-center gap-6">
					<div className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-border bg-primary-foreground py-1 pr-2.5 pl-2.5 font-normal text-xs">
						{/* Decorative stand-ins for the L2 avatar row; no user
						    claim is made about the number of people using kTab. */}
						<div className="flex items-center -space-x-1" aria-hidden>
							{AVATARS.map((index) => (
								<Image
									key={index}
									src={`/avatars/${index}.jpg`}
									alt=""
									width={24}
									height={24}
									className="-ml-1 size-6 rounded-full object-cover ring-1 ring-primary-foreground"
								/>
							))}
						</div>

						{/* Five filled stars, drawn in SVG so no system font can
						    fall back to an outline glyph. The viewBox is 1:1 with
						    the rendered 12px height and the stars step by 12
						    integer units, so every star rasterizes identically. */}
						{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative, the text line conveys the claim */}
						<svg
							aria-hidden
							viewBox="0 0 60 12"
							fill="currentColor"
							shapeRendering="geometricPrecision"
							className="h-3 w-[60px] shrink-0 text-[#fbbc04]"
						>
							{[0, 1, 2, 3, 4].map((index) => (
								<path
									key={index}
									transform={`translate(${index * 12} 0)`}
									d="M6 8.635 9.09 10.5l-.82-3.515L11 4.62l-3.595-.305L6 1 4.595 4.315 1 4.62l2.73 2.365L2.91 10.5z"
								/>
							))}
						</svg>

						<p className="text-center font-medium text-muted-foreground text-xs sm:border-l sm:px-2 sm:text-sm">
							{SOCIAL_PROOF.rating !== null ? (
								<>
									<span className="font-medium text-foreground">
										{SOCIAL_PROOF.rating}
									</span>{" "}
									on {SOCIAL_PROOF.store} ·{" "}
								</>
							) : null}
							Free · No account.
						</p>
					</div>

					<h1
						id="l1-hero-title"
						className="max-w-160 text-balance text-center font-semibold text-3xl tracking-tight md:text-4xl lg:text-5xl"
					>
						<span className="text-foreground">The start page</span>
						<br />
						<span className="text-muted-foreground">
							your browser was missing.
						</span>
					</h1>

					<p className="max-w-[52ch] text-balance text-center text-muted-foreground text-sm leading-6 tracking-tight sm:text-base sm:leading-7 md:text-lg">
						kTab turns the blank new tab into your links, folders and widgets,
						loaded from your computer in an instant.
					</p>

					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="inline-flex h-10 w-fit items-center gap-2 rounded-full bg-foreground px-6 font-medium text-background text-sm transition-opacity duration-150 hover:opacity-90"
					>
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

					<div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[13px] text-muted-foreground">
						<span className="text-xs">Works in</span>
						<ul
							aria-label="Supported browsers"
							className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5"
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
				</div>

				{/* The L1 screenshot slot, filled with the current product shot.
				    The image keeps its intrinsic ratio and shrinks to fit the
				    frame, so the whole dashboard stays visible at every width. */}
				<div className="mt-12 w-full md:mt-20 lg:mt-24">
					<Image
						src="/shots/visual-cards-app.avif"
						alt="The kTab dashboard: folders, real page cards, a clock and search on a calm start page"
						width={1274}
						height={782}
						priority
						sizes="(max-width: 1220px) 100vw, 1172px"
						className="h-auto w-full rounded-2xl shadow-lg"
					/>
				</div>
			</div>
		</section>
	);
}
