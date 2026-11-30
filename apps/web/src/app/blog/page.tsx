import type { Metadata } from "next";

import { LandingEmptyPage } from "@/components/landing/l1/empty-page";
import { LandingPageShell } from "@/components/landing/l1/page-shell";

export const metadata: Metadata = {
	title: "Blog — kTab",
	description:
		"Notes on building a calm, local-first browser dashboard. The blog opens with the first public release.",
};

export default function BlogPage() {
	return (
		<LandingPageShell>
			<LandingEmptyPage
				title="Blog"
				description="Notes on building a calm, local-first browser dashboard."
				emptyTitle="The blog opens with the first public release."
			/>
		</LandingPageShell>
	);
}
