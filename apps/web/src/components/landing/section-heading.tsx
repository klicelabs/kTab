import { cn } from "@ktab/ui/lib/utils";

/**
 * The editorial section header used by every band on the page: a quiet
 * eyebrow, a balanced headline, and a measured description.
 */
export function SectionHeading({
	eyebrow,
	title,
	description,
	align = "center",
	id,
	className,
}: {
	eyebrow?: string;
	title: string;
	description?: string;
	align?: "center" | "start";
	id?: string;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"flex flex-col gap-4",
				align === "center" ? "items-center text-center" : "items-start",
				className,
			)}
		>
			{eyebrow ? <p className="landing-eyebrow">{eyebrow}</p> : null}
			<h2 id={id} className="landing-h2 max-w-[24ch] text-foreground">
				{title}
			</h2>
			{description ? (
				<p
					className={cn(
						"landing-lede max-w-[52ch]",
						align === "center" && "mx-auto",
					)}
				>
					{description}
				</p>
			) : null}
		</div>
	);
}
