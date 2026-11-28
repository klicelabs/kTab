import type { Metadata } from "next";

import { ComingSoon } from "@/components/landing/coming-soon";

export const metadata: Metadata = {
	title: "Blog — kTab",
	description:
		"Notes on building a calm, local-first browser dashboard. The blog opens with the first public release.",
};

export default function BlogPage() {
	return (
		<ComingSoon
			title="Blog"
			description="Notes on building a calm, local-first browser dashboard. The blog opens with the first public release."
		/>
	);
}
