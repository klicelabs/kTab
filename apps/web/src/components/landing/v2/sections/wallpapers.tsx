"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { WALLPAPERS } from "../demo/data";

export function WallpaperSection() {
	const [active, setActive] = useState<(typeof WALLPAPERS)[number]>(
		WALLPAPERS[2],
	);
	const reduce = useReducedMotion();

	return (
		<section
			id="wallpapers"
			className="v2-wallpaper-section"
			aria-labelledby="wallpapers-title"
		>
			{/* biome-ignore lint/performance/noImgElement: real bundled wallpaper, crossfaded */}
			<motion.img
				key={active.src}
				src={active.src}
				alt=""
				aria-hidden
				draggable={false}
				className="v2-wallpaper-bg"
				initial={reduce ? false : { opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ duration: reduce ? 0 : 0.5, ease: "easeOut" }}
			/>
			<div className="v2-wallpaper-veil" />

			<div className="v2-wallpaper-body container">
				<div className="max-w-[42rem]">
					<p className="landing-eyebrow text-white/55">Wallpapers</p>
					<h2 id="wallpapers-title" className="landing-title mt-5 text-white">
						Set the tone before you start.
					</h2>
					<p className="landing-lede mt-5 max-w-[42ch] text-white/80">
						Pick a scene and let it disappear behind your work. The wallpaper
						never competes with the page.
					</p>
				</div>

				<fieldset className="v2-wallpaper-list" aria-label="Choose a wallpaper">
					{WALLPAPERS.map((item) => (
						<button
							key={item.id}
							type="button"
							onClick={() => setActive(item)}
							aria-pressed={active.id === item.id}
							className="v2-wallpaper-option"
							data-active={active.id === item.id ? "true" : undefined}
						>
							<span className="v2-wallpaper-thumb">
								{/* biome-ignore lint/performance/noImgElement: real wallpaper */}
								<img src={item.src} alt="" draggable={false} loading="lazy" />
							</span>
							<span className="v2-wallpaper-name">{item.name}</span>
						</button>
					))}
				</fieldset>
			</div>
		</section>
	);
}
