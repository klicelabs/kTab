import { FAQ } from "@/components/landing/l1/faq";
import { Features } from "@/components/landing/l1/features";
import { LandingFooter } from "@/components/landing/l1/footer";
import { Frame } from "@/components/landing/l1/frame";
import { Hero } from "@/components/landing/l1/hero";
import { Logos } from "@/components/landing/l1/logos";
import { LandingNav, LandingNavSpacer } from "@/components/landing/l1/nav";
import { LandingSkipLink } from "@/components/landing/l1/page-shell";
import { Pricing } from "@/components/landing/l1/pricing";
import { ResourceAllocation } from "@/components/landing/l1/resource-allocation";
import { Testimonials } from "@/components/landing/l1/testimonials";

export default function Home() {
	return (
		<div id="top" className="landing-l1 relative">
			<LandingSkipLink />

			{/* The navbar must escape the frame to stay fixed on scroll; the
			    frame reserves the bar's height with a transparent spacer. */}
			<LandingNav />

			<main id="main" className="relative">
				{/* The hero wash is anchored to the frame's top corners and fades
				    before the logotypes. */}
				<Frame className="landing-frame-hero landing-frame-wash-bottom">
					<div className="relative isolate">
						<div
							aria-hidden
							className="landing-hero-wash pointer-events-none absolute inset-x-0 top-0 -z-10 rounded-t-4xl"
						/>
						<LandingNavSpacer />
						<Hero />
					</div>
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

			<Frame variant="footer">
				<LandingFooter />
			</Frame>
		</div>
	);
}
