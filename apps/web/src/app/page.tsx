import { FAQ } from "@/components/landing/l1/faq";
import { Features } from "@/components/landing/l1/features";
import { LandingFooter } from "@/components/landing/l1/footer";
import { Frame } from "@/components/landing/l1/frame";
import { Hero } from "@/components/landing/l1/hero";
import { Logos } from "@/components/landing/l1/logos";
import { LandingNav } from "@/components/landing/l1/nav";
import { LandingSkipLink } from "@/components/landing/l1/page-shell";
import { Pricing } from "@/components/landing/l1/pricing";
import { ResourceAllocation } from "@/components/landing/l1/resource-allocation";
import { Testimonials } from "@/components/landing/l1/testimonials";

export default function Home() {
	return (
		<div id="top" className="landing-l1 relative">
			<LandingSkipLink />

			<main id="main" className="relative">
				{/* The navbar lives inside the hero frame, so the frame starts
				    at the top of the page instead of below a separate bar. */}
				<Frame>
					<LandingNav />
					<Hero />
					<Logos />
					<Features />
					<ResourceAllocation />
				</Frame>
				<Testimonials />
				<Frame variant="bottom">
					<Pricing />
					<FAQ />
				</Frame>
			</main>

			<LandingFooter />
		</div>
	);
}
