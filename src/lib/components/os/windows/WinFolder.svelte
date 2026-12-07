<script lang="ts">
	import { desktop, isFileId, type DesktopFile } from '#lib/os/desktop.svelte';
	import { APPS } from '#lib/os/apps';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import AppIcon from '#lib/components/os/AppIcon.svelte';

	let { folderId }: { folderId: string } = $props();

	const strings = $derived(ui[i18n.lang]);

	const folder = $derived(
		desktop.files.find((file) => file.id === folderId && file.kind === 'folder') as
			| (DesktopFile & { kind: 'folder' })
			| undefined
	);
	const contents = $derived(folder ? desktop.folderContents(folderId) : { files: [], apps: [] });

	const highlight = $derived(desktop.folderHot === folderId);

	/** Right click: folder menu via the store (backdrop-filter breaks inner position:fixed). */
	function openMenu(event: MouseEvent) {
		event.preventDefault();
		event.stopPropagation();
		const item = (event.target as HTMLElement).closest('[data-item-id]');
		if (item) {
			const id = item.getAttribute('data-item-id') ?? '';
			desktop.openWindowMenu({
				x: event.clientX,
				y: event.clientY,
				folderId,
				itemId: id,
				isApp: desktop.folderOfApp(id) === folderId
			});
			return;
		}
		desktop.openWindowMenu({ x: event.clientX, y: event.clientY, folderId });
	}

	function openFile(file: DesktopFile) {
		desktop.open(file.id);
	}

	/* Multiple selection (Ctrl+click) */
	let selection = $state<string[]>([]);

	function backgroundDown(event: PointerEvent) {
		if (!(event.target as HTMLElement).closest('[data-item-id]')) selection = [];
	}

	/* Inline item renaming (via desktop.renamingId) */

	let renameValue = $state('');
	let renameEl = $state<HTMLInputElement | undefined>();

	// when the store marks an item of this folder, prefill and select
	$effect(() => {
		const id = desktop.renamingId;
		if (!id || !contents.files.some((file) => file.id === id)) return;
		const file = desktop.files.find((x) => x.id === id);
		renameValue = file?.name ?? id;
		setTimeout(() => renameEl?.select(), 30);
	});

	function confirmRename() {
		if (desktop.renamingId) desktop.confirmRename(desktop.renamingId, renameValue);
	}

	/* Items: click opens, Ctrl+click selects, drag moves the item or the whole selected group */
	/** Drag ghost shaped like a desktop icon (transparent). */
	function createGhost(itemEl: HTMLElement): HTMLElement {
		const ghost = document.createElement('div');
		ghost.style.cssText = [
			'position:fixed',
			'left:0',
			'top:0',
			'width:92px',
			'display:flex',
			'flex-direction:column',
			'align-items:center',
			'gap:6px',
			'padding:8px 4px 6px',
			'opacity:0.95',
			'pointer-events:none',
			'z-index:4000',
			'filter:drop-shadow(0 14px 18px rgba(3, 14, 26, 0.45))'
		].join(';');
		const thumb = itemEl.querySelector('.thumb');
		if (thumb) {
			const ghostThumb = thumb.cloneNode(true) as HTMLElement;
			ghostThumb.style.background = 'transparent';
			ghostThumb.style.border = 'none';
			ghostThumb.style.boxShadow = 'none';
			ghostThumb.style.borderRadius = '0';
			ghost.appendChild(ghostThumb);
		}
		const nameEl = document.createElement('span');
		nameEl.textContent = itemEl.querySelector('.name')?.textContent ?? '';
		nameEl.style.cssText =
			'max-width:92px;font-family:var(--font-ui);font-size:calc(11px * var(--font-esc));font-weight:700;letter-spacing:0.04em;color:#fff;text-align:center;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 2px rgba(10,3,30,0.9),0 0 8px rgba(10,3,30,0.7);';
		ghost.appendChild(nameEl);
		document.body.appendChild(ghost);
		return ghost;
	}

	function itemDrag(event: PointerEvent, id: string, isApp: boolean) {
		if (event.button !== 0 || desktop.renamingId === id) return;
		const itemEl = event.currentTarget as HTMLElement;
		const sx = event.clientX;
		const sy = event.clientY;
		// if an already selected item is grabbed, the whole group moves
		const ids = selection.includes(id) ? [...selection] : [id];
		let moved = false;
		const ghosts: { element: HTMLElement; ox: number; oy: number }[] = [];
		try {
			itemEl.setPointerCapture(event.pointerId);
		} catch {
			// no capture: the element listeners are enough
		}
		const anchor = itemEl.getBoundingClientRect();
		const onMove = (moveEvent: PointerEvent) => {
			if (!moved && Math.hypot(moveEvent.clientX - sx, moveEvent.clientY - sy) > 5) {
				moved = true;
				// one ghost per group element, at its relative position
				for (const mid of ids) {
					const itemMatch =
						mid === id
							? itemEl
							: [...(element?.querySelectorAll('.item') ?? [])].find(
									(li) => li.getAttribute('data-item-id') === mid
								);
					if (!itemMatch) continue;
					const rM = itemMatch.getBoundingClientRect();
					const file = createGhost(itemMatch as HTMLElement);
					ghosts.push({ element: file, ox: rM.x - anchor.x, oy: rM.y - anchor.y });
				}
				itemEl.style.opacity = '0.35';
			}
			if (!moved) return;
			for (const fg of ghosts) {
				fg.element.style.transform = `translate(${moveEvent.clientX - 46 + fg.ox}px, ${moveEvent.clientY - 20 + fg.oy}px)`;
			}
			const overTrash = desktop.pointerOverTrash(moveEvent.clientX, moveEvent.clientY);
			desktop.trashHot = overTrash;
			desktop.folderHot = overTrash
				? null
				: (desktop.folderAtPoint(moveEvent.clientX, moveEvent.clientY, id) ??
					desktop.folderWindowAtPoint(moveEvent.clientX, moveEvent.clientY));
		};
		const onUp = (upEvent: PointerEvent) => {
			itemEl.removeEventListener('pointermove', onMove);
			itemEl.removeEventListener('pointerup', onUp);
			itemEl.style.opacity = '';
			for (const fg of ghosts) fg.element.remove();
			desktop.trashHot = false;
			desktop.folderHot = null;
			if (!moved) {
				// Ctrl+click toggles selection; plain click opens
				if (upEvent.ctrlKey || upEvent.metaKey) {
					selection = selection.includes(id)
						? selection.filter((s) => s !== id)
						: [...selection, id];
				} else {
					if (selection.length) selection = [];
					desktop.open(id);
				}
				return;
			}
			if (ids.length > 1) selection = []; // the group travels along
			if (desktop.pointerOverTrash(upEvent.clientX, upEvent.clientY)) {
				for (const mid of ids) desktop.trashDrop(mid);
				return;
			}
			// drop over another folder (icon or window): all go in
			const targetFolder =
				desktop.folderAtPoint(upEvent.clientX, upEvent.clientY, id) ??
				desktop.folderWindowAtPoint(upEvent.clientX, upEvent.clientY);
			if (targetFolder && targetFolder !== folderId) {
				for (const mid of ids) {
					if (mid === targetFolder) continue;
					desktop.putInFolder(mid, targetFolder, !isFileId(mid));
				}
				return;
			}
			// drop over 'projects': no permissions
			if (
				desktop.appAtPoint(upEvent.clientX, upEvent.clientY, id) === 'projects' ||
				desktop.windowAtPoint(upEvent.clientX, upEvent.clientY) === 'projects'
			) {
				desktop.permissionDialog();
				return;
			}
			// drop outside the window: all go back to the desktop near the drop point
			const winR = element!.getBoundingClientRect();
			const outside =
				upEvent.clientX < winR.left ||
				upEvent.clientX > winR.right ||
				upEvent.clientY < winR.top ||
				upEvent.clientY > winR.bottom;
			if (outside) {
				for (const mid of ids) {
					desktop.takeOutOfFolder(mid, !isFileId(mid), upEvent.clientX, upEvent.clientY);
				}
			}
		};
		itemEl.addEventListener('pointermove', onMove);
		itemEl.addEventListener('pointerup', onUp);
	}

	let element = $state<HTMLElement | undefined>();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="folder"
	class:highlight
	bind:this={element}
	oncontextmenu={openMenu}
	onpointerdown={backgroundDown}
