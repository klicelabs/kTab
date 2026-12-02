/**
 * Small numeric helpers shared by the product-video scenes. Each scene is a
 * pure `compute(time)` function, so a frame can be frozen at any instant and
 * the same input always renders the same picture.
 */

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const lerp = (from: number, to: number, t: number) =>
	from + (to - from) * t;

/** Normalised progress of `time` inside the [start, end) window. */
export const span = (time: number, start: number, end: number) =>
	clamp01((time - start) / (end - start));

export const easeOut = (t: number) => 1 - (1 - t) ** 3;

export const easeInOut = (t: number) =>
	t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

/** A long, soft glide: slow out of the old card, slow into the new one. */
export const easeGlide = (t: number) =>
	t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2;

export type SceneWindow = Window & {
	__seek?: (time: number) => void;
	__sceneReady?: boolean;
};
