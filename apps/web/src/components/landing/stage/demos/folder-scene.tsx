"use client";

import { ktabShape } from "@ktab/ui/lib/shapes";
import { cn } from "@ktab/ui/lib/utils";
import { Check, Folder } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { SiteIcon } from "../kit";

/** One explanatory sequence: a card enters Design, then a nested folder. */
export function FolderScene() {
	const sceneRef = useRef<HTMLDivElement>(null);
	const inView = useInView(sceneRef, { once: true, amount: 0.45 });
	const reducedMotion = useReducedMotion();
	const [nested, setNested] = useState(false);
	const organized = inView || reducedMotion;

	return (
		<div
			ref={sceneRef}
			className="bento-visual relative min-h-[330px] flex-1 overflow-hidden sm:min-h-[360px]"
			role="img"
			aria-label="A Figma card moves into the Design folder, which contains a nested Research folder."
		>
			<div className="absolute inset-x-6 top-5 flex items-center justify-between gap-3 sm:inset-x-8">
				<div className="flex items-center gap-2 text-(--demo-ink-muted) text-[13px]">
					<span className="font-medium text-(--demo-ink)">Dashboard</span>
					<span aria-hidden>/</span>
					<span>Design</span>
				</div>
				<span className="text-(--demo-ink-muted) text-[13px]">8 pages</span>
			</div>

			<div className="absolute inset-x-6 top-16 bottom-6 sm:inset-x-8 sm:top-20">
				<div className="relative h-full">
					<DestinationFolder nested={nested} onNestedChange={setNested} />
					<ReadingFolder />
					<motion.div
						initial={false}
						animate={{
							transform: organized
								? "translate3d(38%, 84px, 0) scale(0.64)"
								: "translate3d(0%, 0px, 0) scale(1)",
							opacity: organized ? 0 : 1,
						}}
						transition={{
							transform: {
								type: "spring",
								duration: reducedMotion ? 0 : 0.65,
								bounce: 0.1,
							},
							opacity: { duration: reducedMotion ? 0 : 0.18, delay: 0.42 },
						}}
						className="folder-drop-card absolute top-0 left-0 z-10 w-[44%] max-w-[190px] origin-top-left"
					>
						<FigmaCard />
					</motion.div>
					<motion.div
						initial={false}
						animate={{ opacity: organized ? 1 : 0 }}
						transition={{ duration: reducedMotion ? 0 : 0.2, delay: 0.48 }}
						className="absolute top-[84px] left-[38%] w-[44%] max-w-[190px] origin-top-left scale-[0.64]"
					>
						<FigmaCard />
					</motion.div>
				</div>
			</div>

			<div className="absolute right-6 bottom-5 left-6 flex items-center justify-between gap-3 sm:right-8 sm:left-8">
				<p className="flex items-center gap-2 text-(--demo-ink-muted) text-[13px]">
					<Check aria-hidden className="size-4 text-[#249a4a]" />
					One gesture. One undo.
				</p>
				<button
					type="button"
					onClick={() => setNested((current) => !current)}
					aria-pressed={nested}
					className={cn(
						"demo-control inline-flex shrink-0 items-center gap-2 px-3 font-medium text-(--demo-ink) text-[13px]",
						ktabShape("control"),
					)}
				>
					<Folder aria-hidden className="size-4" />
					{nested ? "Research inside Design" : "Open Design"}
				</button>
			</div>
		</div>
	);
}

function FigmaCard() {
	return (
		<div className={cn("overflow-hidden bg-[#25232c]", ktabShape("card"))}>
			<div className="flex aspect-[1.55] items-center justify-center bg-[radial-gradient(circle_at_20%_10%,#655475,transparent_62%),#25232c]">
				<SiteIcon domain="figma.com" size={44} />
			</div>
			<div className="flex items-center gap-2 px-3 py-2 text-[12px] text-white">
				<SiteIcon domain="figma.com" size={14} />
				Figma
			</div>
		</div>
	);
}

function DestinationFolder({
	nested,
	onNestedChange,
}: {
	nested: boolean;
	onNestedChange: (nested: boolean) => void;
}) {
	return (
		<div className="absolute top-0 right-0 w-[52%] max-w-[236px]">
			<div
				className={cn(
					"demo-panel relative flex aspect-[1.35] items-center justify-center",
					ktabShape("card"),
				)}
			>
				{nested ? (
					<div className="flex w-[76%] flex-col gap-3">
						<div className="flex items-center gap-2 font-medium text-[13px]">
							<Folder aria-hidden className="size-4 text-(--demo-ink-muted)" />
							Research
						</div>
						<div className="grid grid-cols-3 gap-2">
							{["figma.com", "notion.so", "readwise.io"].map((domain) => (
								<div
									key={domain}
									className={cn(
										"flex aspect-square items-center justify-center bg-(--demo-hover)",
										ktabShape("thumbnail"),
									)}
								>
									<SiteIcon domain={domain} size={24} />
								</div>
							))}
						</div>
					</div>
				) : (
					<div className="grid grid-cols-2 gap-3">
						{["figma.com", "linear.app", "notion.so", "readwise.io"].map(
							(domain) => (
								<SiteIcon key={domain} domain={domain} size={34} />
							),
						)}
					</div>
				)}
			</div>
			<div className="mt-2 flex items-center justify-between gap-2 text-[13px]">
				<span className="font-medium text-(--demo-ink)">
					{nested ? "Design / Research" : "Design"}
				</span>
				<button
					type="button"
					onClick={() => onNestedChange(!nested)}
					className="demo-control px-2 text-(--demo-ink-muted)"
					aria-label={nested ? "Close Research folder" : "Open Research folder"}
				>
					{nested ? "Back" : "Nested folder"}
				</button>
			</div>
		</div>
	);
}

function ReadingFolder() {
	return (
		<div className="absolute bottom-[48px] left-0 hidden w-[39%] max-w-[180px] opacity-70 min-[420px]:block">
			<div
				className={cn(
					"flex aspect-[1.65] items-center justify-center gap-3 bg-(--demo-hover)",
					ktabShape("card"),
				)}
			>
				<SiteIcon domain="notion.so" size={25} />
				<SiteIcon domain="readwise.io" size={25} />
			</div>
			<p className="mt-2 text-(--demo-ink-muted) text-[13px]">Reading</p>
		</div>
	);
}
