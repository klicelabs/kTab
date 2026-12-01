import { ChevronRight } from "lucide-react";

import { DashedLine } from "./dashed-line";
import { LandingImage } from "./landing-image";

/** The three-card row keeps its original structure: one image per card, never
 *  a fourth, with the dashed motif and the two-column intro above it. */
const items = [
	{
		title: "Folders that keep their place.",
		description:
			"Nest what belongs together and find it again without looking twice.",
		image: "/landing/assets/component-folders-nested-crop-dark.webp",
		alt: "A nested Design folder shown inside the Work folder on kTab.",
		width: 780,
		height: 500,
	},
	{
		title: "Search, right where you need it.",
		description: "One quiet field for your saved pages and the web.",
		image: "/landing/assets/component-search-dark.webp",
		alt: "The frosted kTab search field over a dark macOS wallpaper.",
		width: 618,
		height: 57,
	},
	{
		title: "A little of today, at a glance.",
		description:
			"The clock, your music and the numbers you follow, kept small.",
		image: "/landing/assets/component-widgets-dark.webp",
		alt: "kTab widgets: music playback and a market watch list with sparkline charts.",
		width: 790,
		height: 200,
	},
] as const;

export function Features() {
	return (
		<section
			id="feature-modern-teams"
			className="landing-section landing-tile-parchment"
		>
			<div className="container">
				<div className="relative flex items-center justify-center">
					<DashedLine className="text-muted-foreground" />
					<span className="landing-utility-copy absolute bg-[var(--foreground)] px-3 font-medium text-background tracking-wide max-md:hidden">
						CALM BY DEFAULT. LOCAL BY DESIGN.
					</span>
				</div>

				<div className="mx-auto mt-10 grid max-w-4xl items-center gap-3 md:gap-0 lg:mt-[var(--landing-headline-air)] lg:grid-cols-2">
					<h2 className="landing-title">A better place to begin.</h2>
					<p className="landing-body-copy">
						Your browser opens somewhere you actually want to be. The things you
						use every day are waiting, with nothing competing for your
						attention.
					</p>
				</div>

				<div className="mt-[var(--landing-image-air)] rounded-[18px] border border-border/70">
					<div className="flex p-0 max-md:flex-col">
						{items.map((item, index) => (
							<div key={item.image} className="flex flex-1 max-md:flex-col">
								<div className="flex-1 p-4 pe-0! md:p-6">
									<div className="relative flex min-h-[180px] items-center justify-center overflow-hidden md:min-h-[210px]">
										<LandingImage
											src={item.image}
											alt={item.alt}
											width={item.width}
											height={item.height}
											sizes="(max-width: 768px) 90vw, 30vw"
											className="w-full object-contain"
										/>
									</div>

									<div className="flex items-center justify-between gap-4 pe-4 pt-4 md:pe-6 md:pt-6">
										<div>
											<h3 className="landing-card-title">{item.title}</h3>
											<p className="landing-caption mt-2 max-w-[32ch]">
												{item.description}
											</p>
										</div>
										<span
											aria-hidden
											className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border/70"
										>
											<ChevronRight className="size-4" />
										</span>
									</div>
								</div>
								{index < items.length - 1 ? (
									<>
										<div className="relative hidden md:block">
											<DashedLine orientation="vertical" />
										</div>
										<div className="relative block md:hidden">
											<DashedLine />
										</div>
									</>
								) : null}
							</div>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}
