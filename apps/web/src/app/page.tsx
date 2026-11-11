import { DownloadSection } from "@/components/landing/download-section";
import { Features, PrivacySection } from "@/components/landing/features";
import { Hero } from "@/components/landing/hero";
import {
	CustomizeSection,
	ProductShowcase,
} from "@/components/landing/showcase";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";
import { SocialProof } from "@/components/landing/social-proof";

export default function Home() {
	return (
		<>
			<a
				href="#main"
				className="sr-only z-[60] rounded-full bg-foreground px-4 py-2 font-medium text-background text-sm focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
			>
				Skip to content
			</a>

			<SiteNav />

			<main id="main">
				<Hero />
				<ProductShowcase />
				<Features />
				<CustomizeSection />
				<PrivacySection />
				<SocialProof />
				<DownloadSection />
			</main>

			<SiteFooter />
		</>
	);
}
