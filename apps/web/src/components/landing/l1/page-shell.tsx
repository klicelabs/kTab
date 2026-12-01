import type { ReactNode } from "react";
import { LandingFooter } from "./footer";
import { Frame } from "./frame";
import { LandingNav, LandingNavSpacer } from "./nav";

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
			<LandingNav />
			<main id="main" className="relative flex-1">
				<Frame>
					<div className="relative isolate">
						{/* The same corner wash as the home hero, so every
						    secondary route reads as one surface family. */}
						<div
							aria-hidden
							className="landing-hero-wash pointer-events-none absolute inset-x-0 top-0 -z-10 rounded-t-4xl"
						/>
						<LandingNavSpacer />
					</div>
					{children}
				</Frame>
			</main>
			<Frame variant="footer">
				<LandingFooter />
			</Frame>
		</div>
	);
}
