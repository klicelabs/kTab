import { ProductVideo } from "../video/product-video";

export function SaveSection() {
	return (
		<section id="save" className="landing-section" aria-labelledby="save-title">
			<div className="v2-split v2-split-reverse container">
				<div className="v2-split-copy">
					<p className="landing-eyebrow">Saving</p>
					<h2 id="save-title" className="landing-title mt-5">
						Save without leaving the page.
					</h2>
					<p className="landing-lede mt-5 max-w-[40ch]">
						One key opens a small, quiet panel: a title, a folder, done. The
						page you were reading keeps its place.
					</p>
					<p className="mt-6 max-w-[36ch] text-[14px] text-muted-foreground leading-relaxed">
						Pick the folder it belongs to, and the page is on your start page
						before the tab even closes.
					</p>
				</div>

				<div className="v2-split-demo">
					<ProductVideo
						src="/landing/video/save.mp4"
						poster="/landing/video/save.webp"
						label="Saving the Apple homepage to the Reading folder with kTab: the popup, the folder choice and the confirmation."
						aspect="20 / 23"
					/>
				</div>
			</div>
		</section>
	);
}
