<script lang="ts">
	import { desktop, type DesktopFile } from '#lib/os/desktop.svelte';
	import AppIcon from './AppIcon.svelte';

	let { file, x, y }: { file: DesktopFile; x: number; y: number } = $props();

	const pos = $derived(desktop.filePos[file.id] ?? { x, y });
	let dragging = $state(false);
	const selected = $derived(desktop.selectedIds.includes(file.id));
	const renaming = $derived(desktop.renamingId === file.id);

	let renameValue = $state('');
	let renombreEl = $state<HTMLInputElement | undefined>();

	$effect(() => {
		if (renaming) {
			renameValue = file.name;
			setTimeout(() => renombreEl?.select(), 30);
		}
	});

	function confirmRename() {
		if (renaming) desktop.confirmRename(file.id, renameValue);
	}

	// flight towards the recycle bin when something is deleted with right click
	let rootEl = $state<HTMLElement | undefined>();
	$effect(() => {
		if (desktop.flyingId !== file.id || !rootEl) return;
		const trash = document.querySelector('[data-trash]');
		if (!trash) {
			desktop.confirmFly(file.id);
			return;
		}
		const icon = rootEl.getBoundingClientRect();
		const target = trash.getBoundingClientRect();
		const dx = target.left + target.width / 2 - (icon.left + icon.width / 2);
		const dy = target.top + target.height / 2 - (icon.top + icon.height / 2);
		rootEl.style.transition = 'transform 0.6s cubic-bezier(0.5, 0, 0.9, 0.4), opacity 0.6s ease';
		rootEl.style.transform = `translate(${dx}px, ${dy}px) scale(0.12)`;
		rootEl.style.opacity = '0.25';
		setTimeout(() => {
			if (rootEl) {
				rootEl.style.transition = '';
				rootEl.style.transform = '';
				rootEl.style.opacity = '';
			}
			desktop.confirmFly(file.id);
		}, 650);
	});

	function startDrag(event: PointerEvent) {
		if (event.button !== 0 || renaming) return;
		const element = event.currentTarget as HTMLElement;
		const startX = event.clientX;
		const startY = event.clientY;
		const origin = { ...pos };
		let moved = false;
		let avisada = false;
		// a folder with its window open cannot be moved
		const bloqueada = () => file.kind === 'folder' && desktop.isFolderOpen(file.id);
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture: local listeners
		}

		if (selected) desktop.beginGroupMove();

		const onMove = (event: PointerEvent) => {
			const dx = event.clientX - startX;
			const dy = event.clientY - startY;
			if (!moved && Math.hypot(dx, dy) > 5) {
				moved = true;
				dragging = true;
			}
			if (!moved) return;
			if (bloqueada()) {
				// does not move a pixel; the notice shows once per attempt
				if (!avisada) {
					desktop.warnFolderOpen();
					avisada = true;
				}
				return;
			}
			if (selected) desktop.moveGroup(dx, dy);
			else desktop.moveFilePos(file.id, origin.x + dx, origin.y + dy);
			// hot bin (red) or target folder (blue); the bin has priority
			const overTrash = desktop.pointerOverTrash(event.clientX, event.clientY);
			desktop.trashHot = overTrash;
			desktop.folderHot = overTrash
				? null
				: desktop.folderAtPoint(event.clientX, event.clientY, file.id) ??
					desktop.folderWindowAtPoint(event.clientX, event.clientY) ??
					(desktop.appAtPoint(event.clientX, event.clientY, file.id) === 'projects'
						? 'projects'
						: null);
		};
		const onUp = (upEvent: PointerEvent) => {
			element.removeEventListener('pointermove', onMove);
			element.removeEventListener('pointerup', onUp);
			dragging = false;
			desktop.folderHot = null;
			if (moved) {
				if (bloqueada()) return;
				// drop over a folder (icon or its open window): the selection goes in
				const folder =
					desktop.folderAtPoint(upEvent.clientX, upEvent.clientY, file.id) ??
					desktop.folderWindowAtPoint(upEvent.clientX, upEvent.clientY);
				if (folder) {
					if (selected) {
						desktop.moveSelectionToFolder(folder);
						return;
					}
					if (desktop.putInFolder(file.id, folder, false)) {
						return;
					}
				}
				// drop over 'projects' (icon or window): no permission,
				// the element animates back to its place
				if (
					desktop.appAtPoint(upEvent.clientX, upEvent.clientY, file.id) === 'projects' ||
					desktop.windowAtPoint(upEvent.clientX, upEvent.clientY) === 'projects'
				) {
					desktop.permissionDialog();
					if (selected) desktop.revertGroupAnimated();
					else desktop.moveWithReturnAnim(file.id, origin.x, origin.y, false);
					return;
				}
				// drop over the bin recycles the file (or the whole selection)
				if (desktop.pointerOverTrash(upEvent.clientX, upEvent.clientY)) {
					desktop.trashDrop(file.id);
					return;
				}
				desktop.trashHot = false;
				// grid magnet snaps to the closest cell; if it fits nowhere, back home
				if (!desktop.magnetSnap(file.id, false)) {
					if (selected) desktop.revertGroup();
					else desktop.moveFilePos(file.id, origin.x, origin.y);
				}
				return;
			}
			desktop.open(file.id);
		};
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerup', onUp);
	}
