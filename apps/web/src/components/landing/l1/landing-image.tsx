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
	const isWebp = src.endsWith(".webp");
	const fallback = isWebp ? src.replace(/\.webp$/, ".png") : src;

	return (
		<picture className={cn("block", wrapperClassName)}>
			{isWebp ? <source srcSet={src} type="image/webp" /> : null}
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
