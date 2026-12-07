<script lang="ts">
	import { desktop, type ImageFile } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	let { file }: { file: ImageFile } = $props();
	const strings = $derived(ui[i18n.lang].files);

	let renaming = $state(false);
	let newName = $state('');

	function confirmRename() {
		if (newName.trim()) file.name = newName.trim();
		renaming = false;
	}

	function download() {
		const a = document.createElement('a');
		a.href = file.dataUrl;
		a.download = `${file.name}.png`;
		a.click();
	}

	function remove() {
		desktop.removeFile(file.id);
	}
</script>

<div class="view">
	<div class="imgview">
		<img src={file.dataUrl} alt={file.name} />
	</div>
	<div class="actions">
		{#if renaming}
			<input
				class="rename-input"
				bind:value={newName}
				onkeydown={(event) => {
					if (event.key === 'Enter') confirmRename();
					if (event.key === 'Escape') renaming = false;
				}}
				onblur={confirmRename}
				aria-label="Nuevo nombre"
				maxlength="40"
			/>
		{:else}
			<button
				class="btn rename-btn"
				title="Renombrar"
				onclick={() => {
					newName = file.name;
					renaming = true;
				}}
			>✎</button>
		{/if}
		<span class="spacer"></span>
		<a class="btn" href={file.dataUrl} download={`${file.name}.png`}>{strings.download} ▸</a>
		<button class="btn btn-primary" onclick={remove}>{strings.delete}</button>
	</div>
</div>

<style>
	.view {
		display: flex;
		flex-direction: column;
		gap: 10px;
		height: 100%;
		padding: 12px;
	}

	.imgview {
		flex: 1;
		min-height: 0;
		display: grid;
		place-items: center;
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-in);
		overflow: hidden;
		padding: 8px;
	}

	img {
		max-width: 100%;
		max-height: 100%;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.spacer {
		flex: 1;
	}

	.rename-btn {
		padding: 4px 8px;
		font-size: calc(12px * var(--font-esc));
	}

	.rename-input {
		font-family: var(--font-ui);
		font-size: calc(12px * var(--font-esc));
		background: var(--paper);
		border: 1px solid var(--accent);
		border-radius: 3px;
		color: var(--ink);
		padding: 3px 6px;
		width: 140px;
		outline: none;
	}
</style>
