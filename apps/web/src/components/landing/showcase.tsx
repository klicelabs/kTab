import { cn } from "@ktab/ui/lib/utils";
import { Check } from "lucide-react";

import { AppearanceDemo } from "./appearance-demo";
import { DashboardDemo } from "./dashboard-demo";
import { SectionHeading } from "./section-heading";
import { TabSwitcherDemo } from "./tab-switcher-demo";

const SWITCHER_POINTS = [
	"One keystroke, every open tab",
	"Arrow keys move, Enter switches",
	"Escape returns you exactly where you were",
] as const;

export function ProductShowcase() {
	return (
		<section
			id="product"
			aria-labelledby="product-title"
			className="scroll-mt-24 py-[var(--landing-section-gap)]"
		>
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)]">
				<SectionHeading
					id="product-title"
					eyebrow="The dashboard"
					title="Every tab opens on a page that already knows you."
					description="The same dashboard the extension renders: real cards, real folders, direct manipulation. Try it — drag a card, switch the view, open a folder."
				/>

				<div className="mt-12 sm:mt-14">
					<DashboardDemo />
				</div>

				<div className="mt-16 grid items-center gap-8 lg:mt-24 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
					<div>
						<p className="font-medium text-[11px] text-muted-foreground uppercase tracking-[0.16em]">
							Switching
						</p>
						<h3 className="mt-3 text-balance font-semibold text-[clamp(1.5rem,2.4vw,2.1rem)] leading-[1.12] tracking-[-0.025em]">
							When a tab is buried, Alt&nbsp;Q finds it.
						</h3>
						<p className="mt-4 max-w-[26rem] text-pretty text-[14.5px] text-muted-foreground leading-[1.6]">
							A single shortcut over any page opens every tab in one list.
							Keyboard-first, ordered the way you last touched them — no hunting
							through a strip of favicons.
						</p>
						<ul className="mt-6 flex flex-col gap-2.5">
							{SWITCHER_POINTS.map((point) => (
								<li
									key={point}
									className="flex items-start gap-2.5 text-[13.5px] text-foreground/85"
								>
									<span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06]">
										<Check aria-hidden className="size-2.5" strokeWidth={3} />
									</span>
									{point}
								</li>
							))}
						</ul>
					</div>

					<TabSwitcherDemo />
				</div>
			</div>
		</section>
	);
}

export function CustomizeSection() {
	return (
		<section
			id="customize"
			aria-labelledby="customize-title"
			className="scroll-mt-24 py-[var(--landing-section-gap)]"
		>
			<div className="mx-auto w-full max-w-[var(--landing-container)] px-[var(--landing-gutter)]">
				<div className="grid gap-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:items-start lg:gap-14">
					<div className="lg:sticky lg:top-28">
						<SectionHeading
							id="customize-title"
							align="start"
							eyebrow="Customize"
							title="Made yours in three moves."
							description="A bundled wallpaper, a glass intensity, a corner scale. The defaults are already composed — the controls exist so the page can feel like your desk, not ours."
						/>
						<p className="mt-6 hidden max-w-[26rem] text-pretty text-[12.5px] text-muted-foreground leading-[1.6] lg:block">
							Every option below applies to the live preview with the
							extension&apos;s own tokens — nothing on this page is a mockup of
							a setting that does not exist.
						</p>
					</div>

					<div className={cn("min-w-0")}>
						<AppearanceDemo />
					</div>
				</div>
			</div>
		</section>
	);
}
