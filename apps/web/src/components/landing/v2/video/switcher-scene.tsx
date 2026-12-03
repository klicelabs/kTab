"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { APPS, type DemoApp } from "../demo/data";

import { easeGlide, lerp, type SceneWindow, span } from "./scene-utils";
import "./video-scene.css";

const DURATION = 6;

type Tab = { title: string; app: DemoApp };

/** Six open tabs, one per site capture the landing already ships. */
const TABS: Tab[] = [
	{ title: "kTab design system — Figma", app: APPS.figma },
	{ title: "Slack | #design", app: APPS.slack },
	{ title: "Linear — Plan and build", app: APPS.linear },
	{ title: "Notion — Product notes", app: APPS.notion },
	{ title: "Raycast", app: APPS.raycast },
	{ title: "Spotify — Web Player", app: APPS.spotify },
];

/** Each pass of the selection container: out to the last tab, then home. */
const MOVES = [
	{ start: 0.35, end: 0.95, from: 0, to: 1 },
	{ start: 1.25, end: 1.85, from: 1, to: 2 },
	{ start: 2.15, end: 2.75, from: 2, to: 3 },
	{ start: 3.05, end: 3.65, from: 3, to: 2 },
	{ start: 3.95, end: 4.55, from: 2, to: 1 },
	{ start: 4.85, end: 5.45, from: 1, to: 0 },
];

type Rect = { x: number; y: number; width: number; height: number };

type SwitcherFrame = {
	active: number;
	highlight: Rect | null;
	/** 0 at rest on a card, 1 halfway between two. */
	travel: number;
};

/**
 * The Alt+Q clip: the tab switcher over an ambient, blurred page. The milky
 * selection container glides across the grid, the page behind it changes with
 * the selection, and the pass ends exactly where it began so the clip loops.
 */
export function SwitcherScene() {
	const gridRef = useRef<HTMLDivElement>(null);
	const [rects, setRects] = useState<Rect[] | null>(null);
	const [frame, setFrame] = useState<SwitcherFrame>({
		active: 0,
		highlight: null,
		travel: 0,
	});

	useLayoutEffect(() => {
		const grid = gridRef.current;
		if (!grid) return;

		const measure = () => {
			const box = grid.getBoundingClientRect();
			const frames = grid.querySelectorAll(".pv-tab-frame");
			const next = Array.from(frames).map((element) => {
				const rect = element.getBoundingClientRect();
				return {
					x: rect.left - box.left,
					y: rect.top - box.top,
					width: rect.width,
					height: rect.height,
				};
			});
			if (next.length !== TABS.length) return;
			setRects(next);
			setFrame(compute(0, next));
		};

		void document.fonts.ready.then(measure);
	}, []);

	useEffect(() => {
		if (!rects) return;
		const scene = window as SceneWindow;
		scene.__seek = (time) => setFrame(compute(time, rects));
		scene.__sceneReady = true;
		return () => {
			delete scene.__seek;
			delete scene.__sceneReady;
		};
	}, [rects]);

	return (
		<div className="pv-switch">
			{TABS.map((tab, index) => {
				const weight = Math.max(0, 1 - Math.abs(index - frame.active));
				return (
					// biome-ignore lint/performance/noImgElement: real page capture
					<img
						key={tab.app.slug}
						src={tab.app.thumb}
						alt=""
						draggable={false}
						className="pv-switch-ambient"
						style={{ opacity: weight }}
					/>
				);
			})}
			<span className="pv-switch-scrim" />
			<span className="pv-switch-band" />

			<div ref={gridRef} className="pv-switch-grid">
				{TABS.map((tab, index) => {
					const distance = Math.min(1, Math.abs(index - frame.active));
					return (
						<div
							key={tab.app.slug}
							className="pv-tab"
							data-active={distance < 0.5 ? "true" : undefined}
							style={{ opacity: 1 - distance * 0.26 }}
						>
							<span className="pv-tab-frame ktab-squircle">
								<span className="pv-tab-preview ktab-squircle">
									{/* biome-ignore lint/performance/noImgElement: real page capture */}
									<img src={tab.app.thumb} alt="" draggable={false} />
								</span>
							</span>
							<span className="pv-tab-caption">
								{/* biome-ignore lint/performance/noImgElement: captured favicon */}
								<img
									src={tab.app.icon}
									alt=""
									draggable={false}
									className="pv-tab-favicon"
								/>
								<span className="pv-tab-title">{tab.title}</span>
							</span>
						</div>
					);
				})}

				<span
					className="pv-switch-highlight ktab-squircle"
					style={{
						// The container stays lit while it travels; it only softens,
						// so the eye keeps following the selection.
						opacity: frame.highlight ? 1 - frame.travel * 0.3 : 0,
						transform: frame.highlight
							? `translate3d(${frame.highlight.x}px, ${frame.highlight.y}px, 0)`
							: undefined,
						width: frame.highlight?.width,
						height: frame.highlight?.height,
					}}
				/>
			</div>
		</div>
	);
}

function compute(time: number, rects: Rect[]): SwitcherFrame {
	let active = 0;
	let travel = 0;
	for (const move of MOVES) {
		if (time >= move.end) {
			active = move.to;
			continue;
		}
		if (time > move.start) {
			const progress = span(time, move.start, move.end);
			active = lerp(move.from, move.to, easeGlide(progress));
			travel = Math.sin(Math.PI * progress);
		}
		break;
	}

	const low = Math.floor(active);
	const high = Math.ceil(active);
	const from = rects[low] ?? rects[0];
	const to = rects[high] ?? from;

	// The plate sits behind the card with a hairline of air around it, so the
	// selection reads as a lit rim and never as a slab under the caption. While
	// it travels it gathers inwards, which keeps it from reading as a pill
	// stretched across the gutter between two cards.
	const plate = 6;
	const air = plate * 2;
	const width =
		lerp(from.width, to.width, active - low) * (1 - travel * 0.26) + air;
	const height =
		lerp(from.height, to.height, active - low) * (1 - travel * 0.05) + air;
	const centreX = lerp(from.x, to.x, active - low) - plate + (width - air) / 2;
	const centreY = lerp(from.y, to.y, active - low) - plate + (height - air) / 2;

	return {
		active,
		travel,
		highlight: {
			x: centreX - width / 2,
			y: centreY - height / 2,
			width,
			height,
		},
	};
}

export { DURATION as SWITCHER_SCENE_DURATION };
