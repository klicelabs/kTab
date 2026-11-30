import { FeaturesBento } from "@/components/landing/features-bento";
import { Hero } from "@/components/landing/hero";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteNav } from "@/components/landing/site-nav";

export default function Home() {
	return (
		<div id="top">
			<a
				href="#main"
				className="sr-only z-[60] rounded-full bg-foreground px-4 py-2 font-medium text-background text-sm focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
			>
				Skip to content
			</a>

			<SiteNav />

			<main id="main">
				<Hero />
				<FeaturesBento />
			</main>

			<SiteFooter />
		</div>
	);
}
