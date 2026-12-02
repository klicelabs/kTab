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
};

/** The original landing1 grid: two items across the top row, three across the
 *  bottom. Captures are capped at one height so a wide strip and a tall panel
 *  read as one set instead of two scales. */
const topItems: ItemSpec[] = [
	{
		title: "A card that shows the site.",
		description: "Live captures make a page recognisable before you open it.",
		image: "/landing/assets/joao/card-mode.webp",
		alt: "A kTab folder open in card mode, with live captures on every page card.",
		width: 1363,
		height: 839,
	},
	{
		title: "Home, work, reading.",
		description: "Three folders, one click apart, each left as you left it.",
		image: "/landing/assets/joao/subfolders.webp",
		alt: "Two kTab folders side by side, each holding its own page cards.",
		width: 436,
		height: 192,
	},
];

const bottomItems: ItemSpec[] = [
	{
		title: "A folder inside a folder.",
		description:
			"Drop a second folder in when a subject grows its own branches.",
		image: "/landing/assets/joao/card-folder.webp",
		alt: "A kTab folder open in card mode, its page cards gathered in one place.",
		width: 454,
		height: 401,
	},
	{
		title: "Save without leaving.",
		description: "One gesture files the page where it belongs.",
		image: "/landing/assets/joao/save-website.webp",
		alt: "The kTab save panel over a website, with a folder picker and a Save page button.",
		width: 583,
		height: 468,
	},
	{
		title: "Settings that stay here.",
		description: "Appearance, wallpaper and bookmarks kept on this device.",
		image: "/landing/assets/joao/setting-new.webp",
		alt: "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search and Bookmarks panes.",
		width: 1148,
		height: 823,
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

				<div className="mt-[var(--landing-headline-air)]">
					<DashedLine className="container scale-x-105" />

					<div className="container flex max-w-7xl flex-col md:flex-row">
						{topItems.map((item, index) => (
							<Item
								key={item.title}
								item={item}
								isLast={index === topItems.length - 1}
								className="md:flex-1"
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

function Item({
	item,
	isLast,
	className,
}: {
	item: ItemSpec;
	isLast?: boolean;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"relative flex min-h-[22rem] flex-col justify-between px-0 py-[var(--landing-space-md)] md:px-[var(--landing-space-md)] md:py-[var(--landing-space-lg)]",
				className,
			)}
		>
			<div className="text-balance">
				<h3 className="landing-card-title font-semibold text-foreground">
					{item.title}
				</h3>
				<p className="landing-body-copy mt-[var(--landing-space-2xs)] max-w-[38ch]">
					{item.description}
				</p>
			</div>

			<div className="mt-[var(--landing-image-air)] w-full">
				<div className="landing-media ktab-squircle h-[clamp(180px,20vw,240px)] w-full overflow-hidden">
					<LandingImage
						src={item.image}
						alt={item.alt}
						width={item.width}
						height={item.height}
						sizes="(max-width: 768px) 90vw, 30vw"
						wrapperClassName="h-full w-full"
						className="h-full w-full object-cover object-center"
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
