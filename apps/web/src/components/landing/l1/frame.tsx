import type { ReactNode } from "react";

/**
 * Full-bleed section frame: surface color changes carry section boundaries
 * cleanly edge-to-edge without boxed margins or rounded page cages.
 */
type FrameProps = {
	children: ReactNode;
	variant?: "hero" | "bottom" | "footer";
	className?: string;
};

export function Frame({ children, className }: FrameProps) {
	return <div className={className}>{children}</div>;
}
