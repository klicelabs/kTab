"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useState } from "react";
import { SiteIcon } from "../kit";
import { Stage } from "../stage";
import { sleep, useDemoLoop } from "../use-demo-loop";

/* Save from any page: the popup confirms, the card lands on the
   dashboard. No cursor — the keyboard drives this story. */

const WIDTH = 640;
const HEIGHT = 312;

interface SaveState {
	pressed: boolean;
	popup: boolean;
	saved: boolean;
}

const INITIAL: SaveState = { pressed: false, popup: false, saved: false };

function Keycap({ pressed, children }: { pressed: boolean; children: string }) {
	return (
		<span
			className={cn(
				"ktab-squircle inline-flex h-8 items-center rounded-[8px] bg-white px-2.5 font-medium font-mono text-[12px] text-black/75 tracking-[0.02em] transition-transform duration-100 ease-out",
				"shadow-[0_2px_0_rgb(0_0_0/0.14),inset_0_0_0_1px_rgb(0_0_0/0.1)]",
				pressed &&
					"translate-y-[2px] shadow-[0_0_0_rgb(0_0_0/0.1),inset_0_0_0_1px_rgb(0_0_0/0.12)]",
			)}
		>
			{children}
		</span>
	);
}

export function SaveDemo() {
	const [state, setState] = useState<SaveState>(INITIAL);

	const stageRef = useDemoLoop(async (isCancelled) => {
		setState(INITIAL);
		await sleep(1400);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, pressed: true }));
		await sleep(340);
		if (isCancelled()) return;
		setState({ pressed: false, popup: true, saved: false });
		await sleep(1500);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, saved: true, popup: false }));
		await sleep(2200);
	});

	return (
		<Stage
			ref={stageRef}
			width={WIDTH}
			height={HEIGHT}
			ariaLabel="Pressing Alt+Shift+D saves the current page; a popup confirms it and the page's card appears on the dashboard."
		>
			{/* The page, in a browser window. */}
			<div className="ktab-squircle absolute top-6 left-1/2 w-[520px] -translate-x-1/2 overflow-hidden rounded-(--shape-surface) bg-white shadow-[0_24px_48px_-24px_rgb(10_14_26/0.28)] ring-1 ring-black/[0.08] [--squircle-r:var(--shape-surface-fallback,11px)]">
				<div className="flex h-10 items-center gap-2 px-3.5">
					<div className="flex gap-1.5">
						<span className="size-2.5 rounded-full bg-[#ff5f57]" />
						<span className="size-2.5 rounded-full bg-[#febc2e]" />
						<span className="size-2.5 rounded-full bg-[#28c840]" />
					</div>
					<div className="ml-2 flex h-6.5 flex-1 items-center rounded-full bg-black/[0.05] px-3 text-[11.5px] text-black/55">
						figma.com/file/kTab-wireframes
					</div>
				</div>
				<div className="space-y-2.5 px-4 pt-1 pb-5">
					<div className="h-3 w-36 rounded-full bg-black/[0.14]" />
					<div className="h-3 w-full rounded-full bg-black/[0.06]" />
					<div className="h-3 w-4/5 rounded-full bg-black/[0.06]" />
					<div className="ktab-squircle h-16 w-full rounded-(--shape-control) bg-[linear-gradient(135deg,#eceef3,#f6f7fa)] ring-1 ring-black/[0.04]" />
				</div>
			</div>

			{/* The save popup. */}
			{state.popup ? (
				<div className="arrive ktab-squircle absolute top-[150px] left-1/2 z-10 w-[300px] -translate-x-1/2 rounded-(--shape-surface) bg-white p-3 shadow-[var(--elevation-dialog)] ring-1 ring-black/[0.08] [--squircle-r:var(--shape-surface-fallback,11px)]">
					<div className="flex items-center gap-2.5">
						<div className="ktab-squircle flex size-9 items-center justify-center rounded-(--shape-thumb) bg-black/[0.05] [--squircle-r:var(--shape-thumb-fallback,7px)]">
							<SiteIcon domain="figma.com" size={22} />
						</div>
						<div className="min-w-0">
							<p className="truncate font-medium text-[13px] text-black/85">
								kTab wireframes
							</p>
							<p className="text-[11.5px] text-black/50">figma.com</p>
						</div>
						<span
							className={cn(
								"ml-auto flex size-6 items-center justify-center rounded-full transition-colors duration-200",
								"bg-[#249a4a]/12 text-[#249a4a]",
							)}
						>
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
						</span>
					</div>
					<div className="mt-2.5 flex items-center gap-1.5 border-black/[0.06] border-t pt-2.5">
						<span className="text-[11px] text-black/50">Saved to</span>
						<span className="font-medium text-[11px] text-black/70">
							Dashboard
						</span>
					</div>
				</div>
			) : null}

			{/* The dashboard strip the card lands in. */}
			<div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/[0.055] px-2.5 py-2 ring-1 ring-black/[0.05]">
				<span className="pr-1 pl-1.5 font-medium text-[11px] text-black/45">
					Dashboard
				</span>
				{["linear.app", "github.com", "notion.so"].map((domain) => (
					<span
						key={domain}
						className="ktab-squircle flex size-8 items-center justify-center rounded-(--shape-thumb) bg-white ring-1 ring-black/[0.06] [--squircle-r:var(--shape-thumb-fallback,7px)]"
					>
						<SiteIcon domain={domain} size={16} />
					</span>
				))}
				{state.saved ? (
					<span className="arrive ktab-squircle flex size-8 items-center justify-center rounded-(--shape-thumb) bg-white ring-1 ring-[#007aff]/35 [--squircle-r:var(--shape-thumb-fallback,7px)]">
						<SiteIcon domain="figma.com" size={16} />
					</span>
				) : (
					<span className="ktab-squircle size-8 rounded-(--shape-thumb) border border-black/15 border-dashed" />
				)}
			</div>

			{/* The shortcut, pressed. */}
			<div className="absolute top-[104px] left-1/2 -translate-x-1/2">
				<Keycap pressed={state.pressed}>Alt + Shift + D</Keycap>
			</div>
		</Stage>
	);
}