</script>

{#if renaming}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="dfsk-icon renaming" style:left="{pos.x / desktop.iconScale}px" style:top="{pos.y / desktop.iconScale}px">
		<span class="thumb" class:paper={file.kind === 'image'} aria-hidden="true">
			{#if file.kind === 'image'}
				<img src={file.dataUrl} alt="" draggable="false" />
			{:else if file.kind === 'folder'}
				<AppIcon art="folder" />
			{:else}
				<AppIcon art="file" />
			{/if}
		</span>
		<!-- svelte-ignore a11y_autofocus -->
		<input
			bind:this={renombreEl}
			bind:value={renameValue}
			onpointerdown={(event) => event.stopPropagation()}
			onclick={(event) => event.stopPropagation()}
			onkeydown={(event) => {
				if (event.key === 'Enter') confirmRename();
				if (event.key === 'Escape') desktop.renamingId = null;
			}}
			onblur={confirmRename}
			spellcheck="false"
			autocomplete="off"
			autofocus
			maxlength="24"
			aria-label="Nuevo nombre"
		/>
	</div>
{:else}
	<button
		bind:this={rootEl}
		class="dfsk-icon"
		class:selected
		class:dragging
		class:folder-hot={desktop.folderHot === file.id}
		class:open={file.kind === 'folder' && desktop.isFolderOpen(file.id)}
		class:volviendo={desktop.animReturn.includes(file.id)}
		data-icon-id={file.id}
		style:left="{pos.x / desktop.iconScale}px"
		style:top="{pos.y / desktop.iconScale}px"
		style:zoom={desktop.iconScale}
		onpointerdown={startDrag}
		title={file.name}
	>
		<span class="thumb" class:paper={file.kind === 'image'} aria-hidden="true">
			{#if file.kind === 'image'}
				<img src={file.dataUrl} alt="" draggable="false" />
			{:else if file.kind === 'folder'}
				<AppIcon art="folder" />
			{:else}
				<AppIcon art="file" />
			{/if}
		</span>
		<span class="label">{file.name}</span>
	</button>
	{/if}

<style>
	.dfsk-icon {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		width: 92px;
		padding: 8px 4px 6px;
		background: none;
		border: none;
		font: inherit;
		color: inherit;
		touch-action: none;
		pointer-events: auto;
		user-select: none;
		-webkit-user-select: none;
	}

	.dfsk-icon:hover .thumb :global(img),
	.dfsk-icon:hover .thumb :global(svg) {
		transform: scale(1.05);
	}

	.dfsk-icon:focus,
	.dfsk-icon:focus-visible {
		outline: none;
	}

	.dfsk-icon.dragging {
		/* above any window while being dragged */
		z-index: 4000;
		opacity: 0.85;
	}

	.dfsk-icon.selected {
		outline: 1px dashed var(--accent-2);
		outline-offset: -3px;
		background: rgba(34, 211, 238, 0.12);
		border-radius: 6px;
	}

	.dfsk-icon.folder-hot {
		outline: 2px solid #2f6fd8;
		outline-offset: -3px;
		background: rgba(47, 111, 216, 0.18);
		border-radius: 6px;
	}

	.dfsk-icon.open {
		filter: grayscale(1);
		opacity: 0.85;
	}

	/* animated return after a failed action (class applies before left/top moves) */
	.dfsk-icon.volviendo {
		transition:
			left 0.34s cubic-bezier(0.2, 0.8, 0.3, 1),
			top 0.34s cubic-bezier(0.2, 0.8, 0.3, 1);
		z-index: 4000;
	}

	input {
		width: 100%;
		font-family: var(--font-ui);
		font-size: calc(11px * var(--font-esc));
		font-weight: 700;
		text-align: center;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--accent);
		border-radius: 3px;
		padding: 2px 4px;
		outline: none;
	}

	.thumb {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		overflow: hidden;
		border: none;
		border-radius: 3px;
		padding: 2px;
	}

	/* only images carry the white paper (text notes looked worse with it) */
	.thumb.paper {
		background: #fff;
		border: 1px solid var(--edge-dark);
	}

	.thumb :global(img) {
		max-width: 100%;
		max-height: 100%;
		transition: transform 0.15s ease;
		/* no native browser drag: it clashes with the pointer drag ghost */
		-webkit-user-drag: none;
		user-select: none;
	}

	.thumb :global(svg) {
		width: 40px;
		height: 40px;
		transition: transform 0.15s ease;
	}

	.label {
		font-family: var(--font-ui);
		font-size: calc(11px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.04em;
		color: #fff;
		text-shadow:
			0 1px 2px rgba(10, 3, 30, 0.9),
			0 0 8px rgba(10, 3, 30, 0.7);
		text-align: center;
		line-height: 1.25;
		word-break: break-all;
	}
</style>
