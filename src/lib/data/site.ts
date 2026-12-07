import type { Lang } from '../i18n/lang.svelte';
import { ui } from '../i18n/ui';

export interface SiteInfo {
	name: string;
	logo: string;
	logoSuffix: string;
	role: string;
	tagline: string;
	email: string;
	location: string;
	availability: string;
	notes: string;
	socials: { label: string; href: string; handle: string }[];
}

/** Non-translatable site data (identity and links). */
const base = {
	name: 'Ationic',
	logo: 'AT://OS',
	logoSuffix: 'portfolio.exe',
	email: 'ismaelggtrabajos@gmail.com',
	socials: [
		{ label: 'GitHub', href: 'https://github.com/Ationic-x#', handle: '@ationic' },
		{ label: 'LinkedIn', href: 'https://www.linkedin.com/in/ismael-garcía-gonzález-bb7b4b26a/', handle: '/in/ationic' },
		{ label: 'DevianArt', href: 'https://www.deviantart.com/ationic/gallery', handle: '@ationic' }
	]
};

/** Texts live in locales/<lang>/site.po ("site" domain); this only assembles them into a SiteInfo. */
export const site: Record<Lang, SiteInfo> = {
	es: { ...base, ...(ui.es.site as Pick<SiteInfo, 'role' | 'tagline' | 'location' | 'availability' | 'notes'>) },
	en: { ...base, ...(ui.en.site as Pick<SiteInfo, 'role' | 'tagline' | 'location' | 'availability' | 'notes'>) }
};
