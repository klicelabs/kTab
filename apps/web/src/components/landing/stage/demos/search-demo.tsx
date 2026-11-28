"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useState } from "react";
import { SiteIcon } from "../kit";
import { Stage } from "../stage";
import { sleep, useDemoLoop } from "../use-demo-loop";

/* Local search: the query matches a page and a folder, the top hit
   opens. Everything happens on the device. */

const WIDTH = 560;
const HEIGHT = 272;

interface SearchState {
	text: string;
	results: boolean;
	selected: boolean;
	opened: boolean;
}

const INITIAL: SearchState = {
	text: "",
	results: false,
	selected: false,
	opened: false,
};

const QUERY = "read";

export function SearchDemo() {
	const [state, setState] = useState<SearchState>(INITIAL);

	const stageRef = useDemoLoop(async (isCancelled) => {
		setState(INITIAL);
		await sleep(1200);
		if (isCancelled()) return;
		for (const char of QUERY) {
			setState((prev) => ({ ...prev, text: prev.text + char }));
			await sleep(170);
			if (isCancelled()) return;
		}
		setState((prev) => ({ ...prev, results: true }));
		await sleep(600);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, selected: true }));
		await sleep(1100);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, opened: true }));
		await sleep(300);
		if (isCancelled()) return;
		await sleep(1600);
	});

	return (
		<Stage
			ref={stageRef}
			width={WIDTH}
			height={HEIGHT}
			ariaLabel="Typing 'read' in the dashboard search matches a page and a folder on the device; the top result opens."
		>
			{/* Field */}
			<div className="ktab-squircle absolute top-7 left-1/2 flex h-12 w-[500px] -translate-x-1/2 items-center gap-3 rounded-(--shape-search-collapsed) bg-white px-4 shadow-[0_10px_28px_-16px_rgb(10_14_26/0.25)] ring-1 ring-black/[0.09]">
				{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
				<svg
					aria-hidden
					viewBox="0 0 20 20"
					className="size-4.5 shrink-0 text-black/40"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.75"
					strokeLinecap="round"
				>
					<circle cx="9" cy="9" r="6" />
					<path d="m13.5 13.5 3.5 3.5" />
				</svg>
				<span className="text-[15px] text-black/85">
					{state.text}
					<span
						aria-hidden
						className={cn(
							"ml-px inline-block h-[1.05em] w-[2px] translate-y-[3px] rounded-full bg-black/70",
							state.opened ? "opacity-0" : "landing-blink",
						)}
					/>
				</span>
				<span className="ktab-squircle ml-auto rounded-[6px] bg-black/[0.06] px-1.5 py-0.5 font-medium font-mono text-[10px] text-black/45">
					Ctrl K
				</span>
			</div>

			{/* Results */}
			{state.results ? (
				<div
					className={cn(
						"ktab-squircle absolute top-[96px] left-1/2 w-[500px] -translate-x-1/2 rounded-(--shape-surface) bg-white p-1.5 shadow-[var(--elevation-menu)] ring-1 ring-black/[0.08] transition-[opacity,transform] duration-200 [--squircle-r:var(--shape-surface-fallback,11px)]",
						state.opened && "translate-y-1 scale-[0.985] opacity-0",
					)}
				>
					<div
						className={cn(
							"ktab-squircle flex items-center gap-3 rounded-(--shape-control) px-2.5 py-2 transition-colors duration-200 [--squircle-r:var(--shape-control-fallback,10px)]",
							state.selected && "bg-[#007aff]/[0.09] ring-1 ring-[#007aff]/25",
						)}
					>
						<div className="ktab-squircle flex size-8 items-center justify-center rounded-(--shape-thumb) bg-black/[0.05] [--squircle-r:var(--shape-thumb-fallback,7px)]">
							<SiteIcon domain="readwise.io" size={18} />
						</div>
						<div className="min-w-0">
							<p className="font-medium text-[13px] text-black/85">
								Readwise library
							</p>
							<p className="text-[11px] text-black/45">
								readwise.io · in Reading
							</p>
						</div>
						{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
						<svg
							aria-hidden
							viewBox="0 0 14 14"
							className="ml-auto size-3 text-black/30"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.8"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<path d="m5 3 4 4-4 4" />
						</svg>
					</div>
					<div className="ktab-squircle flex items-center gap-3 rounded-(--shape-control) px-2.5 py-2 [--squircle-r:var(--shape-control-fallback,10px)]">
						<div className="ktab-squircle flex size-8 items-center justify-center rounded-(--shape-thumb) bg-black/[0.05] text-black/55 [--squircle-r:var(--shape-thumb-fallback,7px)]">
							{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
							<svg
								viewBox="0 0 16 16"
								aria-hidden
								className="size-3.5"
								fill="currentColor"
							>
								<path d="M1.5 4.5A1.5 1.5 0 0 1 3 3h3.2l1.4 1.6H13A1.5 1.5 0 0 1 14.5 6v5.5A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.5-1.5Z" />
							</svg>
						</div>
						<div className="min-w-0">
							<p className="font-medium text-[13px] text-black/85">Reading</p>
							<p className="text-[11px] text-black/45">Folder</p>
						</div>
					</div>
				</div>
			) : null}
		</Stage>
	);
}
