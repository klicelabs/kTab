import { ChevronLeft, Search, Settings2 } from "lucide-react";

import { type DemoApp, type DemoFolder, FOLDERS, PINNED } from "./data";

const TOOLBAR_ITEMS = ["Home", "Work", "Design", "Reading", "Weekly"];

function Favicon({ app, className }: { app: DemoApp; className?: string }) {
	return (
		// biome-ignore lint/performance/noImgElement: captured favicon, fixed tile
		<img
			src={app.icon}
			alt=""
			aria-hidden
			draggable={false}
			className={className}
		/>
	);
}

function FolderTile({ folder }: { folder: DemoFolder }) {
	return (
		<div className="ktab-stage-folder">
			<div
				className="ktab-icon-folder-tile ktab-stage-folder-tile ktab-squircle"
				style={{ ["--icon-size" as string]: "9.4cqw" }}
			>
				<div className="ktab-icon-folder-grid">
					{folder.items.slice(0, 9).map((app) => (
						<span key={app.slug} className="ktab-stage-mini ktab-squircle">
							<Favicon app={app} className="size-full object-contain" />
						</span>
					))}
				</div>
				{folder.overflow ? (
					<span className="ktab-icon-folder-overflow bg-white/22 text-white backdrop-blur-md">
						+{folder.overflow}
					</span>
				) : null}
			</div>
			<span className="ktab-icon-label ktab-stage-label">{folder.name}</span>
		</div>
	);
}

function AppTile({ app }: { app: DemoApp }) {
	return (
		<div className="ktab-stage-app">
			<span className="ktab-icon-tile ktab-stage-app-tile">
				<Favicon app={app} className="size-[72%] object-contain" />
			</span>
			<span className="ktab-icon-label ktab-stage-label">{app.name}</span>
		</div>
	);
}

function Card({ app }: { app: DemoApp }) {
	return (
		<div className="ktab-stage-card">
			<span className="ktab-stage-card-thumb ktab-squircle">
				{/* biome-ignore lint/performance/noImgElement: real capture, fixed card */}
				<img src={app.thumb} alt="" aria-hidden draggable={false} />
				<span className="ktab-card-footer-fade ktab-stage-card-footer">
					<Favicon app={app} className="size-[0.9cqw] min-h-2 min-w-2" />
					<span className="ktab-card-footer-fade-title truncate">
						{app.name}
					</span>
				</span>
			</span>
		</div>
	);
}

/**
 * A live, vector-built kTab start page. Every tile is DOM: favicons, folder
 * grids and card captures stay crisp at any size and inherit the same shape
 * tokens as the extension.
 */
export function KtabStage({
	mode = "icon",
	wallpaper = "/landing/assets/wallpapers/macos-flow-dark-1920.webp",
	time = "09:41",
	date = "Tuesday, December 2",
	className,
}: {
	mode?: "icon" | "card";
	wallpaper?: string;
	time?: string;
	date?: string;
	className?: string;
}) {
	return (
		<div
			className={`ktab-stage ktab-squircle ${className ?? ""}`}
			data-mode={mode}
			aria-hidden="true"
		>
			{/* biome-ignore lint/performance/noImgElement: wallpaper, decorative */}
			<img
				src={wallpaper}
				alt=""
				draggable={false}
				className="ktab-stage-wallpaper"
			/>
			<div className="ktab-stage-veil" />

			<div className="ktab-stage-toolbar">
				<span className="ktab-stage-toolbar-icon">
					<ChevronLeft className="size-[1.2cqw] min-h-3 min-w-3" />
				</span>
				<div className="ktab-stage-folders">
					{TOOLBAR_ITEMS.map((item, index) => (
						<span
							key={item}
							className="ktab-stage-chip"
							data-active={index === 0 ? "true" : undefined}
						>
							{item}
						</span>
					))}
					<span className="ktab-stage-chip">•••</span>
				</div>
				<span className="ktab-stage-toolbar-icon">
					<Settings2 className="size-[1.2cqw] min-h-3 min-w-3" />
				</span>
			</div>

			<div className="ktab-stage-clock">
				<span className="ktab-stage-date">{date}</span>
				<span className="ktab-stage-time">{time}</span>
			</div>

			<div className="ktab-stage-search">
				<Search className="size-[1.5cqw] min-h-3 min-w-3 shrink-0" />
				<span className="truncate">Search or enter a website</span>
				<span className="ktab-stage-key ktab-squircle">⌘</span>
				<span className="ktab-stage-key ktab-squircle">K</span>
			</div>

			{mode === "icon" ? (
				<div className="ktab-stage-dial">
					<div className="ktab-stage-folder-row">
						{FOLDERS.map((folder) => (
							<FolderTile key={folder.id} folder={folder} />
						))}
					</div>
					<div className="ktab-stage-app-row">
						{PINNED.map((app) => (
							<AppTile key={app.slug} app={app} />
						))}
					</div>
				</div>
			) : (
				<div className="ktab-stage-cards">
					{PINNED.slice(0, 6).map((app) => (
						<Card key={app.slug} app={app} />
					))}
				</div>
			)}
		</div>
	);
}
