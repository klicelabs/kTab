import { Icon } from "@ktab/ui/icons/icon";
import { SETTINGS_SEARCH_FIELD } from "./settings-tokens";

/**
 * The one Settings search field, shared by the desktop sidebar column and the
 * compact list header. Both slots need the same field: same capsule, same
 * accessible name, same clear affordance — so it lives here instead of being
 * copied between two layouts that would drift apart.
 */
export interface SettingsSearchFieldProps {
	value: string;
	onValueChange: (value: string) => void;
	onClear: () => void;
}

export function SettingsSearchField({
	value,
	onValueChange,
	onClear,
}: SettingsSearchFieldProps) {
	const isSearching = value.length > 0;
	return (
		<div className={SETTINGS_SEARCH_FIELD} data-settings-search-field="true">
			<Icon
				name="search"
				size={13}
				strokeWidth={2}
				className="shrink-0 opacity-70"
				aria-hidden="true"
			/>
			<input
				type="search"
				data-settings-search-input="true"
				aria-label="Search settings"
				placeholder="Search"
				autoComplete="off"
				spellCheck={false}
				value={value}
				onInput={(event) => onValueChange(event.currentTarget.value)}
				className="min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 font-medium text-[12px] text-[var(--ktab-glass-foreground-primary)] leading-none outline-none placeholder:text-[var(--ktab-glass-foreground-secondary)] [&::-webkit-search-cancel-button]:hidden"
			/>
			{isSearching ? (
				<button
					type="button"
					onClick={onClear}
					aria-label="Clear search"
					className="-mr-1 flex size-6 shrink-0 items-center justify-center rounded-full text-[var(--ktab-glass-foreground-secondary)] transition-colors hover:bg-neutral-900/10 hover:text-[var(--ktab-glass-foreground-primary)] dark:hover:bg-white/10"
				>
					<Icon name="x" size={11} strokeWidth={2.25} aria-hidden="true" />
				</button>
			) : null}
		</div>
	);
}
