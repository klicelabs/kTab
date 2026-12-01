"use client";

import { cn } from "@ktab/ui/lib/utils";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";

import { DashedLine } from "./dashed-line";

/** The L1 cards keep their portraits, but the captions describe the product
 *  instead of attributing invented quotes to the people in the photographs. */
const items = [
	{ title: "A calm first screen", image: "/l1/testimonials/amy-chase.webp" },
	{
		title: "Folders that make sense",
		image: "/l1/testimonials/jonas-kotara.webp",
	},
	{ title: "Cards you recognise", image: "/l1/testimonials/kevin-yam.webp" },
	{
		title: "A space that feels yours",
		image: "/l1/testimonials/kundo-marta.webp",
	},
	{ title: "No account, no noise", image: "/l1/testimonials/amy-chase.webp" },
	{
		title: "Fast where it counts",
		image: "/l1/testimonials/jonas-kotara.webp",
	},
	{ title: "Local by default", image: "/l1/testimonials/kevin-yam.webp" },
	{ title: "Ready in a second", image: "/l1/testimonials/kundo-marta.webp" },
];

export function Testimonials({ bleed = true }: { bleed?: boolean }) {
	const trackRef = useRef<HTMLDivElement | null>(null);

	const slide = (direction: 1 | -1) => {
		const track = trackRef.current;
		if (!track) return;
		track.scrollBy({
			left: direction * Math.min(track.clientWidth * 0.7, 420),
			behavior: "smooth",
		});
	};

	return (
		<>
			<section className="overflow-hidden py-28 lg:py-32">
				<div className="container">
					<div className="space-y-4">
						<h2 className="text-2xl tracking-tight md:text-4xl lg:text-5xl">
							The little details add up.
						</h2>
						<p className="max-w-md text-muted-foreground leading-snug">
							A start page should help you settle in, not ask for attention.
							kTab keeps the useful things close and everything else out of the
							way.
						</p>
						<a
							href="/#feature-modern-teams"
							className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-4 font-medium text-sm shadow-md transition-colors hover:bg-muted/60"
						>
							See how it works <ArrowRight className="size-4" />
						</a>
					</div>

					<div
						className={cn(
							"relative mt-8 md:mt-12 lg:mt-20",
							bleed && "-mr-[max(3rem,calc((100vw-80rem)/2+3rem))]",
						)}
					>
						<div
							ref={trackRef}
							className="scrollbar-none flex snap-x gap-4 overflow-x-auto pb-2"
						>
							{items.map((item, index) => (
								<div
									key={`${item.image}-${index}`}
									className="w-[80%] shrink-0 snap-start overflow-hidden rounded-xl border border-border bg-(--landing-card) sm:w-[60%] md:w-[40%] lg:w-[28%] xl:w-[27%]"
								>
									<div className="relative h-[288px] lg:h-[328px]">
										<Image
											src={item.image}
											alt=""
											fill
											className="object-cover object-top"
										/>
									</div>
									<div className="flex min-h-32 flex-col justify-between gap-6 p-6">
										<blockquote className="font-display font-medium text-lg leading-tight md:text-xl lg:text-2xl">
											{item.title}
										</blockquote>
										<div className="font-semibold text-primary text-sm">
											kTab
										</div>
									</div>
								</div>
							))}
						</div>

						<div className="mt-8 flex gap-3">
							<button
								type="button"
								onClick={() => slide(-1)}
								aria-label="Previous cards"
								className="flex size-14.5 items-center justify-center rounded-full bg-(--landing-card) transition-opacity hover:opacity-80 [&>svg]:size-6 lg:[&>svg]:size-8"
							>
								<ArrowLeft />
							</button>
							<button
								type="button"
								onClick={() => slide(1)}
								aria-label="Next cards"
								className="flex size-14.5 items-center justify-center rounded-full bg-(--landing-card) transition-opacity hover:opacity-80 [&>svg]:size-6 lg:[&>svg]:size-8"
							>
								<ArrowRight />
							</button>
						</div>
					</div>
				</div>
			</section>
			<DashedLine orientation="horizontal" className="mx-auto max-w-[80%]" />
		</>
	);
}
