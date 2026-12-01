import { DashedLine } from "./dashed-line";
import { LandingImage } from "./landing-image";

/** The three-card row keeps its original structure: one capture per card,
 *  never a fourth, with the dashed motif and the centred intro above it.
 *  Each capture sits whole inside an equal-height stage, so nothing is
 *  cropped mid-word and the three captions share one baseline. */
const items = [
	{
		title: "Everything in its place.",
		description:
			"Folders keep a week, a project and a reading list one step apart.",
		image: "/landing/assets/joao/icons-subfolders.png",
		alt: "Two kTab folders with their app icons, one nested inside the other.",
		width: 286,
		height: 141,
		position: "center",
	},
	{
		title: "One field for everything.",
		description:
			"A saved page and a new address answer from the same quiet line.",
		image: "/landing/assets/joao/tab-to-search.png",
		alt: "The kTab search field with a saved page selected and a web suggestion below.",
		width: 733,
		height: 218,
		position: "left",
	},
	{
		title: "A corner of the day.",
		description:
			"Weather, music and the numbers you follow, held small at the edge.",
		image: "/landing/assets/joao/widgets.png",
		alt: "kTab widgets showing weather, music playback, market quotes and a habit grid.",
		width: 787,
		height: 217,
		position: "left",
	},
] as const;

export function Features() {
	return (
		<section
			id="feature-modern-teams"
			className="landing-section landing-tile-light relative isolate overflow-hidden"
		>
			<div className="container">
				<div className="relative flex items-center justify-center">
					<DashedLine className="text-muted-foreground" />
					<span className="landing-utility-copy absolute bg-[var(--foreground)] px-3 font-medium text-background tracking-wide max-md:hidden">
						CALM BY DEFAULT. LOCAL BY DESIGN.
					</span>
				</div>

				<div className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-5 text-center lg:mt-[var(--landing-headline-air)]">
					<h2 className="landing-title">A better place to begin.</h2>
					<p className="landing-body-copy max-w-[58ch] text-balance">
						Your browser opens somewhere you want to be. The things you use
						every day are already there, and nothing else is asking for you.
					</p>
				</div>

				<DashedLine className="mt-[var(--landing-image-air)]" />

				<div className="grid gap-x-10 gap-y-12 py-10 md:grid-cols-3 md:py-12">
					{items.map((item) => (
						<article key={item.image} className="flex flex-col">
							<div className="aspect-[2/1] overflow-hidden rounded-[18px]">
								<LandingImage
									src={item.image}
									alt={item.alt}
									width={item.width}
									height={item.height}
									sizes="(max-width: 768px) 90vw, 30vw"
									wrapperClassName="h-full w-full"
									className={`h-full w-full object-cover ${item.position === "left" ? "object-left" : "object-center"}`}
								/>
							</div>

							<h3 className="landing-card-title mt-7 text-balance">
								{item.title}
							</h3>
							<p className="landing-body-copy mt-2 max-w-[34ch]">
								{item.description}
							</p>
						</article>
					))}
				</div>

				<DashedLine />
			</div>
		</section>
	);
}
