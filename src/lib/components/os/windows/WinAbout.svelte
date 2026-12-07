<script lang="ts">
	import ReadingColumn from './ReadingColumn.svelte';
	import ShotViewer from './ShotViewer.svelte';
	import { skills } from '#lib/data/skills';
	import { rich } from '#lib/i18n/rich';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { staticUrl } from '#lib/paths';
	import { linkTerms } from '#lib/os/wiki';

	const strings = $derived(ui[i18n.lang]);
	const skillData = $derived(skills[i18n.lang]);

	// the portrait enlarged in the shared viewer
	let photo = $state<number | null>(null);
	let photoOpener: HTMLElement | undefined;

	function closePhoto() {
		photo = null;
		photoOpener?.focus({ preventScroll: true });
	}
</script>

<ReadingColumn>
	<div class="paper">
	<h2 class="display">{strings.about.heading}</h2>
	<div class="bio">
		<div>
			<p>{@html linkTerms(strings.about.p1, i18n.lang)}</p>
			<p>{@html linkTerms(strings.about.p2, i18n.lang)}</p>
			<p>{@html linkTerms(strings.about.p3, i18n.lang)}</p>
			<p>{@html linkTerms(strings.about.p4, i18n.lang)}</p>
			<p>{@html linkTerms(strings.about.p5, i18n.lang)}</p>
		</div>
		<button
			class="photo-btn"
			type="button"
			onclick={(event) => {
				photoOpener = event.currentTarget;
				photo = 0;
			}}
		>
			<img
				class="photo"
				src={staticUrl("/me.png")}
				alt={strings.about.photo}
				width="120"
				height="160"
				draggable="false"
			/>
		</button>
	</div>
</div>

	<h3 class="display">{strings.about.stack}</h3>
	<div class="groups">
		{#each skillData.groups as group (group.group)}
			<div class="groupbox" role="group" aria-label={group.group}>
				<span class="gb-legend">{group.group}</span>
				<div class="chips">
					{#each group.items as item (item)}
						<span class="chip">{item}</span>
					{/each}
				</div>
			</div>
		{/each}
	</div>

		<h3 class="display">{strings.about.history}</h3>
		<ol class="timeline">
			{#each skillData.timeline as entry (entry.id)}
				<li>
					<span class="date panel">{entry.date}</span>
					<p class="event">{@html rich(entry.text)}</p>
				</li>
			{/each}
		</ol>
		<div class="cv-row">
			<span class="cv-note">{strings.about.cvNote}</span>
			<a
				class="btn"
				href={i18n.lang === 'en' ? staticUrl('/CV_EN.pdf') : staticUrl('/CV_ES.pdf')}
				download="CV - Ismael García.pdf">{strings.about.cvButton}</a
			>
		</div>
</ReadingColumn>

{#if photo !== null}
	<ShotViewer
		shots={[{ src: staticUrl('/me.png'), caption: strings.about.photoCaption }]}
		start={photo}
		onclose={closePhoto}
	/>
{/if}

<style>
	.paper {
		background: var(--paper);
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
		box-shadow: var(--bevel-in);
		padding: 16px 18px;
	}

	.paper h2 {
		font-size: calc(1.5rem * var(--font-esc, 1));
		margin-bottom: 0.9rem;
	}

	.bio {
		display: grid;
		grid-template-columns: 1.5fr 1fr;
		gap: 1.2rem;
		align-items: start;
	}

	.photo-btn {
		padding: 0;
		border: 0;
		background: none;
		justify-self: start;
		width: 100%;
	}

	.paper p {
		font-size: calc(15px * var(--font-esc));
		color: var(--ink-soft);
	}

	/* pixel-art portrait: crisp at any size, never blown past 2x in the narrow layout */
	.photo {
		display: block;
		width: 100%;
		max-width: 240px;
		height: auto;
		image-rendering: pixelated;
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
	}

	h3 {
		font-size: calc(1.2rem * var(--font-esc, 1));
		margin: 1.2rem 0 0.7rem;
	}

	/* one shared date column: every row lines up to the widest date */
	.timeline {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: max-content 1fr;
		column-gap: 10px;
	}

	.timeline li {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: start;
		padding: 9px 0;
		border-bottom: 1px solid var(--edge-shadow);
	}

	.timeline .date {
		justify-self: start;
	}

	.timeline .event {
		margin: 0;
		font-size: 0.92rem;
		font-weight: 600;
	}

	.cv-row {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 10px;
		margin-top: 10px;
	}

	.cv-note {
		font-size: calc(12px * var(--font-esc));
		color: var(--ink-soft);
	}

	@media (max-width: 560px) {
		.bio {
			grid-template-columns: 1fr;
		}
	}
</style>
