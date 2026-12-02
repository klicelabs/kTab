"use client";

import { useEffect, useState } from "react";

import {
	BROWSER_NAMES,
	type BrowserId,
	type ResolvedBrowser,
	resolveBrowser,
} from "@/lib/browser";
import { GITHUB_URL } from "@/lib/install";

/**
 * One install label for the whole landing site. Detection runs in an effect so
 * the server and the first client paint agree; the fallback is the honest,
 * browser-neutral label. Store listings are not live, so every destination is
 * the public repository.
 */
export function useBrowserCta() {
	const [resolved, setResolved] = useState<ResolvedBrowser | null>(null);

	useEffect(() => {
		setResolved(resolveBrowser());
	}, []);

	const browser: BrowserId | null =
		resolved?.selected === "chrome" ||
		resolved?.selected === "firefox" ||
		resolved?.selected === "edge"
			? resolved.selected
			: null;

	return {
		browser,
		label: browser
			? `Install kTab for ${BROWSER_NAMES[browser]}`
			: "Install kTab",
		href: GITHUB_URL,
	};
}

/**
 * The navbar's compact action. It shares the hero's destination but is a
 * different, browser-neutral object: no brand mark, tighter padding and a
 * smaller type step, so it reads as the persistent action rather than a
 * second hero button.
 */
export function NavCtaLink({
	className = "landing-cta-compact",
	onClick,
}: {
	className?: string;
	onClick?: () => void;
}) {
	return (
		<a
			href={GITHUB_URL}
			target="_blank"
			rel="noreferrer"
			onClick={onClick}
			className={className}
		>
			Get kTab
		</a>
	);
}

/** The flat ink pill used by the hero and the Free plan. */
export function InstallCtaLink({
	className = "landing-cta",
	onClick,
}: {
	className?: string;
	onClick?: () => void;
}) {
	const { browser, label, href } = useBrowserCta();

	return (
		<a
			href={href}
			target="_blank"
			rel="noreferrer"
			onClick={onClick}
			className={className}
		>
			{browser ? (
				// biome-ignore lint/performance/noImgElement: bundled brand mark, fixed size
				<img
					src={`/logos/${browser}.svg`}
					alt=""
					width={16}
					height={16}
					className="size-4"
					draggable={false}
				/>
			) : null}
			<span>{label}</span>
		</a>
	);
}
