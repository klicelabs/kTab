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
			"Nest a project, a week and a reading list without losing either.",
		image: "/landing/assets/joao/icons-subfolders.webp",
		alt: "Two kTab folders with their app icons, one nested inside the other.",
		width: 286,
		height: 141,
		position: "center",
	},
	{
		title: "One field for everything.",
		description: "Search your saved pages and the web from the same field.",
		image: "/landing/assets/joao/tab-to-search.webp",
		alt: "The kTab search field with a saved page selected and a web suggestion below.",
		width: 733,
		height: 218,
		position: "left",
	},
	{
		title: "A corner of the day.",
		description:
			"Weather, music and markets, kept small at the edge of the page.",
		image: "/landing/assets/joao/widgets.webp",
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
					<span className="landing-caption absolute bg-[var(--landing-tile-surface)] px-4 max-md:hidden">
						Calm by default, local by design.
					</span>
				</div>

				<div className="mx-auto mt-[var(--landing-headline-air)] flex max-w-3xl flex-col items-center text-center">
					<h2 className="landing-title">A better place to begin.</h2>
					<p className="landing-body-copy mt-[var(--landing-space-md)] max-w-[58ch] text-balance">
						Your browser opens somewhere you want to be. The things you use
						every day are already there, and nothing else is asking for you.
					</p>
				</div>

				<DashedLine className="mt-[var(--landing-headline-air)]" />

				<div className="grid gap-x-[var(--landing-space-lg)] gap-y-[var(--landing-space-lg)] py-[var(--landing-space-lg)] md:grid-cols-3 md:py-[var(--landing-space-xl)]">
					{items.map((item) => (
						<article key={item.image} className="flex flex-col">
							<div className="landing-media ktab-squircle aspect-[2/1] overflow-hidden">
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

							<h3 className="landing-card-title mt-[var(--landing-space-md)] text-balance">
								{item.title}
							</h3>
							<p className="landing-body-copy mt-[var(--landing-space-2xs)] max-w-[34ch]">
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
