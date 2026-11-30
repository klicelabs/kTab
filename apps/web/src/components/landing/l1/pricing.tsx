"use client";

import { Card, CardContent } from "@ktab/ui/components/card";
import { Switch } from "@ktab/ui/components/switch";
import { cn } from "@ktab/ui/lib/utils";
import { Check } from "lucide-react";
import { useState } from "react";

import { GITHUB_URL } from "@/lib/install";

/**
 * The L1 three-card layout and billing switch, with honest kTab pricing:
 * the dashboard is free today; the other two cards are labelled as plans
 * that have not shipped.
 */
const plans = [
	{
		name: "Free",
		price: "$0",
		suffix: "forever",
		description: "Free for everyone",
		features: [
			"All core dashboard features",
			"Local by default",
			"No account required",
			"Chrome, Firefox, Edge & Safari",
		],
		highlight: false,
		href: GITHUB_URL,
		cta: "Get kTab",
	},
	{
		name: "Sync",
		price: "Soon",
		suffix: "planned",
		description: "The same space on every device",
		features: [
			"Everything in Free",
			"Opt-in cross-device sync",
			"Cloud backup for recovery",
			"No ads, ever",
		],
		highlight: true,
		href: "/whats-new",
		cta: "See what's new",
	},
	{
		name: "Team",
		price: "Later",
		suffix: "planned",
		description: "For people who work together",
		features: [
			"Everything in Sync",
			"Shared folders",
			"An optional assistant layer",
			"Your data stays yours",
		],
		highlight: false,
		href: "/whats-new",
		cta: "See what's new",
	},
] as const;

const buttonBase =
	"inline-flex h-9 w-fit items-center justify-center rounded-md px-4 text-sm font-medium transition-opacity hover:opacity-90";
const buttonDefault = "bg-primary text-primary-foreground";
const buttonOutline = "border-border border";

export function Pricing({
	variant = "section",
}: {
	variant?: "section" | "page";
}) {
	const [showPlanned, setShowPlanned] = useState(true);
	const Heading = variant === "page" ? "h1" : "h2";

	return (
		<section id="pricing" className="py-28 lg:py-32">
			<div className="container max-w-5xl">
				<div className="space-y-4 text-center">
					<Heading className="text-2xl tracking-tight md:text-4xl lg:text-5xl">
						Pricing
					</Heading>
					<p className="mx-auto max-w-xl text-balance text-muted-foreground leading-snug">
						kTab is free and local. Here is what that means today, and what may
						come later.
					</p>
				</div>

				<div className="mt-8 grid items-start gap-5 text-start md:mt-12 md:grid-cols-3 lg:mt-20">
					{plans.map((plan) => (
						<Card
							key={plan.name}
							className={cn(
								"rounded-xl border shadow-sm",
								plan.highlight && "origin-top outline-4 outline-primary",
								!showPlanned && plan.name !== "Free" && "hidden",
							)}
						>
							<CardContent className="flex flex-col gap-7 px-6 py-5">
								<div className="space-y-2">
									<h3 className="font-semibold text-foreground">{plan.name}</h3>
									<div className="space-y-1">
										<div className="font-medium text-lg text-muted-foreground">
											{plan.price}{" "}
											<span className="text-muted-foreground">
												{plan.suffix}
											</span>
										</div>
									</div>
								</div>

								{plan.name !== "Free" ? (
									<div className="flex items-center gap-2">
										<Switch
											checked={showPlanned}
											onCheckedChange={setShowPlanned}
											aria-label="Show planned plans"
										/>
										<span className="font-medium text-sm">
											Show planned plans
										</span>
									</div>
								) : (
									<span className="text-muted-foreground text-sm">
										{plan.description}
									</span>
								)}

								<div className="space-y-3">
									{plan.features.map((feature) => (
										<div
											key={feature}
											className="flex items-center gap-1.5 text-muted-foreground"
										>
											<Check className="size-5 shrink-0" />
											<span className="text-sm">{feature}</span>
										</div>
									))}
								</div>

								{plan.href.startsWith("http") ? (
									<a
										href={plan.href}
										target="_blank"
										rel="noreferrer"
										className={cn(
											buttonBase,
											plan.highlight ? buttonDefault : buttonOutline,
										)}
									>
										{plan.cta}
									</a>
								) : (
									<a
										href={plan.href}
										className={cn(
											buttonBase,
											plan.highlight ? buttonDefault : buttonOutline,
										)}
									>
										{plan.cta}
									</a>
								)}
							</CardContent>
						</Card>
					))}
				</div>
			</div>
		</section>
	);
}
