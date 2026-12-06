import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useReducer } from "react";

/** Field morph (width + content crossfade) — the entrance's own clock. */
export const SEARCH_TRANSITION_MS = 160;
/** How long the overlay stays mounted once a close begins. The results panel
 * folds bottom-to-top for ~200ms; unmounting on the field's 160ms clock cut
 * that fold mid-flight, which is what made the collapse read as a bare swap.
 * Sits a little above the panel's exit spring. */
export const SEARCH_EXIT_MS = 240;
export type SearchPhase = "closed" | "open" | "closing";
export function canRestoreSearchFocus(
	phase: SearchPhase,
	requestedVersion: number,
	currentVersion: number,
	neutralFocus: boolean,
): boolean {
	return (
		phase === "closed" && requestedVersion === currentVersion && neutralFocus
	);
}
type SearchEvent =
	| { type: "open" | "finish" }
	| { type: "close"; immediate: boolean };

export function searchPresence(
	phase: SearchPhase,
	event: SearchEvent,
): SearchPhase {
	if (event.type === "open") return "open";
	if (event.type === "close")
		return phase === "closed" || event.immediate ? "closed" : "closing";
	return phase === "closing" ? "closed" : phase;
}

/** Retain content through exit; a stale close can never dismiss a reopened search. */
export function useSearchPresence() {
	const reduceMotion = useReducedMotion() ?? false;
	const [phase, dispatch] = useReducer(searchPresence, "closed");
	useEffect(() => {
		if (phase !== "closing") return;
		if (reduceMotion) {
			dispatch({ type: "finish" });
			return;
		}
		const timeout = window.setTimeout(
			() => dispatch({ type: "finish" }),
			SEARCH_EXIT_MS,
		);
		return () => window.clearTimeout(timeout);
	}, [phase, reduceMotion]);
	const show = useCallback(() => dispatch({ type: "open" }), []);
	const hide = useCallback(
		(immediate = false) =>
			dispatch({ type: "close", immediate: immediate || reduceMotion }),
		[reduceMotion],
	);
	return {
		phase,
		open: phase === "open",
		present: phase !== "closed",
		show,
		hide,
	};
}
