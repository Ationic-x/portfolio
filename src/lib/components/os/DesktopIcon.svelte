<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { type AppMeta } from '#lib/os/apps';
	import AppIcon from './AppIcon.svelte';

	let { app, label }: { app: AppMeta; label: string } = $props();

	const pos = $derived(desktop.appPosition(app.id));
	let dragging = $state(false);
	const selected = $derived(desktop.selectedIds.includes(app.id));
	const isTrash = $derived(app.id === 'trash');
	const currentLabel = $derived(desktop.iconLabel(app.id, label));
	const renaming = $derived(desktop.renamingId === app.id);

	let renameValue = $state('');
	let renameEl = $state<HTMLInputElement | undefined>();

	$effect(() => {
		if (renaming) {
			renameValue = currentLabel;
			setTimeout(() => renameEl?.select(), 30);
		}
	});

	function confirmRename() {
		if (renaming) desktop.confirmRename(app.id, renameValue);
	}

	// easter egg: the bin "deleted" with right click shrinks, hides, pops back
	const fasePapelera = $derived(isTrash ? desktop.trashPhase : 'visible');
	const montada = $derived(fasePapelera !== 'hidden');

	// icon with its window open (folders, 'projects'): locked until closed
	const bloqueada = () => desktop.iconLocked(app.id);
	let avisadaBloqueo = false;

	// flight towards the recycle bin when something is deleted with right click
	let rootEl = $state<HTMLElement | undefined>();
	$effect(() => {
		if (desktop.flyingId !== app.id || !rootEl) return;
		const trash = document.querySelector('[data-trash]');
		if (!trash) {
			desktop.confirmFly(app.id);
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
			desktop.confirmFly(app.id);
		}, 650);
	});

	/** Drag with a 5px threshold (below it, pointerup counts as a click);
	 *  a selected icon drags the whole group from its origins. */
	function startDrag(event: PointerEvent) {
		if (event.button !== 0 || renaming) return;
		const element = event.currentTarget as HTMLElement;
		const startX = event.clientX;
		const startY = event.clientY;
		const origin = { ...pos };
		let moved = false;
		avisadaBloqueo = false;
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture (for example synthetic events): the local listeners are enough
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
				// does not move; the notice shows once per attempt
				if (!avisadaBloqueo) {
					desktop.warnFolderOpen();
					avisadaBloqueo = true;
				}
				return;
			}
			if (selected) desktop.moveGroup(dx, dy);
			else desktop.moveIcon(app.id, origin.x + dx, origin.y + dy);
			// hot bin (red) or target folder (blue); the bin has priority
			const overTrash =
				app.id !== 'trash' && desktop.pointerOverTrash(event.clientX, event.clientY);
			desktop.trashHot = overTrash;
			desktop.folderHot = overTrash
				? null
				: desktop.folderAtPoint(event.clientX, event.clientY, app.id) ??
					desktop.folderWindowAtPoint(event.clientX, event.clientY) ??
					(desktop.appAtPoint(event.clientX, event.clientY, app.id) === 'projects'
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
				// drop over a folder (icon or its open window): the selection goes
				// in as shortcuts; the pinned bin warns and animates back
				const folder =
					desktop.folderAtPoint(upEvent.clientX, upEvent.clientY, app.id) ??
					desktop.folderWindowAtPoint(upEvent.clientX, upEvent.clientY);
				if (folder && app.id === 'trash') {
					desktop.warnPinned();
					desktop.moveWithReturnAnim(app.id, origin.x, origin.y, true);
					return;
				}
				if (folder) {
					if (selected) {
						desktop.moveSelectionToFolder(folder);
						return;
					}
					if (desktop.putInFolder(app.id, folder, true)) {
						return;
					}
				}
				// drop over 'projects' (icon or window): no permission,
				// the icon animates back to its place
				if (
					desktop.appAtPoint(upEvent.clientX, upEvent.clientY, app.id) === 'projects' ||
					desktop.windowAtPoint(upEvent.clientX, upEvent.clientY) === 'projects'
				) {
					desktop.permissionDialog();
					if (selected) desktop.revertGroupAnimated();
					else desktop.moveWithReturnAnim(app.id, origin.x, origin.y, true);
					return;
				}
				// drop over the bin recycles the icon (or the whole selection)
				const sobreLaPapelera =
					app.id !== 'trash' && desktop.pointerOverTrash(upEvent.clientX, upEvent.clientY);
				if (sobreLaPapelera) {
					desktop.trashDrop(app.id);
					return;
				}
				desktop.trashHot = false;
				// grid magnet snaps to the closest cell; if it fits nowhere, back home
				if (!desktop.magnetSnap(app.id, true)) {
					if (selected) desktop.revertGroup();
					else desktop.moveIcon(app.id, origin.x, origin.y);
				}
				return;
			}
			desktop.open(app.id);
		};
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerup', onUp);
	}
