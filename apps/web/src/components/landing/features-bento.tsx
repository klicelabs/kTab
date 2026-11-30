"use client";

import { cn } from "@ktab/ui/lib/utils";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import {
	SavePreview,
	SearchPreview,
	WallpaperPreview,
} from "./stage/demos/bento-previews";
import { FolderScene } from "./stage/demos/folder-scene";

/**
 * Five features, five different pictures. Folders lead; the other tiles
 * contrast UI, photography and a statement instead of repeating windows.
 */
export function FeaturesBento() {
	return (
		<section
			id="features"
			className="relative scroll-mt-24 py-(--landing-section-gap)"
			aria-labelledby="features-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<div className="max-w-[680px]">
					<h2 id="features-title" className="landing-h2 text-foreground">
						Less hunting. More finding.
					</h2>
					<p className="landing-lede mt-5 max-w-[48ch]">
						Your everyday pages, organized your way and ready when a new tab
						opens.
					</p>
				</div>

				<div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
					<BentoTile
						title="A place for every page."
						body="Drag cards into folders, nest what belongs together, and undo a move in one step."
						className="md:col-span-2"
						index={0}
					>
						<FolderScene />
					</BentoTile>

					<BentoTile
						title="Find it as you type."
						body="Search titles, URLs and folder paths on your device. Ctrl+K gets you there."
						index={1}
					>
						<SearchPreview />
					</BentoTile>

					<BentoTile
						title="Make it feel like home."
						body="Choose a wallpaper or add your own. Switch between visual cards and app-style icons."
						className="md:col-span-2 lg:col-span-1 lg:row-span-2"
						index={2}
					>
						<WallpaperPreview />
					</BentoTile>

					<BentoTile
						title="Save before you move on."
						body="One shortcut keeps the page and its preview. Choose the folder, then get back to what you were doing."
						index={3}
					>
						<SavePreview />
					</BentoTile>

					<PrivacyTile index={4} />
				</div>
			</div>
		</section>
	);
}

function BentoTile({
	title,
	body,
	className,
	index,
	children,
}: {
	title: string;
	body: string;
	className?: string;
	index: number;
	children: ReactNode;
}) {
	const reducedMotion = useReducedMotion();

	return (
		<motion.article
			initial={false}
			whileInView={{
				opacity: 1,
				transform: "translateY(0px)",
			}}
			viewport={{ once: true, amount: 0.15 }}
			transition={{
				duration: reducedMotion ? 0 : 0.45,
				delay: reducedMotion ? 0 : index * 0.07,
				ease: [0.23, 1, 0.32, 1],
			}}
			style={{
				opacity: 0,
				transform: reducedMotion ? "none" : "translateY(12px)",
			}}
			className={cn(
				"ktab-squircle flex flex-col overflow-hidden rounded-(--shape-section) bg-(--landing-card) [--squircle-r:var(--shape-section-fallback)]",
				className,
			)}
		>
			<div className="px-6 pt-6 sm:px-7">
				<h3 className="landing-h3 text-foreground">{title}</h3>
				<p className="landing-body mt-2 max-w-[48ch]">{body}</p>
			</div>
			{children}
		</motion.article>
	);
}

function PrivacyTile({ index }: { index: number }) {
	const reducedMotion = useReducedMotion();

	return (
		<motion.article
			initial={false}
			whileInView={{ opacity: 1, transform: "translateY(0px)" }}
			viewport={{ once: true, amount: 0.15 }}
			transition={{
				duration: reducedMotion ? 0 : 0.45,
				delay: reducedMotion ? 0 : index * 0.07,
				ease: [0.23, 1, 0.32, 1],
			}}
			style={{
				opacity: 0,
				transform: reducedMotion ? "none" : "translateY(12px)",
			}}
			className="ktab-squircle relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-(--shape-section) bg-foreground p-6 text-background [--squircle-r:var(--shape-section-fallback)] sm:p-7"
		>
			{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative folder diagram */}
			<svg
				aria-hidden
				viewBox="0 0 320 120"
				className="absolute top-7 right-5 w-[52%] max-w-[190px] text-background/14"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
			>
				<path d="M20 80h66m48 0h66m48 0h52" />
				<path d="M86 80V46h48v34m66 0V20h48v60" />
				<rect x="12" y="70" width="24" height="24" rx="7" />
				<rect x="112" y="24" width="24" height="24" rx="7" />
				<rect x="236" y="8" width="24" height="24" rx="7" />
				<rect x="272" y="70" width="24" height="24" rx="7" />
			</svg>
			<div className="relative mt-auto pt-24">
				<h3 className="landing-h3 max-w-[14ch]">Your dashboard stays yours.</h3>
				<p className="mt-2 max-w-[32ch] text-[15px] text-background/72 leading-[1.6]">
					No account. No ads. Your pages and folders stay on your device.
				</p>
			</div>
		</motion.article>
	);
}
