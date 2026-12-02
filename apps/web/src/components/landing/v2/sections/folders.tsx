"use client";

import { useEffect, useRef } from "react";

import { loadScrollStage, refreshScrollStage } from "@/lib/scroll-stage";

import { type DemoApp, FOLDERS, PINNED } from "../demo/data";

const SHOWCASE = PINNED.slice(0, 8);
const STEPS = ["Icon view", "Card view"] as const;

type LayoutRect = { x: number; y: number; width: number };

function Favicon({ app }: { app: DemoApp }) {
	return (
		// biome-ignore lint/performance/noImgElement: captured favicon, fixed tile
		<img
			src={app.icon}
			alt=""
			aria-hidden
			draggable={false}
			className="v2-morph-icon-image"
		/>
	);
}

/**
 * The folder section is the second scroll-driven moment. The stage pins and
 * scroll position drives a real layout change: the same eight bookmarks move
 * from the icon row into card view, revealing their live page captures as they
 * grow. Both layouts are measured once, then GSAP interpolates each tile's
 * position and width, so nothing ever reflows mid-scrub.
 */
export function FoldersSection() {
	const pinRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const pin = pinRef.current;
		if (!pin) return;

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
					const grid = pin.querySelector<HTMLElement>("[data-morph-grid]");
					const items = gsap.utils.toArray<HTMLElement>(
						"[data-morph-item]",
						pin,
					);
					const icons = gsap.utils.toArray<HTMLElement>(
						"[data-morph-icon]",
						pin,
					);
					const thumbs = gsap.utils.toArray<HTMLElement>(
						"[data-morph-thumb]",
						pin,
					);
					const captions = gsap.utils.toArray<HTMLElement>(
						"[data-morph-caption]",
						pin,
					);
					const stepItems = gsap.utils.toArray<HTMLElement>(
						"[data-morph-step]",
						pin,
					);
					const progress = pin.querySelector<HTMLElement>(
						"[data-scroll-progress]",
					);
					if (!grid || !items.length) return;

					// Measure the two resting layouts from the real DOM, then take the
					// tiles out of flow and drive them between those exact positions.
					const measure = (layout: "row" | "card"): LayoutRect[] => {
						grid.dataset.layout = layout;
						grid.style.setProperty(
							"--morph-tile",
							layout === "row" ? "84px" : "204px",
						);
						grid.style.setProperty(
							"--morph-height",
							layout === "row" ? "84px" : "150px",
						);
						const box = grid.getBoundingClientRect();
						return items.map((item) => {
							const rect = item.getBoundingClientRect();
							return {
								x: rect.left - box.left,
								y: rect.top - box.top,
								width: rect.width,
							};
						});
					};

					const rowLayout = measure("row");
					const cardLayout = measure("card");

					grid.dataset.layout = "absolute";
					grid.style.setProperty("--morph-tile", "84px");
					grid.style.setProperty("--morph-height", "84px");

					gsap.set(items, {
						x: (index) => rowLayout[index].x,
						y: (index) => rowLayout[index].y,
						width: (index) => rowLayout[index].width,
					});
					gsap.set(stepItems, { autoAlpha: 0.4 });
					gsap.set(thumbs, { autoAlpha: 0, scale: 1.06 });
					gsap.set(captions, { autoAlpha: 0, y: 8 });

					const timeline = gsap.timeline({
						scrollTrigger: {
							trigger: pin,
							start: "top 16%",
							end: "+=120%",
							pin: true,
							pinType: "fixed",
							anticipatePin: 1,
							scrub: 0.7,
							refreshPriority: 1,
						},
					});

					timeline
						.to(
							items,
							{
								x: (index) => cardLayout[index].x,
								y: (index) => cardLayout[index].y,
								width: (index) => cardLayout[index].width,
								ease: "none",
								duration: 1,
							},
							0,
						)
						.to(
							grid,
							{
								"--morph-height": "150px",
								"--morph-radius": "18px",
								"--morph-radius-fallback": "11px",
								ease: "none",
								duration: 1,
							},
							0,
						)
						.to(
							icons,
							{
								autoAlpha: 0,
								scale: 0.72,
								stagger: 0.03,
								ease: "none",
								duration: 0.22,
							},
							0.14,
						)
						.to(
							thumbs,
							{
								autoAlpha: 1,
								scale: 1,
								stagger: 0.03,
								ease: "none",
								duration: 0.3,
							},
							0.2,
						)
						.to(stepItems[1], { autoAlpha: 1, duration: 0.2 }, 0.76)
						.to(captions[0], { autoAlpha: 0, y: -8, duration: 0.1 }, 0.45)
						.to(captions[1], { autoAlpha: 1, y: 0, duration: 0.1 }, 0.55);

					if (progress) {
						timeline.fromTo(
							progress,
							{ scaleX: 0 },
							{ scaleX: 1, ease: "none", duration: 1 },
							0,
						);
					}

					return () => {
						timeline.scrollTrigger?.kill();
						timeline.kill();
						delete grid.dataset.layout;
						grid.style.removeProperty("--morph-tile");
						grid.style.removeProperty("--morph-height");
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
		<section
			id="folders"
			className="landing-section"
			aria-labelledby="folders-title"
		>
			<div className="container">
				<div className="v2-section-head">
					<p className="landing-eyebrow">Folders</p>
					<h2 id="folders-title" className="landing-title mt-5 max-w-[16ch]">
						One folder, two ways to see it.
					</h2>
					<p className="landing-lede mt-5 max-w-[54ch]">
						Icon mode keeps a whole folder in one small square. Card mode shows
						the page itself. Same folder, same order, your choice.
					</p>
				</div>

				<div ref={pinRef} className="v2-folders-pin">
					<div className="v2-morph-stage ktab-squircle">
						{/* biome-ignore lint/performance/noImgElement: decorative wallpaper */}
						<img
							src="/landing/assets/wallpapers/macos-flow-dark-1920.webp"
							alt=""
							aria-hidden
							draggable={false}
							className="v2-morph-wallpaper"
						/>
						<div className="v2-morph-veil" />

						<div className="v2-morph-grid" data-morph-grid>
							{SHOWCASE.map((app) => (
								<div key={app.slug} className="v2-morph-item" data-morph-item>
									<div className="v2-morph-media ktab-squircle">
										<span className="v2-morph-thumb" data-morph-thumb>
											{/* biome-ignore lint/performance/noImgElement: real page capture */}
											<img
												src={app.thumb}
												alt=""
												aria-hidden
												draggable={false}
											/>
										</span>
										<span className="v2-morph-icon" data-morph-icon>
											<Favicon app={app} />
										</span>
									</div>
									<span className="v2-morph-label">{app.name}</span>
								</div>
							))}
						</div>

						<p className="v2-morph-caption" data-morph-caption>
							<span className="v2-morph-caption-index">01</span>
							Eight sites, one square each
						</p>
						<p className="v2-morph-caption" data-morph-caption>
							<span className="v2-morph-caption-index">02</span>
							The same eight, as living cards
						</p>
					</div>

					<ol className="v2-scroll-steps" aria-hidden="true">
						<span className="v2-scroll-progress" data-scroll-progress />
						{STEPS.map((label, index) => (
							<li key={label} className="v2-scroll-step" data-morph-step>
								<span className="v2-scroll-step-index">
									{String(index + 1).padStart(2, "0")}
								</span>
								{label}
							</li>
						))}
						<li className="v2-scroll-step v2-scroll-step-note">
							{FOLDERS[0].items.length} links · {FOLDERS[0].name}
						</li>
					</ol>
				</div>
			</div>
		</section>
	);
}
