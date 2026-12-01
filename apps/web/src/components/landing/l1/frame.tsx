import { cn } from "@ktab/ui/lib/utils";
import type { ReactNode } from "react";

/**
 * The L1 page frame. The surface change between pure white and pure black is
 * the section divider; the frame only supplies the rounded container, while
 * its first and last sections own the signature blue wash. The clip keeps
 * each wash inside the rounded corner instead of squaring off against the
 * gutter.
 */
type FrameProps = {
	children: ReactNode;
	variant?: "hero" | "bottom" | "footer";
	className?: string;
};

export function Frame({ children, variant = "hero", className }: FrameProps) {
	return (
		<div
			className={cn(
				"relative mx-2.5 mt-2.5 lg:mx-4 lg:mt-4",
				variant === "hero" && "overflow-hidden rounded-t-4xl rounded-b-2xl",
				variant === "bottom" && "overflow-hidden rounded-t-2xl rounded-b-4xl",
				variant === "footer" &&
					"landing-frame-footer overflow-hidden rounded-t-3xl rounded-b-4xl",
				className,
			)}
		>
			{children}
		</div>
	);
}
