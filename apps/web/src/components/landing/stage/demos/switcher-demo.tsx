"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useState } from "react";
import { SiteIcon } from "../kit";
import { Stage } from "../stage";
import { sleep, useDemoLoop } from "../use-demo-loop";

/* The tab switcher: hotkey, previews, choice. The overlay is the
   product's always-dark Liquid Glass material, on every theme. */

const WIDTH = 560;
const HEIGHT = 290;

const TABS = [
	{ id: "linear", title: "Linear — Issues", domain: "linear.app", hue: 248 },
	{ id: "ktab", title: "kTab — Dashboard", domain: "ktab.local", hue: 210 },
	{
		id: "mdn",
		title: "MDN — fetch()",
		domain: "developer.mozilla.org",
		hue: 150,
	},
];

interface SwitcherState {
	pressed: boolean;
	overlay: boolean;
	selected: number;
	confirmed: boolean;
}

const INITIAL: SwitcherState = {
	pressed: false,
	overlay: false,
	selected: 0,
	confirmed: false,
};

export function SwitcherDemo() {
	const [state, setState] = useState<SwitcherState>(INITIAL);

	const stageRef = useDemoLoop(async (isCancelled) => {
		setState(INITIAL);
		await sleep(1200);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, pressed: true }));
		await sleep(340);
		if (isCancelled()) return;
		setState({ pressed: false, overlay: true, selected: 0, confirmed: false });
		await sleep(900);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, selected: 1 }));
		await sleep(600);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, selected: 2 }));
		await sleep(800);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, confirmed: true }));
		await sleep(1100);
		if (isCancelled()) return;
		setState((prev) => ({ ...prev, overlay: false }));
		await sleep(1400);
	});

	return (
		<Stage
			ref={stageRef}
			width={WIDTH}
			height={HEIGHT}
			ariaLabel="Alt+Q opens the tab switcher with live previews; the selection moves with the arrow keys and Enter confirms."
		>
			{/* The dashboard behind, dimmed by the overlay. */}
			<div className="ktab-squircle absolute inset-6 top-16 overflow-hidden rounded-(--shape-surface) bg-[linear-gradient(150deg,#2f6d5e,#1d3a4a_60%,#1a2338)] ring-1 ring-white/[0.08] [--squircle-r:var(--shape-surface-fallback,11px)]">
				<div className="flex h-11 items-center justify-center">
					<div className="h-6 w-64 rounded-full bg-black/30" />
				</div>
			</div>

			{/* The shortcut. */}
			<div className="absolute top-6 left-1/2 -translate-x-1/2">
				<span
					className={cn(
						"ktab-squircle inline-flex h-8 items-center rounded-[8px] bg-white/95 px-2.5 font-medium font-mono text-[12px] text-black/75 transition-transform duration-100 ease-out",
						"shadow-[0_2px_0_rgb(0_0_0/0.3),inset_0_0_0_1px_rgb(255_255_255/0.4)]",
						state.pressed &&
							"translate-y-[2px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.4)]",
					)}
				>
					Alt + Q
				</span>
			</div>

			{/* The always-dark glass overlay. */}
			<div
				className={cn(
					"ktab-squircle absolute inset-0 rounded-(--shape-surface) bg-black/58 backdrop-blur-2xl transition-[opacity,transform] duration-200 [--squircle-r:var(--shape-surface-fallback,11px)]",
					state.overlay ? "scale-100 opacity-100" : "scale-[0.99] opacity-0",
				)}
				style={{ boxShadow: "var(--elevation-dialog)" }}
			>
				<div className="flex h-full items-center justify-center gap-3 px-10">
					{TABS.map((tab, index) => {
						const selected = state.selected === index;
						return (
							<div
								key={tab.id}
								className="flex w-[150px] flex-col gap-1.5 transition-transform duration-200"
								style={{
									transform: selected ? "scale(1.04)" : "scale(1)",
								}}
							>
								<div
									className={cn(
										"ktab-squircle relative h-[104px] overflow-hidden rounded-(--shape-surface) ring-1 transition-[box-shadow,ring-color] duration-200 [--squircle-r:var(--shape-surface-fallback,11px)]",
										selected
											? "ring-[#0a84ff] ring-[3px]"
											: "ring-white/[0.14]",
									)}
									style={
										selected
											? { boxShadow: "0 0 0 6px rgb(10 132 255 / 0.18)" }
											: undefined
									}
								>
									<div
										className="demo-face absolute inset-0"
										style={{ "--demo-hue": tab.hue } as React.CSSProperties}
									>
										<div className="flex h-full items-center justify-center">
											<SiteIcon
												domain={
													tab.domain === "ktab.local"
														? "github.com"
														: tab.domain
												}
												size={30}
												className="opacity-90"
											/>
										</div>
									</div>
									{selected && state.confirmed ? (
										<span className="arrive absolute right-1.5 bottom-1.5 flex size-5 items-center justify-center rounded-full bg-[#0a84ff] text-white">
											{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
											<svg
												viewBox="0 0 14 14"
												aria-hidden
												className="size-2.5"
												fill="none"
												stroke="currentColor"
												strokeWidth="2.2"
												strokeLinecap="round"
												strokeLinejoin="round"
											>
												<path d="m2.5 7.5 3 3 6-7" />
											</svg>
										</span>
									) : null}
								</div>
								<span className="truncate px-0.5 text-center font-medium text-[10.5px] text-white/85">
									{tab.title}
								</span>
							</div>
						);
					})}
				</div>
			</div>
		</Stage>
	);
}
