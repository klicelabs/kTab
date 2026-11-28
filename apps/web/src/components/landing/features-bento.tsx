import { cn } from "@ktab/ui/lib/utils";
import type { ReactNode } from "react";
import { SectionHeading } from "./section-heading";
import { IconsDemo } from "./stage/demos/icons-demo";
import { ImportDemo } from "./stage/demos/import-demo";
import { RestDemo } from "./stage/demos/rest-demo";
import { SaveDemo } from "./stage/demos/save-demo";
import { SearchDemo } from "./stage/demos/search-demo";
import { SwitcherDemo } from "./stage/demos/switcher-demo";

/**
 * The feature bento. Every tile demonstrates one real behavior; the
 * dark tile is the switcher, because dark glass is that feature's
 * actual material.
 */
export function FeaturesBento() {
	return (
		<section
			id="features"
			className="relative scroll-mt-24 py-(--landing-section-gap)"
			aria-labelledby="features-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<SectionHeading
					eyebrow="Features"
					title="Small surface, considered everywhere."
					description="Everything below ships in the extension today."
					id="features-title"
				/>

				<div className="mt-12 grid gap-4 md:grid-cols-3">
					<BentoTile
						className="md:col-span-2"
						title="Save without leaving the page."
						body="Press Alt+Shift+D on any page and it lands on your dashboard."
					>
						<SaveDemo />
					</BentoTile>

					<BentoTile
						title="Cards or icons, one switch."
						body="Icon mode turns saved sites into app-style icons, and folders show a hint of what is inside."
					>
						<IconsDemo />
					</BentoTile>

					<BentoTile
						title="Search that lives on your device."
						body="Titles, URLs, and folder paths match as you type. Ctrl+K opens it anywhere."
					>
						<SearchDemo />
					</BentoTile>

					<BentoTile
						dark
						title="Switch tabs from the keyboard."
						body="A configurable hotkey opens your recent tabs with live previews, always in dark glass."
					>
						<SwitcherDemo />
					</BentoTile>

					<BentoTile
						title="Bring your bookmarks over."
						body="On first run, kTab imports the bookmarks file from Chromium or Firefox and fills in screenshots as you visit."
					>
						<ImportDemo />
					</BentoTile>

					<BentoTile
						className="md:col-span-2"
						title="A moment of quiet."
						body="Rest mode dims everything but the wallpaper, the clock, and one way back."
					>
						<RestDemo />
					</BentoTile>

					<BentoTile title="Keyboard first." bare>
						<ul className="flex flex-col gap-1">
							<ShortcutRow
								keys="Alt + Shift + D"
								label="Save the page you are on"
							/>
							<ShortcutRow keys="Ctrl + K" label="Search your dashboard" />
							<ShortcutRow keys="Alt + Q" label="Jump between tabs" />
						</ul>
						<p className="mt-3 text-[12px] text-muted-foreground">
							Hotkeys are configurable in settings; on macOS the modifier is
							Cmd.
						</p>
					</BentoTile>
				</div>
			</div>
		</section>
	);
}

function BentoTile({
	title,
	body,
	dark,
	bare,
	className,
	children,
}: {
	title: string;
	body?: string;
	dark?: boolean;
	/** Skip the default tile surface: the tile renders plain content. */
	bare?: boolean;
	className?: string;
	children: ReactNode;
}) {
	return (
		<div
			className={cn(
				"ktab-squircle flex flex-col overflow-hidden rounded-(--shape-panel) [--squircle-r:var(--shape-panel-fallback,17px)]",
				dark
					? "bg-[#161616] ring-1 ring-white/[0.08]"
					: "bg-[oklch(0.985_0.001_286)] ring-1 ring-black/[0.07] dark:bg-card dark:ring-white/[0.08]",
				className,
			)}
		>
			<div className={cn("px-6 pt-5", dark ? "pb-4" : "pb-2")}>
				<h3
					className={cn("landing-h3", dark ? "text-white" : "text-foreground")}
				>
					{title}
				</h3>
				{body ? (
					<p
						className={cn(
							"landing-body mt-1.5 max-w-[46ch]",
							dark && "text-white/64",
						)}
					>
						{body}
					</p>
				) : null}
			</div>
			{bare ? (
				<div className="px-6 pt-3 pb-6">{children}</div>
			) : (
				<div className="mt-auto">{children}</div>
			)}
		</div>
	);
}

function ShortcutRow({ keys, label }: { keys: string; label: string }) {
	return (
		<li className="ktab-squircle flex items-center gap-3 rounded-(--shape-control) px-2.5 py-2 transition-colors duration-150 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]">
			<kbd className="ktab-squircle inline-flex h-7 min-w-24 items-center justify-center rounded-[7px] bg-white px-2 font-medium font-mono text-[11px] text-black/70 shadow-[0_2px_0_rgb(0_0_0/0.08)] ring-1 ring-black/[0.09] [--squircle-r:4px] dark:bg-white/[0.08] dark:text-white/80 dark:shadow-none dark:ring-white/[0.12]">
				{keys}
			</kbd>
			<span className="text-[13px] text-muted-foreground">{label}</span>
		</li>
	);
}
