<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	
	const strings = $derived(ui[i18n.lang]);

	const prompt = $derived(desktop.namePrompt);

	let name = $state('');
	let inputEl = $state<HTMLInputElement | undefined>();

	// every time it opens, prefill with the factory name and selection
	$effect(() => {
		if (prompt) {
			name = desktop.suggestedName(prompt.kind);
			setTimeout(() => inputEl?.select(), 30);
		}
	});

	function confirm() {
		desktop.confirmPrompt(name);
		// if the name clashed, the prompt stays open with the error
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			confirm();
		} else if (event.key === 'Escape') {
			desktop.closePrompt();
		}
	}
</script>

{#if prompt}
	<div
		class="curtain"
		role="dialog"
		aria-modal="true"
		aria-label={prompt.kind === 'text'
			? strings.desktop.promptText
			: prompt.kind === 'folder'
				? strings.desktop.promptFolder
				: strings.desktop.promptDrawing}
	>
		<div class="prompt window">
			<prompt class="question">
				{prompt.kind === 'text'
					? strings.desktop.promptText
					: prompt.kind === 'folder'
						? strings.desktop.promptFolder
						: strings.desktop.promptDrawing}
			</prompt>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:this={inputEl}
				bind:value={name}
				onkeydown={onKeydown}
				spellcheck="false"
				autocomplete="off"
				maxlength="24"
				autofocus
			/>
			{#if prompt.error}
				<prompt class="error">{prompt.error}</prompt>
			{/if}
			<div class="actions">
				<button class="btn" onclick={() => desktop.closePrompt()}>{strings.desktop.promptCancel}</button>
				<button class="btn btn-primary" onclick={confirm}>{strings.desktop.promptCreate}</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.curtain {
		position: fixed;
		inset: 0;
		z-index: 900;
		display: grid;
		place-items: center;
		background: rgba(4, 2, 12, 0.45);
	}

	.prompt {
		width: min(360px, 86vw);
		padding: 14px 16px 12px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.question {
		margin: 0;
		font-family: var(--font-ui);
		font-size: calc(12px * var(--font-esc));
		font-weight: 700;
		color: var(--ink);
	}

	input {
		font-family: var(--font-ui);
		font-size: calc(12.5px * var(--font-esc));
		font-weight: 700;
		color: var(--ink);
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		padding: 6px 8px;
		outline: none;
	}

	input:focus {
		border-color: var(--accent);
	}

	.error {
		margin: 0;
		font-size: calc(10.5px * var(--font-esc));
		font-weight: 700;
		color: #b31e12;
	}

	.actions {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
		margin-top: 2px;
	}
</style>
