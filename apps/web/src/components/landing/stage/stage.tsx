"use client";

import { cn } from "@ktab/ui/lib/utils";
import {
	type CSSProperties,
	type ReactNode,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

export interface StageProps {
	/** Design-space width. The scene is authored at this exact size. */
	width: number;
	/** Design-space height. */
	height: number;
	/** Pre-measure scale guess (SSR). Defaults to 1. */
	initialScale?: number;
	className?: string;
	/** Scaled content. Rendered in an absolutely positioned design-space box. */
	children: ReactNode;
	/** Set on the outer box. */
	style?: CSSProperties;
	ariaLabel?: string;
	ref?: (node: HTMLDivElement | null) => void;
}

/**
 * Scale-to-fit stage for product illustrations.
 *
 * Demos are authored in a fixed design space and uniformly scaled to their
 * container, so composition never reflows: type, crops and choreography stay
 * pixel-planned at every viewport. The outer box reserves its height with an
 * aspect ratio; the scene mounts at `initialScale` and is corrected in a
 * layout effect, before first paint.
 */
export function Stage({
	width,
	height,
	initialScale = 1,
	className,
	children,
	style,
	ariaLabel,
	ref,
}: StageProps) {
	const boxRef = useRef<HTMLDivElement | null>(null);
	const [scale, setScale] = useState(initialScale);

	const setRefs = useCallback(
		(node: HTMLDivElement | null) => {
			boxRef.current = node;
			if (ref) ref(node);
		},
		[ref],
	);

	useLayoutEffect(() => {
		const box = boxRef.current;
		if (!box) return;
		const measure = () => {
			const next = box.clientWidth / width;
			setScale((prev) => (Math.abs(prev - next) < 0.001 ? prev : next));
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(box);
		return () => observer.disconnect();
	}, [width]);

	return (
		<div
			ref={setRefs}
			{...(ariaLabel ? { role: "img", "aria-label": ariaLabel } : {})}
			className={cn("relative w-full overflow-hidden", className)}
			style={{ ...style, aspectRatio: `${width} / ${height}` }}
		>
			<div
				aria-hidden
				className="absolute top-0 left-0 origin-top-left"
				style={{
					width,
					height,
					transform: `scale(${scale})`,
				}}
			>
				{children}
			</div>
		</div>
	);
}

/**
 * Mount gate that waits one frame. Scripted demos use it so their first
 * transition can run from the poster state instead of jumping.
 */
export function useStageReady() {
	const [ready, setReady] = useState(false);
	useEffect(() => {
		const frame = requestAnimationFrame(() => setReady(true));
		return () => cancelAnimationFrame(frame);
	}, []);
	return ready;
}
