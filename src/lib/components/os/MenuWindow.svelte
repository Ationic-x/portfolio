<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const strings = $derived(ui[i18n.lang]);
	const menu = $derived(desktop.windowMenu);

	// born at the cursor, corrected after measuring: shifts just enough to fit
	let menuEl = $state<HTMLElement | undefined>();
	let adjust = $state({ x: 0, y: 0 });

	$effect(() => {
		if (!menu) return;
		adjust = { x: 0, y: 0 };
		requestAnimationFrame(() => {
			if (!menuEl) return;
			const r = menuEl.getBoundingClientRect();
			const maxX = window.innerWidth - 8;
			const maxY = window.innerHeight - 54; // taskbar
			let dx = 0;
			let dy = 0;
			if (r.right > maxX) dx = maxX - r.right;
			if (r.bottom > maxY) dy = maxY - r.bottom;
			if (r.left + dx < 8) dx = 8 - r.left;
			if (r.top + dy < 8) dy = 8 - r.top;
			adjust = { x: dx, y: dy };
		});
	});

	const pos = $derived(menu ? { x: menu.x + adjust.x, y: menu.y + adjust.y } : { x: 0, y: 0 });

	function run(action: () => void) {
		action();
		desktop.closeWindowMenu();
	}

	function createFolder() {
		run(() => {
			if (menu?.folderId) desktop.openPrompt('folder', { parentId: menu.folderId });
			else desktop.permissionDialog();
		});
	}

	function createText() {
		run(() => {
			if (menu?.folderId) desktop.openPrompt('text', { parentId: menu.folderId });
			else desktop.permissionDialog();
		});
	}

	function startRename() {
		const id = menu?.itemId;
		run(() => {
			// in projects everything is denied (permission protected)
			if (menu?.protected) desktop.permissionDialog();
			else if (id) desktop.startRename(id);
			else desktop.permissionDialog();
		});
	}

	function deleteItem() {
		const id = menu?.itemId;
		run(() => {
			if (menu?.protected) desktop.permissionDialog();
			else if (id) desktop.trashDrop(id);
			else desktop.permissionDialog();
		});
	}
</script>

{#if menu}
	<div class="ctx-menu window" bind:this={menuEl} style:left="{pos.x}px" style:top="{pos.y}px" role="menu">
		{#if menu.protected && menu.itemId}
			<!-- project card: only startRename/delete, both denied -->
			<button class="ctx-item" role="menuitem" onclick={startRename}>
				<span class="tile" aria-hidden="true">✎</span>
				{strings.context.rename}
			</button>
			<button class="ctx-item danger" role="menuitem" onclick={deleteItem}>
				<span class="tile" aria-hidden="true">✕</span>
				{strings.context.delete}
			</button>
		{:else if menu.protected}
			<!-- protected background: folder options, all denied -->
			<button class="ctx-item" role="menuitem" onclick={createFolder}>
				<span class="tile" aria-hidden="true">▦</span>
				{strings.context.newFolder}
			</button>
			<button class="ctx-item" role="menuitem" onclick={createText}>
				<span class="tile" aria-hidden="true">✎</span>
				{strings.context.newText}
			</button>
		{:else if menu.itemId}
			<button class="ctx-item" role="menuitem" onclick={startRename}>
				<span class="tile" aria-hidden="true">✎</span>
				{strings.context.rename}
			</button>
			<button class="ctx-item danger" role="menuitem" onclick={deleteItem}>
				<span class="tile" aria-hidden="true">✕</span>
				{strings.context.delete}
			</button>
		{:else}
			<button class="ctx-item" role="menuitem" onclick={createFolder}>
				<span class="tile" aria-hidden="true">▦</span>
				{strings.context.newFolder}
			</button>
			<button class="ctx-item" role="menuitem" onclick={createText}>
				<span class="tile" aria-hidden="true">✎</span>
				{strings.context.newText}
			</button>
		{/if}
	</div>
{/if}

<style>
	.ctx-menu {
		position: fixed;
		width: 230px;
		padding: 8px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		z-index: 300;
	}

	.ctx-item {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 7px 8px;
		border: 1px solid transparent;
		border-radius: 4px;
		background: none;
		font-family: var(--font-ui);
		font-size: calc(11.5px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.04em;
		color: var(--ink);
		text-align: left;
	}

	.ctx-item:hover {
		background: var(--panel);
		border-color: var(--edge-shadow);
		box-shadow: var(--bevel-out);
	}

	.ctx-item .tile {
		width: 26px;
		height: 26px;
		display: grid;
		place-items: center;
		font-size: calc(13px * var(--font-esc));
		background: var(--panel);
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow: var(--bevel-out);
		flex: none;
	}

	.ctx-item.danger:hover {
		color: #b31e12;
	}
</style>
