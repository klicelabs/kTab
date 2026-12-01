import { type ReactNode, useId } from "react";
import { cn } from "../../../../lib/utils";
import { SETTINGS_GROUP_TITLE } from "./settings-tokens";

interface SettingsGroupProps {
	/** Group label, rendered above the card like System Settings' sections. */
	title: string;
	children: ReactNode;
	className?: string;
}

/**
 * One titled block inside a pane: a short heading, then its grouped card.
 * Keeping the title outside the card preserves the reference's hierarchy —
 * headings label groups, cards only own rows.
 */
export function SettingsGroup({
	title,
	children,
	className,
}: SettingsGroupProps) {
	const titleId = useId();
	return (
		<section
			aria-labelledby={titleId}
			className={cn("flex min-w-0 flex-col gap-2", className)}
		>
			<h3 id={titleId} className={SETTINGS_GROUP_TITLE}>
				{title}
			</h3>
			{children}
		</section>
	);
}
