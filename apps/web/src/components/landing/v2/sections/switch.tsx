import { ProductVideo } from "../video/product-video";

export function SwitchSection() {
	return (
		<section
			id="switch"
			className="landing-section"
			aria-labelledby="switch-title"
		>
			<div className="container">
				<div className="v2-section-head">
					<p className="landing-eyebrow">Switching</p>
					<h2 id="switch-title" className="landing-title mt-5 max-w-[20ch]">
						Every open tab, one keystroke away.
					</h2>
					<p className="landing-lede mt-5 max-w-[54ch]">
						Hold Alt, tap Q, and the tabs you already have open appear as one
						quiet band of pages. Move through them, let go on the one you meant.
					</p>
				</div>

				<div className="mx-auto w-full max-w-[1120px]">
					<ProductVideo
						src="/landing/video/switcher.mp4"
						poster="/landing/video/switcher.webp"
						label="The kTab tab switcher: six open pages in one band, with the selection moving between them."
						aspect="16 / 10"
					/>
				</div>
			</div>
		</section>
	);
}
