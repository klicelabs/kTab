import {
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

/**
 * Measure an element's OWN width — never `window.innerWidth`.
 *
 * Every responsive decision in the product is really about the box that is
 * available: a phone-width window with a wide stage and a desktop-width window
 * with a squeezed panel must not resolve the same layout. The measurement runs
 * in a layout effect, so the correct width is already in the first painted
 * frame instead of arriving after a visible reflow.
 *
 * The effect tracks the observed NODE, not a mount count. A surface that
 * conditionally renders (a rail switched off in Settings, a keyed grid that
 * remounts on folder navigation) replaces its element, and the observer has to
 * move with it — otherwise the new node is measured never and keeps whatever
 * layout the previous one left behind.
 */
export function useMeasuredWidth<T extends HTMLElement>(): [
	RefObject<T | null>,
	number | null,
] {
	const ref = useRef<T>(null);
	const observedRef = useRef<T | null>(null);
	const observerRef = useRef<ResizeObserver | null>(null);
	const [width, setWidth] = useState<number | null>(null);

	useLayoutEffect(() => {
		const element = ref.current;
		// Same node: nothing to rewire. `ref` is stable, so this runs after
		// every commit and costs one identity comparison.
		if (!element || element === observedRef.current) return;

		observerRef.current?.disconnect();
		observedRef.current = element;

		const measure = () => {
			const next = element.getBoundingClientRect().width;
			if (next <= 0) return;
			setWidth((current) => (next === current ? current : next));
		};
		measure();

		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		observerRef.current = observer;
	});

	useEffect(() => () => observerRef.current?.disconnect(), []);

	return [ref, width];
}
