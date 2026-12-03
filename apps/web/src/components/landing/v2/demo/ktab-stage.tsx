"use client";

import { cn } from "@ktab/ui/lib/utils";
import {
	HERO_TEXT_SHADOW,
	KtabCardTile,
	type KtabFolderPillItem,
	KtabFolderTile,
	KtabSearchField,
	KtabToolbarPill,
	wallpaperText,
} from "@ktab/ui/product";
import { Search } from "lucide-react";
import {
	type CSSProperties,
	type ReactNode,
	type Ref,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { type DemoApp, type DemoFolder, FOLDERS, PINNED } from "./data";
import {
	folderCardPreviews,
	folderIconPreviews,
	folderItemCount,
	IconAppBody,
	STAGE_APPEARANCE,
	type StageAppearance,
} from "./stage-kit";

/** The extension's canvas. Everything inside keeps these exact pixels. */
export const STAGE_WIDTH = 1440;
export const STAGE_HEIGHT = 900;

interface StageFrameProps {
	appearance: StageAppearance;
	stageRef?: Ref<HTMLDivElement>;
	className?: string;
	decorative?: boolean;
	children: ReactNode;
}

/**
 * The only scaling in the stage. The canvas stays 1440x900 at real product
 * sizes and a single wrapper transform fits it to the page, so no component
 * needs container units or a per-element size.
 */
export function StageFrame({
	appearance,
	stageRef,
	className,
	decorative = false,
	children,
}: StageFrameProps) {
	const { frameRef, scale } = useStageScale();

	return (
		<div ref={frameRef} className="ktab-stage-frame">
			<div
				ref={stageRef}
				aria-hidden={decorative || undefined}
				data-ktab-corner={appearance.cornerScale}
				className={cn(
					"ktab-stage",
					appearance.resolvedDark && "dark",
					className,
				)}
				style={{ transform: `scale(${scale})` }}
			>
				{children}
			</div>
		</div>
	);
}

/** Frame width / 1440, measured before paint and kept in sync on resize. */
function useStageScale() {
	const frameRef = useRef<HTMLDivElement>(null);
	const [scale, setScale] = useState(1);

	useLayoutEffect(() => {
		const frame = frameRef.current;
		if (!frame) return;

		const update = () => {
			const width = frame.clientWidth;
			if (width > 0) setScale(width / STAGE_WIDTH);
		};
		update();

		const observer = new ResizeObserver(update);
		observer.observe(frame);
		return () => observer.disconnect();
	}, []);

	return { frameRef, scale };
}

interface StageWallpaperProps {
	src: string;
}

export function StageWallpaper({ src }: StageWallpaperProps) {
	return (
		<>
			{/* biome-ignore lint/performance/noImgElement: bundled wallpaper */}
			<img
				src={src}
				alt=""
				aria-hidden
				draggable={false}
				className="ktab-stage-wallpaper"
			/>
			<div className="ktab-stage-veil" />
		</>
	);
}

interface StageToolbarProps {
	appearance: StageAppearance;
	folders: readonly { id: string; name: string }[];
	activeId: string;
	onSelectFolder?: (id: string) => void;
}

/** The real folder pill in the real 56px toolbar lane. */
export function StageToolbar({
	appearance,
	folders,
	activeId,
	onSelectFolder,
}: StageToolbarProps) {
	const items: KtabFolderPillItem[] = folders.map((folder) => ({
		id: folder.id,
		name: folder.name,
		active: folder.id === activeId,
	}));

	return (
		<div
			className="speed-dial-app-toolbar"
			data-speed-dial-app-toolbar
			data-material={appearance.isLiquid ? "liquid" : "flat"}
		>
			<div className="flex h-14 items-center justify-center px-[var(--speed-dial-toolbar-gutter)]">
				<KtabToolbarPill
					{...appearance}
					folders={items}
					activeId={activeId}
					navigationDirection="forward"
					onSelectFolder={onSelectFolder ?? (() => {})}
					overflow={{
						folders: [],
						activeId,
						onSelectFolder: onSelectFolder ?? (() => {}),
						onAddFolder: () => "",
					}}
					className="pointer-events-auto"
				/>
			</div>
		</div>
	);
}

/** Clock / date readout, using the extension's own wallpaper text ladder. */
export function StageClock({ time, date }: { time: string; date: string }) {
	return (
		<div className="clock-widget flex flex-col items-center">
			<div className="clock-readout flex flex-col items-center gap-[var(--speed-dial-space-tight)]">
				<span
					className={cn(
						wallpaperText("secondary"),
						"clock-date font-semibold leading-[1.15] tracking-[-0.015em]",
					)}
					style={{ fontSize: 20, textShadow: HERO_TEXT_SHADOW }}
				>
					{date}
				</span>
				<span
					className={cn(
						wallpaperText("primary"),
						"clock-time font-semibold leading-[0.88] tracking-[-0.055em]",
					)}
					style={{
						fontSize: 56,
						fontVariantNumeric: "tabular-nums",
						textShadow: HERO_TEXT_SHADOW,
					}}
				>
					{time}
				</span>
			</div>
		</div>
	);
}

/** The collapsed Search hero, at its default 672px product width. */
export function StageSearch({
	appearance,
	width = 672,
}: {
	appearance: StageAppearance;
	width?: number;
}) {
	return (
		<div className="ktab-stage-search">
			<div style={{ width }} className="max-w-full">
				<KtabSearchField
					{...appearance}
					mode="collapsed"
					placeholder="Search saved pages or the web"
					shortcut="⌘ K"
					icon={<Search aria-hidden className="size-4 shrink-0 opacity-70" />}
				/>
			</div>
		</div>
	);
}

/**
 * The real product grid geometry: `.dial-grid[data-layout]` owns the cell
 * boxes, gaps and icon variables; every tile inside is the shared component.
 */
export function StageIconGrid({
	appearance,
	apps,
	folders = [],
}: {
	appearance: StageAppearance;
	apps: readonly DemoApp[];
	folders?: readonly DemoFolder[];
}) {
	return (
		<div
			className="dial-grid"
			data-layout="icon"
			data-tile="medium"
			style={{
				display: "grid",
				gridTemplateColumns: "repeat(4, var(--icon-cell-w, 104px))",
				gap: "var(--icon-row-gap) var(--icon-column-gap)",
				justifyContent: "center",
			}}
		>
			{folders.map((folder) => (
				<FolderIconCell
					key={`folder-${folder.id}`}
					folder={folder}
					appearance={appearance}
				/>
			))}
			{apps.map((app) => (
				<div key={app.slug} className="dial-cell">
					<KtabCardTile
						variant="icon"
						theme={appearance.isLiquid ? "glass" : "flat"}
						title={app.name}
						url={`https://${app.domain}`}
						iconBody={<IconAppBody app={app} />}
						draggable={false}
						onOpen={(event) => event.preventDefault()}
					/>
				</div>
			))}
		</div>
	);
}

function FolderIconCell({
	folder,
	appearance,
}: {
	folder: DemoFolder;
	appearance: StageAppearance;
}) {
	const count = folderItemCount(folder);
	return (
		<div className="dial-cell dial-icon-folder-cell">
			<KtabFolderTile
				variant="icon"
				name={folder.name}
				itemCount={count}
				iconPreviewCount={count}
				iconPreviews={folderIconPreviews(folder)}
				theme={appearance.isLiquid ? "glass" : "flat"}
				draggable={false}
				onClick={(event) => event.preventDefault()}
			/>
		</div>
	);
}

export function StageCardGrid({
	appearance,
	apps,
	folders = [],
}: {
	appearance: StageAppearance;
	apps: readonly DemoApp[];
	folders?: readonly DemoFolder[];
}) {
	return (
		<div
			className="dial-grid"
			data-layout="card"
			data-tile="medium"
			style={
				{
					display: "grid",
					gridTemplateColumns: "repeat(4, var(--tile-w, 160px))",
					gap: "var(--grid-gap, 22px)",
					justifyContent: "center",
					"--card-height-ratio": "1.12",
				} as CSSProperties
			}
		>
			{folders.map((folder) => (
				<div key={`folder-${folder.id}`} className="dial-cell">
					<KtabFolderTile
						variant="card"
						name={folder.name}
						itemCount={folderItemCount(folder)}
						previews={folderCardPreviews(folder)}
						theme={appearance.isLiquid ? "glass" : "flat"}
						draggable={false}
						onClick={(event) => event.preventDefault()}
					/>
				</div>
			))}
			{apps.map((app) => (
				<div key={app.slug} className="dial-cell">
					<KtabCardTile
						variant="card"
						theme={appearance.isLiquid ? "glass" : "flat"}
						title={app.name}
						url={`https://${app.domain}`}
						favicon={
							// biome-ignore lint/performance/noImgElement: bundled app artwork
							<img
								src={app.icon}
								alt=""
								draggable={false}
								className="favicon h-4 w-4 shrink-0 rounded-full"
							/>
						}
						thumb={
							// biome-ignore lint/performance/noImgElement: bundled page capture
							<img
								src={app.thumb}
								alt=""
								draggable={false}
								className="thumb-media absolute inset-0 size-full object-cover object-center"
							/>
						}
						draggable={false}
						onOpen={(event) => event.preventDefault()}
					/>
				</div>
			))}
		</div>
	);
}

/**
 * A live, vector-built kTab start page composed from the shared product
 * surfaces. The landing supplies data and appearance only; geometry, material
 * and corner behaviour come from `@ktab/ui/product`.
 */
export function KtabStage({
	mode = "icon",
	appearance = STAGE_APPEARANCE,
	wallpaper = "/landing/assets/wallpapers/macos-flow-dark-1920.webp",
	time = "09:41",
	date = "Tuesday, December 2",
	className,
}: {
	mode?: "icon" | "card";
	appearance?: StageAppearance;
	wallpaper?: string;
	time?: string;
	date?: string;
	className?: string;
}) {
	return (
		<StageFrame appearance={appearance} className={className} decorative>
			<StageWallpaper src={wallpaper} />

			<StageToolbar
				appearance={appearance}
				folders={FOLDERS}
				activeId={FOLDERS[0].id}
			/>

			<div className="ktab-stage-stack">
				<div className="ktab-stage-hero">
					<StageClock time={time} date={date} />
					<StageSearch appearance={appearance} />
				</div>

				<div className="ktab-stage-grid-region">
					{mode === "icon" ? (
						<StageIconGrid
							appearance={appearance}
							apps={PINNED}
							folders={FOLDERS}
						/>
					) : (
						<StageCardGrid
							appearance={appearance}
							apps={PINNED.slice(0, 4)}
							folders={FOLDERS}
						/>
					)}
				</div>
			</div>
		</StageFrame>
	);
}
