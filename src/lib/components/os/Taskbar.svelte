<script lang="ts">
	import { onMount } from 'svelte';
	import { desktop } from '#lib/os/desktop.svelte';
	import { getApp, appLabel } from '#lib/os/apps';
	import { site } from '#lib/data/site';
	import { i18n, toggleLang } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { resolve } from '$app/paths';
	import { setVolume, volume } from '#lib/os/volume.svelte';

	let menuOpen = $state(false);
	let volOpen = $state(false);
	let now = $state<Date | null>(null);

	onMount(() => {
		now = new Date();
		const id = setInterval(() => (now = new Date()), 10_000);
		return () => clearInterval(id);
	});

	const clock = $derived(
		now?.toLocaleTimeString(i18n.lang === 'es' ? 'es-ES' : 'en-GB', {
			hour: '2-digit',
			minute: '2-digit'
		}) ?? '--:--'
	);
	const date = $derived(
		now?.toLocaleDateString(i18n.lang === 'es' ? 'es-ES' : 'en-GB', {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric'
		}) ?? '--/--/----'
	);
	const strings = $derived(ui[i18n.lang]);
	const lang = $derived(i18n.lang);

	// File and folder windows are labelled with their name
	const labelFor = (id: string) =>
		id.startsWith('file:') || id.startsWith('text:') || id.startsWith('folder:')
			? (desktop.files.find((file) => file.id === id)?.name ?? 'folder')
			: appLabel(id, lang);

	function handleTask(id: string) {
		const win = desktop.windows.find((w) => w.id === id);
		if (!win) return;
		if (win.minimized) {
			desktop.open(id); // restaura y enfoca
		} else if (desktop.focusedId() === id) {
			desktop.minimize(id);
		} else {
			desktop.focus(id);
		}
	}
</script>

<svelte:window
	onpointerdown={(event) => {
		if (menuOpen && !(event.target as HTMLElement).closest('.start-zone')) menuOpen = false;
		if (volOpen && !(event.target as HTMLElement).closest('.vol-zone')) volOpen = false;
	}}
/>

