import { ChevronRight } from "lucide-react";
import Image from "next/image";

import { DashedLine } from "./dashed-line";

const items = [
	{
		title: "Cards that show the page, not a guess.",
		image: "/l1/features/triage-card.svg",
	},
	{
		title: "Folders that keep things in place.",
		image: "/l1/features/cycle-card.svg",
	},
	{
		title: "A start page that stays yours.",
		image: "/l1/features/overview-card.svg",
	},
];

export function Features() {
	return (
		<section id="feature-modern-teams" className="pb-28 lg:pb-32">
			<div className="container">
				<div className="relative flex items-center justify-center">
					<DashedLine className="text-muted-foreground" />
					<span className="absolute bg-muted px-3 font-medium font-mono text-muted-foreground text-sm tracking-wide max-md:hidden">
						CALM BY DEFAULT. LOCAL BY DESIGN.
					</span>
				</div>

				<div className="mx-auto mt-10 grid max-w-4xl items-center gap-3 md:gap-0 lg:mt-24 lg:grid-cols-2">
					<h2 className="text-2xl tracking-tight md:text-4xl lg:text-5xl">
						A better place to begin.
					</h2>
					<p className="text-muted-foreground leading-snug">
						kTab turns the blank new tab into a quiet space for the links,
						folders and widgets you use every day. Everything stays on your
						device.
					</p>
				</div>

				<div className="mt-8 rounded-3xl border bg-card shadow-sm md:mt-12 lg:mt-20">
					<div className="flex p-0 max-md:flex-col">
						{items.map((item, index) => (
							<div key={item.image} className="flex flex-1 max-md:flex-col">
								<div className="flex-1 p-4 pe-0! md:p-6">
									<div className="relative aspect-[1.28/1] overflow-hidden">
										<Image
											src={item.image}
											alt={`${item.title} interface`}
											fill
											className="object-cover object-left-top ps-4 pt-2"
										/>
										<div className="absolute inset-0 z-10 bg-linear-to-t from-background via-transparent to-transparent" />
									</div>

									<a
										href="/#feature-modern-teams"
										className="group flex items-center justify-between gap-4 pe-4 pt-4 md:pe-6 md:pt-6"
									>
										<h3 className="max-w-60 font-bold font-display text-2xl leading-tight tracking-tight">
											{item.title}
										</h3>
										<div className="rounded-full border p-2">
											<ChevronRight className="size-6 transition-transform group-hover:translate-x-1 lg:size-9" />
										</div>
									</a>
								</div>
								{index < items.length - 1 && (
									<div className="relative hidden md:block">
										<DashedLine orientation="vertical" />
									</div>
								)}
								{index < items.length - 1 && (
									<div className="relative block md:hidden">
										<DashedLine />
									</div>
								)}
							</div>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}
