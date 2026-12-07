<script lang="ts">
	// Classic web mode: same data and .po domains as the OS at "/", without the fake desktop.
	import { projects as projectData, type ProjectStatus, type ProjectType } from '#lib/data/projects';
	import ShotViewer from '#lib/components/os/windows/ShotViewer.svelte';
	import ProjectHeader from '#lib/components/os/windows/ProjectHeader.svelte';
	import ProjectBody from '#lib/components/os/windows/ProjectBody.svelte';
	import { skills as skillSource } from '#lib/data/skills';
	import { site as siteData } from '#lib/data/site';
	import { rich } from '#lib/i18n/rich';
	import { holdRepeat } from '#lib/os/scrollhold';
	import { i18n, toggleLang } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { staticUrl } from '#lib/paths';
	import { resolve } from '$app/paths';
	import CustomCursor from '#lib/components/os/CustomCursor.svelte';

	const lang = $derived(i18n.lang);
	const strings = $derived(ui[lang]);
	const site = $derived(siteData[lang]);
	const projects = $derived(projectData[lang]);
	const stack = $derived(skillSource[lang]);

	// page-level image viewer: which project and which of its images, null when closed
	let viewing = $state<{ slug: string; index: number } | null>(null);
	let viewerOpener: HTMLElement | undefined;
	const viewingProject = $derived.by(() => {
		const slug = viewing?.slug;
		return slug ? projects.find((p) => p.slug === slug) : undefined;
	});

	function closeViewer() {
		viewing = null;
		viewerOpener?.focus({ preventScroll: true });
	}

	// the About portrait, enlarged in the same viewer
	let photoOpen = $state(false);
	let photoOpener: HTMLElement | undefined;

	function closePhoto() {
		photoOpen = false;
		photoOpener?.focus({ preventScroll: true });
	}

	// /web light/dark scheme: light by default, remembered per browser
	const SCHEME_KEY = 'at-os.web-scheme';
	const initialScheme = () => {
		if (typeof window === 'undefined') return 'light';
		return localStorage.getItem(SCHEME_KEY) === 'dark' ? 'dark' : 'light';
	};
	let scheme = $state<'light' | 'dark'>(initialScheme());

	function toggleScheme() {
		scheme = scheme === 'dark' ? 'light' : 'dark';
		localStorage.setItem(SCHEME_KEY, scheme);
	}

	// /web's own cursor pack: neon rides with the dark scheme. The OS store is
	// not touched, so Configuración stays in sync.
	// project filters: the same two rows as the OS projects window
	const filters = $derived<{ id: 'all' | ProjectType; label: string }[]>([
		{ id: 'all', label: strings.proj.all },
		{ id: 'game', label: strings.proj.games },
		{ id: 'tool', label: strings.proj.tools },
		{ id: 'web', label: strings.proj.web },
		{ id: 'other', label: strings.proj.other }
	]);

	const statusFilters = $derived<{ id: 'all' | ProjectStatus; label: string }[]>([
		{ id: 'all', label: strings.proj.all },
		{ id: 'released', label: strings.proj.status['released'] },
		{ id: 'inProgress', label: strings.proj.status['inProgress'] },
		{ id: 'onHold', label: strings.proj.status['onHold'] }
	]);

	let active = $state<'all' | ProjectType>('all');
	let statusActive = $state<'all' | ProjectStatus>('all');

	const visible = $derived(
		projects.filter(
			(p) =>
				(active === 'all' || p.type === active) &&
				(statusActive === 'all' || p.status === statusActive)
		)
	);

	// project popup: an OS-style window over the page
	let openSlug = $state<string | null>(null);
	let popOpener: HTMLElement | undefined;

	function openProject(slug: string, opener: HTMLElement) {
		popOpener = opener;
		openSlug = slug;
	}

	function closePop() {
		openSlug = null;
		popOpener?.focus({ preventScroll: true });
	}

	function openShotFromPop(index: number, opener: HTMLElement) {
		if (!openSlug) return;
		viewerOpener = opener;
		viewing = { slug: openSlug, index };
	}

	function popKey(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !openSlug) return;
		// the shot viewer sits above the popup: it closes first
		if (document.querySelector('.shot-viewer')) return;
		closePop();
	}

	// the close button takes the focus when the popup mounts
	$effect(() => {
		if (!openSlug) return;
		requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.pop-close')?.focus());
	});

	// custom scrollbar for the page scroller: same bar as the OS windows
	let scroller = $state<HTMLElement>();
	let bar = $state({ on: false, thumb: 30, pos: 0, top: 0 });

	function syncBar() {
		const element = scroller;
		const head = document.querySelector('.top');
		const top = head ? Math.max(0, Math.round(head.getBoundingClientRect().bottom)) : 0;
		if (!element || element.scrollHeight <= element.clientHeight + 1) {
			bar = { on: false, thumb: 30, pos: 0, top };
			return;
		}
		const maxScroll = element.scrollHeight - element.clientHeight;
		bar = {
			on: true,
			thumb: (element.clientHeight / element.scrollHeight) * 100,
			pos: maxScroll > 0 ? element.scrollTop / maxScroll : 0,
			top
		};
	}

	$effect(() => {
		const element = scroller;
		if (!element) return;
		const ro = new ResizeObserver(syncBar);
		ro.observe(element);
		for (const child of element.children) ro.observe(child);
		const mo = new MutationObserver(() => {
			for (const child of element.children) ro.observe(child);
			syncBar();
		});
		mo.observe(element, { childList: true, subtree: true });
		element.addEventListener('scroll', syncBar, { passive: true });
		window.addEventListener('resize', syncBar);
		syncBar();
		return () => {
			ro.disconnect();
			mo.disconnect();
			element.removeEventListener('scroll', syncBar);
			window.removeEventListener('resize', syncBar);
		};
	});

	function barHold(dir: -1 | 1) {
		if (!scroller) return;
		holdRepeat(() => scroller!.scrollBy({ top: dir * 48 }), 120);
	}

	function barTrack(event: PointerEvent) {
		if (!scroller) return;
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const thumbH = Math.max(24, (bar.thumb / 100) * rect.height);
		const thumbTop = bar.pos * (rect.height - thumbH);
		const dir: -1 | 1 = event.clientY > rect.top + thumbTop + thumbH ? 1 : -1;
		holdRepeat(() => scroller!.scrollBy({ top: dir * scroller!.clientHeight }), 160);
	}

	function barThumb(event: PointerEvent) {
		event.stopPropagation();
		if (!scroller) return;
		event.preventDefault();
		const track = (event.currentTarget as HTMLElement).parentElement as HTMLElement;
		const trackH = track.clientHeight;
		const maxScroll = scroller.scrollHeight - scroller.clientHeight;
		if (maxScroll <= 0 || trackH <= 0) return;
		const thumbH = Math.max(24, (bar.thumb / 100) * trackH);
		const travel = Math.max(1, trackH - thumbH);
		const startY = event.clientY;
		const startTop = scroller.scrollTop;
		const element = event.currentTarget as HTMLElement;
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture: the element listeners are enough
		}
		const onMove = (moveEvent: PointerEvent) => {
			if (!scroller) return;
			scroller.scrollTop = startTop + ((moveEvent.clientY - startY) / travel) * maxScroll;
		};
		const onUp = () => {
			element.removeEventListener('pointermove', onMove);
			element.removeEventListener('pointerup', onUp);
		};
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerup', onUp);
	}
