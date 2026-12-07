<script lang="ts">
	import { ui } from '#lib/i18n/ui';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { resolve } from '$app/paths';

	const strings = $derived(ui[i18n.lang]);

	// warns on every load or resize into phone widths; closing it only hides
	// it until the next reload
	const LIMIT = 768;
	let show = $state(false);

	function check() {
		localStorage.removeItem('at-os.mobile-notice');
		if (window.innerWidth <= LIMIT) show = true;
	}

	$effect(() => {
		check();
		window.addEventListener('resize', check);
		return () => window.removeEventListener('resize', check);
	});

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') dismiss();
	}

	function dismiss() {
		show = false;
	}
</script>

<svelte:window onkeydown={show ? onKeydown : undefined} />

{#if show}
	<div class="curtain" role="dialog" aria-modal="true" aria-label={strings.mobile.title}>
		<div class="notice window">
			<div class="body-row">
				<span class="nico" aria-hidden="true">⚠</span>
				<div class="texts">
					<p class="title">{strings.mobile.title}</p>
					<p class="text">{strings.mobile.body}</p>
				</div>
			</div>
			<div class="actions">
				<button class="btn" onclick={dismiss}>{strings.mobile.dismiss}</button>
				<a class="btn btn-primary" href={resolve(`/web?lang=${i18n.lang}`)}>
					{strings.mobile.goWeb}
				</a>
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
		background: rgba(4, 2, 12, 0.45);
	}

	.notice {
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

	.nico {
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
		justify-content: flex-end;
		gap: 8px;
	}
</style>
