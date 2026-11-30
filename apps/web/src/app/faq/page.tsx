import type { Metadata } from "next";

import { FAQ } from "@/components/landing/l1/faq";
import { LandingPageShell } from "@/components/landing/l1/page-shell";
import { Testimonials } from "@/components/landing/l1/testimonials";

export const metadata: Metadata = {
	title: "FAQ — kTab",
	description:
		"Answers about installing kTab, which browsers it supports, where your data lives, and what is free.",
};

export default function FaqPage() {
	return (
		<LandingPageShell>
			<FAQ headerTag="h1" />
			<Testimonials bleed={false} />
		</LandingPageShell>
	);
}
