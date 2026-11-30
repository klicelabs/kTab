import { GITHUB_URL } from "@/lib/install";

/**
 * A quiet, single-line footer. The landing keeps only the hero and the
 * feature bento, so the page's chrome stays as small as its content.
 */
export function SiteFooter() {
	return (
		<footer className="border-white/[0.08] border-t bg-[#0d0d0f]">
			<div className="mx-auto flex w-full max-w-(--landing-container) flex-wrap items-center justify-center gap-x-4 gap-y-2 px-(--landing-gutter) py-8 text-center text-[13px] text-white/50">
				<span className="font-brand font-semibold text-white/80">kTab</span>
				<span>© 2026 klicelabs</span>
				<a
					href={GITHUB_URL}
					target="_blank"
					rel="noreferrer"
					className="transition-colors duration-150 hover:text-white"
				>
					GitHub
				</a>
			</div>
		</footer>
	);
}
