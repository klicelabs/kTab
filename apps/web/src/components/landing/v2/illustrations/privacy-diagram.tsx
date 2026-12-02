"use client";

import { useEffect, useRef } from "react";

import { loadScrollStage } from "@/lib/scroll-stage";

/**
 * Privacy illustration: a start page wired to storage on the same device, with
 * the cloud connection crossed out. Panels rise in, the link to local storage
 * draws itself, and the cloud dims as its line is struck through. The SVG is
 * complete without JavaScript; the motion is additive and skipped entirely for
 * people who ask for reduced motion.
 */
export function PrivacyDiagram() {
	const svgRef = useRef<SVGSVGElement>(null);

	useEffect(() => {
		const svg = svgRef.current;
		if (!svg) return;

		let cancelled = false;
		let cleanup: (() => void) | undefined;

		void (async () => {
			const { gsap } = await loadScrollStage();
			if (cancelled) return;

			const mm = gsap.matchMedia();
			mm.add("(prefers-reduced-motion: no-preference)", () => {
				const panels = gsap.utils.toArray<SVGGraphicsElement>(
					"[data-ill-panel]",
					svg,
				);
				const tiles = gsap.utils.toArray<SVGGraphicsElement>(
					"[data-ill-tile]",
					svg,
				);
				const strokes = gsap.utils.toArray<SVGPathElement>(
					"[data-ill-stroke]",
					svg,
				);
				const cloud = svg.querySelector<SVGGraphicsElement>("[data-ill-cloud]");
				const link = svg.querySelector<SVGPathElement>("[data-ill-link]");
				const check = svg.querySelector<SVGPathElement>("[data-ill-check]");
				const strike = svg.querySelector<SVGPathElement>("[data-ill-strike]");
				if (!cloud || !link || !check || !strike) return;

				gsap.set(panels, { autoAlpha: 0, y: 14 });
				gsap.set(tiles, { autoAlpha: 0, y: 8 });
				gsap.set(strokes, { strokeDasharray: 1, strokeDashoffset: 1 });
				gsap.set(cloud, { autoAlpha: 0 });

				const timeline = gsap.timeline({
					scrollTrigger: {
						trigger: svg,
						start: "top 82%",
						once: true,
					},
				});

				timeline
					.to(panels, {
						autoAlpha: 1,
						y: 0,
						duration: 0.7,
						ease: "power2.out",
						stagger: 0.12,
					})
					.to(
						tiles,
						{
							autoAlpha: 1,
							y: 0,
							duration: 0.5,
							ease: "power2.out",
							stagger: 0.06,
						},
						0.25,
					)
					.to(
						link,
						{
							strokeDashoffset: 0,
							duration: 0.7,
							ease: "power1.inOut",
						},
						0.55,
					)
					.to(
						check,
						{ strokeDashoffset: 0, duration: 0.35, ease: "power2.out" },
						1.1,
					)
					.to(
						cloud,
						{ autoAlpha: 0.45, duration: 0.5, ease: "power1.out" },
						1.15,
					)
					.to(
						strike,
						{
							strokeDashoffset: 0,
							duration: 0.3,
							ease: "power2.in",
						},
						1.35,
					);

				return () => {
					timeline.scrollTrigger?.kill();
					timeline.kill();
				};
			});

			cleanup = () => mm.revert();
		})();

		return () => {
			cancelled = true;
			cleanup?.();
		};
	}, []);

	return (
		<svg
			ref={svgRef}
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 720 400"
			role="img"
			aria-label="A kTab start page connected to storage on the same device. Its connection to the cloud is crossed out."
			className="v2-privacy-svg"
		>
			<defs>
				<linearGradient id="privacy-link" x1="0%" y1="0%" x2="100%" y2="100%">
					<stop offset="0%" stopColor="#009CFF" />
					<stop offset="100%" stopColor="#6D28FF" />
				</linearGradient>
			</defs>

			{/* Start page */}
			<g data-ill-panel>
				<rect
					x="40"
					y="88"
					width="372"
					height="264"
					rx="24"
					fill="rgb(255 255 255 / 0.025)"
					stroke="rgb(255 255 255 / 0.22)"
					strokeWidth="1.5"
				/>
				<path
					d="M 40 132 H 412"
					stroke="rgb(255 255 255 / 0.14)"
					strokeWidth="1.5"
				/>
				<circle cx="68" cy="110" r="5" fill="rgb(255 255 255 / 0.28)" />
				<circle cx="86" cy="110" r="5" fill="rgb(255 255 255 / 0.18)" />
				<circle cx="104" cy="110" r="5" fill="rgb(255 255 255 / 0.12)" />
			</g>

			<g
				data-ill-tile
				fill="rgb(255 255 255 / 0.04)"
				stroke="rgb(255 255 255 / 0.12)"
				strokeWidth="1.5"
			>
				<rect x="64" y="156" width="100" height="68" rx="14" />
				<rect x="176" y="156" width="100" height="68" rx="14" />
				<rect x="288" y="156" width="100" height="68" rx="14" />
				<rect x="64" y="244" width="324" height="44" rx="22" />
			</g>

			<g
				data-ill-tile
				stroke="rgb(255 255 255 / 0.35)"
				strokeWidth="1.5"
				fill="none"
			>
				<circle cx="88" cy="266" r="8" />
				<path d="M 94 272 L 101 279" />
			</g>

			{/* Connection to storage that never leaves the device */}
			<path
				data-ill-stroke
				data-ill-link
				pathLength={1}
				d="M 412 214 C 470 214 486 240 548 240"
				fill="none"
				stroke="url(#privacy-link)"
				strokeWidth="2.5"
				strokeLinecap="round"
			/>

			{/* Local storage */}
			<g data-ill-panel>
				<rect
					x="548"
					y="176"
					width="132"
					height="132"
					rx="34"
					fill="rgb(255 255 255 / 0.04)"
					stroke="rgb(255 255 255 / 0.24)"
					strokeWidth="1.5"
				/>
				<circle
					cx="614"
					cy="242"
					r="34"
					fill="none"
					stroke="rgb(255 255 255 / 0.18)"
					strokeWidth="1.5"
				/>
				<circle cx="614" cy="242" r="6" fill="rgb(255 255 255 / 0.35)" />
			</g>

			<path
				data-ill-stroke
				data-ill-check
				pathLength={1}
				d="M 596 242 L 610 256 L 636 226"
				fill="none"
				stroke="#009CFF"
				strokeWidth="3"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>

			{/* Cloud, struck through */}
			<g data-ill-cloud>
				<path
					d="M 548 112 C 528 112 516 98 518 82 C 520 68 532 58 546 58 C 550 40 566 28 584 28 C 604 28 620 42 622 60 C 638 60 650 72 650 86 C 650 100 638 112 622 112 Z"
					fill="none"
					stroke="rgb(255 255 255 / 0.3)"
					strokeWidth="1.5"
					strokeDasharray="4 6"
				/>
			</g>
			<path
				data-ill-stroke
				data-ill-strike
				pathLength={1}
				d="M 528 66 L 630 128"
				fill="none"
				stroke="rgb(255 120 110 / 0.9)"
				strokeWidth="2.5"
				strokeLinecap="round"
			/>
		</svg>
	);
}
