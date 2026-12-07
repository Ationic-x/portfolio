import type { Lang } from '../i18n/lang.svelte';
import { ui } from '../i18n/ui';

export interface SkillGroups {
	groups: { group: string; items: string[] }[];
	timeline: { id: string; date: string; text: string }[];
}

/** Structure (technical items) is not translated; group/history names live in skills.po. */
// Curated by the user by hand: mostly the projects' stacks (data/projects.ts) plus a few extras.
const fixedItems = {
	languages: [
		'Rust',
		'C',
		'C#',
		'Python',
		'Java',
		'Java Android',
		'TypeScript',
		'JavaScript',
		'HLSL',
		'Assembly',
	],
	games: ['Unity', 'Godot', 'Piston', 'libGDX', 'BepInEx'],
	web: ['SvelteKit', 'Svelte', 'Node.js', 'Three.js', 'Angular', 'Laravel', 'Vite', 'Wordpress'],
	art: ['Blender', 'Inkscape', 'Photoshop', 'Aseprite', 'REAPER'],
	reverse: ['Ghidra', 'x64Dbg', 'Cheat Engine'],
	tools: ['Docker', 'Poedit', 'MySQL', 'MongoDB']
};

// History, newest first. The date is ISO and may stop at the month or the year
// ('2025-11-07', '2025-11', '2025'); the text is skills.history.<id> in skills.po.
const history = [
	{ id: 'millarecs', date: '2025-11-07' },
	{ id: 'alandalus', date: '2024-09-16' },
	{ id: 'seyte', date: '2024-04-10' },
	{ id: 'talontales', date: '2023-12-20' },
	{ id: 'pgo-ucam', date: '2022-06-15' },
	{ id: 'apio', date: '2022-03-24' },
	{ id: 'touch-solution', date: '2020-01-29' },
	{ id: 'alpujarax', date: '2018-10-19' },
	{ id: 'wesnoth', date: '2018-09-25' }
];

type Leaf = string | ((parts: Record<string, string>) => string);

function build(lang: Lang): SkillGroups {
	const s = ui[lang].skills as unknown as Record<string, Leaf | Record<string, string>>;
	const str = (k: string) => s[k] as string;
	const texts = s.history as Record<string, string>;
	const months = str('months').split('|');
	const dateFull = s.dateFull as (parts: Record<string, string>) => string;
	// '2025-11-07' renders as '7 nov 2025', '2025-11' as 'nov 2025', '2025' as '2025'
	const formatDate = (iso: string) => {
		const [y, m, d] = iso.split('-');
		if (!m) return y;
		const month = months[Number(m) - 1];
		return d ? dateFull({ d: String(Number(d)), m: month, y }) : `${month} ${y}`;
	};
	return {
		groups: [
			{ group: str('groupLanguages'), items: fixedItems.languages },
			{ group: str('groupGames'), items: fixedItems.games },
			{ group: str('groupWeb'), items: fixedItems.web },
			{ group: str('groupArt'), items: fixedItems.art },
			{ group: str('groupReverse'), items: fixedItems.reverse },
			{ group: str('groupTools'), items: fixedItems.tools }
		],
		timeline: history.map((entry) => ({
			id: entry.id,
			date: formatDate(entry.date),
			text: texts[entry.id]
		}))
	};
}

export const skills: Record<Lang, SkillGroups> = {
	es: build('es'),
	en: build('en')
};
