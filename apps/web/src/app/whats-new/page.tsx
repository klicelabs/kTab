import type { Metadata } from "next";

import { ComingSoon } from "@/components/landing/coming-soon";

export const metadata: Metadata = {
	title: "What's new — kTab",
	description:
		"Every improvement to kTab, documented as it ships. The changelog opens with the first public release.",
};

export default function WhatsNewPage() {
	return (
		<ComingSoon
			title="What's new"
			description="Every improvement to kTab, documented as it ships. The changelog opens with the first public release."
		/>
	);
}
