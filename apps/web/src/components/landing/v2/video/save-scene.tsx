"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { SavePopupView } from "../demo/save-popup-view";

import {
	clamp01,
	easeGlide,
	easeOut,
	lerp,
	type SceneWindow,
	span,
} from "./scene-utils";
import "./video-scene.css";

const DURATION = 3.8;

type Point = { x: number; y: number };
type Targets = { reading: Point; save: Point };

type SaveFrame = {
	folder: string;
	saved: boolean;
	press?: "folder" | "action";
	popupOpacity: number;
	popupY: number;
	popupScale: number;
	cursorX: number;
	cursorY: number;
	cursorOpacity: number;
	cursorClick: number;
};

/**
 * The save clip: a page sits behind the kTab save popup, a pointer picks the
 * Reading folder, saves, and the popup hands off to the next page. The hand-off
 * returns the scene to its first frame, so the clip loops without a cut.
 *
 * Every value derives from `time`, and nothing animates on its own: the
 * renderer freezes each frame through `window.__seek`.
 */
export function SaveScene() {
	const rootRef = useRef<HTMLDivElement>(null);
	const [targets, setTargets] = useState<Targets | null>(null);
	const [frame, setFrame] = useState<SaveFrame>(() => compute(0, null));

	useLayoutEffect(() => {
		const root = rootRef.current;
		if (!root) return;

		const measure = () => {
			const box = root.getBoundingClientRect();
			const centre = (element: Element | null) => {
				if (!element) return null;
				const rect = element.getBoundingClientRect();
				return {
					x: rect.left - box.left + rect.width / 2,
					y: rect.top - box.top + rect.height / 2,
				};
			};
			const reading = centre(
				root.querySelectorAll(".v2-save-folder")[2] ?? null,
			);
			const save = centre(root.querySelector(".v2-save-action"));
			if (!reading || !save) return;
			setTargets({ reading, save });
			setFrame(compute(0, { reading, save }));
		};

		void document.fonts.ready.then(measure);
	}, []);

	useEffect(() => {
		if (!targets) return;
		const scene = window as SceneWindow;
		scene.__seek = (time) => setFrame(compute(time, targets));
		scene.__sceneReady = true;
		return () => {
			delete scene.__seek;
			delete scene.__sceneReady;
		};
	}, [targets]);

	return (
		<div ref={rootRef} className="pv-save">
			{/* biome-ignore lint/performance/noImgElement: real page capture */}
			<img
				src="/landing/assets/thumbs/apple.webp"
				alt=""
				draggable={false}
				className="pv-save-backdrop"
			/>
			<span className="pv-save-scrim" />

			<SavePopupView
				folder={frame.folder}
				saved={frame.saved}
				press={frame.press}
				className="pv-save-popup"
				style={{
					opacity: frame.popupOpacity,
					transform: `translate3d(0, ${frame.popupY}px, 0) scale(${frame.popupScale})`,
				}}
			/>

			<span
				aria-hidden
				className="pv-cursor"
				style={{
					transform: `translate3d(${frame.cursorX}px, ${frame.cursorY}px, 0) scale(${1 - frame.cursorClick * 0.1})`,
					opacity: frame.cursorOpacity,
				}}
			>
				<svg viewBox="0 0 12 18" width="12" height="18" aria-hidden="true">
					<path
						d="M1 1 L1 14.4 L4.6 11 L7.1 16.3 L9.4 15.2 L6.9 10.1 L11 9.6 Z"
						fill="#fff"
						stroke="rgb(0 0 0 / 0.55)"
						strokeWidth="1"
						strokeLinejoin="round"
					/>
				</svg>
				<span
					className="pv-cursor-ring"
					style={{
						opacity: frame.cursorClick,
						transform: `scale(${0.5 + frame.cursorClick * 1.6})`,
					}}
				/>
			</span>
		</div>
	);
}

function compute(time: number, targets: Targets | null): SaveFrame {
	// The popup settles, hands off, and returns as the next page's save.
	const out = span(time, 2.1, 2.45);
	const backIn = span(time, 2.9, 3.3);
	const presence =
		backIn > 0
			? {
					opacity: easeOut(backIn),
					y: lerp(12, 0, easeOut(backIn)),
					scale: lerp(0.97, 1, easeOut(backIn)),
				}
			: out > 0
				? {
						opacity: 1 - easeOut(out),
						y: lerp(0, -10, easeOut(out)),
						scale: lerp(1, 0.985, easeOut(out)),
					}
				: { opacity: 1, y: 0, scale: 1 };

	// Once the popup hands off, the next page opens a fresh one: nothing is
	// selected and nothing is saved, so the clip ends exactly where it began.
	const fresh = time >= 2.86;
	const saved = !fresh && time >= 1.4;
	const folder = !fresh && time >= 0.78 ? "Reading" : "Work";

	// The pointer enters from the lower right, lands on Reading, then Save.
	const reading = targets?.reading ?? { x: 0, y: 0 };
	const save = targets?.save ?? { x: 0, y: 0 };
	const origin = { x: reading.x + 96, y: reading.y + 120 };

	const toChip = easeGlide(span(time, 0.12, 0.62));
	const toSave = easeGlide(span(time, 0.94, 1.3));
	const atChip = time < 0.94;
	// The pointer's hotspot is its arrow tip, so land it just below the label.
	const cursorX =
		(atChip
			? lerp(origin.x, reading.x, toChip)
			: lerp(reading.x, save.x, toSave)) + 9;
	const cursorY =
		(atChip
			? lerp(origin.y, reading.y, toChip)
			: lerp(reading.y, save.y, toSave)) + 11;

	const folderPress = clamp01(1 - Math.abs(time - 0.78) / 0.09);
	const actionPress = clamp01(1 - Math.abs(time - 1.42) / 0.09);

	return {
		folder,
		saved,
		press: fresh
			? undefined
			: time > 0.7 && time < 0.88
				? "folder"
				: time > 1.34 && time < 1.5
					? "action"
					: undefined,
		popupOpacity: presence.opacity,
		popupY: presence.y,
		popupScale: presence.scale,
		cursorX,
		cursorY,
		cursorOpacity: Math.min(span(time, 0, 0.16), 1 - span(time, 2.02, 2.26)),
		cursorClick: Math.max(folderPress, actionPress),
	};
}

export { DURATION as SAVE_SCENE_DURATION };
