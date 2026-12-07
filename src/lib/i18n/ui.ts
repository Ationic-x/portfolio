import type { Lang } from './lang.svelte';
import { tree, merge, parsePo, withFunctions } from './po';

/** Every .po of the project under /locales/<lang>/, discovered via import.meta.glob. */
const files = import.meta.glob('/locales/**/*.po', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

/** per-language flat map: msgctxt to text */
const flatByLang: Partial<Record<Lang, Record<string, string>>> = {};
for (const [route, content] of Object.entries(files)) {
	const m = route.match(/\/locales\/([^/]+)\/.+\.po$/);
	if (!m) continue;
	const lang = m[1] as Lang;
	if (lang !== 'es' && lang !== 'en') continue;
	flatByLang[lang] = { ...(flatByLang[lang] ?? {}), ...parsePo(content) };
}

// English is the base: keys missing in another language fall back to it.
const base = tree(flatByLang.en ?? {});

/** ui[lang] keeps the same t.domain.key API; the texts live in /locales/<lang>/*.po. */
export const ui = Object.fromEntries(
	(Object.keys(flatByLang) as Lang[]).map((lang) => [
		lang,
		withFunctions(lang === 'en' ? base : merge(base, tree(flatByLang[lang]!)))
	])
) as Record<Lang, Record<string, any>>;
