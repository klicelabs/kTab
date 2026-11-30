import type { Metadata } from "next";

import { LandingPageShell } from "@/components/landing/l1/page-shell";
import { Pricing } from "@/components/landing/l1/pricing";

export const metadata: Metadata = {
	title: "Pricing — kTab",
	description:
		"kTab is free and local. Here is what that means today, and what may come later.",
};

export default function PricingPage() {
	return (
		<LandingPageShell>
			<Pricing variant="page" />
		</LandingPageShell>
	);
}
