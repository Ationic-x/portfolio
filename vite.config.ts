import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// GitHub Pages serves the site under /portfolio; unset locally
const pagesBase = process.env.PAGES_BASE?.replace(/^\/+|\/+$/g, '');

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			paths: { base: pagesBase ? (`/${pagesBase}` as `/${string}`) : undefined },

			adapter: adapter()
		})
	]
});