>
	{#if !folder}
		<div class="dialog">
			<span class="dicon" aria-hidden="true">✕</span>
			<p>{strings.folder.missing}</p>
		</div>
	{:else if contents.files.length === 0 && contents.apps.length === 0}
		<div class="dialog">
			<span class="dicon" aria-hidden="true">▦</span>
			<p>{strings.folder.empty}</p>
			<p class="empty-hint">
				{strings.folder.hint}
			</p>
		</div>
	{:else}
		<ul class="items">
			{#each contents.files as file (file.id)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<li
					class="item"
					class:renaming={desktop.renamingId === file.id}
					class:selected={selection.includes(file.id)}
					data-item-id={file.id}
					onpointerdown={(event) => itemDrag(event, file.id, false)}
				>
					<span class="thumb" aria-hidden="true">
						{#if file.kind === 'image'}
							<img src={file.dataUrl} alt="" draggable="false" />
						{:else if file.kind === 'folder'}
							<AppIcon art="folder" />
						{:else}
							<AppIcon art="file" />
						{/if}
					</span>
					{#if desktop.renamingId === file.id}
						<!-- svelte-ignore a11y_autofocus -->
						<input
							bind:this={renameEl}
							bind:value={renameValue}
							onpointerdown={(event) => event.stopPropagation()}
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
					{:else}
						<span class="name">{file.name}</span>
					{/if}
				</li>
			{/each}
			{#each contents.apps as appId (appId)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<li
					class="item"
					class:selected={selection.includes(appId)}
					data-item-id={appId}
					onpointerdown={(event) => itemDrag(event, appId, true)}
				>
					<span class="thumb" aria-hidden="true"><AppIcon art={APPS[appId]?.art ?? 'file'} /></span>
					<span class="name">{desktop.iconLabel(appId, appId)}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.folder {
		height: 100%;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 12px 16px;
		font-family: var(--font-ui);
		user-select: none;
		position: relative;
	}

	.folder.highlight {
		outline: 2px solid #2f6fd8;
		outline-offset: -4px;
		background: rgba(47, 111, 216, 0.08);
	}

	.dialog {
		height: 100%;
		display: flex;
		flex-direction: column;
		gap: 8px;
		align-items: center;
		justify-content: center;
		text-align: center;
		font-size: calc(15px * var(--font-esc));
		color: var(--ink);
	}

	.dicon {
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		background: var(--panel);
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow: var(--bevel-out);
	}

	.empty-hint {
		margin: 0;
		font-size: calc(10.5px * var(--font-esc));
		color: var(--ink-soft);
	}

	.items {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		gap: 8px;
		align-content: start;
	}

	.item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 9px 6px 7px;
		background: var(--surface);
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
		box-shadow: var(--bevel-out);
		user-select: none;
	}

	.item:hover {
		background: var(--panel);
	}

	.item:active {
		box-shadow: var(--bevel-in);
	}

	.item.selected {
		outline: 1px dashed var(--accent-2);
		outline-offset: -3px;
		background: rgba(34, 211, 238, 0.12);
	}

	.thumb {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		background: var(--panel);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		overflow: hidden;
	}

	.thumb img {
		max-width: 100%;
		max-height: 100%;
		-webkit-user-drag: none;
		user-select: none;
	}

	.name {
		max-width: 100%;
		font-size: calc(11px * var(--font-esc));
		font-weight: 700;
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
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
