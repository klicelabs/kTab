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

/**
 * The L1 frame and screenshot slot stay. The text above the screenshot is
 * the approved kTab hero copy (title, subhead and browser-aware CTA), set in
 * the L2 family with the L1 type scale. Only the avatar pill and dark pill
 * treatment come from the L2 reference.
 */
const AVATARS = [1, 2, 3, 4] as const;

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
					<div className="inline-flex items-center gap-2 rounded-full border border-border bg-primary-foreground py-1 pr-2.5 pl-2.5 font-normal text-xs shadow-sm">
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
						<p className="px-2 font-medium text-muted-foreground text-xs sm:border-l sm:text-sm">
							Free and <span className="text-foreground">local</span>. No
							account required.
						</p>
					</div>

					<h1
						id="l1-hero-title"
						className="max-w-160 text-center font-semibold text-3xl text-foreground tracking-tight md:text-4xl lg:text-5xl"
					>
						The start page <br className="max-sm:hidden" />
						your browser was missing.
					</h1>

					<p className="max-w-[52ch] text-center text-base text-muted-foreground leading-6 tracking-tight sm:text-xl md:text-3xl">
						kTab replaces the blank new tab with a fast, intentional space for
						your daily links, folders, and widgets—engineered to run locally at
						native speed.
					</p>

					<a
						href={GITHUB_URL}
						target="_blank"
						rel="noreferrer"
						className="landing-shadow-3xl mb-10 inline-flex h-10 w-fit items-center gap-2 rounded-full bg-foreground px-6 font-medium text-background text-sm transition-opacity duration-150 hover:opacity-90"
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
				</div>

				{/* The L1 screenshot slot, now filled with the current product
				    shot used by the earlier kTab hero. */}
				<div className="mt-12 lg:container max-lg:ml-6 max-lg:h-[550px] max-lg:self-stretch max-lg:overflow-hidden md:mt-20 lg:mt-24">
					<div className="relative h-[793px] w-full">
						<Image
							src="/shots/visual-cards-app.avif"
							alt="The kTab dashboard: folders, real page cards, a clock and search on a calm start page"
							fill
							priority
							className="rounded-2xl object-cover object-left-top shadow-lg max-lg:rounded-tr-none"
						/>
					</div>
				</div>
			</div>
		</section>
	);
}