{#if desktop.deleteStep < 4}
	<footer class="taskbar" aria-label={strings.taskbar.ariaTaskbar}>
	<div class="start-zone">
		<button class="start" class:open={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
			<span class="orb" aria-hidden="true"></span>
			{strings.taskbar.start}
		</button>

		{#if menuOpen}
			<div class="start-menu window" role="menu" aria-label={strings.taskbar.ariaStartMenu}>
				<p class="menu-head">AT://OS <span>· {site[lang].name}</span></p>
				<!-- this session's recents -->
				{#each desktop.recents as id (id)}
					{@const app = getApp(id)}
					<button
						class="menu-item"
						role="menuitem"
						onclick={() => {
							desktop.open(id);
							menuOpen = false;
						}}
					>
						<span class="tile" aria-hidden="true">{app.icon}</span>
						{appLabel(id, lang)}
					</button>
				{/each}
				{#if desktop.recents.length > 0}
					<hr class="etch" />
				{/if}
				<button
					class="menu-item"
					role="menuitem"
					onclick={() => {
						desktop.open('config');
						menuOpen = false;
					}}
				>
					<span class="tile" aria-hidden="true">⚙</span>
					{strings.context.displaySettings}
				</button>
				<!-- real link so the classic web mode is shareable (ctrl+click) -->
				<a class="menu-item" role="menuitem" href={resolve(`/web?lang=${lang}`)}>
					<span class="tile" aria-hidden="true">🌐︎</span>
					{strings.taskbar.webMode}
				</a>
				<hr class="etch" />
				<button
					class="menu-item danger"
					role="menuitem"
					onclick={() => {
						menuOpen = false;
						desktop.shutdown();
					}}
				>
					<span class="tile" aria-hidden="true">⏻</span>
					{strings.taskbar.shutdown}
				</button>
			</div>
		{/if}
	</div>

	<nav class="tasks" aria-label={strings.taskbar.ariaTasks}>
		{#each desktop.windows as win (win.id)}
			{@const meta = getApp(win.id)}
			<button
				class="tb-item"
				class:minimized={win.minimized}
				class:active={!win.minimized && desktop.focusedId() === win.id}
				data-winbtn={win.id}
				onclick={() => handleTask(win.id)}
				title={labelFor(win.id)}
			>
				<span class="tb-ico" aria-hidden="true">{meta.icon}</span>
				{labelFor(win.id)}
			</button>
		{/each}
	</nav>

	<div class="tray">
		<button
			class="tb-item lang"
			onclick={toggleLang}
			aria-label={strings.taskbar.lang}
			title={strings.taskbar.lang}
		>
			{lang.toUpperCase()}
		</button>

		<div class="vol-zone">
			<button
				class="tb-item speaker"
				onclick={() => (volOpen = !volOpen)}
				aria-label={strings.taskbar.volume}
				title={strings.taskbar.volume}
			>
				<svg viewBox="0 0 16 16" aria-hidden="true">
					<path d="M2 6h3l4-3.5v11L5 10H2z" fill="currentColor" />
					{#if volume.value > 0}
						<path
							class="wave"
							d="M11 5.5c1 .8 1 4.2 0 5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.4"
						/>
						{#if volume.value >= 50}
							<path
								class="wave"
								d="M13 4c1.8 1.6 1.8 6.4 0 8"
								fill="none"
								stroke="currentColor"
								stroke-width="1.4"
							/>
						{/if}
					{:else}
						<path
							d="M11 6l4 4m0-4l-4 4"
							fill="none"
							stroke="currentColor"
							stroke-width="1.4"
						/>
					{/if}
				</svg>
			</button>

			{#if volOpen}
				<div class="vol-pop window">
					<p class="vol-label">{strings.taskbar.volume} </p>
					<input
						class="vol-slider"
						type="range"
						min="0"
						max="100"
						step="1"
						value={volume.value}
						oninput={(event) => setVolume(Number(event.currentTarget.value))}
						aria-label={strings.taskbar.volume}
					/>
					<p class="vol-label">{volume.value}% </p>
				</div>
			{/if}
		</div>

		<div class="clockbox">
			<span class="panel">{clock}<br/>{date}</span>
		</div>
	</div>
</footer>
{/if}

<style>
	.start-zone {
		position: relative;
	}

	.start.open {
		box-shadow: var(--bevel-in);
		background: var(--panel);
	}

	.start-menu {
		position: absolute;
		left: 0;
		bottom: calc(100% + 10px);
		width: 250px;
		padding: 10px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		z-index: 200;
	}

	.menu-head {
		margin: 2px 6px 8px;
		font-family: var(--font-display);
		font-weight: 900;
		font-size: calc(13px * var(--font-esc));
		color: var(--ink);
		letter-spacing: 0.02em;
	}

	.menu-head span {
		font-family: var(--font-ui);
		font-weight: 700;
		font-size: calc(10px * var(--font-esc));
		color: var(--ink-soft);
	}

	.menu-item {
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
		text-decoration: none;
	}

	.menu-item:hover {
		background: var(--panel);
		border-color: var(--edge-shadow);
		box-shadow: var(--bevel-out);
	}

	.menu-item .tile {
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

	.menu-item.danger:hover {
		color: #b31e12;
	}

	.tb-ico {
		font-size: calc(11px * var(--font-esc));
		opacity: 0.85;
	}

	.tb-item.minimized {
		opacity: 0.62;
		font-style: italic;
	}

	.lang {
		font-family: var(--font-mono);
		font-size: calc(10.5px * var(--font-esc));
		padding: 6px 10px;
	}

	.vol-zone {
		position: relative;
		justify-items: center;
	}

	.speaker {
		padding: 6px 8px;
		display: grid;
		place-items: center;
	}

	.speaker svg {
		width: 15px;
		height: 15px;
		display: block;
	}

	.vol-pop {
		position: absolute;
		bottom: calc(100% + 10px);
		padding: 10px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		z-index: 200;
	}

	.vol-label {
		margin: 0;
		font-family: var(--font-ui);
		font-size: calc(10.5px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-soft);
		white-space: nowrap;
		text-align: center;
	}

	/* vertical range: min at the bottom, max at the top */
	.vol-slider {
		writing-mode: vertical-lr;
		direction: rtl;
		width: 24px;
		height: 120px;
	}

	.clockbox {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.clockbox .panel {
		font-family: var(--font-mono);
		font-size: calc(9.5px * var(--font-scale));
		padding: 2px 8px;
		justify-content: center;
		width: 100%;
		text-align: right;
	}
</style>
