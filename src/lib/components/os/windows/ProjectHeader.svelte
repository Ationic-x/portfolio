<script lang="ts">
	import { projects } from '#lib/data/projects';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { rich } from '#lib/i18n/rich';
	import { linkTerms } from '#lib/os/wiki';

	// header shared by every project window (detail and the at-arcade bestiary): path bar + title + tagline
	// wikilinks = false in /web (no encyclopedia there)
	let { slug, wikilinks = true }: { slug: string; wikilinks?: boolean } = $props();

	const strings = $derived(ui[i18n.lang]);
	const project = $derived(projects[i18n.lang].find((project) => project.slug === slug));
</script>

{#if project}
	<div class="pathbar" data-status={project.status}>
		<span class="path">C:\{strings.proj.pathDir}\{project.slug}</span>
		<span class="meta">
			{strings.proj.status[project.status]}
		</span>
	</div>

	<h2 class="display">{project.title}</h2>
	<p class="lead">{@html wikilinks ? linkTerms(project.blurb, i18n.lang) : rich(project.blurb)}</p>
{/if}

<style>
	/* the status stripes: the --status color follows the project state */
	.pathbar[data-status='released'] {
		--status: var(--led-done);
	}

	.pathbar[data-status='inProgress'] {
		--status: var(--led-dev);
	}

	.pathbar[data-status='onHold'] {
		--status: var(--led-proto);
	}

	.pathbar {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 10px;
		margin-bottom: 1rem;
		background: linear-gradient(-45deg, var(--status) 25%, var(--panel) 25%, var(--panel) 27%, var(--status) 27%, var(--status) 30%, var(--panel) 30%);
		border: 1px solid var(--edge-shadow);
		border-radius: 3px;
		box-shadow: var(--bevel-in);
	}

	.path {
		flex: 1;
		min-width: 0;
		font-family: var(--font-mono);
		font-size: calc(11px * var(--font-esc, 1));
		color: var(--ink-soft);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.meta {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-ui);
		font-size: calc(9.5px * var(--font-esc, 1));
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-soft);
		/* light outline so the text reads over the colored stripes */
		text-shadow:
			-1px -1px 0 var(--paper),
			1px -1px 0 var(--paper),
			-1px 1px 0 var(--paper),
			1px 1px 0 var(--paper);
		white-space: nowrap;
	}

	h2 {
		font-size: 1.5rem;
		margin-bottom: 0.4rem;
	}

	.lead {
		color: var(--ink-soft);
		font-size: calc(15px * var(--font-esc, 1));
		margin-bottom: 1rem;
	}
</style>