</script>

<svelte:head>
	<title>{site.name} — {site.role}</title>
	<meta name="theme-color" content={scheme === 'dark' ? '#161129' : '#ece9e1'} />
</svelte:head>

<!-- Own scroll container: covers the synthwave body from the first paint
     (prerendered HTML); app.css restores native cursor and selection here. -->
<div class="web-root" data-scheme={scheme} bind:this={scroller}>
<header class="top">
	<div class="bar">
		<a class="brand" href={resolve("/web")}>{site.logo}<span> · {site.name}</span></a>
		<nav aria-label={strings.web.nav.about}>
			<a href="#about-me">{strings.web.nav.about}</a>
			<a href="#projects">{strings.web.nav.projects}</a>
			<a href="#contact">{strings.web.nav.contact}</a>
			<button
				class="lang"
				onclick={toggleLang}
				aria-label={strings.taskbar.lang}
				title={strings.taskbar.lang}>{lang.toUpperCase()}</button
			>
			<button
				class="lang scheme"
				onclick={toggleScheme}
				aria-label={strings.web.schemeToggle}
				title={strings.web.schemeToggle}>{scheme === 'light' ? '☾' : '☀'}</button
			>
		</nav>
	</div>
</header>

<main class="page">
	<!-- Mode notice + way back to the OS (also lives in the footer) -->
	<div class="modebar">
		<p>{@html rich(strings.web.classicNote)}</p>
		<a class="btn" href={resolve(`/?lang=${lang}`)}>{strings.web.osMode}</a>
	</div>

	<section id="about-me">
		<h1 class="display">{site.name}</h1>
		<p class="role">{strings.about.heading}</p>
		
		<div class="bio">
			<div class="bio-text">
				<!-- no linkTerms: the /web mode has no encyclopedia to link to -->
				<p>{@html rich(strings.about.p1)}</p>
				<p>{@html rich(strings.about.p2)}</p>
				<p>{@html rich(strings.about.p3)}</p>
				<p>{@html rich(strings.about.p4)}</p>
				<p>{@html rich(strings.about.p5)}</p>
			</div>
			<button
				class="photo-btn"
				type="button"
				onclick={(event) => {
					photoOpener = event.currentTarget;
					photoOpen = true;
				}}
			>
				<img
					class="photo"
					src={staticUrl("/me.png")}
					alt={strings.about.photo}
					width="120"
					height="160"
					draggable="false"
				/>
			</button>
		</div>

		<h3 class="display">{strings.about.stack}</h3>
		<div class="groups">
			{#each stack.groups as group (group.group)}
				<div class="groupbox" role="group" aria-label={group.group}>
					<span class="gb-legend">{group.group}</span>
					<div class="chips">
						{#each group.items as item (item)}
							<span class="chip">{item}</span>
						{/each}
					</div>
				</div>
			{/each}
		</div>

		<h3 class="display">{strings.about.history}</h3>
		<ol class="timeline">
			{#each stack.timeline as entry (entry.id)}
				<li>
					<span class="date chip">{entry.date}</span>
					<p class="event">{entry.text}</p>
				</li>
			{/each}
		</ol>
		<div class="cv-row">
			<span class="cv-note">{strings.about.cvNote}</span>
			<a
				class="btn"
				href={lang === 'en' ? staticUrl('/CV_EN.pdf') : staticUrl('/CV_ES.pdf')}
				download="CV - Ismael García.pdf">{strings.about.cvButton}</a
			>
		</div>
	</section>

	<section id="projects">
		<h2 class="display">{strings.web.nav.projects}</h2>
		<p class="intro">{strings.web.projIntro}</p>

		<div class="toolbar" role="group" aria-label={strings.proj.see}>
			<span class="tb-label">{strings.proj.see}</span>
			{#each filters as filter (filter.id)}
				<button class="btn" aria-pressed={active === filter.id} onclick={() => (active = filter.id)}>
					{filter.label}
				</button>
			{/each}
			<jump style="flex-basis: 100%;"></jump>
			<span class="tb-label">{strings.proj.byState}</span>
			{#each statusFilters as filter (filter.id)}
				<button class="btn" aria-pressed={statusActive === filter.id} onclick={() => (statusActive = filter.id)}>
					{filter.label}
				</button>
			{/each}
		</div>

		<div class="grid-cards">
			{#each visible as project (project.slug)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<article
					class="pcard"
					data-status={project.status}
					onclick={(event) => {
						// a click on one of its links never opens the popup
						if ((event.target as HTMLElement).closest('a')) return;
						openProject(project.slug, event.currentTarget);
					}}
				>
					<header class="pc-head">
						<h3>{project.title}</h3>
						<span class="pc-meta">{strings.proj.status[project.status]}</span>
					</header>
					<p class="blurb">{@html rich(project.blurb)}</p>
					<div class="chips">
						{#each project.tech.slice(0, 4) as tech (tech)}
							<span class="chip">{tech}</span>
						{/each}
					</div>
					<button
						class="pc-more"
						onclick={(event) => {
							event.stopPropagation();
							openProject(project.slug, event.currentTarget);
						}}
					>{strings.web.more} ▸</button>
					<footer class="pc-foot">
						<span class="chip">{strings.proj.type[project.type]}</span>
						{#each project.links as link (link.label)}
							<a class="plink" href={link.href}>{link.label} ▸</a>
						{/each}
					</footer>
				</article>
			{/each}
		</div>

		{#if visible.length === 0}
			<p class="hint">{strings.proj.empty}</p>
		{/if}
	</section>

	<section id="contact">
		<h2 class="display">{strings.web.nav.contact}</h2>
		<p class="intro">{strings.web.contactIntro(site.availability)}</p>
		<ul class="addr">
			<li>
				<span class="k">{strings.contact.mailKey}</span>
				<a href={`mailto:${site.email}`}>{site.email}</a>
			</li>
			{#each site.socials as social (social.label)}
				<li>
					<span class="k">{social.label.toLowerCase()}</span>
					<a href={social.href} target="_blank">{social.handle}</a>
				</li>
			{/each}
		</ul>
	</section>
</main>

<footer class="foot">
	<div class="page foot-in">
		<p>{site.notes}</p>
		<a class="btn" href={resolve(`/?lang=${lang}`)}>{strings.web.osMode}</a>
	</div>
</footer>

{#if bar.on}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<!-- the same Win95-style scrollbar as the OS windows: identity across both faces -->
	<div class="vscroll" aria-hidden="true" style:top="{bar.top}px">
		<span
			class="vs-btn"
			onpointerdown={(event) => {
				event.preventDefault();
				barHold(-1);
			}}
		>▲</span>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="vs-track" onpointerdown={barTrack}>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="vs-thumb"
				style:height="{bar.thumb}%"
				style:top="{bar.pos * (100 - bar.thumb)}%"
				onpointerdown={barThumb}
			></div>
		</div>
		<span
			class="vs-btn"
			onpointerdown={(event) => {
				event.preventDefault();
				barHold(1);
			}}
		>▼</span>
	</div>
{/if}

	{#if viewing && viewingProject}
		<ShotViewer shots={viewingProject.shots} start={viewing.index} page onclose={closeViewer} />
	{/if}

	{#if photoOpen}
		<ShotViewer
			shots={[{ src: staticUrl('/me.png'), caption: strings.about.photoCaption }]}
			start={0}
			page
			onclose={closePhoto}
		/>
	{/if}

	<CustomCursor packOverride={scheme === 'dark' ? 'neon' : 'default'} />

	{#if openSlug}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="pop-backdrop proj-pop"
			onclick={(event) => {
				if (event.target === event.currentTarget) closePop();
			}}
		>
			<div class="pop" role="dialog" aria-modal="true" aria-label={projects.find((p) => p.slug === openSlug)?.title}>
				<header class="pop-head">
					<span class="pop-title">{projects.find((p) => p.slug === openSlug)?.title}</span>
					<button class="pop-close" aria-label={strings.win.close} title={strings.win.close} onclick={closePop}>✕</button>
				</header>
				<div class="pop-body">
					<!-- wikilinks off: /web has no encyclopedia -->
					<ProjectHeader slug={openSlug} wikilinks={false} />
					<ProjectBody slug={openSlug} wikilinks={false} onopen={openShotFromPop} />
				</div>
			</div>
		</div>
	{/if}
</div>

<svelte:window onkeydown={popKey} />

<style>
	.top {
		position: sticky;
		top: 0;
		z-index: 50;
		background: rgba(236, 233, 225, 0.92);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid var(--edge-shadow);
	}

	/* /web dark scheme: one variable block retints everything var-driven */
	.web-root[data-scheme='dark'] {
		color: var(--ink);
		--surface: #221c3c;
		--panel: #2b2450;
		--paper: #161129;
		--edge-light: #3d3368;
		--edge-shadow: #676776;
		--edge-dark: #000000;
		--ink: #ece8f8;
		--ink-soft: #b0a9cf;
		--blue: #8ab4ff;
		background: linear-gradient(180deg, #191430, #120e24);
	}

	.web-root[data-scheme='dark'] .top {
		background: rgba(12, 8, 24, 0.92);
	}

	/* the pink term links need a lighter tone over the dark paper */
	.web-root[data-scheme='dark'] :global(a.wiki-link) {
		color: #d986d6;
	}


	.bar {
		max-width: 980px;
		margin-inline: auto;
		padding: 10px 1.25rem;
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.brand {
		font-family: var(--font-display);
		font-weight: 900;
		font-size: 15px;
		letter-spacing: 0.02em;
		color: var(--ink);
		text-decoration: none;
		white-space: nowrap;
	}

	.brand span {
		font-family: var(--font-ui);
		font-weight: 700;
		font-size: 11px;
		color: var(--ink-soft);
		margin-left: 5px;
	}

	.bar nav {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.bar nav a {
		font-family: var(--font-ui);
		font-size: 11.5px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--ink-soft);
		text-decoration: none;
	}

	.bar nav a:hover {
		color: var(--blue);
		text-decoration: underline;
	}

	.lang {
		font-family: var(--font-mono);
		font-size: 10.5px;
		font-weight: 700;
		padding: 5px 10px;
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		background: var(--surface);
		box-shadow: var(--bevel-out);
		color: var(--ink);
	}

	.lang:active {
		box-shadow: var(--bevel-in);
	}

	.page {
		max-width: 980px;
		margin-inline: auto;
		padding-inline: 1.25rem;
	}

	.modebar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 1.4rem;
		padding: 12px 16px;
		background: var(--paper);
		border: 1px solid var(--edge-shadow);
		border-radius: 6px;
	}

	.modebar p {
		margin: 0;
		font-size: 13px;
		color: var(--ink-soft);
	}

	section {
		padding-block: 2.4rem;
		border-top: 1px solid var(--edge-shadow);
		scroll-margin-top: 72px;
	}

	.intro {
		color: var(--ink-soft);
		font-size: 14px;
	}

	.role {
		font-family: var(--font-ui);
		font-size: 18px;
		font-weight: 700;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--blue);
		max-width: 500px;
		margin-bottom: 1rem;
	}

	.bio {
		display: grid;
		grid-template-columns: 1.5fr 1fr;
		gap: 1.2rem;
		align-items: start;
	}

	.bio-text p {
		max-width: 600px;
		color: var(--ink-soft);
		font-size: 15px;
	}

	.photo-btn {
		padding: 0;
		border: 0;
		background: none;
		justify-self: start;
		width: 100%;
	}

	/* pixel-art portrait: crisp at any size, never blown past 2x */
	.photo {
		display: block;
		width: 100%;
		max-width: 240px;
		height: auto;
		image-rendering: pixelated;
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
		justify-self: center;
	}

	/* rich markup injected from the .po carries no scope hash: global */
	.bio :global(strong) {
		color: var(--ink);
	}

	@media (max-width: 560px) {
		.bio {
			grid-template-columns: 1fr;
		}
	}

	h1.display {
		font-size: calc(3rem * var(--font-esc, 1));
	}

	h3.display {
		font-size: calc(1.25rem * var(--font-esc, 1));
		margin: 1.6rem 0 0.8rem;
	}

		/* one shared date column: every row lines up to the widest date */
		.timeline {
			list-style: none;
			margin: 0;
			padding: 0;
			display: grid;
			grid-template-columns: max-content 1fr;
			column-gap: 12px;
		}

		.timeline li {
			display: grid;
			grid-column: 1 / -1;
			grid-template-columns: subgrid;
			align-items: start;
			padding: 10px 0;
			border-bottom: 1px solid var(--edge-shadow);
		}

		.timeline .date {
			justify-self: start;
		}

		.timeline .event {
			margin: 0;
			font-size: calc(1rem * var(--font-esc, 1));
			font-weight: 600;
		}

		.cv-row {
			display: flex;
			justify-content: flex-end;
			align-items: center;
			gap: 10px;
			margin-top: 12px;
		}

		.cv-note {
			font-size: 12px;
			color: var(--ink-soft);
		}


	/* the status paints the card: one variable drives tint + glow + label */
	.pcard[data-status='released'] {
		--status: var(--led-done);
	}

	.pcard[data-status='inProgress'] {
		--status: var(--led-dev);
	}

	.pcard[data-status='onHold'] {
		--status: var(--led-proto);
	}

	.pcard {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		background: var(--paper);
		border: 1px solid var(--edge-shadow);
		border-radius: 6px;
		padding: 16px 18px;
		box-shadow: 0 10px 26px -18px rgba(20, 20, 40, 0.45);
		transition: box-shadow 0.16s ease;
	}

	.pcard:hover {
		box-shadow:
			0 10px 26px -18px rgba(20, 20, 40, 0.45),
			0 0 20px color-mix(in srgb, var(--status) 45%, transparent);
	}

	.pc-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 10px;
	}

	.pc-head h3 {
		margin: 0;
		font-size: calc(1.15rem * var(--font-esc, 1));
	}

	.pc-meta {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-family: var(--font-ui);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		/* the status hue darkened: saturated yellow/pink vanish on light paper */
		color: color-mix(in srgb, var(--status) 55%, #1c1c28);
		white-space: nowrap;
	}

	/* on dark paper the status hue lightens instead of darkening */
	.web-root[data-scheme='dark'] .pc-meta {
		color: color-mix(in srgb, var(--status) 65%, #ece8f8);
	}

	.blurb {
		margin: 0;
		flex: 1;
		color: var(--ink-soft);
		font-size: 13.5px;
	}

	/* the page behind the image viewer must not scroll */
	.web-root:has(:global(.shot-viewer)) {
		overflow-y: hidden;
	}

	/* "más detalles" hint on the clickable card */
	.pc-more {
		width: fit-content;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--blue);
	}

	.pc-more:hover {
		text-decoration: underline;
	}

	/* project filters: the same toolbar as the OS projects window */
	.toolbar {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		flex-wrap: wrap;
		padding: 8px;
		margin-bottom: 1.1rem;
		background: var(--panel);
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
		box-shadow: var(--bevel-in);
	}

	.tb-label {
		font-family: var(--font-ui);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-soft);
		padding-left: 4px;
	}

	.toolbar .btn {
		padding: 5px 10px;
		font-size: 10px;
	}

	/* project popup: an OS-style window over the page */
	.pop-backdrop {
		position: fixed;
		inset: 0;
		/* above the page scrollbar (60), below the shot viewer (100) */
		z-index: 70;
		display: grid;
		place-items: center;
		padding: 24px;
		background: rgba(10, 8, 20, 0.55);
	}

	.pop {
		display: flex;
		flex-direction: column;
		width: min(940px, 100%);
		height: min(82vh, 760px);
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 8px;
		box-shadow:
			var(--bevel-out),
			0 24px 48px -16px rgba(3, 14, 26, 0.6);
		overflow: hidden;
	}

	.pop-head {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: none;
		padding: 5px 6px 5px 12px;
		background: linear-gradient(90deg, #4c1d95, #a21caf 55%, #ec4899);
		color: #fff;
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), inset 0 -1px 0 rgba(0, 0, 0, 0.25);
	}

	.pop-title {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.pop-close {
		flex: none;
		width: 24px;
		height: 19px;
		display: grid;
		place-items: center;
		font-family: var(--font-ui);
		font-size: 10px;
		font-weight: 700;
		line-height: 1;
		color: var(--ink);
		background: var(--surface);
		border: none;
		border-radius: 3px;
		box-shadow: var(--bevel-out);
	}

	.pop-close:hover {
		background: var(--wbtn-close);
		color: #fff;
	}

	.pop-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 18px 22px;
	}

	/* the page behind the popup must not scroll */
	.web-root:has(.proj-pop) {
		overflow-y: hidden;
	}

	.pc-foot {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
		border-top: 1px solid var(--edge-shadow);
		padding-top: 0.8rem;
	}

	.plink {
		font-family: var(--font-ui);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}


	.addr {
		list-style: none;
		margin: 0 0 0.8rem;
		padding: 0;
		max-width: 480px;
	}

	.addr li {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		padding: 7px 2px;
		border-bottom: 1px solid var(--edge-shadow);
		font-size: 13.5px;
	}

	.addr .k {
		font-family: var(--font-ui);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}

	.addr a {
		font-family: var(--font-mono);
		font-size: 12.5px;
		word-break: break-all;
	}


	.foot {
		border-top: 1px solid var(--edge-shadow);
	}

	.foot-in {
		display: flex;
		align-items: center;
		gap: 1.2rem;
		flex-wrap: wrap;
		padding-block: 1.4rem 1.8rem;
	}

	.foot-in p {
		margin: 0;
		font-size: 12.5px;
		color: var(--ink-soft);
	}

	.foot-in .btn {
		margin-left: auto;
	}

	@media (max-width: 560px) {
		.modebar {
			flex-direction: column;
			align-items: flex-start;
		}

		.foot-in .btn {
			margin-left: 0;
		}
	}

	/* custom scrollbar: fixed at the right edge, above the sticky header */
	.vscroll {
		position: fixed;
		top: 0;
		right: 0;
		bottom: 0;
		z-index: 60;
		width: 16px;
		display: flex;
		flex-direction: column;
		background: var(--panel);
		border-left: 1px solid var(--edge-shadow);
		box-shadow: inset 1px 0 0 var(--edge-light);
	}

	.vs-btn {
		flex: none;
		height: 16px;
		display: grid;
		place-items: center;
		font-size: calc(8px * var(--font-scale));
		line-height: 1;
		color: var(--ink);
		background: var(--surface);
		box-shadow: var(--bevel-out);
		user-select: none;
		-webkit-user-select: none;
	}

	.vs-btn:active {
		box-shadow: var(--bevel-in);
	}

	.vs-track {
		flex: 1;
		position: relative;
		margin: 2px;
		/* the thumb never leaves the rail */
		overflow: hidden;
	}

	.vs-thumb {
		position: absolute;
		left: 0;
		right: 0;
		background: var(--surface);
		border: 1px solid var(--edge-dark);
		border-radius: 2px;
		box-shadow: var(--bevel-out);
		touch-action: none;
	}
</style>
