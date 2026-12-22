import type { ReactNode } from "react";
import { cn } from "../../../lib/utils";
import { GlassSurface } from "../toolbar/glass-surface";

interface LaunchpadWindowProps {
	/** Root folders as category tabs (window presentation only). */
	roots: Array<{ id: string; name: string }>;
	/** Root the presented context belongs to (the active tab). */
	activeRootId: string | null;
	onSelectRoot: (id: string) => void;
	/** Search pill, rendered above the panel like macOS (header-input). */
	header: ReactNode;
	/** Page indicators, rendered identically to the full-screen footer. */
	footer: ReactNode;
	children: ReactNode;
}

/**
 * The window presentation: a floating glass panel over the dashboard.
 * The search pill sits above the panel, root folders run as category
 * tabs along the panel top, and the grid scrolls or pages inside.
 * The blur is bounded to this panel (the shared Glass surface) — the
 * backdrop behind it is a plain dim, never a second full-screen
 * backdrop capture.
 */
export function LaunchpadWindow({
	roots,
	activeRootId,
	onSelectRoot,
	header,
	footer,
	children,
}: LaunchpadWindowProps) {
	return (
		<div
			className="flex w-full max-w-[min(94vw,1120px)] flex-col items-center"
			data-launchpad-window="true"
		>
			<div className="z-10 w-full max-w-xl px-1">{header}</div>
			<GlassSurface
				variant="surface"
				shape="panel"
				className="-mt-2.5 max-h-[min(84dvh,780px)] w-full flex-col items-stretch overflow-hidden"
			>
				{roots.length > 0 ? (
					<div
						className="flex shrink-0 gap-1.5 overflow-x-auto px-4 pt-3.5 pb-1"
						role="tablist"
						aria-label="Categories"
						data-launchpad-categories="true"
					>
						{roots.map((root) => {
							const selected = root.id === activeRootId;
							return (
								<button
									key={root.id}
									type="button"
									role="tab"
									aria-selected={selected}
									data-launchpad-category={root.id}
									onClick={() => onSelectRoot(root.id)}
									className={cn(
										"shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ktab-accent)]",
										selected
											? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
											: "bg-neutral-900/[0.06] text-neutral-600 hover:bg-neutral-900/[0.1] dark:bg-white/[0.08] dark:text-neutral-300 dark:hover:bg-white/[0.14]",
									)}
								>
									{root.name}
								</button>
							);
						})}
					</div>
				) : null}
				<div className="min-h-0 flex-1">{children}</div>
				{footer ? (
					<div className="flex shrink-0 items-center justify-center pt-1 pb-3.5">
						{footer}
					</div>
				) : null}
			</GlassSurface>
		</div>
	);
}
