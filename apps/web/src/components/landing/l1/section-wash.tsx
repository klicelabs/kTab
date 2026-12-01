import { cn } from "@ktab/ui/lib/utils";

/**
 * The signature blue, one instance per surface. It is a child of the section
 * that owns it, so the section's own background carries the colour instead of
 * the frame banding the whole edge. `soft` is the quieter strength used by
 * every surface that is not the hero.
 */
export function SectionWash({
	variant = "full",
	className,
}: {
	variant?: "full" | "soft";
	className?: string;
}) {
	return (
		<div
			aria-hidden
			className={cn(
				"landing-hero-wash pointer-events-none absolute inset-x-0 top-0 -z-10",
				variant === "soft" && "landing-wash-soft",
				className,
			)}
		/>
	);
}
