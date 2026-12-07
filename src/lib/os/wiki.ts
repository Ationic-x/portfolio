import type { Lang } from '../i18n/lang.svelte';
import { escapeHtml, rich } from '#lib/i18n/rich';
import { ui } from '#lib/i18n/ui';

interface Term {
	match: string;
	title: string;
}

/** Terms from locales/<lang>/apps.po (wiki.terms1..85). The list may differ per language:
 *  a title must exist on that language's Wikipedia; missing ones are skipped. */
const TERM_COUNT = 85;

function terms(lang: Lang): Term[] {
	const domain = ui[lang].wiki as unknown as Record<string, Record<string, string>>;
	const out: Term[] = [];
	for (let n = 1; n <= TERM_COUNT; n++) {
		const entry = domain['terms' + n];
		if (entry?.match && entry?.title) out.push({ match: entry.match, title: entry.title });
	}
	return out;
}

/** Rich-texts the input, then wraps term matches in wiki links (data-wiki =
 *  article title). Linkifying runs on text segments only: a term inside a real
 *  tag would corrupt it. links = false skips the links, same sanitising. */
export function linkTerms(text: string, lang: Lang, links = true): string {
	const sorted = [...terms(lang)].sort((a, b) => b.match.length - a.match.length);
	const safe = rich(text);
	if (!links) return safe;
	// <ntl>…</ntl> chunks opt out of term linking and come back verbatim
	const excluded: string[] = [];
	const clean = safe.replace(/<ntl>([\s\S]*?)<\/ntl>/gi, (_m, inner: string) => {
		excluded.push(inner);
		return `\u0001${excluded.length - 1}\u0001`;
	});
	const restore = (out: string) =>
		out.replace(/\u0001(\d+)\u0001/g, (_m, n) => excluded[Number(n)] ?? '');
	if (!sorted.length) return restore(clean);
	// a link covers the whole word: trailing letters join the match ("roguelikes"),
	// and nothing fires mid-word ("Millar|ecs" needs a letter boundary at the start)
	const re = new RegExp(
		'(?<![\\p{L}\\p{N}])(?:' + sorted.map((t) => t.match.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')[\\p{L}\\p{N}]*',
		'giu'
	);
	const found: { title: string; text: string }[] = [];
	const withTokens = clean
		.split(/(<[^>]+>)/)
		.map((part) =>
			part.startsWith('<')
				? part
				: part.replace(re, (m) => {
						// the match may carry the word's suffix: the term is its prefix
						const term = sorted.find((t) => m.toLowerCase().startsWith(t.match.toLowerCase()));
						found.push({ title: term?.title ?? m, text: m });
						return `\u0000${found.length - 1}\u0000`;
					})
		)
		.join('');
	return restore(
		withTokens.replace(
			/\u0000(\d+)\u0000/g,
			(_, n) =>
				`<a class="wiki-link" data-wiki="${escapeHtml(found[Number(n)]?.title ?? '')}">${found[Number(n)]?.text ?? ''}</a>`
		)
	);
}

/** Every unique article title from both languages, A to Z; terms sharing a title
 *  collapse into one entry. Feeds the encyclopedia index page. Articles missing in
 *  the UI language fall back to the other wiki when opened. */
export function encyclopedia(lang: Lang): { title: string }[] {
	const seen = new Set<string>();
	const out: { title: string }[] = [];
	for (const l of ['es', 'en'] as Lang[]) {
		for (const term of terms(l)) {
			const key = term.title.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			out.push({ title: term.title });
		}
	}
	return out.sort((a, b) => a.title.localeCompare(b.title, lang === 'es' ? 'es' : 'en'));
}

/** A few Wikipedia articles only exist under a different name in one of the
 *  system languages: when the direct fetch 404s, the fallback tries these. */
const TITLE_ALTS: { title: string; lang: Lang; alt: string }[] = [
	{ title: 'Problema ABA', lang: 'en', alt: 'ABA problem' },
	{ title: 'ABA problem', lang: 'es', alt: 'Problema ABA' },
];

/** The alt title for a failed fetch, or null. */
export function titleAlt(title: string, lang: Lang): string | null {
	const hit = TITLE_ALTS.find(
		(a) => a.lang === lang && a.title.toLowerCase() === title.toLowerCase()
	);
	return hit ? hit.alt : null;
}
