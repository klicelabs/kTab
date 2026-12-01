import { Check } from "lucide-react";
import type { CSSProperties } from "react";

import { InstallCtaLink } from "./install-cta";
import { SectionWash } from "./section-wash";

type Feature = { label: string; planned?: boolean };

type Plan = {
	name: string;
	price: string;
	priceNote: string;
	positioning: string;
	features: Feature[];
	cta: "install" | "route";
	delay: string;
};

/** Free exists today. Plus and Pro show illustrative prices for direction
 *  only: no trial, no checkout and no entitlement system. Every planned
 *  capability keeps its own honest label. */
const plans: Plan[] = [
	{
		name: "Free",
		price: "$0",
		priceNote: "available now",
		positioning: "Everything kTab does today, on your device.",
		features: [
			{ label: "Cards with real page captures" },
			{ label: "Nested folders" },
			{ label: "Search across saved pages" },
			{ label: "Wallpapers, clock and greeting" },
			{ label: "Bookmark import" },
			{ label: "Make the dashboard yours" },
			{ label: "No account. No ads." },
		],
		cta: "install",
		delay: "0ms",
	},
	{
		name: "Plus",
		price: "$8",
		priceNote: "per month · planned",
		positioning: "Your space, everywhere you work.",
		features: [
			{ label: "Everything in Free" },
			{ label: "Cross-device sync", planned: true },
			{ label: "Cloud backup", planned: true },
			{ label: "Higher wallpaper limits", planned: true },
			{ label: "Bento widgets", planned: true },
		],
		cta: "route",
		delay: "60ms",
	},
	{
		name: "Pro",
		price: "$16",
		priceNote: "per month · planned",
		positioning: "An assistant layer that suggests, never acts.",
		features: [
			{ label: "Everything in Plus", planned: true },
			{ label: "AI organization", planned: true },
			{ label: "Semantic search", planned: true },
			{ label: "Accept, dismiss or undo every suggestion", planned: true },
		],
		cta: "route",
		delay: "120ms",
	},
];

export function Pricing({
	variant = "section",
}: {
	variant?: "section" | "page";
}) {
	const Heading = variant === "page" ? "h1" : "h2";

	return (
		<section
			id="pricing"
			className={`landing-section landing-tile-parchment relative isolate overflow-hidden ${variant === "page" ? "pt-[var(--landing-section-space)]" : ""}`}
			aria-labelledby="pricing-title"
		>
			{variant === "page" ? <SectionWash variant="soft" /> : null}

			<div className="container max-w-6xl">
				<div className="landing-section-head text-center">
					<Heading id="pricing-title" className="landing-title">
						Pricing
					</Heading>
					<p className="landing-body-copy mx-auto mt-5 max-w-[58ch] text-balance">
						kTab is free and local today. These three tiers describe what exists
						now and what is still ahead.
					</p>
				</div>

				<div className="grid items-start gap-5 text-start md:grid-cols-3">
					{plans.map((plan) => (
						<article
							key={plan.name}
							className="landing-plan flex h-full flex-col gap-7 rounded-[18px] border border-border/70 p-6"
							style={{ "--plan-delay": plan.delay } as CSSProperties}
						>
							<div>
								<h3 className="landing-card-title text-foreground">
									{plan.name}
								</h3>
								<p className="landing-plan-price mt-2 text-foreground">
									{plan.price} ·{" "}
									<span className="landing-caption">{plan.priceNote}</span>
								</p>
							</div>

							<p className="landing-body-copy">{plan.positioning}</p>

							<ul className="flex flex-col gap-3">
								{plan.features.map((feature) => (
									<li
										key={feature.label}
										className="flex flex-wrap items-center gap-x-2 gap-y-1 text-foreground"
									>
										<Check aria-hidden className="size-4 shrink-0" />
										<span className="landing-caption">{feature.label}</span>
										{feature.planned ? (
											<span className="landing-utility-copy rounded-full border border-border/70 px-2 py-0.5 text-muted-foreground">
												Coming soon
											</span>
										) : null}
									</li>
								))}
							</ul>

							<div className="mt-auto pt-2">
								{plan.cta === "install" ? (
									<InstallCtaLink />
								) : (
									<a href="/whats-new" className="landing-cta">
										See what&apos;s coming
									</a>
								)}
							</div>
						</article>
					))}
				</div>

				<p className="landing-caption mx-auto mt-8 max-w-[62ch] text-center">
					Free is available now. Plus and Pro prices are illustrative — billing
					is not active, and no accounts, checkout or payments exist today.
				</p>
			</div>
		</section>
	);
}
