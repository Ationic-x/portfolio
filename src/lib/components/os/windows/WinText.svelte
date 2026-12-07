<script lang="ts">
	import { desktop, type TextFile } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	let { file }: { file: TextFile } = $props();
	const strings = $derived(ui[i18n.lang].files);

	let renaming = $state(false);
	let newName = $state('');

	function confirmRename() {
		if (newName.trim()) file.name = newName.trim();
		renaming = false;
	}

	function download() {
		const blob = new Blob([file.text ?? ''], { type: 'text/plain;charset=utf-8' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `${file.name}.txt`;
		a.click();
		URL.revokeObjectURL(a.href);
	}

	function remove() {
		desktop.trashFile(file.id);
	}
</script>

<div class="pad">
	<div class="paper">
		<textarea bind:value={file.text} spellcheck="false" aria-label={file.name}></textarea>
	</div>
	<div class="actions">
		<span class="chars">{(file.text ?? '').length} {strings.chars}</span>
		<span class="spacer"></span>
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
		<button class="btn" onclick={download}>{strings.download} ▸</button>
		<button class="btn btn-primary" onclick={remove}>{strings.delete}</button>
	</div>
</div>

<style>
	.pad {
		display: flex;
		flex-direction: column;
		gap: 10px;
		height: 100%;
		padding: 12px;
	}

	.paper {
		flex: 1;
		min-height: 0;
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-in);
		padding: 10px;
	}

	textarea {
		width: 100%;
		height: 100%;
		border: none;
		outline: none;
		background: transparent;
		resize: none;
		font: 14px/1.6 var(--font-ui);
		color: var(--ink-soft);
		display: block;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.chars {
		font-family: var(--font-mono);
		font-size: calc(11px * var(--font-esc));
		color: var(--ink-soft);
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
