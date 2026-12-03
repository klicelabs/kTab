"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { PINNED } from "../demo/data";
import { KtabAppRow, KtabClock, KtabToolbar } from "../demo/ktab-stage";

/**
 * The five folder tabs of the start page, each paired with a bundled scene.
 * The pairing is this section's device: pressing a tab opens its scene, so the
 * wallpaper is what changes while the page around it stays put.
 */
const SCENES = [
	{
		id: "flow",
		label: "Flow",
		src: "/landing/assets/wallpapers/macos-flow-dark-1920.webp",
	},
	{
		id: "violet",
		label: "Violet",
		src: "/landing/assets/wallpapers/product/violet-curves.webp",
	},
	{
		id: "tokyo",
		label: "Tokyo",
		src: "/landing/assets/wallpapers/product/tokyo-skyline.webp",
	},
	{
		id: "dusk",
		label: "Dusk",
		src: "/landing/assets/wallpapers/product/matterhorn-at-dusk.webp",
	},
	{
		id: "flow-light",
		label: "Flow, light",
		src: "/landing/assets/wallpapers/macos-flow-light-1920.webp",
	},
];

const ADVANCE_MS = 5000;

export function HomeSection() {
	const stageRef = useRef<HTMLDivElement>(null);
	const activeRef = useRef(0);
	const [active, setActive] = useState(0);
	const [resting, setResting] = useState(0);
	const [revealing, setRevealing] = useState(false);
	const [reduced, setReduced] = useState(false);
	const [origin, setOrigin] = useState({ x: 0, y: 0 });

	useEffect(() => {
		const query = window.matchMedia("(prefers-reduced-motion: reduce)");
		const sync = () => setReduced(query.matches);
		sync();
		query.addEventListener("change", sync);
		return () => query.removeEventListener("change", sync);
	}, []);

	/**
	 * Switch scenes from the centre of the tab that was pressed, so the new
	 * wallpaper opens out of the bar itself. Reads the chip's box instead of
	 * threading refs through the shared toolbar.
	 */
	const pick = useCallback(
		(index: number) => {
			const stage = stageRef.current;
			if (!stage || index === activeRef.current) return;

			if (reduced) {
				activeRef.current = index;
				setActive(index);
				setResting(index);
				return;
			}

			const chip = stage.querySelectorAll(".ktab-stage-chip")[index];
			if (chip) {
				const box = stage.getBoundingClientRect();
				const rect = chip.getBoundingClientRect();
				setOrigin({
					x: rect.left - box.left + rect.width / 2,
					y: rect.top - box.top + rect.height / 2,
				});
			}

			activeRef.current = index;
			setActive(index);
			setRevealing(true);
		},
		[reduced],
	);

	useEffect(() => {
		if (reduced || revealing) return;
		const timer = window.setInterval(() => {
			// A pointer or the keyboard inside the stage is the person looking;
			// the scene should hold still until they leave.
			const stage = stageRef.current;
			if (stage?.matches(":hover, :focus-within")) return;
			pick((activeRef.current + 1) % SCENES.length);
		}, ADVANCE_MS);
		return () => window.clearInterval(timer);
	}, [reduced, revealing, pick]);

	const settle = () => {
		setResting(activeRef.current);
		setRevealing(false);
	};

	return (
		<section id="home" className="landing-section" aria-labelledby="home-title">
			<div className="container">
				<div className="v2-section-head">
					<p className="landing-eyebrow">Home</p>
					<h2 id="home-title" className="landing-title mt-5 max-w-[22ch]">
						The page your day opens on.
					</h2>
					<p className="landing-lede mt-5 max-w-[56ch]">
						Folders you actually use, the pages you keep close, and a scene that
						steps back behind all of it. Everything stays on this device.
					</p>
				</div>

				<div className="mx-auto mt-[var(--landing-space-2xl)] w-full max-w-[1120px]">
					<div ref={stageRef} className="ktab-stage ktab-squircle home-stage">
						{/* biome-ignore lint/performance/noImgElement: bundled wallpaper */}
						<img
							src={SCENES[resting].src}
							alt=""
							aria-hidden
							draggable={false}
							className="ktab-stage-wallpaper"
						/>

						{revealing ? (
							// biome-ignore lint/performance/noImgElement: bundled wallpaper
							<img
								key={active}
								src={SCENES[active].src}
								alt=""
								aria-hidden
								draggable={false}
								className="ktab-stage-wallpaper home-iris"
								style={
									{
										"--x": `${origin.x}px`,
										"--y": `${origin.y}px`,
									} as React.CSSProperties
								}
								onAnimationEnd={settle}
							/>
						) : null}

						<div className="ktab-stage-veil" />

						<KtabToolbar active={active} onSelect={pick} />
						<KtabClock time="09:41" date="Tuesday, December 2" />
						<KtabAppRow apps={PINNED} />

						<p className="home-scene">
							<span className="home-scene-dot" aria-hidden />
							<span className="home-scene-key">Wallpaper</span>
							<span aria-hidden>·</span>
							{SCENES[active].label}
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}
