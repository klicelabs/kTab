"use client";

import { cn } from "@ktab/ui/lib/utils";
import useEmblaCarousel, {
	type UseEmblaCarouselType,
} from "embla-carousel-react";
import {
	type ComponentProps,
	createContext,
	useContext,
	useEffect,
} from "react";

/**
 * Carousel — the shadcn/ui carousel (embla-carousel based), adapted to kTab.
 *
 * Per D7 the carousel is the one component shadcn owns, because beUI has no
 * equivalent. What changed on the way in is only what this product demands:
 * no hard-coded borders, radii, shadows or colors (the caller's tokens decide),
 * no autoplay — nothing here moves on a timer — and only the parts the app
 * uses are exported. Arrows are the caller's business: a launcher rail does
 * not grow chrome, so this stays the mechanism and never the design.
 */

/** The embla API, or undefined before the carousel is ready. */
export type CarouselApi = UseEmblaCarouselType[1];
type CarouselContextValue = {
	carouselRef: ReturnType<typeof useEmblaCarousel>[0];
	api: CarouselApi;
};

const CarouselContext = createContext<CarouselContextValue | null>(null);

/** The embla API for the enclosing carousel, or null outside one. */
export function useCarouselApi(): CarouselApi {
	return useContext(CarouselContext)?.api;
}

export interface CarouselProps extends ComponentProps<"div"> {
	/** Embla options: align, containScroll, duration, loop, … */
	opts?: Parameters<typeof useEmblaCarousel>[0];
	/** Receives the API once it exists, for stepping from the host's keyboard. */
	setApi?: (api: CarouselApi) => void;
}

export function Carousel({
	opts,
	setApi,
	className,
	children,
	...props
}: CarouselProps) {
	const [carouselRef, api] = useEmblaCarousel(opts);
	useEffect(() => {
		if (api) setApi?.(api);
	}, [api, setApi]);

	return (
		<CarouselContext.Provider value={{ carouselRef, api }}>
			{/* No role, no roledescription: this is a scrolling rail inside a nav that
			    already names it. Announcing "carousel" would promise controls the
			    rail does not have. */}
			<section
				data-slot="carousel"
				className={cn("relative min-w-0 max-w-full", className)}
				{...props}
			>
				{children}
			</section>
		</CarouselContext.Provider>
	);
}

export function CarouselContent({ className, ...props }: ComponentProps<"ul">) {
	const context = useContext(CarouselContext);
	if (!context) throw new Error("CarouselContent must be used within Carousel");
	return (
		// Embla owns the VIEWPORT (this wrapper): it is the node whose overflow
		// it hides, and its first child is the track it transforms. Attaching the
		// ref to the track instead leaves the carousel inoperative.
		<div
			ref={context.carouselRef}
			data-slot="carousel-viewport"
			className="min-w-0 max-w-full overflow-hidden"
		>
			{/* A list, not a div belt: a rail of items is a list, and its items are
			    the list items (each announced as one slide). */}
			<ul
				data-slot="carousel-content"
				className={cn("m-0 flex list-none p-0", className)}
				{...props}
			/>
		</div>
	);
}

export function CarouselItem({ className, ...props }: ComponentProps<"li">) {
	return (
		<li
			aria-roledescription="slide"
			data-slot="carousel-item"
			className={cn("min-w-0 shrink-0 grow-0 basis-auto", className)}
			{...props}
		/>
	);
}
