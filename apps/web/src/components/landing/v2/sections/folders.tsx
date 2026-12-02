import { FolderExplorer } from "../demo/folder-explorer";

export function FoldersSection() {
	return (
		<section
			id="folders"
			className="landing-section landing-tile-parchment"
			aria-labelledby="folders-title"
		>
			<div className="container">
				<div className="v2-section-head">
					<p className="landing-eyebrow">Folders</p>
					<h2 id="folders-title" className="landing-title mt-5 max-w-[16ch]">
						One folder, two ways to see it.
					</h2>
					<p className="landing-lede mt-5 max-w-[54ch]">
						Icon mode keeps a whole folder in one small square. Card mode shows
						the page itself. Same folder, same order, your choice.
					</p>
				</div>

				<FolderExplorer />
			</div>
		</section>
	);
}
