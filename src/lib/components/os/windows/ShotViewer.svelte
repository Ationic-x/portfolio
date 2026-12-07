<script lang="ts">
	import { onMount } from 'svelte';
	import type { Shot } from '#lib/data/projects';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	// fullscreen image viewer
	interface Props {
		shots: Shot[];
		start: number;
		onclose: () => void;
		/** classic /web mode: stay in place instead of moving to <body> */
		page?: boolean;
	}
	let { shots, start, onclose, page = false }: Props = $props();

	const strings = $derived(ui[i18n.lang]);
	const many = $derived(shots.length > 1);
	// mounted fresh on every open: the starting image is all it needs
	// svelte-ignore state_referenced_locally
	let index = $state(start);
	const shot = $derived(shots[index] ?? shots[0]);

	let root = $state<HTMLDivElement>();
	let closeButton = $state<HTMLButtonElement>();
	let fitBox = $state<HTMLDivElement>();
	let picture = $state<HTMLImageElement>();

	// like the arcade: a window's backdrop-filter would trap a "fixed" overlay, so it lives on <body>
	onMount(() => {
		if (!page) document.body.appendChild(root!);
		closeButton?.focus({ preventScroll: true });
		return () => root!.remove();
	});

	const SHEET = 8; // the paper border around the picture (the img padding)

	// the picture may grow past its natural size (tiny sources) but never past the
	// stage: its box is measured here, so the paper sheet hugs it at any ratio
	function fit(image = picture) {
		const box = fitBox;
		const w = image?.naturalWidth ?? 0;
		const h = image?.naturalHeight ?? 0;
		if (!image || !box || !w || !h) return;
		const scale = Math.min((box.clientWidth - SHEET * 2) / w, (box.clientHeight - SHEET * 2) / h, 3);
		image.style.width = `${Math.round(w * scale) + SHEET * 2}px`;
		image.style.height = `${Math.round(h * scale) + SHEET * 2}px`;
		// an upscaled low-res source keeps hard pixels; screenshots stay smooth
		image.style.imageRendering = scale >= 2 && w < 700 ? 'pixelated' : 'auto';
	}

	$effect(() => {
		const element = fitBox;
		if (!element) return;
		const observer = new ResizeObserver(() => fit());
		observer.observe(element);
		return () => observer.disconnect();
	});

	function step(dir: number) {
		index = (index + dir + shots.length) % shots.length;
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') onclose();
		else if (event.key === 'ArrowLeft' && many) step(-1);
		else if (event.key === 'ArrowRight' && many) step(1);
		else return;
		event.preventDefault();
		event.stopPropagation();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="shot-viewer"
	class:many
	class:page
	bind:this={root}
	role="dialog"
	aria-modal="true"
	tabindex="-1"
	aria-label={shot.caption || strings.proj.shots}
	onpointerdown={(event) => {
		if (event.target === event.currentTarget) onclose();
	}}
>
	<div class="middle">
		{#if many}
			<button class="nav left" aria-label={strings.proj.shotPrev} onclick={() => step(-1)}>
				<svg class="arrow" viewBox="0 0 12 16" aria-hidden="true"><path d="M11 1 2 8l9 7z" fill="currentColor" /></svg>
			</button>
		{/if}
		<div class="stage">
			<div class="fit" bind:this={fitBox}>
				{#key shot.src}
					<img
						src={shot.src}
						alt={shot.caption}
						draggable="false"
						bind:this={picture}
						onload={(event) => fit(event.currentTarget as HTMLImageElement)}
					/>
				{/key}
			</div>
		</div>
		{#if many}
			<button class="nav right" aria-label={strings.proj.shotNext} onclick={() => step(1)}>
				<svg class="arrow" viewBox="0 0 12 16" aria-hidden="true"><path d="M1 1l9 7-9 7z" fill="currentColor" /></svg>
			</button>
		{/if}
	</div>

	{#if many || shot.caption}
		<div class="bar">
			{#if many}<span class="count">{index + 1} / {shots.length}</span>{/if}
			{#if shot.caption}<p class="cap">{shot.caption}</p>{/if}
		</div>
	{/if}

	<button class="close" bind:this={closeButton} aria-label={strings.win.close} onclick={onclose}>
		<span aria-hidden="true">✕</span>
	</button>
</div>

<style>
	.shot-viewer {
		position: fixed;
		inset: 0;
		z-index: 3000; /* above the whole system; the own cursor (10000) stays on top */
		display: flex;
		flex-direction: column;
		background: rgba(9, 7, 26, 0.92);
		animation: fade-in 0.16s ease-out;
	}

	/* classic /web mode: in place, above its sticky header and its scrollbar */
	.shot-viewer.page {
		z-index: 100;
	}

	/* the dark area around the picture is the backdrop and lets clicks through
	   (only the arrows and the picture take them): they reach .shot-viewer and close */
	.middle {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		pointer-events: none;
	}

	.stage {
		flex: 1;
		min-width: 0;
		display: flex;
		padding: 18px;
	}

	.many .stage {
		padding-inline: 74px; /* keeps the picture clear of the arrows */
	}

	.fit {
		flex: 1;
		min-width: 0;
		min-height: 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	/* fit() sizes the picture; these only hold until it runs. The sheet also keeps
	   transparent pictures visible (the Millarecs logo is drawn in black) */
	.stage img {
		max-width: 100%;
		max-height: 100%;
		width: auto;
		height: auto;
		padding: 8px;
		background: var(--paper);
		box-shadow: var(--bevel-out), 0 14px 34px rgba(0, 0, 0, 0.5);
		pointer-events: auto;
		animation: fade-in 0.14s ease-out;
	}

	.nav {
		position: absolute;
		top: 50%;
		translate: 0 -50%;
		pointer-events: auto;
		width: 44px;
		height: 72px;
		display: grid;
		place-items: center;
		padding: 0;
		color: var(--ink);
		background: var(--surface);
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow: var(--bevel-out), 0 8px 18px -8px rgba(0, 0, 0, 0.6);
	}

	.nav:hover {
		background: var(--panel);
	}

	.nav:active {
		box-shadow: var(--bevel-in);
		transform: translateY(1px);
	}

	.nav.left {
		left: 14px;
	}

	.nav.right {
		right: 14px;
	}

	/* drawn, not typed: the text glyphs come out tiny in the fallback font */
	.arrow {
		width: 14px;
		height: 18px;
	}

	.bar {
		flex: none;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 2px 14px;
		margin: 0 18px 16px;
		padding: 9px 14px;
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow: var(--bevel-out), 0 10px 22px -10px rgba(0, 0, 0, 0.5);
	}

	.count {
		flex: none;
		font-family: var(--font-mono);
		font-size: calc(11.5px * var(--font-esc, 1));
		font-weight: 700;
		letter-spacing: 0.08em;
		color: var(--ink);
	}

	.cap {
		margin: 0;
		font-size: calc(15px * var(--font-esc, 1));
		line-height: 1.45;
		color: var(--ink-soft);
	}

	.close {
		position: absolute;
		top: 14px;
		right: 14px;
		width: 30px;
		height: 24px;
		display: grid;
		place-items: center;
		padding: 0;
		font-family: var(--font-ui);
		font-size: calc(12px * var(--font-esc, 1));
		font-weight: 700;
		line-height: 1;
		color: var(--ink);
		background: var(--surface);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-out), 0 8px 18px -8px rgba(0, 0, 0, 0.6);
	}

	.close:hover {
		background: linear-gradient(180deg, #ef6a5f, #c21f12);
		color: #fff;
	}

	.close:active {
		box-shadow: var(--bevel-in);
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}

	@media (max-width: 560px) {
		.many .stage {
			padding-inline: 60px;
		}

		.nav {
			width: 38px;
			height: 60px;
		}
	}
</style>
