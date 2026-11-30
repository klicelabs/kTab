import { FAQ } from "@/components/landing/l1/faq";
import { Features } from "@/components/landing/l1/features";
import { LandingFooter } from "@/components/landing/l1/footer";
import { Frame } from "@/components/landing/l1/frame";
import { Hero } from "@/components/landing/l1/hero";
import { Logos } from "@/components/landing/l1/logos";
import { LandingNav } from "@/components/landing/l1/nav";
import { Pricing } from "@/components/landing/l1/pricing";
import { ResourceAllocation } from "@/components/landing/l1/resource-allocation";
import { Testimonials } from "@/components/landing/l1/testimonials";

export default function Home() {
	return (
		<div id="top" className="landing-l1 relative">
			{/* The L2 sky-blue wash sits behind the navbar and the hero, in
			    both themes. The assets are the original L2 background images. */}
			<div
				aria-hidden
				className="landing-blur pointer-events-none absolute inset-x-0 top-0 h-[1100px]"
			/>

			<a
				href="#main"
				className="sr-only z-[60] rounded-full bg-foreground px-4 py-2 font-medium text-background text-sm focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
			>
				Skip to content
			</a>

			<main id="main" className="relative">
				{/* The navbar lives inside the hero frame, so the frame starts
				    at the top of the page instead of below a separate bar. */}
				<Frame className="mt-0 lg:mt-0">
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
