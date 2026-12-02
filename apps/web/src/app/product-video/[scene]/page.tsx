import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SaveScene } from "@/components/landing/v2/video/save-scene";
import { SwitcherScene } from "@/components/landing/v2/video/switcher-scene";

/**
 * The stage for the landing's product clips. Each scene is a pure function of
 * time and is rendered here at 2x, frozen frame by frame by
 * `scripts/render-product-videos.mjs`. The route is never linked and is kept
 * out of search results; it exists so the mp4s can be regenerated from source.
 */
const SCENES = {
	save: SaveScene,
	switcher: SwitcherScene,
} as const;

type Scene = keyof typeof SCENES;

export const metadata: Metadata = {
	title: "Product clip stage",
	robots: { index: false, follow: false },
};

export const dynamicParams = false;

export function generateStaticParams() {
	return Object.keys(SCENES).map((scene) => ({ scene }));
}

export default async function ProductVideoPage({
	params,
}: {
	params: Promise<{ scene: string }>;
}) {
	const { scene } = await params;
	const Scene = SCENES[scene as Scene];
	if (!Scene) notFound();

	return <Scene />;
}
