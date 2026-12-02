import { SavePopupDemo } from "../demo/save-popup";

export function SaveSection() {
	return (
		<section
			id="save"
			className="landing-section landing-tile-parchment"
			aria-labelledby="save-title"
		>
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
						Try it. Choose a folder and save this sample page.
					</p>
				</div>

				<div className="v2-split-demo">
					<SavePopupDemo />
				</div>
			</div>
		</section>
	);
}
