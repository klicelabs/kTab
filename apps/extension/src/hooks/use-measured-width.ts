import { type RefObject, useLayoutEffect, useRef, useState } from "react";

/**
 * Measure an element's OWN width — never `window.innerWidth`.
 *
 * Every responsive decision in the product is really about the box that is
 * available: a phone-width window with a wide stage and a desktop-width window
 * with a squeezed panel must not resolve the same layout. The measurement runs
 * in a layout effect, so the correct width is already in the first painted
 * frame instead of arriving after a visible reflow.
 *
 * `resetKey` re-arms the observer when the measured node is replaced — a
 * keyed grid remounts on folder navigation, and a stale width would keep the
 * new node laid out for the old one.
 */
export function useMeasuredWidth<T extends HTMLElement>(
	resetKey?: unknown,
): [RefObject<T | null>, number | null] {
	const ref = useRef<T>(null);
	const [width, setWidth] = useState<number | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the measured node is replaced when resetKey changes; the ref cannot be a dependency.
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const measure = () => {
			const next = element.getBoundingClientRect().width;
			if (next <= 0) return;
			setWidth((current) => (next === current ? current : next));
		};
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [resetKey]);

	return [ref, width];
}
