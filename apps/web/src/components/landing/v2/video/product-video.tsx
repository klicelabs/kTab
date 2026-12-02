"use client";

import { cn } from "@ktab/ui/lib/utils";
import { useEffect, useRef } from "react";

/**
 * A silent product clip. It plays only when it is on screen and only when the
 * person has not asked for reduced motion — everyone else keeps the poster.
 * Nothing about that decision is rendered, so the server and client markup
 * always match.
 */
export function ProductVideo({
	src,
	poster,
	label,
	aspect = "16 / 10",
	className,
}: {
	src: string;
	poster: string;
	label: string;
	aspect?: string;
	className?: string;
}) {
	const videoRef = useRef<HTMLVideoElement>(null);

	useEffect(() => {
		const video = videoRef.current;
		if (!video) return;

		const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
		const visible = new IntersectionObserver(
			(entries) => {
				const onScreen = entries.some((entry) => entry.isIntersecting);
				if (!onScreen) {
					video.pause();
					return;
				}
				if (!motion.matches) return;
				void video.play().catch(() => {
					// Autoplay refused: the poster stays, which is the fallback.
				});
			},
			{ rootMargin: "120px 0px", threshold: 0.01 },
		);

		visible.observe(video);
		return () => visible.disconnect();
	}, []);

	return (
		<div
			className={cn("pv-figure ktab-squircle", className)}
			style={{ aspectRatio: aspect }}
		>
			<video
				ref={videoRef}
				className="pv-figure-video"
				src={src}
				poster={poster}
				muted
				loop
				playsInline
				preload="metadata"
				aria-label={label}
			/>
		</div>
	);
}
