<script lang="ts">
	import ProjectBody from './ProjectBody.svelte';
	import ProjectHeader from './ProjectHeader.svelte';
	import ReadingColumn from './ReadingColumn.svelte';
	import ShotViewer from './ShotViewer.svelte';
	import { projects } from '#lib/data/projects';
	import { i18n } from '#lib/i18n/lang.svelte';

	let { slug }: { slug: string } = $props();

	const project = $derived(projects[i18n.lang].find((project) => project.slug === slug));

	let shot = $state<number | null>(null);
	let shotOpener: HTMLElement | undefined;

	// the thumbnail that opened the viewer takes the focus back
	function closeShot() {
		shot = null;
		shotOpener?.focus({ preventScroll: true });
	}
</script>

{#if project}
	<ReadingColumn>
		<ProjectHeader {slug} />
		<ProjectBody
			{slug}
			onopen={(index, opener) => {
				shotOpener = opener;
				shot = index;
			}}
		/>
	</ReadingColumn>

	{#if shot !== null}
		<ShotViewer shots={project.shots} start={shot} onclose={closeShot} />
	{/if}
{/if}
