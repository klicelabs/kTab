import { cn } from "@ktab/ui/lib/utils";

import { DashedLine } from "./dashed-line";
import { LandingImage } from "./landing-image";

type ItemSpec = {
	title: string;
	description: string;
	image: string;
	alt: string;
	width: number;
	height: number;
	position?: "left" | "center";
};

/** The original two-row, dashed-line grid is unchanged; only the copy and the
 *  captures are new. Captures are capped at one height so a wide strip and a
 *  tall panel read as one set instead of two scales. */
const topItems: ItemSpec[] = [
	{
		title: "Your own first screen.",
		description:
			"Wallpaper, clock and greeting: chosen once, waiting every morning.",
		image: "/landing/assets/joao/main-page.png",
		alt: "The kTab start page with a dark wallpaper, app icons, widgets and page cards.",
		width: 1891,
		height: 877,
	},
	{
		title: "A card that shows the site.",
		description: "Live captures make a page recognisable before you open it.",
		image: "/landing/assets/joao/cards-strip.png",
		alt: "A row of kTab page cards showing live captures of saved websites.",
		width: 1530,
		height: 153,
		position: "left",
	},
	{
		title: "Home, work, reading.",
		description:
			"Three spaces, one click apart, each left exactly as you left it.",
		image: "/landing/assets/joao/switch-tabs.png",
		alt: "The kTab folder bar with Home, Work and Reading spaces and a new-folder control.",
		width: 1887,
		height: 865,
	},
];

const bottomItems: ItemSpec[] = [
	{
		title: "A folder inside a folder.",
		description:
			"Drop a second folder in when a subject grows its own branches.",
		image: "/landing/assets/joao/subfolders.png",
		alt: "Nested kTab folders with their saved page cards inside.",
		width: 436,
		height: 192,
		position: "left",
	},
	{
		title: "Save without leaving.",
		description: "One gesture files the page where it belongs.",
		image: "/landing/assets/joao/save-website.png",
		alt: "The kTab save panel over a website, with a folder picker and a Save page button.",
		width: 583,
		height: 468,
	},
	{
		title: "Settings that stay here.",
		description: "Appearance, wallpaper and bookmarks kept on this device.",
		image: "/landing/assets/joao/settings-panel.png",
		alt: "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search and Bookmarks panes.",
		width: 1889,
		height: 878,
	},
];

export function ResourceAllocation() {
	return (
		<section
			id="resource-allocation"
			className="landing-section landing-tile-light relative isolate overflow-hidden"
		>
			{/* The signature blue gradient at the end of this frame. It is a
			    child of the tile so it paints above the pure white / pure
			    black surface, never underneath it. */}
			<div aria-hidden className="landing-wash-bottom-layer -z-10" />

			<div>
				<h2 className="landing-title container mx-auto text-center">
					Your day, organized from the first page.
				</h2>

				<div className="mt-[var(--landing-image-air)]">
					<DashedLine className="container scale-x-105" />

					<div className="container grid max-w-7xl md:grid-cols-3">
						{topItems.map((item, index) => (
							<Item
								key={item.title}
								item={item}
								isLast={index === topItems.length - 1}
							/>
						))}
					</div>

					<DashedLine className="container max-w-7xl scale-x-110" />

					<div className="container grid max-w-7xl md:grid-cols-3">
						{bottomItems.map((item, index) => (
							<Item
								key={item.title}
								item={item}
								isLast={index === bottomItems.length - 1}
							/>
						))}
					</div>
				</div>
				<DashedLine className="container max-w-7xl scale-x-110" />
			</div>
		</section>
	);
}

function Item({ item, isLast }: { item: ItemSpec; isLast?: boolean }) {
	return (
		<div
			className={cn(
				"relative flex min-h-[22rem] flex-col justify-between px-0 py-6 md:px-6 md:py-8",
			)}
		>
			<div className="text-balance">
				<h3 className="landing-card-title font-semibold text-foreground">
					{item.title}
				</h3>
				<p className="landing-body-copy mt-2 max-w-[38ch]">
					{item.description}
				</p>
			</div>

			<div className="mt-[var(--landing-image-air)] w-full">
				<div className="h-[clamp(180px,20vw,240px)] w-full overflow-hidden">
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
			</div>

			{!isLast ? (
				<>
					<DashedLine
						orientation="vertical"
						className="absolute top-0 right-0 max-md:hidden"
					/>
					<DashedLine className="absolute inset-x-0 bottom-0 md:hidden" />
				</>
			) : null}
		</div>
	);
}
