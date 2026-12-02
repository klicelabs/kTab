import { FAQ } from "@/components/landing/l1/faq";
import { LandingFooter } from "@/components/landing/l1/footer";
import { LandingNav } from "@/components/landing/l1/nav";
import { LandingSkipLink } from "@/components/landing/l1/page-shell";

import { FinalCta } from "@/components/landing/v2/sections/final-cta";
import { FoldersSection } from "@/components/landing/v2/sections/folders";
import { HeroV2 } from "@/components/landing/v2/sections/hero";
import { PricingV2 } from "@/components/landing/v2/sections/pricing";
import { PrivacySection } from "@/components/landing/v2/sections/privacy";
import { SaveSection } from "@/components/landing/v2/sections/save";
import { SearchSection } from "@/components/landing/v2/sections/search";
import { SwitchSection } from "@/components/landing/v2/sections/switch";
import { WallpaperSection } from "@/components/landing/v2/sections/wallpapers";

export default function Home() {
	return (
		<div id="top" className="landing-l1 relative">
			<LandingSkipLink />
			<LandingNav />

			<main id="main" className="relative">
				<HeroV2 />
				<FoldersSection />
				<WallpaperSection />
				<SwitchSection />
				<SearchSection />
				<SaveSection />
				<PrivacySection />
				<PricingV2 />
				<FAQ />
			</main>

			<FinalCta />
			<LandingFooter />
		</div>
	);
}
