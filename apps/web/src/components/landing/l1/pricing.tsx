import { cn } from "@ktab/ui/lib/utils";
import { Check } from "lucide-react";
import type { CSSProperties } from "react";

import { InstallCtaLink } from "./install-cta";
import { SectionWash } from "./section-wash";

type Plan = {
	name: string;
	price: string;
	priceNote: string;
	positioning: string;
	included: string[];
	planned: string[];
	cta: "install" | "route";
	delay: string;
	featured?: boolean;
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
		included: [
			"Cards with real captures and nested folders",
			"Search across saved pages and the web",
			"Clock, weather, music, markets and GitHub widgets",
			"Free wallpapers, gradients, colours and Pexels search",
			"Bookmark import from Chromium, Firefox and Vivaldi",
		],
		planned: [],
		cta: "install",
		delay: "0ms",
	},
	{
		name: "Plus",
		price: "$8",
		priceNote: "per month · planned",
		positioning: "Your space, everywhere you work.",
		included: ["Everything in Free"],
		planned: ["Cross-device sync", "Cloud backup", "Bento widget layouts"],
		cta: "route",
		delay: "60ms",
		featured: true,
	},
	{
		name: "Pro",
		price: "$16",
		priceNote: "per month · planned",
		positioning: "An assistant layer that suggests, never acts.",
		included: ["Everything in Free"],
		planned: ["Everything in Plus", "AI organization", "Semantic search"],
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
					<p className="landing-body-copy mx-auto mt-[var(--landing-space-md)] max-w-[58ch] text-balance">
						kTab is free and local today. These three tiers describe what exists
						now and what is still ahead.
					</p>
				</div>

				<div className="grid items-stretch gap-[var(--landing-space-md)] text-start md:grid-cols-3">
					{plans.map((plan) => {
						const featured = plan.featured === true;

						return (
							<article
								key={plan.name}
								className={cn(
									"landing-plan landing-media ktab-squircle flex h-full flex-col border p-[var(--landing-space-md)]",
									featured
										? "border-transparent bg-foreground text-background"
										: "border-border/70",
								)}
								style={{ "--plan-delay": plan.delay } as CSSProperties}
							>
								<div>
									<h3 className="landing-card-title text-current">
										{plan.name}
									</h3>
									<p className="landing-plan-price mt-[var(--landing-space-sm)] text-current">
										{plan.price}
									</p>
									<p
										className={cn(
											"landing-caption mt-[var(--landing-space-2xs)]",
											featured ? "text-background/65" : "text-muted-foreground",
										)}
									>
										{plan.priceNote}
									</p>
								</div>

								<p
									className={cn(
										"landing-body-copy mt-[var(--landing-space-md)]",
										featured ? "text-background/75" : "text-muted-foreground",
									)}
								>
									{plan.positioning}
								</p>

								<div className="mt-[var(--landing-space-md)] flex flex-col gap-[var(--landing-space-sm)]">
									<div>
										<span
											className={cn(
												"landing-utility-copy font-medium",
												featured
													? "text-background/65"
													: "text-muted-foreground",
											)}
										>
											Included now
										</span>
										<ul className="mt-[var(--landing-space-xs)] flex flex-col gap-[var(--landing-space-xs)]">
											{plan.included.map((label) => (
												<li
													key={label}
													className="flex items-start gap-2 text-current"
												>
													<Check
														aria-hidden
														className="mt-0.5 size-4 shrink-0"
													/>
													<span className="landing-caption">{label}</span>
												</li>
											))}
										</ul>
									</div>

									{plan.planned.length > 0 ? (
										<div>
											<span
												className={cn(
													"landing-utility-copy font-medium",
													featured
														? "text-background/65"
														: "text-muted-foreground",
												)}
											>
												Planned
											</span>
											<ul className="mt-[var(--landing-space-xs)] flex flex-col gap-[var(--landing-space-xs)]">
												{plan.planned.map((label) => (
													<li
														key={label}
														className="flex flex-wrap items-center gap-x-2 gap-y-1 text-current"
													>
														<Check
															aria-hidden
															className={cn(
																"size-4 shrink-0",
																featured
																	? "text-background/45"
																	: "text-muted-foreground",
															)}
														/>
														<span
															className={cn(
																"landing-caption",
																featured
																	? "text-background/75"
																	: "text-muted-foreground",
															)}
														>
															{label}
														</span>
														<span
															className={cn(
																"landing-utility-copy rounded-full border px-2 py-0.5",
																featured
																	? "border-background/25 text-background/65"
																	: "border-border/70 text-muted-foreground",
															)}
														>
															Coming soon
														</span>
													</li>
												))}
											</ul>
										</div>
									) : null}
								</div>

								<div className="mt-auto pt-[var(--landing-space-lg)]">
									{plan.cta === "install" ? (
										<InstallCtaLink />
									) : (
										<a
											href="/whats-new"
											className={cn(
												"landing-cta",
												featured && "landing-cta-inverse",
											)}
										>
											See what&apos;s coming
										</a>
									)}
								</div>
							</article>
						);
					})}
				</div>

				<p className="landing-caption mx-auto mt-[var(--landing-space-lg)] max-w-[62ch] text-center">
					Free is available now. Plus and Pro prices are illustrative. Billing
					is not active, and no accounts, checkout or payments exist today.
				</p>
			</div>
		</section>
	);
}
