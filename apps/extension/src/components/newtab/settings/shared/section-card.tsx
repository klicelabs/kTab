import type { ReactNode } from "react";

import { glassShape } from "@ktab/ui/product/glass";
import { cn } from "../../../../lib/utils";
import {
	SETTINGS_CARD,
	SETTINGS_CARD_DIVIDERS,
	SETTINGS_CARD_SURFACE,
	SETTINGS_CARD_SURFACE_DANGER,
} from "./settings-tokens";

interface SectionCardProps {
	children: ReactNode;
	className?: string;
	/** Destructive groups get a faint red wash instead of the neutral one. */
	tone?: "default" | "danger";
}

/**
 * One top-level group of related preferences, modelled on a System Settings
 * group: a quiet tinted container, the section corner role, and one hairline
 * between each pair of rows.
 */
export function SectionCard({
	children,
	className,
	tone = "default",
}: SectionCardProps) {
	return (
		<div
			className={cn(
				glassShape("section"),
				"relative overflow-hidden shadow-none",
				SETTINGS_CARD,
				SETTINGS_CARD_DIVIDERS,
				tone === "danger"
					? SETTINGS_CARD_SURFACE_DANGER
					: SETTINGS_CARD_SURFACE,
				className,
			)}
		>
			{children}
		</div>
	);
}
