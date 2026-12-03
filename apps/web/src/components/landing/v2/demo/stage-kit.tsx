"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import type { ReactNode } from "react";

import type { DemoApp, DemoFolder } from "./data";

/**
 * Everything the landing contributes to a product surface: resolved data plus
 * the appearance values the extension would read from its own stores. The
 * component still owns every pixel of geometry and material.
 */
export interface StageAppearance {
	isLiquid: boolean;
	resolvedDark: boolean;
	prefersContrastMore: boolean;
	cornerScale: string;
}

export const STAGE_APPEARANCE: StageAppearance = {
	isLiquid: true,
	resolvedDark: true,
	prefersContrastMore: false,
	cornerScale: "soft",
};

/**
 * The app-icon silhouette, copied from `IconAppTile` instead of re-drawing a
 * favicon plate: the artwork is opaque, so it covers the neutral face
 * edge-to-edge (`icon-media-full`) and the tile's own squircle clips it.
 */
export function AppIcon({
	app,
	mini = false,
}: {
	app: DemoApp;
	mini?: boolean;
}) {
	return (
		<div
			aria-hidden="true"
			data-mini={mini ? "true" : undefined}
			className={cn(
				"squircle icon-app-tile relative flex shrink-0 items-center justify-center overflow-hidden",
				mini ? "size-full" : "size-[var(--icon-size)]",
			)}
		>
			{/* biome-ignore lint/performance/noImgElement: bundled macOS app artwork */}
			<img
				src={app.icon}
				alt=""
				draggable={false}
				className="icon-media-full absolute inset-0 z-10"
			/>
		</div>
	);
}

/** The `iconBody` slot of `KtabCardTile`: the extension's `IconModeTile`. */
export function IconAppBody({ app }: { app: DemoApp }) {
	return (
		<div className="icon-bookmark-layout flex h-full w-full flex-col items-center">
			<AppIcon app={app} />
			<span className="icon-label">{app.name}</span>
		</div>
	);
}

/** A folder's total item count, including the ones the "+N" badge summarises. */
export function folderItemCount(folder: DemoFolder): number {
	return folder.items.length + (folder.overflow ?? 0);
}

/**
 * The nine icon-mode preview slots, in `iconFolderPreviewSlots` order. Empty
 * slots keep the extension's bare mini tile so the 3x3 rhythm never collapses.
 */
export function folderIconPreviews(folder: DemoFolder): ReactNode[] {
	return Array.from({ length: 9 }, (_, index) => {
		const app = folder.items[index];
		if (!app) {
			return (
				<span
					key={`empty-${index}`}
					aria-hidden="true"
					data-mini="true"
					className="squircle icon-app-tile icon-folder-preview-empty size-full"
				/>
			);
		}
		return (
			<div
				key={`${app.slug}-${index}`}
				className="icon-folder-preview-motion-cell"
			>
				<a
					href={`https://${app.domain}`}
					aria-label={`Open ${app.domain}`}
					className="icon-folder-preview-link"
					onClick={(event) => event.preventDefault()}
				>
					<AppIcon app={app} mini />
				</a>
			</div>
		);
	});
}

/** Card-mode mosaic: four real page captures, or a quiet empty tile. */
export function folderCardPreviews(folder: DemoFolder): ReactNode[] {
	return Array.from({ length: 4 }, (_, index) => {
		const app = folder.items[index];
		if (!app) {
			return (
				<span
					key={`empty-${index}`}
					className={cn(ktabShape("thumbnail"), "bg-white/[0.05]")}
				/>
			);
		}
		return (
			<span
				key={`${app.slug}-${index}`}
				className={cn(
					"relative flex size-full items-center justify-center overflow-hidden",
					ktabShape("thumbnail"),
				)}
			>
				{/* biome-ignore lint/performance/noImgElement: bundled page capture */}
				<img
					src={app.thumb}
					alt=""
					draggable={false}
					className="absolute inset-0 size-full object-cover object-center"
				/>
			</span>
		);
	});
}
