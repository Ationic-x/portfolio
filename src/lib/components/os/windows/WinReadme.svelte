<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { rich } from '#lib/i18n/rich';
	import ReadingColumn from './ReadingColumn.svelte';

	const strings = $derived(ui[i18n.lang]);

	// the user guide: numbered keys readme.g1t/g1b … rendered in order
	const guide = $derived(
		[1, 2, 3, 4, 5].map((n) => ({
			title: strings.readme['g' + n + 't'] as string,
			text: strings.readme['g' + n + 'b'] as string
		}))
	);
</script>

<ReadingColumn>
	<h2 class="display">{strings.readme.title}</h2>
	<p class="intro">{@html rich(strings.readme.intro)}</p>

	<ol class="guide">
		{#each guide as entry, n (entry.title)}
			<li>
				<span class="step panel">{n + 1}</span>
				<div>
					<h4 class="display">{entry.title}</h4>
					<p>{@html rich(entry.text)}</p>
				</div>
			</li>
		{/each}
	</ol>

	<p class="hint">{strings.readme.buttonsHint}</p>
	<div class="actions">
		<button class="btn btn-primary" onclick={() => desktop.open('projects')}>{strings.readme.projects}</button>
		<button class="btn" onclick={() => desktop.open('contact')}>{strings.readme.contact}</button>
		<button class="btn" onclick={() => desktop.open('arcade')}>{strings.readme.viewer}</button>
	</div>
</ReadingColumn>

<style>
	h2 {
		font-size: calc(1.7rem * var(--font-esc, 1));
		margin-bottom: 0.8rem;
	}

	.intro {
		font-size: calc(15px * var(--font-esc));
		color: var(--ink-soft);
	}

	.guide {
		list-style: none;
		margin: 1.1rem 0 0;
		padding: 0;
	}

	.guide li {
		display: grid;
		grid-template-columns: 34px 1fr;
		gap: 12px;
		align-items: start;
		padding: 9px 0;
		border-bottom: 1px solid var(--edge-shadow);
	}

	.step {
		justify-self: center;
		margin-top: 2px;
	}

	h4 {
		margin: 0 0 2px;
		font-size: calc(1.05rem * var(--font-esc, 1));
	}

	.guide p {
		margin: 0;
		font-size: calc(15px * var(--font-esc));
		color: var(--ink-soft);
	}

	.hint {
		margin-top: 1rem;
	}

	.actions {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
		margin-top: 0.6rem;
	}
</style>
