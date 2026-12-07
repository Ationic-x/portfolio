<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n, toggleLang } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	let {
		x,
		y,
		onclose,
		icon
	}: {
		x: number;
		y: number;
		onclose: () => void;
		icon?: { id: string; isApp: boolean; isTrash: boolean } | null;
	} = $props();

	const strings = $derived(ui[i18n.lang]);

	// born at the cursor, corrected after measuring: shifts just enough to fit
	let menuEl = $state<HTMLElement | undefined>();
	let adjust = $state({ x: 0, y: 0 });

	$effect(() => {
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

	const pos = $derived({ x: x + adjust.x, y: y + adjust.y });

	function run(action: () => void) {
		action();
		onclose();
	}
</script>

{#if icon}
	<div class="ctx-menu window" bind:this={menuEl} style:left="{pos.x}px" style:top="{pos.y}px" role="menu">
		<button
			class="ctx-item"
			role="menuitem"
			onclick={() =>
				run(() => {
					desktop.startRename(icon.id);
				})}
		>
			<span class="tile" aria-hidden="true">✎</span>
			{strings.context.rename}
		</button>
		<button
			class="ctx-item danger"
			role="menuitem"
			onclick={() =>
				run(() => {
					if (icon.isTrash) desktop.trashEasterEgg();
					else desktop.flyToTrash(icon.id);
				})}
		>
			<span class="tile" aria-hidden="true">✕</span>
			{strings.context.delete}
		</button>
	</div>
{:else}
	<div class="ctx-menu window" bind:this={menuEl} style:left="{pos.x}px" style:top="{pos.y}px" role="menu">
		<button
			class="ctx-item"
			role="menuitem"
			onclick={() =>
				run(() => {
					desktop.openPrompt('folder', { atX: x, atY: y });
				})}
		>
			<span class="tile" aria-hidden="true">▦</span>
			{strings.context.newFolder}
		</button>
		<button
			class="ctx-item"
			role="menuitem"
			onclick={() =>
				run(() => {
					desktop.openPrompt('text', { atX: x, atY: y });
				})}
		>
			<span class="tile" aria-hidden="true">✎</span>
			{strings.context.newText}
		</button>
		<button
			class="ctx-item"
			role="menuitem"
			onclick={() =>
				run(() => {
					desktop.open('config');
				})}
		>
			<span class="tile" aria-hidden="true">⚙</span>
			{strings.context.displaySettings}
		</button>
		<hr class="etch" />
		<button class="ctx-item" role="menuitem" onclick={() => run(() => location.reload())}>
			<span class="tile" aria-hidden="true">↻</span>
			{strings.context.refresh}
		</button>
		<button class="ctx-item" role="menuitem" onclick={() => run(() => desktop.organizeIcons())}>
			<span class="tile" aria-hidden="true">▦</span>
			{strings.context.organize}
		</button>
		<hr class="etch" />
		<button class="ctx-item" role="menuitem" onclick={() => run(toggleLang)}>
			<span class="tile" aria-hidden="true">⌨</span>
			{strings.context.lang}
		</button>
		<button class="ctx-item danger" role="menuitem" onclick={() => run(() => desktop.shutdown())}>
			<span class="tile" aria-hidden="true">⏻</span>
			{strings.context.shutdown}
		</button>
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
