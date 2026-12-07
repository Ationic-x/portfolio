import type { Lang } from '../i18n/lang.svelte';
import { projects } from '#lib/data/projects';
import { ui } from '#lib/i18n/ui';

export type Tone = 'synth' | 'teal' | 'amber';
/** Desktop icon artwork (original SVG in AppIcon.svelte). */
export type IconArt =
	| 'file'
	| 'folder'
	| 'mail'
	| 'cube'
	| 'palette'
	| 'terminal'
	| 'globe'
	| 'trash'
	| 'monitor'
	| 'gear';

export interface AppMeta {
	id: string;
	icon: string;
	art: IconArt;
	tone: Tone;
	w: number;
	h: number;
	x: number;
	y: number;
}

/** Fixed system apps (project windows register dynamically). */
export const APPS: Record<string, AppMeta> = {
	readme: { id: 'readme', icon: '✎', art: 'file', tone: 'synth', w: 460, h: 400, x: 590, y: 120 },
	'about': { id: 'about', icon: '✎', art: 'file', tone: 'synth', w: 620, h: 540, x: 60, y: 60 },
	projects: { id: 'projects', icon: '▤', art: 'folder', tone: 'synth', w: 700, h: 560, x: 360, y: 190 },
	contact: { id: 'contact', icon: '✉', art: 'mail', tone: 'synth', w: 560, h: 500, x: 830, y: 90 },
	'arcade': { id: 'arcade', icon: '➤', art: 'cube', tone: 'teal', w: 560, h: 430, x: 430, y: 120 },
	paint: { id: 'paint', icon: '✏', art: 'palette', tone: 'amber', w: 640, h: 520, x: 480, y: 100 },
	cmd: { id: 'cmd', icon: '❯', art: 'terminal', tone: 'synth', w: 560, h: 380, x: 200, y: 160 },
	internet: { id: 'internet', icon: '@', art: 'globe', tone: 'teal', w: 700, h: 520, x: 300, y: 100 },
	trash: { id: 'trash', icon: '▨', art: 'trash', tone: 'synth', w: 560, h: 460, x: 260, y: 140 },
	pc: { id: 'pc', icon: '⊞', art: 'monitor', tone: 'synth', w: 620, h: 480, x: 320, y: 110 },
	config: { id: 'config', icon: '⚙', art: 'gear', tone: 'teal', w: 560, h: 540, x: 380, y: 90 }
};

/** Desktop icons in order (This PC first, recycle bin last). */
export const DESKTOP_ICONS = [
	'pc',
	'readme',
	'about',
	'projects',
	'contact',
	'arcade',
	'paint',
	'cmd',
	'internet',
	'trash'
];

/** Grid columns for factory positions (rows computed dynamically). */
export const PER_COL = 5;

export function desktopFileSlot(i: number): { x: number; y: number } {
	return { x: 204 + Math.floor(i / 7) * 96, y: 12 + (i % 7) * 100 };
}

const LABELS: Record<string, string> = {
	readme: 'app.label.readme',
	'about': 'app.label.about',
	projects: 'app.label.projects',
	contact: 'app.label.contact',
	'arcade': 'app.label.arcade',
	paint: 'app.label.paint',
	cmd: 'app.label.cmd',
	internet: 'app.label.internet',
	trash: 'app.label.trash',
	pc: 'app.label.pc',
	config: 'app.label.config'
};

const TITLES: Record<string, string> = {
	readme: 'app.title.readme',
	'about': 'app.title.about',
	projects: 'app.title.projects',
	contact: 'app.title.contact',
	'arcade': 'app.title.arcade',
	paint: 'app.title.paint',
	cmd: 'app.title.cmd',
	internet: 'app.title.internet',
	trash: 'app.title.trash',
	pc: 'app.title.pc',
	config: 'app.title.config'
};
export function getApp(id: string): AppMeta {
	if (id.startsWith('project:')) {
		return { id, icon: '▤', art: 'file', tone: 'synth', w: 600, h: 520, x: 170, y: 80 };
	}
	if (id.startsWith('file:') || id.startsWith('text:')) {
		return { id, icon: '▣', art: 'file', tone: 'synth', w: 560, h: 460, x: 220, y: 120 };
	}
	if (id.startsWith('folder:')) {
		return { id, icon: '▦', art: 'folder', tone: 'synth', w: 520, h: 400, x: 200, y: 110 };
	}
	return APPS[id] ?? APPS.readme;
}

/** Short label (taskbar/icons/title bar): app.label domain in apps.po. */
export function appLabel(id: string, lang: Lang): string {
	if (id.startsWith('project:')) {
		const slug = id.slice('project:'.length);
		return projects[lang].find((p) => p.slug === slug)?.title ?? slug;
	}
	const clave = LABELS[id];
	if (!clave) return id;
	const parts = clave.split('.');
	const node = (ui[lang] as Record<string, Record<string, Record<string, string>>>)[parts[0]]?.[parts[1]];
	return node?.[id] ?? id;
}

/** Long title-bar title: app.title domain in the .po. */
export function appTitle(id: string, lang: Lang): string {
	if (id.startsWith('project:')) {
		const slug = id.slice('project:'.length);
		return `C:\\${ui[lang].proj.pathDir as string}\\${slug}`;
	}
	const clave = TITLES[id];
	if (!clave) return id;
	const parts = clave.split('.');
	const node = (ui[lang] as Record<string, Record<string, Record<string, string>>>)[parts[0]]?.[parts[1]];
	return node?.[id] ?? id;
}
