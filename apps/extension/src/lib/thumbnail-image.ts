/**
 * Card-scale stored thumbnails.
 *
 * A capture is a full-viewport screenshot: captureVisibleTab photographs the
 * visible surface at device resolution (a 3024×1964 JPEG on a retina display
 * before the quality pass). The dashboard paints that image inside a card whose
 * width tops out at 196 CSS px, so storing the screenshot verbatim buys nothing
 * and costs a lot — tens of megapixels decoded per new tab, which is the ~1.5 s
 * in which thumbnails visibly "load again" on every open, plus hundreds of MB
 * of decoded bitmaps.
 *
 * Two entry points, because the two callers live in different worlds:
 * - `cardScaleDataUrl` runs wherever a capture is persisted (the service worker
 *   included): createImageBitmap + OffscreenCanvas, no DOM. It is applied on
 *   WRITE, so a new capture is stored at card scale from the first read.
 * - `shrinkThumbnail` is the page-only repair for captures stored before that
 *   rule existed: Image + canvas, re-encoded once under the same key.
 *
 * Anything unreadable, already card-scale, or not a data: image URL returns the
 * input untouched (write) or null (repair), so the caller keeps working bytes.
 */

/** Still ~2.6× the largest card (196 CSS px at 2× DPR). */
export const THUMBNAIL_MAX_WIDTH = 512;

/** Screenshots are opaque and already lossy; this is the compact fit. */
const THUMBNAIL_JPEG_QUALITY = 0.82;

/**
 * Cheap pre-filter for the repair path: a card-scale capture is tens of KB of
 * base64, so a shorter payload is already compact and is never decoded.
 */
const THUMBNAIL_COMPACT_MIN_CHARS = 120_000;

/** Only data: image payloads are ours to re-encode. */
const DATA_IMAGE_URL = /^data:image\/(?:png|jpe?g|webp|avif|gif);/i;

/** True when a stored payload may still be a full-viewport capture. */
export function isOversizedThumbnail(
	dataUrl: string | null | undefined,
): dataUrl is string {
	return (
		typeof dataUrl === "string" &&
		dataUrl.length >= THUMBNAIL_COMPACT_MIN_CHARS &&
		DATA_IMAGE_URL.test(dataUrl)
	);
}

/** Card-scale geometry for a decoded source; height follows the aspect. */
function cardScaleSize(
	width: number,
	height: number,
): { width: number; height: number } {
	return {
		width: THUMBNAIL_MAX_WIDTH,
		height: Math.max(1, Math.round((height / width) * THUMBNAIL_MAX_WIDTH)),
	};
}

/** Base64 → Blob without FileReader (service workers do not have one). */
function dataUrlToBlob(dataUrl: string): Blob | null {
	const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUrl);
	if (!match) return null;
	try {
		const binary = atob(match[2]);
		const bytes = new Uint8Array(binary.length);
		for (let index = 0; index < binary.length; index += 1) {
			bytes[index] = binary.charCodeAt(index);
		}
		return new Blob([bytes], { type: match[1] });
	} catch {
		return null;
	}
}

/** Blob → data URL without FileReader, chunked so btoa never sees a huge arg. */
async function blobToDataUrl(blob: Blob): Promise<string> {
	const bytes = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	const chunk = 0x8000;
	for (let index = 0; index < bytes.length; index += chunk) {
		binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
	}
	return `data:image/jpeg;base64,${btoa(binary)}`;
}

/** The subset of a 2D context this module uses, shared by both canvas kinds. */
interface Canvas2D {
	drawImage(
		image: CanvasImageSource,
		dx: number,
		dy: number,
		dw: number,
		dh: number,
	): void;
}

/**
 * A DOM canvas when a document exists (the page), an OffscreenCanvas otherwise
 * (the service worker). The order matters: pages already have a canvas and some
 * runtimes expose an OffscreenCanvas whose 2D context is unavailable.
 */
function createCanvas(
	width: number,
	height: number,
): OffscreenCanvas | HTMLCanvasElement | null {
	if (
		typeof document !== "undefined" &&
		typeof document.createElement === "function"
	) {
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		return canvas;
	}
	if (typeof OffscreenCanvas !== "undefined") {
		return new OffscreenCanvas(width, height);
	}
	return null;
}

/** JPEG at card quality, whichever canvas kind the environment provided. */
async function encodeCardCanvas(
	canvas: OffscreenCanvas | HTMLCanvasElement,
): Promise<string> {
	if (
		typeof OffscreenCanvas !== "undefined" &&
		canvas instanceof OffscreenCanvas
	) {
		const compact = await canvas.convertToBlob({
			type: "image/jpeg",
			quality: THUMBNAIL_JPEG_QUALITY,
		});
		return blobToDataUrl(compact);
	}
	return (canvas as HTMLCanvasElement).toDataURL(
		"image/jpeg",
		THUMBNAIL_JPEG_QUALITY,
	);
}

/**
 * Re-encode one capture at card scale, for the WRITE path.
 *
 * Worker-safe and total: it never throws, and returns the original payload
 * whenever the platform cannot decode/encode it (no createImageBitmap, no
 * canvas, unreadable bytes), so a capture is always persistable.
 */
export async function cardScaleDataUrl(dataUrl: string): Promise<string> {
	if (!dataUrl || !DATA_IMAGE_URL.test(dataUrl)) return dataUrl;
	if (typeof createImageBitmap !== "function") return dataUrl;
	const blob = dataUrlToBlob(dataUrl);
	if (!blob) return dataUrl;
	let bitmap: ImageBitmap | null = null;
	try {
		bitmap = await createImageBitmap(blob);
		const { width, height } = bitmap;
		if (width <= THUMBNAIL_MAX_WIDTH || height <= 0) return dataUrl;
		const size = cardScaleSize(width, height);
		const canvas = createCanvas(size.width, size.height);
		if (!canvas) return dataUrl;
		const context = canvas.getContext("2d") as Canvas2D | null;
		if (!context) return dataUrl;
		context.drawImage(bitmap, 0, 0, size.width, size.height);
		return await encodeCardCanvas(canvas);
	} catch {
		// Best-effort: an unreadable capture is stored as captured.
		return dataUrl;
	} finally {
		bitmap?.close();
	}
}

/**
 * Re-encode one stored thumbnail at card scale (page only). Returns null when
 * the bytes are already compact, unreadable, or would not actually shrink — the
 * caller then keeps whatever storage holds.
 */
export async function shrinkThumbnail(
	dataUrl: string | null | undefined,
): Promise<string | null> {
	if (!isOversizedThumbnail(dataUrl)) return null;
	if (typeof document === "undefined" || typeof Image === "undefined")
		return null;
	try {
		const image = new Image();
		image.src = dataUrl;
		await image.decode();
		const width = image.naturalWidth;
		const height = image.naturalHeight;
		if (width <= THUMBNAIL_MAX_WIDTH || height <= 0) return null;

		const size = cardScaleSize(width, height);
		const canvas = createCanvas(size.width, size.height);
		if (!canvas) return null;
		const context = canvas.getContext("2d") as Canvas2D | null;
		if (!context) return null;
		context.drawImage(image, 0, 0, size.width, size.height);
		const compact = await encodeCardCanvas(canvas);
		return compact.length < dataUrl.length ? compact : null;
	} catch {
		return null;
	}
}
