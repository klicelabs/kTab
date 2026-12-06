/**
 * Pointer-following light for the Home's hover effects (`lib/hover-effect`).
 *
 * The light is a radial gradient painted by CSS on a `[data-hover-light]`
 * element; this module is only responsible for telling it WHERE the pointer is,
 * through two percentage custom properties. Tracking is delegated from one
 * window listener and written once per frame, so a grid of hundreds of tiles
 * costs the same as one — and nothing runs at all unless the current hover
 * effect includes the light.
 */
const LIGHT_EFFECTS = ["light", "zoom-light", "selection-light"];

export function startHoverLightTracking(): () => void {
	if (typeof window === "undefined") return () => {};
	const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
	if (!finePointer.matches) return () => {};

	let frame = 0;
	let pending: { element: HTMLElement; x: number; y: number } | null = null;

	const write = () => {
		frame = 0;
		if (!pending) return;
		const { element, x, y } = pending;
		pending = null;
		element.style.setProperty("--hover-light-x", `${x.toFixed(2)}%`);
		element.style.setProperty("--hover-light-y", `${y.toFixed(2)}%`);
	};

	const onPointerMove = (event: PointerEvent) => {
		const effect = document.documentElement.dataset.hoverEffect ?? "";
		if (!LIGHT_EFFECTS.includes(effect)) return;
		const target = (event.target as Element | null)?.closest<HTMLElement>(
			"[data-hover-light]",
		);
		if (!target) return;
		const box = target.getBoundingClientRect();
		if (box.width < 1 || box.height < 1) return;
		pending = {
			element: target,
			x: ((event.clientX - box.left) / box.width) * 100,
			y: ((event.clientY - box.top) / box.height) * 100,
		};
		if (!frame) frame = requestAnimationFrame(write);
	};

	window.addEventListener("pointermove", onPointerMove, { passive: true });
	return () => {
		window.removeEventListener("pointermove", onPointerMove);
		if (frame) cancelAnimationFrame(frame);
	};
}
