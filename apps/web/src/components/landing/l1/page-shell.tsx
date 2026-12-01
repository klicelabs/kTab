import type { ReactNode } from "react";
import { LandingFooter } from "./footer";
import { Frame } from "./frame";
import { LandingNav } from "./nav";

/** The shared skip link, so every landing route starts the same way. */
export function LandingSkipLink() {
	return (
		<a
			href="#main"
			className="sr-only z-[60] rounded-full bg-foreground px-4 py-2 font-medium text-background text-sm focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
		>
			Skip to content
		</a>
	);
}

/**
 * The chrome shared by every secondary landing route: the same frame, navbar
 * and footer as the home, wrapped around one page's content. Each route's
 * first tile starts at the frame's top edge and reserves the navbar's height
 * itself (see `.landing-page-frame`), so the corner wash can begin under the
 * transparent navbar exactly as it does on the home hero.
 */
export function LandingPageShell({ children }: { children: ReactNode }) {
	return (
		<div id="top" className="landing-l1 relative flex min-h-dvh flex-col">
			<LandingSkipLink />
			<LandingNav />
			<main id="main" className="relative flex-1">
				<Frame variant="hero" className="landing-page-frame">
					{children}
				</Frame>
			</main>
			<Frame variant="footer">
				<LandingFooter />
			</Frame>
		</div>
	);
}
