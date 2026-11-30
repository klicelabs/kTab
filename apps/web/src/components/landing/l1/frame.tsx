import { cn } from "@ktab/ui/lib/utils";
import type { ReactNode } from "react";

/**
 * The L1 page frame. The top and bottom variants are the two rounded,
 * gradient-washed containers that hold the page sections; the blue wash comes
 * from the landing tokens, so the same markup stays blue in both themes.
 */
type FrameProps = {
	children: ReactNode;
	variant?: "top" | "bottom";
	className?: string;
};

export function Frame({ children, variant = "top", className }: FrameProps) {
	return (
		<div
			className={cn(
				"relative mx-2.5 mt-2.5 lg:mx-4",
				variant === "top" &&
					"rounded-t-4xl rounded-b-2xl bg-linear-to-b from-primary/50 via-20% via-background to-background/80",
				variant === "bottom" &&
					"rounded-t-2xl rounded-b-4xl bg-linear-to-b from-background via-background to-primary/50",
				className,
			)}
		>
			{children}
		</div>
	);
}
