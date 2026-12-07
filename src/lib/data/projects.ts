import type { Lang } from '../i18n/lang.svelte';
import { ui } from '../i18n/ui';
import { staticUrl } from '#lib/paths';

export type ProjectType = 'game' | 'tool' | 'web' | 'other';
export type ProjectStatus = 'released' | 'inProgress' | 'onHold';

export interface ProjectLink {
	label: string;
	href: string;
}

export interface Shot {
	src: string;
	caption: string;
}

export interface Project {
	slug: string;
	title: string;
	type: ProjectType;
	status: ProjectStatus;
	blurb: string;
	description: string[];
	features: string[];
	tech: string[];
	shots: Shot[];
	links: ProjectLink[];
}

/** Non-translatable structure; all texts live in locales/<lang>/projects/<slug>.po under "proj.data.<slug>". */
interface Blueprint {
	slug: string;
	type: ProjectType;
	status: ProjectStatus;
	tech: string[];
	/** image files under static/projects/<slug>/ in display order; their captions are the .po keys shot1, shot2… */
	shots: string[];
	hrefs: string[];
}

const blueprints: Blueprint[] = [
	{
		slug: 'millarecs',
		type: 'tool',
		status: 'inProgress',
		tech: ['Rust'],
		shots: ['logo_t3.svg', 'millarecs1.png', 'millarecs2.png', 'millarecs3.png'],
		hrefs: ['https://github.com/Ationic-x/millarecs']
	},
	{
		slug: 'anaklettor',
		type: 'game',
		status: 'released',
		tech: ['HLSL', 'Unity', 'Inkscape'],
		shots: ['anaklettor1.png', 'anaklettor2.png', 'anaklettor3.png'],
		hrefs: ['https://alindalus.itch.io/anaklettor', 'https://github.com/Ationic-x/Anaklettor']
	},
	{
		slug: 'perdita',
		type: 'tool',
		status: 'released',
		tech: ['C', 'Makefile'],
		shots: ['perdita1.png', 'perdita2.png', 'perdita3.png'],
		hrefs: ['https://github.com/durangoretro/Perdita']
	},
	{
		slug: 'rustfg',
		type: 'game',
		status: 'released',
		tech: ['Rust', 'Piston'],
		shots: ['fg1.png', 'fg3.png', 'fg2.png'],
		hrefs: ['https://github.com/Ationic-x/rust_fg']
	},
	{
		slug: 'arkanoid',
		type: 'game',
		status: 'released',
		tech: ['libGDX', 'Android', 'Java'],
		shots: ['Arkanoid1.png', 'Arkanoid2.png', 'Arkanoid3.png'],
		hrefs: ['https://github.com/Ationic-x/LibGDX-Arkanoid']
	},
	{
		slug: 'portal-nft',
		type: 'web',
		status: 'released',
		tech: ['Node.js', 'JS', 'Express-Toolkit', 'MongoDB', 'Solidity', 'Hardhat', 'Tally', 'Docker', 'Pipedream'],
		shots: ['mint1.png', 'mint2.png', 'mint3.png'],
		hrefs: ['https://github.com/Ationic-x/Erasmus-projects']
	},
	{
		slug: 'retrovibe-mod',
		type: 'tool',
		status: 'inProgress',
		tech: ['BepInEx', 'Unity', 'AppleWin', 'Python', 'Assembly', 'x64Dbg'],
		shots: ['b1.png', 'bt2.png', 'bt3.png', 'bt4.png'],
		hrefs: []
	},
	{
		slug: 'ro-sniffer',
		type: 'tool',
		status: 'onHold',
		tech: ['Python', 'Assembly', 'x64Dbg', 'Cheat Engine', 'Ghidra'],
		shots: ['sniffer.png'],
		hrefs: []
	},
	{
		slug: 'fandom-wesnoth',
		type: 'web',
		status: 'onHold',
		tech: ['HTML', 'CSS', 'JavaScript', 'Photoshop'],
		shots: ['fandom1.png', 'fandom3.png', 'fandom4.png', 'fandom2.png'],
		hrefs: ['https://batalla-por-wesnoth.fandom.com/es/wiki/Wiki_Batalla_por_Wesnoth']
	},
	{
		slug: 'poemas-hora-azul',
		type: 'other',
		status: 'released',
		tech: ['Photoshop'],
		shots: ['cover.jpg', 'a2.png', 'o1.png'],
		hrefs: []
	},
	{
		slug: 'wesnoth-translator',
		type: 'other',
		status: 'onHold',
		tech: ['Poedit', 'Discord', 'Google Groups'],
		shots: ['bfwt2.png', 'bfwt1.png', 'bfwt3.png'],
		hrefs: ['https://discord.gg/battleforwesnoth']
	},
	{
		slug: 'deathtrap-save-editor',
		type: 'tool',
		status: 'inProgress',
		tech: ['YAML', 'Python', 'x64Dbg'],
		shots: ['dt1.png', 'dt2.png', 'dt3.png'],
		hrefs: []
	},
	{
		slug: 'at-arcade',
		type: 'game',
		status: 'inProgress',
		tech: ['Three.js', 'TypeScript', 'REAPER'],
		shots: ['arcade.png'],
		hrefs: []
	},
	{
		slug: 'at-os',
		type: 'web',
		status: 'inProgress',
		tech: ['Svelte 5', 'TypeScript', 'Three.js', 'Vite', 'Aseprite'],
		shots: ['os1.png'],
		hrefs: []
	}
];

/** Numbered keys (desc1, desc2…) become a list, in order, until one is missing. */
function list(t: Record<string, string>, prefix: string): string[] {
	const out: string[] = [];
	while (t[`${prefix}${out.length + 1}`] !== undefined) out.push(t[`${prefix}${out.length + 1}`]);
	return out;
}

function build(p: Blueprint, lang: Lang): Project {
	const t = (ui[lang].proj.data as Record<string, Record<string, string>>)[p.slug];
	return {
		slug: p.slug,
		title: t.title,
		type: p.type,
		status: p.status,
		blurb: t.blurb,
		description: list(t, 'desc'),
		features: list(t, 'feat'),
		tech: p.tech,
		shots: p.shots.map((file, i) => ({
			src: staticUrl(`/projects/${p.slug}/${file}`),
			caption: t[`shot${i + 1}`] ?? ''
		})),
		links: p.hrefs.map((href, i) => ({ label: t['link' + (i + 1)], href }))
	};
}

export const projects: Record<Lang, Project[]> = {
	es: blueprints.map((p) => build(p, 'es')),
	en: blueprints.map((p) => build(p, 'en'))
};
