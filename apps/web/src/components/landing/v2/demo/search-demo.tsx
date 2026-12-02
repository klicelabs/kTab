"use client";

import { ArrowUpRight, Search, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";

import { SAVED_PAGES } from "./data";

const SUGGESTIONS = ["apple", "github", "notion", "vite"];

export function SearchDemo() {
	const [query, setQuery] = useState("");
	const deferred = useDeferredValue(query.trim().toLowerCase());

	const results = useMemo(() => {
		if (!deferred) return SAVED_PAGES.slice(0, 4);
		return SAVED_PAGES.filter((page) =>
			`${page.title} ${page.app.domain} ${page.folder}`
				.toLowerCase()
				.includes(deferred),
		).slice(0, 5);
	}, [deferred]);

	return (
		<div className="v2-search-demo">
			<div className="v2-search-field ktab-squircle">
				<Search aria-hidden className="size-4 shrink-0 text-white/50" />
				<label htmlFor="v2-search" className="sr-only">
					Search saved pages
				</label>
				<input
					id="v2-search"
					type="search"
					value={query}
					onChange={(event) => setQuery(event.target.value)}
					placeholder="Search saved pages"
					autoComplete="off"
					spellCheck={false}
					className="v2-search-input"
				/>
				{query ? (
					<button
						type="button"
						onClick={() => setQuery("")}
						aria-label="Clear search"
						className="v2-search-clear"
					>
						<X aria-hidden className="size-3.5" />
					</button>
				) : (
					<span className="v2-search-hint ktab-squircle">⌘ K</span>
				)}
			</div>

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

			<div className="v2-search-results ktab-squircle" aria-live="polite">
				<p className="v2-search-group">
					{deferred ? "Saved pages" : "Recently saved"}
				</p>

				{results.length ? (
					<ul className="v2-search-list">
						{results.map((page) => (
							<li key={page.id} className="v2-search-row ktab-squircle">
								<span className="v2-search-row-icon ktab-squircle">
									{/* biome-ignore lint/performance/noImgElement: captured favicon */}
									<img
										src={page.app.icon}
										alt=""
										aria-hidden
										draggable={false}
									/>
								</span>
								<span className="flex min-w-0 flex-col">
									<span className="truncate font-medium text-[14px] text-white">
										{page.title}
									</span>
									<span className="truncate text-[12px] text-white/60">
										{page.app.domain} · {page.folder}
									</span>
								</span>
								<span className="v2-search-enter" aria-hidden>
									↵
								</span>
							</li>
						))}
					</ul>
				) : (
					<p className="v2-search-empty">
						No saved page matches “{query.trim()}”.
					</p>
				)}

				<div className="v2-search-web">
					<span className="v2-search-row-icon ktab-squircle">
						<Search aria-hidden className="size-4 text-white/55" />
					</span>
					<span className="min-w-0 flex-1 truncate text-[13px] text-white/70">
						{query.trim()
							? `Search the web for “${query.trim()}”`
							: "Search the web"}
					</span>
					<ArrowUpRight
						aria-hidden
						className="size-3.5 shrink-0 text-white/45"
					/>
				</div>
			</div>
		</div>
	);
}
