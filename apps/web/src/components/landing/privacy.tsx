import { cn } from "@ktab/ui/lib/utils";
import { GITHUB_URL } from "@/lib/install";

const POINTS = [
	{
		title: "On-device by default",
		body: "Your dashboard lives in your browser's local storage. There is no server, no account, and no sync.",
	},
	{
		title: "No ads, no feed, no sponsored tiles",
		body: "The only content on your dashboard is content you saved. There is nothing to scroll forever.",
	},
	{
		title: "Two named exceptions",
		body: "Fetching site icons and screenshots, and searching Pexels wallpapers, which sends only the search query.",
	},
	{
		title: "Zero data collection, declared",
		body: "The Firefox build ships a manifest that declares it collects no data, and the source is public to check.",
	},
] as const;

/**
 * The privacy band — a deliberate dark section in both themes, in the
 * product's graphite ladder. Claims here map to real manifests and docs.
 */
export function Privacy() {
	return (
		<section
			id="privacy"
			className="landing-dark relative scroll-mt-24 py-(--landing-section-gap)"
			aria-labelledby="privacy-title"
		>
			<div className="mx-auto w-full max-w-(--landing-container) px-(--landing-gutter)">
				<div className="flex flex-col items-start gap-4">
					<p className="font-medium text-[13px] text-white/56">Privacy</p>
					<h2 id="privacy-title" className="landing-h2 max-w-[20ch] text-white">
						Nothing to hand over.
					</h2>
					<p className="landing-lede !text-white/64 max-w-[54ch]">
						kTab is local-only. Your dashboard data stays on your device, and
						the extension asks for nothing it does not use.
					</p>
				</div>

				<ul className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-2">
					{POINTS.map((point) => (
						<li key={point.title} className="flex flex-col gap-2.5">
							<div className="flex items-center gap-2.5">
								<span
									aria-hidden
									className="flex size-5 items-center justify-center rounded-full bg-white/[0.09] text-white/80"
								>
									{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
									<svg
										viewBox="0 0 14 14"
										className="size-2.5"
										fill="none"
										stroke="currentColor"
										strokeWidth="2.2"
										strokeLinecap="round"
										strokeLinejoin="round"
									>
										<path d="m2.5 7.5 3 3 6-7" />
									</svg>
								</span>
								<h3 className="landing-h3 text-white">{point.title}</h3>
							</div>
							<p className="max-w-[46ch] text-[15px] text-white/64 leading-relaxed">
								{point.body}
							</p>
						</li>
					))}
				</ul>

				<a
					href={GITHUB_URL}
					target="_blank"
					rel="noreferrer"
					className={cn(
						"mt-14 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 font-medium text-[14px] text-black transition-[transform,opacity] duration-150 ease-out hover:opacity-92 active:scale-[0.97]",
					)}
				>
					Read the source on GitHub
					{/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative icon */}
					<svg
						viewBox="0 0 14 14"
						aria-hidden
						className="size-3.5"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.6"
						strokeLinecap="round"
						strokeLinejoin="round"
					>
						<path d="M7 11V3M3.5 6.5 7 3l3.5 3.5" />
					</svg>
				</a>
			</div>
		</section>
	);
}
