import { cn } from "@ktab/ui/lib/utils";

/**
 * The editorial section header used by every band on the page: a small
 * uppercase kicker, a balanced headline, and a measured description.
 */
export function SectionHeading({
	id,
	eyebrow,
	title,
	description,
	align = "center",
	className,
}: {
	id?: string;
	eyebrow: string;
	title: string;
	description?: string;
	align?: "center" | "start";
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-col",
				align === "center"
					? "items-center text-center"
					: "items-start text-start",
				className,
			)}
		>
			<p className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
				{eyebrow}
			</p>
			<h2
				id={id}
				className="mt-3 max-w-[46rem] text-balance font-semibold text-[clamp(1.9rem,3.6vw,2.9rem)] text-foreground leading-[1.08] tracking-[-0.028em]"
			>
				{title}
			</h2>
			{description ? (
				<p
					className={cn(
						"mt-4 max-w-[38rem] text-pretty text-[15px] text-muted-foreground leading-[1.6] sm:text-base",
						align === "center" && "text-center",
					)}
				>
					{description}
				</p>
			) : null}
		</div>
	);
}
