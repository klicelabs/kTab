import type {
	FormEvent,
	InputHTMLAttributes,
	KeyboardEvent,
	ReactNode,
	Ref,
} from "react";
import { cn } from "../lib/utils";
import { glassForeground } from "./glass";
import { type GlassAppearance, KtabGlassSurface } from "./glass-surface";

export interface KtabSearchFieldProps extends GlassAppearance {
	/** Collapsed launcher or expanded input row. Both use the same material. */
	mode: "collapsed" | "expanded";
	value?: string;
	onChange?: (value: string) => void;
	placeholder: string;
	/** Rendered glyph (search icon or engine logo). Never fetched here. */
	icon?: ReactNode;
	/** Launcher's aria-expanded state. */
	expanded?: boolean;
	/** Template badge shown before the input in expanded mode. */
	badge?: ReactNode;
	/** Clear / close control shown at the end of the row. */
	dismiss?: ReactNode;
	/**
	 * Primary action at the trailing edge (the paper-plane send button in the
	 * extension). The field only places it; the host owns what it submits.
	 */
	send?: ReactNode;
	focused?: boolean;
	/** The collapsed field is hidden while the expanded portal is present. */
	hidden?: boolean;
	className?: string;
	/** Wraps the expanded field (the BorderBeam in the extension). */
	fieldWrapper?: (node: ReactNode) => ReactNode;
	launcherRef?: Ref<HTMLButtonElement>;
	inputRef?: Ref<HTMLInputElement>;
	onLauncherClick?: () => void;
	onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
	onInputKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
	/** Extra combobox semantics owned by the host's search state. */
	inputProps?: InputHTMLAttributes<HTMLInputElement>;
}

/**
 * The unified search field's visual shell. It owns the GlassSurface, the
 * launcher and the input row geometry; query resolution, results and focus
 * orchestration stay in the host. No chrome.*, no stores, no IndexedDB.
 */
export function KtabSearchField({
	mode,
	value = "",
	onChange,
	placeholder,
	icon,
	expanded = false,
	badge,
	dismiss,
	send,
	focused = false,
	hidden = false,
	className,
	fieldWrapper,
	launcherRef,
	inputRef,
	onLauncherClick,
	onSubmit,
	onInputKeyDown,
	inputProps,
	...appearance
}: KtabSearchFieldProps) {
	const surface = (
		<KtabGlassSurface
			variant="hero"
			shape="searchCollapsed"
			className={cn("ktab-search-field", hidden && "invisible", className)}
			{...appearance}
		>
			{mode === "collapsed" ? (
				// The resting bar keeps the whole row: the hit area is its own button
				// (never a button inside a button) so the trailing send action can sit
				// beside it and be reachable from the compact state too.
				<div className="ktab-search-launcher">
					<button
						ref={launcherRef}
						type="button"
						onClick={onLauncherClick}
						aria-label="Search saved pages or the web"
						aria-haspopup="listbox"
						aria-expanded={expanded}
						className={cn(
							"ktab-search-launcher-hit",
							appearance.isLiquid ? glassForeground() : "text-foreground",
						)}
					>
						{icon}
						<span className="min-w-0 flex-1 truncate text-left opacity-65">
							{placeholder}
						</span>
					</button>
					{send}
				</div>
			) : (
				<form className="ktab-search-input-row" onSubmit={onSubmit}>
					{icon}
					{badge}
					<input
						{...inputProps}
						ref={inputRef}
						data-unified-search-input
						type="text"
						// biome-ignore lint/a11y/useAriaPropsForRole: expanded/controls/activedescendant come from inputProps.
						role="combobox"
						value={value}
						onChange={(event) => onChange?.(event.target.value)}
						onKeyDown={onInputKeyDown}
						placeholder={placeholder}
						autoComplete="off"
						autoCapitalize="off"
						spellCheck={false}
						data-focused={focused ? "true" : undefined}
					/>
					{dismiss}
					{send}
				</form>
			)}
		</KtabGlassSurface>
	);
	return mode === "expanded" && fieldWrapper ? fieldWrapper(surface) : surface;
}