</script>

	{#if montada && desktop.deleteStep < 2 && !desktop.trashedApps.includes(app.id) && !desktop.folderOfApp(app.id)}
	{#if renaming}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="dsk-icon renaming" style:left="{pos.x / desktop.iconScale}px" style:top="{pos.y / desktop.iconScale}px">
			<span class="art" aria-hidden="true"><AppIcon art={app.art} /></span>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:this={renameEl}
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
			class="dsk-icon"
			class:selected
			class:dragging
			class:papelera-out={fasePapelera === 'leaving'}
			class:papelera-in={fasePapelera === 'entering'}
			class:trash-hot={isTrash && desktop.trashHot}
			class:folder-hot={desktop.folderHot === app.id && app.id === 'projects'}
			class:open={desktop.iconLocked(app.id)}
			class:volviendo={desktop.animReturn.includes(app.id)}
			data-trash={isTrash ? '1' : undefined}
			data-icon-id={app.id}
			style:left="{pos.x / desktop.iconScale}px"
			style:top="{pos.y / desktop.iconScale}px"
			style:zoom={desktop.iconScale}
			onpointerdown={startDrag}
			title={currentLabel}
		>
			<span class="art" aria-hidden="true"><AppIcon art={app.art} /></span>
			<span class="label">{currentLabel}</span>
		</button>
	{/if}
{/if}

<style>
	/* do not rename .dsk-icon to .dicon: clashes with the global dialog class in app.css */
	.dsk-icon {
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

	.dsk-icon:hover .art :global(svg) {
		transform: scale(1.08);
	}

	.dsk-icon:focus,
	.dsk-icon:focus-visible {
		outline: none;
	}

	.dsk-icon.dragging {
		/* above any window while being dragged */
		z-index: 4000;
		opacity: 0.85;
	}

	.dsk-icon.selected {
		outline: 1px dashed var(--accent-2);
		outline-offset: -3px;
		background: rgba(34, 211, 238, 0.12);
		border-radius: 6px;
	}

	/* The recycle bin "opens its mouth" when a file flies towards it */
	.dsk-icon.trash-hot {
		outline: 2px solid #FF6E6E;
		outline-offset: -3px;
		background: rgba(255, 110, 110, 0.3);
		border-radius: 6px;
	}

	.dsk-icon.folder-hot {
		outline: 2px solid #2f6fd8;
		outline-offset: -3px;
		background: rgba(47, 111, 216, 0.18);
		border-radius: 6px;
	}

	/* black and white while its window is open */
	.dsk-icon.open {
		filter: grayscale(1);
		opacity: 0.85;
	}

	/* animated return after a failed action (class applies before left/top moves) */
	.dsk-icon.volviendo {
		transition:
			left 0.34s cubic-bezier(0.2, 0.8, 0.3, 1),
			top 0.34s cubic-bezier(0.2, 0.8, 0.3, 1);
		z-index: 4000;
	}

	.dsk-icon.papelera-out {
		animation: papelera-out 0.6s cubic-bezier(0.6, 0, 0.9, 0.4) forwards;
	}

	.dsk-icon.papelera-in {
		animation: papelera-in 0.48s cubic-bezier(0.2, 1.4, 0.4, 1) both;
	}

	@keyframes papelera-out {
		60% {
			transform: scale(1.15) rotate(-6deg);
			opacity: 1;
		}

		100% {
			transform: scale(0) rotate(14deg);
			opacity: 0;
		}
	}

	@keyframes papelera-in {
		from {
			transform: scale(0.2);
			opacity: 0;
		}

		70% {
			transform: scale(1.12);
			opacity: 1;
		}

		to {
			transform: scale(1);
			opacity: 1;
		}
	}

	.art {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
	}

	.art :global(svg) {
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
</style>

