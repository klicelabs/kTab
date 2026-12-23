/**
 * English-first guard (Notion #12): the extension ships only the `en`
 * locale, so no pt-BR text may creep back into `src/` or `entrypoints/` —
 * not in visible strings, aria-labels, or comments.
 *
 * Two deliberate exceptions stay allowlisted by name, never by blanket
 * directory: proper nouns that are spelled the same in English UI
 * ("São Paulo", "Rosé", "João") and `weather-conditions.ts`, whose
 * Portuguese labels are a locale branch (`locale.startsWith("pt")`), not
 * hardcoded UI copy. Removing that branch is its own decision; until then
 * the file is skipped whole, including its unaccented PT labels.
 *
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const extensionRoot = resolve(import.meta.dir, "..");
const scanRoots = ["src", "entrypoints"];

/** Files skipped whole, relative to the extension root. */
const allowlistedFiles = new Set(["src/lib/weather-conditions.ts"]);

/** Proper nouns allowed to keep their accents on any line. */
const allowlistedSubstrings = ["São Paulo", "Rosé", "João"];

const diacriticPattern = /[ãõçáéíóúâêôàÃÕÇÁÉÍÓÚÂÊÔÀ]/;

/** Common pt-BR UI words, matched as whole words (accented or not). */
const portugueseUiWords = [
	"voltar",
	"pasta",
	"abrir",
	"fechar",
	"buscar",
	"adicionar",
	"remover",
	"editar",
	"cancelar",
	"salvar",
	"excluir",
	"configuraç",
	"configurac",
	"nenhum",
	"carregando",
	"selecione",
	"conteúdo",
	"conteudo",
];
// Non-letter boundaries on both sides, so identifiers that merely start
// with a listed word (`removeRefreshTab`) never match.
const portugueseUiPattern = new RegExp(
	`([^\\p{L}]|^)(${portugueseUiWords.join("|")})([^\\p{L}]|$)`,
	"iu",
);

function sourceFiles(dir: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) files.push(...sourceFiles(full));
		else if (entry.isFile() && /\.tsx?$/.test(entry.name)) files.push(full);
	}
	return files;
}

test("no pt-BR text in extension source outside the allowlist", () => {
	const offenders: string[] = [];
	for (const root of scanRoots) {
		for (const file of sourceFiles(join(extensionRoot, root))) {
			const relativePath = relative(extensionRoot, file).replaceAll("\\", "/");
			if (allowlistedFiles.has(relativePath)) continue;
			const lines = readFileSync(file, "utf8").split(/\r?\n/);
			lines.forEach((line, index) => {
				if (
					diacriticPattern.test(line) &&
					!allowlistedSubstrings.some((allowed) => line.includes(allowed))
				) {
					offenders.push(`${relativePath}:${index + 1}: ${line.trim()}`);
					return;
				}
				const word = line.match(portugueseUiPattern);
				if (word) {
					offenders.push(
						`${relativePath}:${index + 1}: pt-BR word "${word[2]}" in: ${line.trim()}`,
					);
				}
			});
		}
	}
	expect(offenders).toEqual([]);
});

test("the en locale messages carry no pt-BR text", () => {
	const messages = readFileSync(
		join(extensionRoot, "public/_locales/en/messages.json"),
		"utf8",
	);
	expect(diacriticPattern.test(messages)).toBe(false);
	expect(portugueseUiPattern.test(messages)).toBe(false);
});
