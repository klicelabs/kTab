import { FAQ } from "@/components/landing/l1/faq";
import { Features } from "@/components/landing/l1/features";
import { LandingFooter } from "@/components/landing/l1/footer";
import { Frame } from "@/components/landing/l1/frame";
import { Hero } from "@/components/landing/l1/hero";
import { LandingNav } from "@/components/landing/l1/nav";
import { LandingSkipLink } from "@/components/landing/l1/page-shell";
import { Pricing } from "@/components/landing/l1/pricing";
import { ResourceAllocation } from "@/components/landing/l1/resource-allocation";
import { StoryPanels } from "@/components/landing/l1/story-panels";

export default function Home() {
	return (
		<div id="top" className="landing-l1 relative">
			<LandingSkipLink />

			{/* The navbar escapes the frame to stay fixed on scroll; the hero
			    reserves the bar's height inside its own tile so the corner wash
			    can start at the frame's top edge. */}
			<LandingNav />

			<main id="main" className="relative">
				<Frame variant="hero">
					<Hero />
					<Features />
					<ResourceAllocation />
				</Frame>

				{/* A full-bleed dark tile: the surface change is the divider. */}
				<StoryPanels />

				<Frame variant="bottom">
					<Pricing />
					<FAQ />
				</Frame>
			</main>

			<Frame variant="footer">
				<LandingFooter />
			</Frame>
		</div>
	);
}
