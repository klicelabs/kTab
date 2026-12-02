import { SearchDemo } from "../demo/search-demo";

export function SearchSection() {
	return (
		<section
			id="search"
			className="landing-tile-dark landing-section"
			aria-labelledby="search-title"
		>
			<div className="v2-split container">
				<div className="v2-split-copy">
					<p className="landing-eyebrow text-white/50">Search</p>
					<h2 id="search-title" className="landing-title mt-5 text-white">
						Find it in a few letters.
					</h2>
					<p className="landing-lede mt-5 max-w-[38ch] text-white/65">
						Saved pages and the web share one field. Type, recognize, open. No
						detour through a search engine.
					</p>
					<p className="mt-6 max-w-[36ch] text-[14px] text-white/45 leading-relaxed">
						Results are ranked as you type, and the page you want is usually the
						first one.
					</p>
				</div>

				<div className="v2-split-demo">
					<SearchDemo />
				</div>
			</div>
		</section>
	);
}
