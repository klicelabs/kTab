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
 * and footer as the home, wrapped around one page's content. The footer sits
 * outside the frame, exactly as it does on the home.
 */
export function LandingPageShell({ children }: { children: ReactNode }) {
	return (
		<div id="top" className="landing-l1 relative flex min-h-dvh flex-col">
			<LandingSkipLink />
			<main id="main" className="relative flex-1">
				<Frame>
					<LandingNav />
					{children}
				</Frame>
			</main>
			<LandingFooter />
		</div>
	);
}
