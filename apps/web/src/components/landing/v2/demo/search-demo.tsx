"use client";

import { Icon } from "@ktab/ui/icons/icon";
import { ktabShape } from "@ktab/ui/lib/shapes";
import { KtabGlassSurface, KtabSearchField } from "@ktab/ui/product";
import { useDeferredValue, useMemo, useState } from "react";

import { SAVED_PAGES, type SavedPage } from "./data";
import { STAGE_APPEARANCE } from "./stage-kit";

const SUGGESTIONS = ["figma", "github", "notion", "linear"];
const SCOPES = ["All", "Saved", "Web"] as const;

type ResultRow = { page: SavedPage; detail: string };

/**
 * The expanded Search is the extension's own surface: the shared field, the
 * shared results panel, and the product's result-row geometry. The landing
 * only supplies the resolved pages and the query state.
 */
export function SearchDemo() {
	const [query, setQuery] = useState("");
	const [scope, setScope] = useState<(typeof SCOPES)[number]>("All");
	const deferred = useDeferredValue(query.trim().toLowerCase());

	const rows = useMemo<ResultRow[]>(() => {
		const filtered = deferred
			? SAVED_PAGES.filter((page) =>
					`${page.title} ${page.app.domain} ${page.folder}`
						.toLowerCase()
						.includes(deferred),
				)
			: SAVED_PAGES;

		return filtered.slice(0, deferred ? 5 : 4).map((page) => ({
			page,
			detail: `${page.app.domain} · ${page.folder}`,
		}));
	}, [deferred]);

	const webSelected = scope === "Web";
	const webLabel = query.trim()
		? `Search the web for "${query.trim()}"`
		: "Search the web";

	return (
		<div className="v2-search-demo">
			<KtabSearchField
				{...STAGE_APPEARANCE}
				mode="expanded"
				value={query}
				onChange={setQuery}
				placeholder="Search saved pages or the web"
				focused
				icon={<Icon name="search" size={16} aria-hidden="true" />}
				dismiss={
					query ? (
						<button
							type="button"
							aria-label="Clear search"
							className="ktab-search-dismiss"
							onClick={() => setQuery("")}
						>
							<Icon name="x" size={16} />
						</button>
					) : (
						<button
							type="button"
							aria-label="Close search"
							className="ktab-search-dismiss"
						>
							<kbd>Esc</kbd>
						</button>
					)
				}
			/>

			<KtabGlassSurface
				{...STAGE_APPEARANCE}
				variant="search"
				shape="searchResults"
				className="ktab-search-results-panel"
			>
				<fieldset className="ktab-search-scopes" aria-label="Search in">
					{SCOPES.map((label) => (
						<button
							key={label}
							type="button"
							aria-pressed={scope === label}
							className={`ktab-search-scope ${ktabShape("pill")}`}
							onClick={() => setScope(label)}
						>
							{label}
						</button>
					))}
				</fieldset>

				<div className="ktab-search-results-list">
					<div role="listbox" aria-label="Search results">
						{scope !== "Web" && rows.length > 0 ? (
							// biome-ignore lint/a11y/useSemanticElements: extension markup
							<div
								role="group"
								aria-label={deferred ? "Saved pages" : "Recently saved"}
								className="ktab-search-result-group"
							>
								{rows.map((row, index) => (
									<button
										key={row.page.id}
										type="button"
										role="option"
										aria-selected={index === 0}
										className={`ktab-search-option ${ktabShape("control")}`}
									>
										{/* biome-ignore lint/performance/noImgElement: macOS app artwork */}
										<img
											src={row.page.app.icon}
											alt=""
											aria-hidden
											draggable={false}
											className="ktab-search-app-icon squircle"
										/>
										<span className="ktab-search-result-copy">
											<span>{row.page.title}</span>
											<small>{row.detail}</small>
										</span>
										<Icon
											name="external-link"
											size={15}
											aria-hidden="true"
											className="ktab-search-row-action"
										/>
									</button>
								))}
							</div>
						) : null}
						{/* biome-ignore lint/a11y/useSemanticElements: extension markup */}
						<div
							role="group"
							aria-label="Web"
							className="ktab-search-result-group"
						>
							<button
								type="button"
								role="option"
								aria-selected={webSelected}
								className={`ktab-search-option ${ktabShape("control")}`}
							>
								<span className="ktab-search-result-icon">
									<Icon name="search" size={18} aria-hidden="true" />
								</span>
								<span className="ktab-search-result-copy">
									<span>{webLabel}</span>
									<small>Web</small>
								</span>
								<Icon
									name="external-link"
									size={15}
									aria-hidden="true"
									className="ktab-search-row-action"
								/>
							</button>
						</div>
					</div>
				</div>

				<div className="ktab-search-footer">
					<span role="status" aria-live="polite">
						{scope === "Web"
							? query.trim()
								? "Press Enter to search the web"
								: "Type a query to search the web"
							: query.trim()
								? `${rows.length} ${rows.length === 1 ? "result" : "results"}`
								: "Find your next destination"}
					</span>
					<button
						type="button"
						className="ktab-search-go"
						disabled={scope === "Web" ? !query.trim() : !rows.length}
					>
						Open <kbd>↵</kbd>
					</button>
				</div>
			</KtabGlassSurface>

			<div className="v2-search-suggestions">
				<span className="v2-search-suggestions-label">Try</span>
				{SUGGESTIONS.map((word) => (
					<button
						key={word}
						type="button"
						onClick={() => setQuery(word)}
						className="v2-search-chip"
					>
						{word}
					</button>
				))}
			</div>
		</div>
	);
}
