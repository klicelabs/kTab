"use client";

import { Lock } from "lucide-react";

import { InstallCtaLink } from "./install-cta";
import { LandingImage } from "./landing-image";
import { LandingNavSpacer } from "./nav";
import { SectionWash } from "./section-wash";

/** The browser marks in the support line, in launch order. */
const SUPPORTED = [
	{ id: "chrome", name: "Chrome" },
	{ id: "firefox", name: "Firefox" },
	{ id: "edge", name: "Edge" },
] as const;

export function Hero() {
	return (
		<section
			className="landing-section landing-tile-light relative isolate overflow-hidden"
			aria-labelledby="l1-hero-title"
		>
			<SectionWash />

			<LandingNavSpacer />

			<div className="container flex flex-col items-center">
				{/* One centred column, three deliberate groups: the badge, the
				    statement, and the action with its support line. */}
				<div className="flex flex-col items-center text-center">
					<div className="inline-flex max-w-full items-center justify-center gap-2 rounded-full border border-border/60 bg-background/60 px-3.5 py-1">
						<Lock aria-hidden className="size-3 text-muted-foreground" />
						<span className="landing-utility-copy font-medium text-foreground">
							Free, with no account.
						</span>
					</div>

					<h1
						id="l1-hero-title"
						className="landing-hero-title mt-[var(--landing-space-lg)] max-w-4xl text-foreground"
					>
						The start page your browser was missing.
					</h1>

					<p className="landing-body-copy mt-[var(--landing-space-md)] max-w-[56ch] text-balance">
						Your links, folders and widgets, ready the moment you open your
						browser. Your dashboard stays on your device.
					</p>

					<div className="mt-[var(--landing-space-lg)]">
						<InstallCtaLink />
					</div>

					<div className="mt-[var(--landing-space-sm)] flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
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

				{/* A bare mockup frame: one neutral border, no fill and no
				    padding. The only thing inside is the product screenshot. */}
				<div className="landing-media ktab-squircle landing-mockup-frame mx-auto mt-[var(--landing-image-air)] w-full max-w-[1100px] overflow-hidden">
					<LandingImage
						src="/landing/assets/joao/new-hero-photo.webp"
						alt="The kTab start page over a dark Golden Gate wallpaper, with the folder bar, clock, search field, widgets and page cards."
						width={1477}
						height={940}
						priority
						sizes="(max-width: 1220px) 100vw, 1100px"
						className="landing-hero-shot w-full"
					/>
				</div>
			</div>
		</section>
	);
}
