import { cn } from "@ktab/ui/lib/utils";

/**
 * Every product capture ships as WebP with a lossless PNG beside it. The
 * picture element makes that fallback real; intrinsic dimensions keep the
 * layout stable and prevent upscaling beyond the committed source.
 */
export function LandingImage({
	src,
	alt,
	width,
	height,
	sizes,
	priority = false,
	className,
	wrapperClassName,
}: {
	src: string;
	alt: string;
	width: number;
	height: number;
	sizes?: string;
	priority?: boolean;
	className?: string;
	wrapperClassName?: string;
}) {
	const fallback = src.replace(/\.webp$/, ".png");

	return (
		// biome-ignore lint/performance/noImgElement: WebP with a real PNG fallback, fixed intrinsic size
		<picture className={cn("block", wrapperClassName)}>
			<source srcSet={src} type="image/webp" />
			<img
				src={fallback}
				alt={alt}
				width={width}
				height={height}
				sizes={sizes}
				loading={priority ? "eager" : "lazy"}
				decoding="async"
				className={cn("h-auto max-w-full", className)}
			/>
		</picture>
	);
}
