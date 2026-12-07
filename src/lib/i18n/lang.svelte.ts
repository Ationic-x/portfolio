export type Lang = 'es' | 'en';

function initialLang(): Lang {
	if (typeof window === 'undefined') return 'es';
	const fromUrl = new URLSearchParams(window.location.search).get('lang');
	if (fromUrl === 'en' || fromUrl === 'es') return fromUrl;
	const saved = window.localStorage.getItem('at-os-lang');
	return saved === 'en' ? 'en' : 'es';
}

/** System language state. Read from ?lang=xx, then localStorage, then 'es'. */
export const i18n = $state<{ lang: Lang }>({ lang: initialLang() });

if (typeof window !== 'undefined' && i18n.lang === 'en') {
	document.documentElement.lang = 'en';
}

export function setLang(lang: Lang) {
	i18n.lang = lang;
	if (typeof window !== 'undefined') {
		window.localStorage.setItem('at-os-lang', lang);
		const url = new URL(window.location.href);
		url.searchParams.set('lang', lang);
		window.history.replaceState(null, '', url);
		document.documentElement.lang = lang;
	}
}

export function toggleLang() {
	setLang(i18n.lang === 'es' ? 'en' : 'es');
}
