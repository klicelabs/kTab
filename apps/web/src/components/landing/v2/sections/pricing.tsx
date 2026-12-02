import { Check } from "lucide-react";
import Link from "next/link";

import { InstallCtaLink } from "../../l1/install-cta";

const tiers = [
	{
		name: "Free",
		state: "Available now",
		price: "$0",
		period: "",
		copy: "Everything kTab does today, on your device.",
		features: [
			"Cards with real page captures",
			"Nested folders and search",
			"Wallpapers, clock and greeting",
			"Bookmark import",
			"No account. No ads.",
		],
		cta: "install" as const,
	},
	{
		name: "Plus",
		state: "Coming later",
		price: "$8",
		period: "per month, planned",
		copy: "Your space, everywhere you work.",
		features: [
			"Everything in Free",
			"Cross-device sync",
			"Cloud backup",
			"More wallpapers",
			"Bento widgets",
		],
		cta: "soon" as const,
	},
	{
		name: "Pro",
		state: "Coming later",
		price: "$16",
		period: "per month, planned",
		copy: "An assistant layer that suggests, never acts.",
		features: [
			"Everything in Plus",
			"AI organization",
			"Semantic search",
			"Undo on every change",
		],
		cta: "soon" as const,
	},
];

export function PricingV2() {
	return (
		<section
			id="pricing"
			className="landing-section landing-tile-parchment"
			aria-labelledby="pricing-title"
		>
			<div className="container">
				<div className="landing-section-head max-w-[42rem]">
					<p className="landing-eyebrow">Pricing</p>
					<h2 id="pricing-title" className="landing-title mt-5">
						Free today. Simple when it grows.
					</h2>
					<p className="landing-lede mt-5">
						kTab is free and local now. The paid tiers describe where it is
						going, with no accounts or billing in place.
					</p>
				</div>

				<div className="v2-pricing-grid">
					{tiers.map((tier) => (
						<article
							key={tier.name}
							className="v2-price-card"
							data-featured={tier.cta === "install" ? "true" : undefined}
						>
							<div className="flex items-baseline justify-between gap-3">
								<h3 className="font-semibold text-[21px] tracking-[-0.015em]">
									{tier.name}
								</h3>
								<span className="v2-price-state">{tier.state}</span>
							</div>

							<p className="mt-6 flex items-baseline gap-1.5">
								<span className="landing-plan-price">{tier.price}</span>
								{tier.period ? (
									<span className="text-[12px] text-muted-foreground">
										{tier.period}
									</span>
								) : null}
							</p>
							<p className="v2-price-copy mt-3 text-[15px] text-muted-foreground leading-relaxed">
								{tier.copy}
							</p>

							<ul className="mt-6 flex flex-col gap-2.5 border-border border-t pt-6">
								{tier.features.map((feature) => (
									<li
										key={feature}
										className="flex items-start gap-2.5 text-[14px] leading-snug"
									>
										<Check
											aria-hidden
											className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
										/>
										<span>{feature}</span>
									</li>
								))}
							</ul>

							<div className="mt-auto pt-8">
								{tier.cta === "install" ? (
									<InstallCtaLink className="landing-cta w-full" />
								) : (
									<Link
										href="/whats-new"
										className="landing-cta-secondary w-full"
									>
										See what&apos;s coming
									</Link>
								)}
							</div>
						</article>
					))}
				</div>

				<p className="landing-caption mt-8 max-w-[64ch]">
					Free is available now. Plus and Pro prices are illustrative: billing
					is not active, and no accounts, checkout or payments exist today.
				</p>
			</div>
		</section>
	);
}
