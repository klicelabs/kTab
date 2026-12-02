"use client";

import { Check, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { APPS, FOLDERS } from "./data";

export function SavePopupDemo() {
	const [folder, setFolder] = useState("Work");
	const [saved, setSaved] = useState(false);
	const reduce = useReducedMotion();

	return (
		<div className="v2-save-demo ktab-squircle">
			{/* A dimmed page behind the popup, captured from the real product. */}
			{/* biome-ignore lint/performance/noImgElement: real capture, decorative */}
			<img
				src={APPS.apple.thumb}
				alt=""
				aria-hidden
				draggable={false}
				className="v2-save-backdrop"
			/>
			<div className="v2-save-scrim" />

			<motion.div
				className="v2-save-popup ktab-squircle"
				initial={reduce ? false : { opacity: 0, scale: 0.96, y: 10 }}
				animate={{ opacity: 1, scale: 1, y: 0 }}
				transition={{ duration: reduce ? 0 : 0.42, ease: [0.16, 1, 0.3, 1] }}
			>
				<div className="v2-save-head">
					<span className="v2-save-appicon ktab-squircle">
						{/* biome-ignore lint/performance/noImgElement: captured favicon */}
						<img src={APPS.apple.icon} alt="" aria-hidden draggable={false} />
					</span>
					<div className="min-w-0">
						<p className="font-semibold text-[13px] text-white">Save to kTab</p>
						<p className="truncate text-[11px] text-white/50">apple.com</p>
					</div>
					<button
						type="button"
						aria-label="Close"
						className="v2-save-close"
						onClick={() => setSaved(false)}
					>
						<X aria-hidden className="size-3.5" />
					</button>
				</div>

				<p className="v2-save-title ktab-squircle">MacBook Pro</p>

				<p className="v2-save-label">Save to folder</p>
				<div className="v2-save-folders">
					{FOLDERS.map((item) => (
						<button
							key={item.id}
							type="button"
							onClick={() => {
								setFolder(item.name);
								setSaved(false);
							}}
							aria-pressed={folder === item.name}
							className="v2-save-folder"
							data-active={folder === item.name ? "true" : undefined}
						>
							{item.name}
						</button>
					))}
				</div>

				<button
					type="button"
					onClick={() => setSaved(true)}
					className="v2-save-action ktab-squircle"
					data-saved={saved ? "true" : undefined}
				>
					{saved ? (
						<>
							<Check aria-hidden className="size-3.5" />
							Saved to {folder}
						</>
					) : (
						"Save page"
					)}
				</button>
			</motion.div>
		</div>
	);
}
