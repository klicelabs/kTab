"use client";

import { Stage } from "../stage";

/* Rest mode: the wallpaper, a clock, and one way back. A slow drift
   on the wallpaper is the only motion — deliberately quiet. */

const WIDTH = 900;
const HEIGHT = 236;

export function RestDemo() {
	return (
		<Stage
			width={WIDTH}
			height={HEIGHT}
			ariaLabel="Rest mode: the wallpaper with a clock and a single control to return to the dashboard."
		>
			{/* biome-ignore lint/performance/noImgElement: real screenshot in a stage composition */}
			<img
				src="/wallpapers/blue-moon-mountains.avif"
				alt=""
				className="kenburns absolute inset-0 h-full w-full object-cover"
				loading="lazy"
				draggable={false}
			/>
			<div className="absolute inset-0 bg-[radial-gradient(100%_100%_at_50%_50%,rgb(0_0_0/0.08),rgb(4_8_18/0.38))]" />

			<div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
				<div className="flex flex-col items-center gap-1">
					<span
						className="ink-on-photo font-semibold text-[44px] tabular-nums leading-none tracking-[-0.055em]"
						style={{ textShadow: "0 2px 16px rgb(0 0 0 / 0.35)" }}
					>
						22:41
					</span>
					<span className="ink-on-photo-muted font-medium text-[14px]">
						Saturday, November 28
					</span>
				</div>
				<div className="flex h-9 items-center rounded-full bg-white/16 px-4 font-medium text-[12.5px] text-white ring-1 ring-white/24 backdrop-blur-md">
					Return to dashboard
				</div>
			</div>
		</Stage>
	);
}
