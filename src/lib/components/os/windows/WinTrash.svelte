<script lang="ts">
	import { desktop, type DesktopFile } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { getApp, appLabel } from '#lib/os/apps';
	import AppIcon from '../AppIcon.svelte';

	const strings = $derived(ui[i18n.lang]);
	const lang = $derived(i18n.lang);

	// The recycle bin holds both system apps and user files
	type TrashItem =
		| { kind: 'app'; id: string; label: string; icon: string }
		| { kind: 'file'; id: string; label: string; file: DesktopFile };

	const trashed = $derived([
		...desktop.trashedApps.map((id) => ({
			kind: 'app' as const,
			id,
			label: appLabel(id, lang),
			icon: getApp(id).icon
		})),
		...desktop.files
			.filter((file) => file.location === 'trash')
			.map((file) => ({ kind: 'file' as const, id: file.id, label: file.name, file: file }))
	]);

	function restore(item: (typeof trashed)[number]) {
		if (item.kind === 'app') desktop.restoreApp(item.id);
		else desktop.restoreFile(item.id);
	}

	/** Dragging a file out of the window restores it at the drop point. */
	function fileDrag(event: PointerEvent, item: (typeof trashed)[number]) {
		if (event.button !== 0) return;
		// the restore button must not capture the pointer, or its click never fires
		if ((event.target as HTMLElement).closest('button')) return;
		const itemEl = event.currentTarget as HTMLElement;
		const sx = event.clientX;
		const sy = event.clientY;
		let moved = false;
		try {
			itemEl.setPointerCapture(event.pointerId);
		} catch {
			// no capture: local listeners
		}
		const onMove = (moveEvent: PointerEvent) => {
			if (!moved && Math.hypot(moveEvent.clientX - sx, moveEvent.clientY - sy) > 10) {
				moved = true;
				itemEl.style.opacity = '0.45';
			}
		};
		const onUp = (upEvent: PointerEvent) => {
			itemEl.removeEventListener('pointermove', onMove);
			itemEl.removeEventListener('pointerup', onUp);
			itemEl.style.opacity = '';
			if (!moved || !element) return;
			const winR = element.getBoundingClientRect();
			const outside =
				upEvent.clientX < winR.left ||
				upEvent.clientX > winR.right ||
				upEvent.clientY < winR.top ||
				upEvent.clientY > winR.bottom;
			if (outside && item.kind === 'file') desktop.restoreFile(item.id, upEvent.clientX, upEvent.clientY);
		};
		itemEl.addEventListener('pointermove', onMove);
		itemEl.addEventListener('pointerup', onUp);
	}

	let element = $state<HTMLElement | undefined>();
</script>

<div class="trash" bind:this={element}>
	{#if trashed.length === 0}
		<div class="dialog">
			<span class="dicon info" aria-hidden="true">i</span>
			<p>{strings.trash.empty}</p>
		</div>
	{:else}
		<ul class="items">
			{#each trashed as item (item.id)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<li class="item" onpointerdown={(event) => fileDrag(event, item)}>
					<span class="thumb" aria-hidden="true">
						{#if item.kind === 'app'}
							{item.icon}
						{:else}
							{#if item.file.kind === 'image'}
								<img src={item.file.dataUrl} alt="" draggable="false" />
							{:else}
								<AppIcon art="file" />
							{/if}
						{/if}
					</span>
					<span class="name">{item.label}</span>
					<button
						class="btn"
						title={strings.trash.restore}
						onclick={(event) => {
							event.stopPropagation();
							restore(item);
						}}
					>↩ {strings.trash.restore}</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.trash {
		height: 100%;
	}

	.items {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.item {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 7px 8px;
		border-bottom: 1px solid var(--edge-shadow);
		box-shadow: 0 1px 0 var(--edge-light);
		touch-action: none;
	}

	.item:hover {
		background: var(--panel);
	}

	.item .thumb {
		width: 30px;
		height: 30px;
		display: grid;
		place-items: center;
		overflow: hidden;
		background: #fff;
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		padding: 2px;
		flex: none;
		font-size: calc(15px * var(--font-esc));
	}

	.item .thumb :global(img) {
		max-width: 100%;
		max-height: 100%;
	}

	.item .thumb :global(svg) {
		width: 24px;
		height: 24px;
	}

	.item .name {
		flex: 1;
		min-width: 0;
		font-size: calc(15px * var(--font-esc));
		color: var(--ink-soft);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.item .btn {
		padding: 4px 10px;
		font-size: calc(10px * var(--font-esc));
		flex: none;
	}
</style>
