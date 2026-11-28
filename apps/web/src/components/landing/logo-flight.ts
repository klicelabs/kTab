"use client";

import {
	useMotionValue,
	useMotionValueEvent,
	useReducedMotion,
	useScroll,
	useTransform,
} from "motion/react";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useState } from "react";

/* =========================================================
   The logo handoff.
   =========================================================
   The hero's mark and wordmark both fly into the navbar as the
   page scrolls. Each pair is measured from its source element to
   an always-present ruler in the nav (the real slot collapses to
   zero width while the pill is compact, so it cannot be measured
   directly). Both sides render the same text/asset, scaled by
   transform, so radius and weight converge by construction, and a
   short crossfade hides the swap.

   Scroll is the driver: transform/opacity only, reversible on
   scroll-up, interruptible by definition. With
   `prefers-reduced-motion` nothing flies — the nav mark is always
   visible and the hero stays put. */

export const HERO_LOGO_FLIGHT_ID = "hero-logo-flight";
export const NAV_LOGO_SLOT_ID = "nav-logo-slot";
export const HERO_NAME_FLIGHT_ID = "hero-name-flight";
export const NAV_NAME_SLOT_ID = "nav-name-slot";

interface FlightGeometry {
	/** Horizontal offset from the hero source to the nav target. */
	dx: number;
	/** Scroll distance at which the source reaches the target. */
	distance: number;
	/** Target size over source size — the arrival scale. */
	arrivalScale: number;
}

function measurePair(
	sourceId: string,
	targetId: string,
	minDistance: number,
): FlightGeometry | null {
	const source = document.getElementById(sourceId);
	const target = document.getElementById(targetId);
	if (!source || !target) return null;
	const sourceRect = source.getBoundingClientRect();
	const targetRect = target.getBoundingClientRect();
	if (sourceRect.width === 0 || targetRect.width === 0) return null;
	const scrollY = window.scrollY;
	const sourceCenterX = sourceRect.left + sourceRect.width / 2;
	const sourceCenterY = sourceRect.top + scrollY + sourceRect.height / 2;
	const targetCenterX = targetRect.left + targetRect.width / 2;
	// The nav is fixed, so its document position is its viewport
	// position plus the current scroll.
	const targetCenterY = targetRect.top + scrollY + targetRect.height / 2;
	const distance = sourceCenterY - targetCenterY;
	if (distance < minDistance) return null;
	return {
		dx: targetCenterX - sourceCenterX,
		distance,
		arrivalScale: targetRect.width / sourceRect.width,
	};
}

function usePairGeometry(
	sourceId: string,
	targetId: string,
	minDistance: number,
): FlightGeometry | null {
	const [geometry, setGeometry] = useState<FlightGeometry | null>(null);

	useLayoutEffect(() => {
		const update = () =>
			setGeometry(measurePair(sourceId, targetId, minDistance));
		update();
		window.addEventListener("resize", update);
		return () => window.removeEventListener("resize", update);
	}, [sourceId, targetId, minDistance]);

	return geometry;
}

/**
 * Drives the hero mark: the tile rides natural scroll toward the nav
 * slot while shrinking, then fades out just before the nav mark fades
 * in. `armed` is false for reduced motion or when the layout could not
 * be measured — render static in that case.
 */
export function useHeroLogoFlight() {
	const reduce = useReducedMotion();
	const geometry = usePairGeometry(HERO_LOGO_FLIGHT_ID, NAV_LOGO_SLOT_ID, 80);
	const { scrollY } = useScroll();

	const distance = geometry?.distance ?? 1;
	const progress = useTransform(scrollY, [0, distance], [0, 1], {
		clamp: true,
	});
	const x = useTransform(progress, (t) => t * (geometry?.dx ?? 0));
	const scale = useTransform(
		progress,
		[0, 1],
		[1, geometry?.arrivalScale ?? 1],
	);
	const opacity = useTransform(progress, [0.88, 1], [1, 0]);
	// Above the nav pill only while airborne: at rest the tile must sit
	// under the mobile menu, and after docking it is invisible anyway.
	const zIndex = useTransform(progress, [0, 0.01, 0.99, 1], [0, 60, 60, 0]);

	return {
		armed: geometry !== null && !reduce,
		x,
		scale,
		opacity,
		zIndex,
	};
}

/**
 * The wordmark makes the same trip, from under the hero tile to beside
 * the nav mark. It travels its own measured distance (it starts lower
 * than the tile, so it arrives a touch later) and fades out as it
 * docks.
 */
export function useHeroNameFlight() {
	const reduce = useReducedMotion();
	const geometry = usePairGeometry(HERO_NAME_FLIGHT_ID, NAV_NAME_SLOT_ID, 60);
	const { scrollY } = useScroll();

	const distance = geometry?.distance ?? 1;
	const progress = useTransform(scrollY, [0, distance], [0, 1], {
		clamp: true,
	});
	const x = useTransform(progress, (t) => t * (geometry?.dx ?? 0));
	const scale = useTransform(
		progress,
		[0, 1],
		[1, geometry?.arrivalScale ?? 1],
	);
	const opacity = useTransform(progress, [0.85, 1], [1, 0]);
	const zIndex = useTransform(progress, [0, 0.01, 0.99, 1], [0, 60, 60, 0]);

	return {
		armed: geometry !== null && !reduce,
		x,
		scale,
		opacity,
		zIndex,
	};
}

/** The nav mark and wordmark stay hidden until the flying pair docks. */
export function useNavLogoOpacity() {
	const reduce = useReducedMotion();
	const geometry = usePairGeometry(HERO_LOGO_FLIGHT_ID, NAV_LOGO_SLOT_ID, 80);
	const { scrollY } = useScroll();
	const docked = useMotionValue(1);

	const distance = geometry?.distance ?? 1;
	const opacity = useTransform(
		scrollY,
		[distance * 0.82, distance * 0.95],
		[0, 1],
		{ clamp: true },
	);

	useLayoutEffect(() => {
		if (reduce || geometry === null) docked.set(1);
		else docked.set(scrollY.get());
	}, [docked, geometry, reduce, scrollY]);

	return reduce || geometry === null ? docked : opacity;
}

/**
 * Whether the mark has effectively docked: the pill expands to fit the
 * logo and wordmark from here on. A boolean state (not a motion value)
 * because it drives grid expansion, and it flips once per direction.
 *
 * The flight only exists on the home page — every other route has no
 * hero to launch from, and reduced motion never launches at all. Both
 * count as docked so the navbar always shows the mark there. Starting
 * from the route matters: the site nav remounts on navigation, and an
 * initial `false` would paint the slot collapsed and replay the expand
 * animation on every page switch. Off the home page the mark never
 * leaves, so it starts docked and never flips.
 */
export function useNavDocked() {
	const pathname = usePathname();
	const reduce = useReducedMotion();
	const geometry = usePairGeometry(HERO_LOGO_FLIGHT_ID, NAV_LOGO_SLOT_ID, 80);
	const { scrollY } = useScroll();
	const [docked, setDocked] = useState(pathname !== "/");

	const distance = geometry?.distance ?? 1;
	useMotionValueEvent(scrollY, "change", (value) => {
		const next = geometry === null || reduce || value > distance * 0.72;
		setDocked((prev) => (prev === next ? prev : next));
	});
	useLayoutEffect(() => {
		setDocked(geometry === null || reduce || scrollY.get() > distance * 0.72);
	}, [distance, geometry, reduce, scrollY]);

	return docked;
}
