import { cn } from "@ktab/ui/lib/utils";
import type { ReactNode } from "react";

/**
 * The L1 page frame. The top and bottom variants are the two rounded,
 * gradient-washed containers that hold the page sections; the blue wash comes
 * from the landing tokens, so the same markup stays blue in both themes. The
 * top frame paints the L2 blur as its own background, so the frame radius
 * clips it and no blue can reach the page gutter.
 */
type FrameProps = {
	children: ReactNode;
	variant?: "top" | "bottom" | "footer";
	className?: string;
};

export function Frame({ children, variant = "top", className }: FrameProps) {
	return (
		<div
			className={cn(
				"relative mx-2.5 mt-2.5 lg:mx-4 lg:mt-4",
				variant === "top" && "landing-frame-top rounded-t-4xl rounded-b-2xl",
				variant === "bottom" &&
					"landing-frame-wash-bottom rounded-t-2xl rounded-b-4xl",
				variant === "footer" &&
					"landing-frame-footer overflow-hidden rounded-t-3xl rounded-b-4xl",
				className,
			)}
		>
			{children}
		</div>
	);
}
