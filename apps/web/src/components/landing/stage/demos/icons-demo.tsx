"use client";

import { useState } from "react";
import { FolderIconTile, IconTile, type StageSite } from "../kit";
import { Stage } from "../stage";
import { sleep, useDemoLoop } from "../use-demo-loop";

/* Icon mode: app-style icons for saved sites, and a closed folder
   that hints at what is inside. The loop adds one more site. */

const WIDTH = 560;
const HEIGHT = 240;

const TILES: readonly StageSite[] = [
	{ id: "figma", title: "Figma", domain: "figma.com" },
	{ id: "spotify", title: "Spotify", domain: "spotify.com" },
	{ id: "notion", title: "Notion", domain: "notion.so" },
];

const FOLDER_MINIS: readonly StageSite[] = [
	{ id: "gh", title: "GitHub", domain: "github.com" },
	{ id: "vercel", title: "Vercel", domain: "vercel.com" },
	{ id: "arc", title: "Arc", domain: "arc.net" },
	{ id: "linear", title: "Linear", domain: "linear.app" },
	{ id: "mdn", title: "MDN", domain: "developer.mozilla.org" },
	{ id: "npm", title: "npm", domain: "npmjs.com" },
	{ id: "vite", title: "Vite", domain: "vite.dev" },
	{ id: "wxt", title: "WXT", domain: "wxt.dev" },
];

const NEW_MINI: StageSite = {
	id: "bun",
	title: "Bun",
	domain: "bun.sh",
};

interface IconsState {
	count: number;
}

export function IconsDemo() {
	const [state, setState] = useState<IconsState>({ count: 8 });

	const stageRef = useDemoLoop(async (isCancelled) => {
		setState({ count: 8 });
		await sleep(1500);
		if (isCancelled()) return;
		setState({ count: 9 });
		await sleep(2400);
	});

	const minis = state.count === 9 ? [...FOLDER_MINIS, NEW_MINI] : FOLDER_MINIS;

	return (
		<Stage
			ref={stageRef}
			width={WIDTH}
			height={HEIGHT}
			ariaLabel="Icon mode shows saved sites as app icons; the folder icon previews the pages inside it."
		>
			<div className="absolute inset-0 flex items-center justify-center">
				<div className="flex items-start gap-9">
					{TILES.map((site) => (
						<IconTile key={site.id} site={site} />
					))}
					<FolderIconTile
						label="Dev"
						sites={minis}
						more={state.count > 9 ? state.count - 9 : undefined}
					/>
				</div>
			</div>
		</Stage>
	);
}
