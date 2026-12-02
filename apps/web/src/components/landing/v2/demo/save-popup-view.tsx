import { Check, X } from "lucide-react";

import { FOLDERS } from "./data";

/**
 * The save popup itself: header, title field, folder chips and the action. It
 * renders from props only, so the interactive demo and the product video drive
 * the exact same surface instead of keeping two copies of the markup.
 */
export function SavePopupView({
	folder,
	saved,
	press,
	onPick,
	onSave,
	onClose,
	className,
	style,
}: {
	folder: string;
	saved: boolean;
	/** Pressed state for the video scenes, which have no pointer of their own. */
	press?: "folder" | "action";
	onPick?: (name: string) => void;
	onSave?: () => void;
	onClose?: () => void;
	className?: string;
	style?: React.CSSProperties;
}) {
	return (
		<div
			className={`v2-save-popup ktab-squircle${className ? ` ${className}` : ""}`}
			style={style}
		>
			<div className="v2-save-head">
				<span className="v2-save-appicon ktab-squircle">
					{/* biome-ignore lint/performance/noImgElement: captured favicon */}
					<img
						src="/landing/assets/apps/apple.png"
						alt=""
						aria-hidden
						draggable={false}
					/>
				</span>
				<div className="min-w-0">
					<p className="font-semibold text-[13px] text-white">Save to kTab</p>
					<p className="truncate text-[11px] text-white/50">apple.com</p>
				</div>
				<button
					type="button"
					aria-label="Close"
					className="v2-save-close"
					onClick={onClose}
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
						onClick={() => onPick?.(item.name)}
						aria-pressed={folder === item.name}
						className="v2-save-folder"
						data-active={folder === item.name ? "true" : undefined}
						data-pressed={
							press === "folder" && folder === item.name ? "true" : undefined
						}
					>
						{item.name}
					</button>
				))}
			</div>

			<button
				type="button"
				onClick={onSave}
				className="v2-save-action ktab-squircle"
				data-saved={saved ? "true" : undefined}
				data-pressed={press === "action" ? "true" : undefined}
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
		</div>
	);
}
