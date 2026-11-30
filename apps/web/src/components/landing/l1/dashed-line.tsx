import { cn } from "@ktab/ui/lib/utils";

/** The L1 section separator: a masked repeating dash in the current text colour. */
export function DashedLine({
	orientation = "horizontal",
	className,
}: {
	orientation?: "horizontal" | "vertical";
	className?: string;
}) {
	const isHorizontal = orientation === "horizontal";

	return (
		<div
			className={cn(
				"relative text-muted-foreground",
				isHorizontal ? "h-px w-full" : "h-full w-px",
				className,
			)}
		>
			<div
				className={cn(
					isHorizontal
						? [
								"h-px w-full",
								"bg-[repeating-linear-gradient(90deg,transparent,transparent_4px,currentColor_4px,currentColor_10px)]",
								"[mask-image:linear-gradient(90deg,transparent,black_25%,black_75%,transparent)]",
							]
						: [
								"h-full w-px",
								"bg-[repeating-linear-gradient(180deg,transparent,transparent_4px,currentColor_4px,currentColor_10px)]",
								"[mask-image:linear-gradient(180deg,transparent,black_25%,black_75%,transparent)]",
							],
				)}
			/>
		</div>
	);
}
