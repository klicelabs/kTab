"use client";

import { useEffect, useRef } from "react";

import { loadScrollStage, refreshScrollStage } from "@/lib/scroll-stage";

import { KtabStage } from "../demo/ktab-stage";

const CALLOUTS = [
	{
		label: "Every folder, one bar",
		detail: "Home, Work, Design — always one click away.",
		position: "left",
	},
	{
		label: "Search saved + web",
		detail: "One field, ranked as you type.",
		position: "middle",
	},
	{
		label: "Cards that remember",
		detail: "Each saved page keeps its own live capture.",
		position: "right",
	},
] as const;

/**
 * The hero product stage is the first scroll-driven moment: the page pins, the
 * kTab home settles out of perspective and three annotations arrive in
 * sequence as the same scroll position advances. GSAP owns the transform; the
 * DOM stays the live, vector-built start page.
 */
export function HeroScrollStage({
	time,
	date,
}: {
	time: string;
	date: string;
}) {
	const rootRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const root = rootRef.current;
		if (!root) return;

		let cancelled = false;
		let cleanup: (() => void) | undefined;
		let cancelRefresh: (() => void) | undefined;

		void (async () => {
			const { gsap, ScrollTrigger } = await loadScrollStage();
			if (cancelled) return;

			const mm = gsap.matchMedia();
			mm.add(
				"(min-width: 64rem) and (prefers-reduced-motion: no-preference)",
				() => {
					const stage = root.querySelector<HTMLElement>("[data-hero-stage]");
					const callouts = gsap.utils.toArray<HTMLElement>(
						"[data-hero-callout]",
						root,
					);
					if (!stage) return;

					gsap.set(callouts, { autoAlpha: 0, y: 14 });

					const timeline = gsap.timeline({
						scrollTrigger: {
							trigger: root,
							start: "top 20%",
							end: "+=95%",
							pin: true,
							scrub: 0.8,
							anticipatePin: 1,
							refreshPriority: 2,
						},
					});

					timeline
						.fromTo(
							stage,
							{ scale: 1, y: 0, transformOrigin: "50% 0%" },
							{
								scale: 1.04,
								y: -14,
								ease: "none",
								duration: 1,
							},
						)
						.to(
							callouts,
							{
								autoAlpha: 1,
								y: 0,
								stagger: 0.34,
								duration: 0.5,
								ease: "none",
							},
							0.12,
						);

					return () => {
						timeline.scrollTrigger?.kill();
						timeline.kill();
					};
				},
			);

			cleanup = () => {
				mm.revert();
				cancelRefresh?.();
			};
			cancelRefresh = refreshScrollStage(ScrollTrigger);
		})();

		return () => {
			cancelled = true;
			cleanup?.();
		};
	}, []);

	return (
		<div ref={rootRef} className="landing-hero-scroll">
			<div
				data-hero-stage
				className="landing-product-stage landing-wake-stage"
			>
				<KtabStage time={time} date={date} />
			</div>

			{CALLOUTS.map((callout) => (
				<div
					key={callout.label}
					data-hero-callout
					data-position={callout.position}
					className="landing-hero-callout ktab-squircle"
				>
					<p className="landing-hero-callout-label">{callout.label}</p>
					<p className="landing-hero-callout-detail">{callout.detail}</p>
				</div>
			))}
		</div>
	);
}
