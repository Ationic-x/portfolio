<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const strings = $derived(ui[i18n.lang]);
	const dialog = $derived(desktop.dialog);

	function closeIt() {
		desktop.closeDialog();
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' || event.key === 'Escape') closeIt();
	}
</script>

<svelte:window onkeydown={dialog ? onKeydown : undefined} />

{#if dialog}
	<div class="curtain" role="alertdialog" aria-modal="true" aria-label={dialog.title}>
		<div class="dialog window">
			<div class="body-row">
				<span class="icon" aria-hidden="true">⚠</span>
				<div class="texts">
					<p class="title">{dialog.title}</p>
					<p class="text">{dialog.text}</p>
				</div>
			</div>
			<div class="actions">
				<!-- svelte-ignore a11y_autofocus -->
				<button class="btn btn-primary" onclick={closeIt} autofocus>Aceptar</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.curtain {
		position: fixed;
		inset: 0;
		z-index: 950;
		display: grid;
		place-items: center;
		background: rgba(4, 2, 12, 0.35);
	}

	.dialog {
		width: min(420px, 88vw);
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.body-row {
		display: flex;
		gap: 14px;
		align-items: flex-start;
	}

	.icon {
		width: 44px;
		height: 44px;
		flex: none;
		display: grid;
		place-items: center;
		font-size: 22px;
		color: #b31e12;
		background: var(--panel);
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow: var(--bevel-out);
	}

	.title {
		margin: 0 0 6px;
		font-family: var(--font-ui);
		font-size: calc(13px * var(--font-esc));
		font-weight: 900;
		color: var(--ink);
	}

	.text {
		margin: 0;
		font-family: var(--font-ui);
		font-size: calc(11.5px * var(--font-esc));
		color: var(--ink);
		line-height: 1.45;
	}

	.actions {
		display: flex;
		justify-content: center;
	}
</style>
