/**
 * The landing surface is carried by full-bleed colour changes only, so there
 * is no per-section wash any more. The component stays as the named seam so
 * section code (and the legal pages) keep one import instead of a bare null.
 */
export function SectionWash(_props: { variant?: "soft" | "warm" } = {}) {
	return null;
}
