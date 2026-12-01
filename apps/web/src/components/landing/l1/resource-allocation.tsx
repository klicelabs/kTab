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

/** The original two-row, dashed-line grid is unchanged; only the copy and the
 *  six real product captures are new. */
const topItems: ItemSpec[] = [
	{
		title: "Open to your own space.",
		description:
			"The first thing you see is yours: your links, your folders, your wallpaper.",
		image: "/landing/assets/component-app-icons-dark.webp",
		alt: "App icons for Google, YouTube, Gmail, GitHub, ChatGPT, Wikipedia, Spotify and Reddit on the kTab start page.",
		width: 700,
		height: 110,
	},
	{
		title: "See the page before you open it.",
		description:
			"Cards carry a real capture of the site, so recognition is instant.",
		image: "/landing/assets/component-cards-dark.webp",
		alt: "Six kTab cards showing real captures of Apple, GitHub, Figma, Notion, YouTube and Spotify.",
		width: 1100,
		height: 230,
	},
	{
		title: "Put things where they belong.",
		description: "Drag a link into a folder, then into a folder inside it.",
		image: "/landing/assets/component-folders-nested-dark.webp",
		alt: "The Work folder open on the kTab dashboard, showing the nested Design folder.",
		width: 1440,
		height: 900,
	},
];

const bottomItems: ItemSpec[] = [
	{
		title: "Find it without hunting.",
		description: "Search titles and addresses, or just start typing.",
		image: "/landing/assets/component-search-dark.webp",
		alt: "The frosted kTab search field over a dark macOS wallpaper.",
		width: 618,
		height: 57,
	},
	{
		title: "Keep the day in view.",
		description: "A small clock and the things you follow sit with your links.",
		image: "/landing/assets/component-clock-dark.webp",
		alt: "The large kTab clock and date over a dark macOS wallpaper.",
		width: 360,
		height: 220,
	},
	{
		title: "Nothing leaves your device.",
		description:
			"Your dashboard is stored locally. No account, no sync, no wait.",
		image: "/landing/assets/component-settings-dark.webp",
		alt: "The kTab settings panel with General, Appearance, Wallpaper, Widgets, Search, Bookmarks and Advanced panes.",
		width: 1440,
		height: 900,
	},
];

export function ResourceAllocation() {
	return (
		<section
			id="resource-allocation"
			className="landing-section landing-tile-light overflow-hidden"
		>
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

			<div className="image-container mt-[var(--landing-image-air)] flex items-end">
				<LandingImage
					src={item.image}
					alt={item.alt}
					width={item.width}
					height={item.height}
					sizes="(max-width: 768px) 90vw, 30vw"
					className="w-full object-contain object-left-bottom"
				/>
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
