import type { Metadata } from "next";

import { ComingSoon } from "@/components/landing/coming-soon";

export const metadata: Metadata = {
	title: "Pricing — kTab",
	description:
		"kTab is free. The pricing page documents what that means when the first public release ships.",
};

export default function PricingPage() {
	return (
		<ComingSoon
			title="Pricing"
			description="kTab is free. This page documents what that means when the first public release ships."
		/>
	);
}
