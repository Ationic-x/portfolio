<script lang="ts">
	import ProjectCard from '#lib/components/os/windows/ProjectCard.svelte';
	import { desktop } from '#lib/os/desktop.svelte';
	import { projects, type ProjectStatus, type ProjectType } from '#lib/data/projects';
	import { rich } from '#lib/i18n/rich';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const strings = $derived(ui[i18n.lang]);
	const all = $derived(projects[i18n.lang]);

	const filters = $derived<{ id: 'all' | ProjectType; label: string }[]>([
		{ id: 'all', label: strings.proj.all },
		{ id: 'game', label: strings.proj.games },
		{ id: 'tool', label: strings.proj.tools },
		{ id: 'web', label: strings.proj.web },
		{ id: 'other', label: strings.proj.other }
	]);

	const statusFilters = $derived<{ id: 'all' | ProjectStatus; label: string }[]>([
		{ id: 'all', label: strings.proj.all },
		{ id: 'released', label: strings.proj.status['released'] },
		{ id: 'inProgress', label: strings.proj.status['inProgress'] },
		{ id: 'onHold', label: strings.proj.status['onHold'] }
	]);

	let active = $state<'all' | ProjectType>('all');
	let statusActive = $state<'all' | ProjectStatus>('all');

	const visible = $derived(
		all.filter(
			(project) =>
				(active === 'all' || project.type === active) &&
				(statusActive === 'all' || project.status === statusActive)
		)
	);

	/** Right click: protected menu via the store (backdrop-filter breaks inner position:fixed). */
	function openMenu(event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
		const card = (event.target as HTMLElement).closest('[data-slug]');
		desktop.openWindowMenu({
			x: event.clientX,
			y: event.clientY,
			protected: true,
			itemId: card ? (card.getAttribute('data-slug') ?? undefined) : undefined
		});
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="projects" oncontextmenu={openMenu}>
	<div class="toolbar" role="group" aria-label="Filtro">
		<span class="tb-label">{strings.proj.see}</span>
		{#each filters as filter (filter.id)}
			<button class="btn" aria-pressed={active === filter.id} onclick={() => (active = filter.id)}>
				{filter.label}
			</button>
		{/each}
		<jump style="flex-basis: 100%;"></jump>
		<span class="tb-label">{strings.proj.byState}</span>
		{#each statusFilters as filter (filter.id)}
			<button class="btn" aria-pressed={statusActive === filter.id} onclick={() => (statusActive = filter.id)}>
				{filter.label}
			</button>
		{/each}
	</div>

	<div class="grid-cards">
		{#each visible as project (project.slug)}
			<ProjectCard {project} onopen={(slug) => desktop.openProject(slug)} />
		{/each}
	</div>

	{#if visible.length === 0}
		<p class="hint">{strings.proj.empty}</p>
	{/if}
</div>

<style>
	.projects {
		height: 100%;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--reader-frame, 20px);
		padding-right: Calc(var(--reader-frame, 20px) * 1.5);
		user-select: none;
		position: relative;
	}

	.toolbar {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		flex-wrap: wrap;
		padding: 8px;
		margin-bottom: 1.1rem;
		background: var(--panel);
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
		box-shadow: var(--bevel-in);
	}

	.tb-label {
		font-family: var(--font-ui);
		font-size: calc(10px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-soft);
		padding-left: 4px;
	}

	.toolbar .btn {
		padding: 5px 10px;
		font-size: calc(10px * var(--font-esc));
	}

	.grid-cards {
		grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
		gap: 1rem;
	}
</style>
