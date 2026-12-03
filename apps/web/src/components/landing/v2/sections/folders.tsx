"use client";

import { KtabFolderTile } from "@ktab/ui/product";
import { type CSSProperties, useEffect, useRef } from "react";

import { loadScrollStage, refreshScrollStage } from "@/lib/scroll-stage";

import { FOLDERS } from "../demo/data";
import {
	folderCardPreviews,
	folderIconPreviews,
	folderItemCount,
	STAGE_APPEARANCE,
} from "../demo/stage-kit";

const FOLDER = FOLDERS[0];
const STEPS = ["Icon view", "Card view"] as const;
const LINKS = folderItemCount(FOLDER);

/**
 * The folder section is the second scroll-driven moment. The stage pins and
 * scroll position drives a real layout change: one folder moves from its icon
 * tile into card view, revealing the page captures inside. Both resting sizes
 * are measured from the product grid's own cells, then GSAP interpolates the
 * box between them, so the tiles never reflow mid-scrub.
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
					const item = pin.querySelector<HTMLElement>("[data-morph-item]");
					const iconTile = pin.querySelector<HTMLElement>("[data-morph-icon]");
					const cardTile = pin.querySelector<HTMLElement>("[data-morph-card]");
					const iconSurface =
						pin.querySelector<HTMLElement>(".icon-folder-tile");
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
					if (!grid || !item || !iconTile || !cardTile) return;

					// Measure the two resting cells from the real product grid. The
					// layout attribute swaps the cell's own size contract; offset*
					// reads layout pixels, which stay true even inside a scaled stage.
					grid.dataset.layout = "icon";
					const iconBox = {
						width: item.offsetWidth,
						height: item.offsetHeight,
					};
					grid.dataset.layout = "card";
					const cardBox = {
						width: item.offsetWidth,
						height: item.offsetHeight,
					};

					// Keep the icon layout contract live for the whole scrub. The
					// folder tile is sized by `--icon-size`, which only exists on
					// `.dial-grid[data-layout="icon"]`; leaving the grid on "card"
					// here removes it and collapses the tile to a sliver. GSAP pins
					// the item's own px box inline, so the grid's cell rules never
					// fight the tween.
					grid.dataset.layout = "icon";
					grid.dataset.morphPhase = "scrub";

					gsap.set(item, iconBox);
					gsap.set(cardTile, { autoAlpha: 0, scale: 0.96 });
					gsap.set(stepItems, { autoAlpha: 0.4 });
					gsap.set(stepItems[0], { autoAlpha: 1 });
					gsap.set(captions[1], { autoAlpha: 0, y: 8 });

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
						.to(item, { ...cardBox, ease: "none", duration: 1 }, 0)
						// The box tween carries the size change, so the icon tile is
						// never ratio-scaled: it keeps its product size until the card
						// grows out behind it and takes the surface over.
						.to(
							cardTile,
							{ autoAlpha: 1, scale: 1, ease: "none", duration: 0.42 },
							0.14,
						)
						.to(iconTile, { autoAlpha: 0, ease: "none", duration: 0.24 }, 0.36)
						.to(stepItems[0], { autoAlpha: 0.4, duration: 0.2 }, 0.5)
						.to(stepItems[1], { autoAlpha: 1, duration: 0.2 }, 0.55)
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

					// Dev-only regression guard for the invariant above: the icon
					// surface must stay at its resting product width for the whole
					// pin (>= 95% of it) and the morph item must keep a box. A
					// future layout change that drops `--icon-size` shows up here
					// instead of silently shipping a collapsed tile.
					if (process.env.NODE_ENV !== "production" && iconSurface) {
						const restingIconWidth = iconSurface.offsetWidth;
						timeline.eventCallback("onUpdate", () => {
							const iconWidth = iconSurface.offsetWidth;
							if (iconWidth < restingIconWidth * 0.95) {
								console.warn(
									`[folders] icon tile collapsed to ${iconWidth}px (resting ${restingIconWidth}px) during the morph.`,
								);
							}
							if (item.offsetWidth === 0 || item.offsetHeight === 0) {
								console.warn("[folders] morph stage lost its item box.");
							}
						});
					}

					return () => {
						timeline.scrollTrigger?.kill();
						timeline.kill();
						// The section's static presentation is icon mode; restore it so
						// resizing out of the pinned range never leaves a card contract
						// without `--icon-size`.
						grid.dataset.layout = "icon";
						delete grid.dataset.morphPhase;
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

						<div
							className="dial-grid v2-morph-grid"
							data-morph-grid
							data-layout="icon"
							style={{ "--card-height-ratio": "1.12" } as CSSProperties}
						>
							<div className="v2-morph-item" data-morph-item>
								<div className="v2-morph-tile" data-morph-icon>
									<KtabFolderTile
										variant="icon"
										name={FOLDER.name}
										itemCount={LINKS}
										iconPreviewCount={LINKS}
										iconPreviews={folderIconPreviews(FOLDER)}
										theme={STAGE_APPEARANCE.isLiquid ? "glass" : "flat"}
										draggable={false}
										onClick={(event) => event.preventDefault()}
									/>
								</div>
								<div className="v2-morph-tile" data-morph-card>
									<KtabFolderTile
										variant="card"
										name={FOLDER.name}
										itemCount={LINKS}
										previews={folderCardPreviews(FOLDER)}
										theme={STAGE_APPEARANCE.isLiquid ? "glass" : "flat"}
										draggable={false}
										onClick={(event) => event.preventDefault()}
									/>
								</div>
							</div>
						</div>

						<p className="v2-morph-caption" data-morph-caption>
							<span className="v2-morph-caption-index">01</span>
							{LINKS} links, one square
						</p>
						<p className="v2-morph-caption" data-morph-caption>
							<span className="v2-morph-caption-index">02</span>
							The same folder, as living cards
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
							{LINKS} links · {FOLDER.name}
						</li>
					</ol>
				</div>
			</div>
		</section>
	);
}
