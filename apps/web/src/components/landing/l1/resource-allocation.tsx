import { cn } from "@ktab/ui/lib/utils";
import Image from "next/image";

import { DashedLine } from "./dashed-line";

type ImageSpec = { src: string; alt: string; width: number; height: number };
type ItemSpec = {
	title: string;
	description: string;
	images: ImageSpec[];
	className: string;
	fade: string[];
};

const logo = (name: string, alt: string): ImageSpec => ({
	src: `/l1/logos/${name}.svg`,
	alt,
	width: 48,
	height: 48,
});

const topItems: ItemSpec[] = [
	{
		title: "One place for what matters.",
		description:
			"Keep the links you open every day close, without another app to manage.",
		images: [
			{
				src: "/l1/resource-allocation/templates.webp",
				alt: "Dashboard card layout",
				width: 495,
				height: 186,
			},
		],
		className:
			"flex-1 [&>.title-container]:mb-5 md:[&>.title-container]:mb-8 xl:[&>.image-container]:translate-x-6 [&>.image-container]:translate-x-2",
		fade: [""],
	},
	{
		title: "Works with what you use.",
		description:
			"Chrome, Firefox, Edge and Safari all get the same calm start page.",
		images: [
			logo("jira", "Jira logo"),
			logo("excel", "Excel logo"),
			logo("notion", "Notion logo"),
			logo("word", "Word logo"),
			logo("monday", "Monday logo"),
			logo("drive", "Google Drive logo"),
			logo("jira", "Jira logo"),
			logo("asana", "Asana logo"),
		],
		className:
			"flex-1 [&>.title-container]:mb-5 md:[&>.title-container]:mb-8 md:[&>.title-container]:translate-x-2 xl:[&>.title-container]:translate-x-4 [&>.title-container]:translate-x-0",
		fade: [],
	},
];

const bottomItems: ItemSpec[] = [
	{
		title: "Quiet by default.",
		description: "No feeds, no ads, no noise competing for your attention.",
		images: [
			{
				src: "/l1/resource-allocation/graveyard.webp",
				alt: "A calm empty dashboard",
				width: 305,
				height: 280,
			},
		],
		className:
			"[&>.title-container]:mb-5 md:[&>.title-container]:mb-8 xl:[&>.image-container]:translate-x-6 [&>.image-container]:translate-x-2",
		fade: ["bottom"],
	},
	{
		title: "Find it when you need it.",
		description:
			"Search saved links by title or URL without leaving the new tab.",
		images: [
			{
				src: "/l1/resource-allocation/discussions.webp",
				alt: "Search results in the dashboard",
				width: 320,
				height: 103,
			},
		],
		className:
			"justify-normal [&>.title-container]:mb-5 md:[&>.title-container]:mb-0 [&>.image-container]:flex-1 md:[&>.image-container]:place-items-center md:[&>.image-container]:-translate-y-3",
		fade: [""],
	},
	{
		title: "Personal in seconds.",
		description: "Wallpapers, clock and cards that make the space yours.",
		images: [
			{
				src: "/l1/resource-allocation/notifications.webp",
				alt: "Wallpaper choices in the dashboard",
				width: 305,
				height: 280,
			},
		],
		className:
			"[&>.title-container]:mb-5 md:[&>.title-container]:mb-8 xl:[&>.image-container]:translate-x-6 [&>.image-container]:translate-x-2",
		fade: ["bottom"],
	},
];

export function ResourceAllocation() {
	return (
		<section
			id="resource-allocation"
			className="overflow-hidden pb-28 lg:pb-32"
		>
			<div>
				<h2 className="container text-balance text-center text-3xl tracking-tight sm:text-4xl md:text-5xl lg:text-6xl">
					Your day, organized from the first tab.
				</h2>

				<div className="mt-8 md:mt-12 lg:mt-20">
					<DashedLine
						orientation="horizontal"
						className="container scale-x-105"
					/>

					<div className="container relative flex max-md:flex-col">
						{topItems.map((item, index) => (
							<Item
								key={item.title}
								item={item}
								isLast={index === topItems.length - 1}
							/>
						))}
					</div>
					<DashedLine
						orientation="horizontal"
						className="container max-w-7xl scale-x-110"
					/>

					<div className="container relative grid max-w-7xl md:grid-cols-3">
						{bottomItems.map((item, index) => (
							<Item
								key={item.title}
								item={item}
								isLast={index === bottomItems.length - 1}
								className="md:pb-0"
							/>
						))}
					</div>
				</div>
				<DashedLine
					orientation="horizontal"
					className="container max-w-7xl scale-x-110"
				/>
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
				"relative flex flex-col justify-between px-0 py-6 md:px-6 md:py-8",
				className,
				item.className,
			)}
		>
			<div className="title-container text-balance">
				<h3 className="inline font-semibold">{item.title} </h3>
				<span className="text-muted-foreground"> {item.description}</span>
			</div>

			{item.fade.includes("bottom") && (
				<div className="absolute inset-0 z-10 bg-linear-to-t from-muted/80 via-transparent to-transparent md:hidden" />
			)}
			{item.images.length > 4 ? (
				<div className="relative overflow-hidden">
					<div className="flex flex-col gap-5">
						<div className="flex translate-x-4 justify-end gap-5">
							{item.images.slice(0, 4).map((image, index) => (
								<div
									key={`${image.src}-${index}`}
									className="grid aspect-square size-16 place-items-center rounded-2xl bg-background p-2 lg:size-20"
								>
									<Image
										src={image.src}
										alt={image.alt}
										width={image.width}
										height={image.height}
										className="object-contain object-left-top"
									/>
									<div className="absolute inset-y-0 right-0 z-10 w-16 bg-linear-to-l from-muted/80 to-transparent" />
								</div>
							))}
						</div>
						<div className="flex -translate-x-4 gap-5">
							{item.images.slice(4).map((image, index) => (
								<div
									key={`${image.src}-${index}`}
									className="grid aspect-square size-16 place-items-center rounded-2xl bg-background lg:size-20"
								>
									<Image
										src={image.src}
										alt={image.alt}
										width={image.width}
										height={image.height}
										className="object-contain object-left-top"
									/>
									<div className="absolute inset-y-0 bottom-0 left-0 z-10 w-14 bg-linear-to-r from-muted to-transparent" />
								</div>
							))}
						</div>
					</div>
				</div>
			) : (
				<div className="image-container grid grid-cols-1 gap-4">
					{item.images.map((image, index) => (
						<Image
							key={`${image.src}-${index}`}
							src={image.src}
							alt={image.alt}
							width={image.width}
							height={image.height}
							className="object-contain object-left-top"
						/>
					))}
				</div>
			)}

			{!isLast && (
				<>
					<DashedLine
						orientation="vertical"
						className="absolute top-0 right-0 max-md:hidden"
					/>
					<DashedLine
						orientation="horizontal"
						className="absolute inset-x-0 bottom-0 md:hidden"
					/>
				</>
			)}
		</div>
	);
}
