"use client";

import { type RefCallback, useEffect, useRef, useState } from "react";

export const sleep = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs a scripted demo loop only while its stage is on screen.
 *
 * The loop never runs for `prefers-reduced-motion` visitors — the poster
 * (the settled frame, which every demo renders by default) stays up
 * instead. Leaving the viewport cancels the run; re-entering restarts
 * from the poster, because each iteration begins by restoring the
 * initial state.
 */
export function useDemoLoop(
	step: (isCancelled: () => boolean) => Promise<void>,
): RefCallback<HTMLElement> {
	const nodeRef = useRef<HTMLElement | null>(null);
	const inViewRef = useRef(false);
	const runIdRef = useRef(0);
	const [mounted, setMounted] = useState(false);
	const stepRef = useRef(step);
	stepRef.current = step;

	const ref: RefCallback<HTMLElement> = (node) => {
		nodeRef.current = node;
		if (node) setMounted(true);
	};

	useEffect(() => {
		const node = nodeRef.current;
		if (!node) return;

		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
		let observing = true;

		const observer = new IntersectionObserver(
			([entry]) => {
				inViewRef.current = entry.isIntersecting;
			},
			{ threshold: 0.3 },
		);
		observer.observe(node);

		let cancelled = false;
		void (async () => {
			// Give the poster one painted frame before any scripted change.
			await sleep(80);
			while (!cancelled && observing && mounted) {
				if (!inViewRef.current || reduced.matches) {
					await sleep(300);
					continue;
				}
				const runId = runIdRef.current + 1;
				runIdRef.current = runId;
				await stepRef.current(() => cancelled || !inViewRef.current);
			}
		})();

		return () => {
			cancelled = true;
			observing = false;
			observer.disconnect();
		};
	}, [mounted]);

	return ref;
}
