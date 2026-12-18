"use client";
// Adapted from beUI Expandable Control (beui.dev/components/motion/expandable-control):
// the continuity spring + label crossfade pattern, reworked into a
// PERSISTENT morph segment. Deviations from upstream, by design:
// - No motion `layout` animations (main-thread FLIP under load on
//   motion 13.2): footprint grows via a grid 0fr→1fr track transition
//   (the sanctioned width exception, like .ktab-search-beam — the
//   right-anchored cluster keeps every sibling rect constant).
// - Never mounts/unmounts: the segment is always in the tree, so there
//   is no mount frame to flash; CSS transitions retarget from the live
//   presentation value when the target flips mid-morph.
// - Controlled-only (`expanded` from the owner, e.g. scroll state);
//   pressing the expanded segment activates, never toggles.

import { useReducedMotion } from "motion/react";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "@ktab/ui/lib/utils";
import { Button } from "../button";

export interface MorphSegmentProps
	extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
	/** Presentation target: true = expanded (icon + label), false = collapsed. */
	expanded: boolean;
	/** Icon always present; grows from the segment's top-right anchor. */
	icon: ReactNode;
	/** Shared hover/active wash layer (same node the sibling segments use). */
	face?: ReactNode;
	/** Accessible name for the icon-only segment. */
	ariaLabel: string;
	onClick?: () => void;
	/** Segment sizing classes from the owning toolbar (height/width/ink). */
	className?: string;
	/** Forwarded to the inner button (focus management by the owner). */
	buttonRef?: Ref<HTMLButtonElement>;
}

const ENTER_MS = 240;
const EXIT_MS = 180;

export function MorphSegment({
	expanded,
	icon,
	face,
	ariaLabel,
	onClick,
	className,
	buttonRef,
	...props
}: MorphSegmentProps) {
	const reduceMotion = useReducedMotion() ?? false;
	return (
		// Footprint track: 0fr ↔ 1fr with the morph transition restored.
		// The compact segment only toggles outside the section flight (the
		// desktop grid-scroll handoff and classic scrolling), so the width
		// travel does not sit on the landing's critical path; the right-
		// anchored cluster keeps every sibling rect stable.
		<div
			data-morph-segment="true"
			data-slot="button"
			className="grid h-full shrink-0"
			style={{
				gridTemplateColumns: expanded ? "1fr" : "0fr",
				transition: reduceMotion
					? "none"
					: `grid-template-columns ${expanded ? ENTER_MS : EXIT_MS}ms var(--ease-drawer)`,
			}}
		>
			<div className="min-w-0 overflow-hidden">
				<Button
					{...props}
					ref={buttonRef}
					type="button"
					variant="ghost"
					size="icon"
					data-slot="button"
					aria-label={ariaLabel}
					aria-expanded={expanded}
					disabled={!expanded}
					onClick={onClick}
					className={cn("relative", className)}
				>
					{face}
					<span
						className="flex h-full w-full items-center justify-center"
						style={{
							transformOrigin: "100% 0%",
							opacity: expanded ? 1 : 0,
							transform: expanded
								? "translateY(0) scale(1)"
								: "translateY(4px) scale(0.95)",
							clipPath: expanded ? "inset(0 0 0 0)" : "inset(0 0 0 100%)",
							transition: reduceMotion
								? "opacity 120ms var(--ease-out)"
								: expanded
									? `transform ${ENTER_MS}ms var(--ease-drawer), opacity 180ms var(--ease-out), clip-path ${ENTER_MS}ms var(--ease-drawer)`
									: `transform ${EXIT_MS}ms var(--ease-drawer), opacity 150ms var(--ease-out), clip-path ${EXIT_MS}ms var(--ease-drawer)`,
						}}
					>
						<span
							aria-hidden="true"
							className="grid shrink-0 place-items-center"
						>
							{icon}
						</span>
					</span>
				</Button>
			</div>
		</div>
	);
}
