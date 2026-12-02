"use client";

import { LayoutGrid, SquareStack } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { type DemoApp, type DemoFolder, FOLDERS } from "./data";

function Favicon({ app, className }: { app: DemoApp; className?: string }) {
	return (
		// biome-ignore lint/performance/noImgElement: captured favicon
		<img
			src={app.icon}
			alt=""
			aria-hidden
			draggable={false}
			className={className}
		/>
	);
}

function FolderIcon({ folder }: { folder: DemoFolder }) {
	return (
		<div className="v2-folder-open">
			<div className="flex flex-col items-center gap-4">
				<div
					className="ktab-icon-folder-tile ktab-squircle"
					style={{ ["--icon-size" as string]: "clamp(10rem, 16vw, 13rem)" }}
				>
					<div className="ktab-icon-folder-grid">
						{folder.items.slice(0, 9).map((app) => (
							<span key={app.slug} className="ktab-stage-mini">
								<Favicon app={app} className="size-full object-contain" />
							</span>
						))}
					</div>
					{folder.overflow ? (
						<span className="ktab-icon-folder-overflow ktab-stage-overflow">
							+{folder.overflow}
						</span>
					) : null}
				</div>
				<span className="ktab-icon-label font-medium text-[13px]">
					{folder.name}
				</span>
			</div>

			<ul
				className="v2-folder-open-list"
				aria-label={`Links in ${folder.name}`}
			>
				{folder.items.slice(0, 8).map((app) => (
					<li key={app.slug} className="v2-folder-open-row">
						<span className="v2-folder-open-icon ktab-squircle">
							<Favicon app={app} className="size-[72%] object-contain" />
						</span>
						<span className="flex min-w-0 flex-col">
							<span className="truncate font-medium text-[13px] text-white">
								{app.name}
							</span>
							<span className="truncate text-[11px] text-white/60">
								{app.domain}
							</span>
						</span>
					</li>
				))}
				<li className="v2-folder-open-more">
					+ {folder.items.length + (folder.overflow ?? 0) - 8 || 0} more
				</li>
			</ul>
		</div>
	);
}

function FolderCards({ folder }: { folder: DemoFolder }) {
	return (
		<div className="v2-folder-card-grid">
			{folder.items.slice(0, 6).map((app) => (
				<div key={app.slug} className="v2-folder-card">
					<span className="v2-folder-card-thumb ktab-squircle">
						{/* biome-ignore lint/performance/noImgElement: real capture */}
						<img src={app.thumb} alt="" aria-hidden draggable={false} />
						<span className="ktab-card-footer-fade v2-folder-card-footer">
							<Favicon app={app} className="size-3.5" />
							<span className="ktab-card-footer-fade-title truncate">
								{app.name}
							</span>
						</span>
					</span>
				</div>
			))}
		</div>
	);
}

export function FolderExplorer() {
	const [folderId, setFolderId] = useState(FOLDERS[0].id);
	const [mode, setMode] = useState<"icon" | "card">("icon");
	const reduce = useReducedMotion();
	const folder = FOLDERS.find((item) => item.id === folderId) ?? FOLDERS[0];

	return (
		<div className="v2-explorer ktab-squircle">
			<div className="v2-explorer-bar">
				<div className="v2-explorer-tabs">
					{FOLDERS.map((item) => (
						<button
							key={item.id}
							type="button"
							aria-pressed={item.id === folderId}
							onClick={() => setFolderId(item.id)}
							className="v2-explorer-tab"
							data-active={item.id === folderId ? "true" : undefined}
						>
							{item.name}
						</button>
					))}
				</div>

				<div className="v2-mode-switch">
					<button
						type="button"
						onClick={() => setMode("icon")}
						aria-pressed={mode === "icon"}
						className="v2-mode-switch-option"
						data-active={mode === "icon" ? "true" : undefined}
					>
						<LayoutGrid aria-hidden className="size-3.5" />
						Icons
					</button>
					<button
						type="button"
						onClick={() => setMode("card")}
						aria-pressed={mode === "card"}
						className="v2-mode-switch-option"
						data-active={mode === "card" ? "true" : undefined}
					>
						<SquareStack aria-hidden className="size-3.5" />
						Cards
					</button>
				</div>
			</div>

			<div className="v2-explorer-stage ktab-squircle">
				{/* biome-ignore lint/performance/noImgElement: decorative wallpaper */}
				<img
					src="/landing/assets/wallpapers/macos-flow-dark-1920.webp"
					alt=""
					draggable={false}
					className="v2-explorer-wallpaper"
				/>
				<div className="v2-explorer-veil" />

				<div className="v2-explorer-content">
					<AnimatePresence mode="wait" initial={false}>
						<motion.div
							key={`${folder.id}-${mode}`}
							initial={reduce ? false : { opacity: 0, scale: 0.97 }}
							animate={{ opacity: 1, scale: 1 }}
							exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
							transition={{
								duration: reduce ? 0 : 0.26,
								ease: [0.16, 1, 0.3, 1],
							}}
							className="flex w-full items-center justify-center"
						>
							{mode === "icon" ? (
								<FolderIcon folder={folder} />
							) : (
								<div className="v2-expanded-folder">
									<FolderCards folder={folder} />
								</div>
							)}
						</motion.div>
					</AnimatePresence>
				</div>

				<p className="v2-explorer-caption">
					{folder.name} · {folder.items.length + (folder.overflow ?? 0)} links
				</p>
			</div>
		</div>
	);
}
