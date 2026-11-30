import type { Metadata } from "next";

import { LandingEmptyPage } from "@/components/landing/l1/empty-page";
import { LandingPageShell } from "@/components/landing/l1/page-shell";

export const metadata: Metadata = {
	title: "What's new — kTab",
	description:
		"Every improvement to kTab, documented as it ships. The changelog opens with the first public release.",
};

export default function WhatsNewPage() {
	return (
		<LandingPageShell>
			<LandingEmptyPage
				title="What's new"
				description="Every improvement to kTab, documented as it ships."
				emptyTitle="The changelog opens with the first public release."
			/>
		</LandingPageShell>
	);
}
