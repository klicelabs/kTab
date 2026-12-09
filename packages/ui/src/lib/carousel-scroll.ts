/**
 * Lane-local scrolling for the compact folder carousel.
 *
 * `scrollIntoView({ inline: "center" })` is NOT the mechanism here: it
 * scrolls every scrollable ancestor, so when the active pill sits near the
 * end of the lane and the lane's own scrollLeft saturates, the browser
 * keeps centering against the page/viewport and the whole page shifts
 * sideways (dark strip on the opposite edge). Instead the lane scrolls
 * itself: the target offset is computed from the lane's own geometry and
 * clamped to the lane's own scroll range. Ancestors never move.
 */

export interface CarouselScrollGeometry {
	/** Current container scrollLeft. */
	scrollLeft: number;
	/** Visible container width. */
	clientWidth: number;
	/** Total scrollable content width. */
	scrollWidth: number;
	/** Target's left edge measured from the content origin (scrollLeft 0). */
	targetLeft: number;
	/** Target width. */
	targetWidth: number;
}

function clampToLane(geometry: CarouselScrollGeometry, left: number): number {
	const max = Math.max(0, geometry.scrollWidth - geometry.clientWidth);
	if (!Number.isFinite(left)) return geometry.scrollLeft;
	return Math.min(Math.max(left, 0), max);
}

/**
 * scrollLeft that centers the target in the lane, clamped to the lane's
 * range: first/last pills land as central as the lane allows and simply
 * stop there — the remainder is never handed to an ancestor.
 */
export function centeredCarouselScrollLeft(
	geometry: CarouselScrollGeometry,
): number {
	const centered =
		geometry.targetLeft + geometry.targetWidth / 2 - geometry.clientWidth / 2;
	return clampToLane(geometry, centered);
}

/**
 * Minimal scrollLeft that makes the target fully visible ("nearest"):
 * unchanged when already visible, otherwise just enough to reveal it,
 * clamped to the lane's range.
 */
export function revealCarouselScrollLeft(
	geometry: CarouselScrollGeometry,
): number {
	const targetRight = geometry.targetLeft + geometry.targetWidth;
	const viewRight = geometry.scrollLeft + geometry.clientWidth;
	let left = geometry.scrollLeft;
	if (geometry.targetLeft < geometry.scrollLeft) {
		left = geometry.targetLeft;
	} else if (targetRight > viewRight) {
		left = targetRight - geometry.clientWidth;
	}
	return clampToLane(geometry, left);
}

/**
 * Scroll `lane` itself so `target` is centered (or minimally revealed).
 * `targetLeft` is derived from both rects, so it stays correct at any
 * current scrollLeft and with lane padding. Only the lane scrolls.
 */
export function scrollCarouselToTarget(
	lane: HTMLElement,
	target: HTMLElement,
	align: "center" | "nearest",
): void {
	const laneRect = lane.getBoundingClientRect();
	const targetRect = target.getBoundingClientRect();
	// Real DOM values are always finite; the fallbacks just keep a missing
	// measurement (detached nodes, test doubles) from poisoning the math.
	const finite = (value: number) => (Number.isFinite(value) ? value : 0);
	const scrollLeft = finite(lane.scrollLeft);
	const geometry: CarouselScrollGeometry = {
		scrollLeft,
		clientWidth: finite(lane.clientWidth),
		scrollWidth: finite(lane.scrollWidth),
		targetLeft: scrollLeft + (finite(targetRect.left) - finite(laneRect.left)),
		targetWidth: finite(targetRect.width),
	};
	const left =
		align === "center"
			? centeredCarouselScrollLeft(geometry)
			: revealCarouselScrollLeft(geometry);
	lane.scrollTo({ left });
}
