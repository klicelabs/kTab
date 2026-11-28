"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useState } from "react";
import { SiteIcon } from "../kit";
import { Stage } from "../stage";
import { sleep, useDemoLoop } from "../use-demo-loop";

/* First-run import: the browser's bookmarks file becomes cards, and
   screenshots fill in over visits — the shimmer is the product's own
   loading treatment. */

const WIDTH = 560;
const HEIGHT = 286;

const IMPORTED = [
	"wikipedia.org",
	"developer.mozilla.org",
	"news.ycombinator.com",
	"medium.com",
];

interface ImportState {
	dropped: boolean;
	landed: boolean;
	cards: number;
}

const INITIAL: ImportState = { dropped: false, landed: false, cards: 0 };

export function ImportDemo() {
	const [state, setState] = useState<ImportState>(INITIAL);

	const stageRef = useDemoLoop(async (isCancelled) => {
		setState(INITIAL);
		await sleep(1300);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, dropped: true }));
		await sleep(520);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, landed: true }));
		await sleep(400);
		if (isCancelled()) return;
		for (let index = 1; index <= IMPORTED.length; index += 1) {
			setState((prev) => ({ ...prev, cards: index }));
			await sleep(180);
			if (isCancelled()) return;
		}
		await sleep(2400);
	});

	return (
		<Stage
			ref={stageRef}
			width={WIDTH}
			height={HEIGHT}
			ariaLabel="A bookmarks file drops into the import tray and its pages become dashboard cards, with screenshots filling in."
		>
			{/* The tray. */}
			<div
				className={cn(
					"ktab-squircle absolute top-9 left-1/2 flex h-16 w-[380px] -translate-x-1/2 items-center justify-center rounded-(--shape-surface) transition-[box-shadow,background-color] duration-300 [--squircle-r:var(--shape-surface-fallback,11px)]",
					state.landed
						? "bg-[#007aff]/[0.07] ring-[#007aff]/45 ring-[1.5px]"
						: "bg-black/[0.02] ring-1 ring-black/15 ring-dashed",
				)}
			>
				{!state.landed ? (
					<span className="font-medium text-[12px] text-black/40">
						Drop your bookmarks file
					</span>
				) : (
					<span className="flex items-center gap-1.5 font-medium text-[#007aff] text-[12px]">
						{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
						<svg
							viewBox="0 0 14 14"
							aria-hidden
							className="size-3"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<path d="m2.5 7.5 3 3 6-7" />
						</svg>
						12 bookmarks imported
					</span>
				)}
			</div>

			{/* The file chip. */}
			<div
				className={cn(
					"absolute left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-3.5 py-2 shadow-[0_10px_24px_-12px_rgb(10_14_26/0.3)] ring-1 ring-black/[0.09]",
					state.dropped
						? "top-[52px] scale-[0.94]"
						: "landing-float-loop top-[-8px]",
				)}
				style={{
					transition:
						"top 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)",
				}}
			>
				{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
				<svg
					viewBox="0 0 16 16"
					aria-hidden
					className="size-4 text-black/55"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.4"
				>
					<path d="M3.5 2.5h6l3 3v8a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" />
					<path d="M9.5 2.5v3h3" />
				</svg>
				<span className="font-medium font-mono text-[12px] text-black/70">
					bookmarks.html
				</span>
			</div>

			{/* The cards it becomes. */}
			<div className="absolute bottom-7 left-1/2 flex -translate-x-1/2 gap-3">
				{IMPORTED.map((domain, index) => {
					const arrived = index < state.cards;
					return (
						<div
							key={domain}
							className={cn(
								"ktab-squircle relative flex h-[92px] w-[92px] flex-col items-center justify-center gap-2 overflow-hidden rounded-(--shape-control) ring-1 ring-white/[0.14] [--squircle-r:var(--shape-control-fallback,10px)]",
								arrived ? "arrive" : "opacity-0",
							)}
							style={{ animationDelay: "0s" }}
						>
							<div
								className="demo-face absolute inset-0"
								style={
									{
										"--demo-hue": (index * 67 + 210) % 360,
									} as React.CSSProperties
								}
							/>
							<SiteIcon domain={domain} size={26} className="relative" />
							{arrived && index === state.cards - 1 ? (
								<span className="landing-shimmer-loop absolute inset-y-0 -left-full w-full bg-[linear-gradient(100deg,transparent,rgb(255_255_255/0.35),transparent)] [animation-duration:1.2s] [animation-iteration-count:1]" />
							) : null}
						</div>
					);
				})}
			</div>
		</Stage>
	);
}
