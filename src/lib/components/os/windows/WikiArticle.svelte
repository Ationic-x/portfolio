<script lang="ts">
	import { i18n, type Lang } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { rich } from '#lib/i18n/rich';
	import { paintReveal } from '#lib/os/paint';
	import { titleAlt } from '#lib/os/wiki';

	let { title }: { title: string } = $props();
	const strings = $derived(ui[i18n.lang]);

	const LANGS: Lang[] = ['es', 'en'];
	// display name of a system language, in the UI language
	const langName = (l: Lang) => (l === 'es' ? strings.wiki.langEs : strings.wiki.langEn);

	let current = $state('');
	let html = $state<string | null>(null);
	let loading = $state(true);
	let failed = $state(false);
	let contentEl = $state<HTMLElement | undefined>();
	// the article exists in another system language: this is which one, and its
	// fetched HTML waiting until the reader asks for it
	let onlyIn = $state<Lang | null>(null);
	let pendingHtml = $state<string | null>(null);
	let runSeq = 0;

	// follows the prop when it changes from outside
	$effect(() => {
		current = title;
	});

	async function fetchHtml(lang: Lang, wanted: string): Promise<string | null> {
		try {
			const r = await fetch(
				`https://${lang}.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(wanted)}`
			);
			if (!r.ok) return null;
			const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
			doc.querySelectorAll('script, style, link, meta, iframe, object, embed, .mw-editsection, .navbox, .metadata')
				.forEach((n) => n.remove());
			doc.querySelectorAll('*').forEach((n) => {
				for (const anchor of [...n.attributes]) {
					if (/^on/i.test(anchor.name) || anchor.name === 'style' || anchor.name === 'class') {
						n.removeAttribute(anchor.name);
					}
				}
			});
			// strip every link: wikipedia navigation is out (404 pages / dead ends)
			doc.querySelectorAll("a, anchor").forEach((a) => {
				while (a.firstChild) a.parentNode?.insertBefore(a.firstChild, a);
				a.remove();
			});
			return doc.body ? doc.body.innerHTML : '';
		} catch {
			return null;
		}
	}

	function paintLoaded() {
		loading = false;
		// the article mounts on the flush after this call: queue the images as
		// soon as contentEl exists (a bare rAF races ahead of the mount)
		let tries = 0;
		const queueImgs = () => {
			if (!contentEl) {
				if (++tries < 20) setTimeout(queueImgs, 100);
				return;
			}
			const imgs = Array.from(contentEl.querySelectorAll('img'));
			imgs.forEach((img) => img.classList.add('pending'));
			queuedImgs = imgs;
			tryRevealQueued();
		};
		queueMicrotask(queueImgs);
	}

	$effect(() => {
		const wanted = current;
		const run = ++runSeq;
		loading = true;
		failed = false;
		html = null;
		onlyIn = null;
		pendingHtml = null;
		clearImageQueue();
		load(wanted, run);
	});

	async function load(wanted: string, run: number) {
		let loaded = await fetchHtml(i18n.lang, wanted);
		if (run !== runSeq) return;
		if (loaded !== null) {
			html = loaded;
			paintLoaded();
			return;
		}
		// not in the UI language: try the other system languages (and their
		// alt titles) before failing
		for (const l of LANGS) {
			if (l === i18n.lang) continue;
			loaded = await fetchHtml(l, wanted);
			if (run !== runSeq) return;
			if (loaded === null) {
				const alt = titleAlt(wanted, l);
				if (!alt) continue;
				loaded = await fetchHtml(l, alt);
				if (run !== runSeq) return;
			}
			if (loaded !== null) {
				onlyIn = l;
				pendingHtml = loaded;
				loading = false;
				return;
			}
		}
		loading = false;
		failed = true;
	}

	// the reader asks for the article in the other language without switching
	// the OS language
	function viewFallback() {
		if (pendingHtml === null) return;
		onlyIn = null;
		html = pendingHtml;
		pendingHtml = null;
		runSeq++;
		paintLoaded();
	}

	// every view paints: text sweep first, images ride along from the start
	function contentAction(node: HTMLElement): { destroy?: () => void } | void {
		return paintReveal(node, () => {}, startImageReveal, 1);
	}

	// the other half of the 56k feel: text paints with the reveal; images
	// arrive afterwards one by one, each fading in quick steps
	let imgTimers: ReturnType<typeof setTimeout>[] = [];
	let queuedImgs: HTMLImageElement[] = [];
	let paintDone = false;

	function clearImageQueue() {
		imgTimers.forEach(clearTimeout);
		imgTimers = [];
		queuedImgs = [];
		paintDone = false;
	}

	function startImageReveal() {
		paintDone = true;
		tryRevealQueued();
	}

	function tryRevealQueued() {
		if (!paintDone) return;
		queuedImgs.forEach((img, i) => {
			if (img.dataset.queued) return;
			img.dataset.queued = '1';
			imgTimers.push(
				setTimeout(
					() => {
						const show = () => stepImage(img);
						if (img.complete && img.naturalWidth > 0) show();
						else {
							img.addEventListener('load', show, { once: true });
							img.addEventListener('error', show, { once: true });
						}
					},
					i * 750 + Math.random() * 350
				)
			);
		});
	}

	// each image draws itself with the same scanline paint: a paper cover inside
	// a temp wrapper sweeps top to bottom, then the wrapper is undone
	function stepImage(img: HTMLImageElement) {
		img.classList.remove('pending');
		const wrap = document.createElement('span');
		wrap.className = 'img-scan';
		img.replaceWith(wrap);
		wrap.appendChild(img);
		const cover = document.createElement('span');
		cover.className = 'img-scan-cover';
		wrap.appendChild(cover);
		const total = img.getBoundingClientRect().height || 48;
		const stepPx = Math.max(4, total / 5);
		let h = total;
		cover.style.height = `${h}px`;
		const step = () => {
			h = Math.max(0, h - stepPx * (0.75 + Math.random() * 0.6));
			cover.style.top = `${total - h}px`;
			cover.style.height = `${h}px`;
			if (h > 0) {
				imgTimers.push(setTimeout(step, 360 + Math.random() * 480));
			} else {
				cover.remove();
				wrap.replaceWith(img);
			}
		};
		imgTimers.push(setTimeout(step, 60));
	}
</script>

<div class="wiki reader">
	{#if loading}
		<!-- the 56k blank page: no bar, just the paper waiting to paint -->
		<div class="blank">
			<p class="load-text">{strings.wiki.transferring({ title: current })}</p>
		</div>
	{:else if onlyIn !== null && pendingHtml !== null}
		<!-- the article lives in the other system language only -->
		<div class="dialog failbox onlyin">
			<span class="dicon info" aria-hidden="true">i</span>
			<p class="onlyin-text">
				{strings.wiki.onlyIn({ lang: langName(onlyIn) })}
			</p>
			<button
				class="btn btn-primary"
				onclick={() => {
					viewFallback();
				}}
			>
				{strings.wiki.viewIn({ lang: langName(onlyIn) })}
			</button>
		</div>
	{:else if failed}
		<div class="dialog failbox">
			<span class="dicon" aria-hidden="true">✕</span>
			<p>{@html rich(strings.wiki.fail)}</p>
		</div>
	{:else}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div class="wiki-article reader-col" bind:this={contentEl} use:contentAction>
			{@html html}
		</div>
	{/if}
</div>

<style>
	/* scrolling comes from the shared .reader (app.css); the paper color
	   matches the sheet so there are no strips beside the column */
	.wiki {
		position: relative;
		background: #f4ecd8;
	}

	/* the 56k blank page: same paper color, tiny mono status line */
	.blank {
		position: absolute;
		inset: 0;
		background: #f4ecd8;
		display: flex;
		align-items: flex-end;
		padding: 10px 14px;
	}

	.load-text {
		margin: 0;
		font-family: var(--font-mono);
		font-size: calc(10.5px * var(--font-esc));
		color: #8a7a55;
		letter-spacing: 0.1em;
		animation: led-blink 1.2s steps(2) infinite;
	}

	@keyframes led-blink {
		50% {
			opacity: 0.25;
		}
	}

	/* the paint covers live in styles/paint.css (shared with /blog) */

	.failbox {
		max-width: 420px;
		margin: 30px auto;
	}

	.onlyin {
		flex-direction: column;
		gap: 10px;
	}

	.onlyin-text {
		margin: 0;
	}

	.onlyin .btn {
		margin-top: 4px;
	}

	/* the info dicon + the two-line text: left aligned, dialog keeps its row */
	.onlyin .dicon {
		align-self: flex-start;
	}

	/* the paper sheet is the reading column; its padding overrides the
	   shared default on purpose */

	.wiki-article {
		min-height: 100%;
		font-family: Georgia, 'Times New Roman', serif;
		font-size: calc(15px * var(--font-esc));
		line-height: 1.7;
		color: #2b2118;
		background: #f4ecd8;
		padding: 18px 22px;
	}

	.wiki-article :global(h1) {
		font-size: 1.7rem;
		font-weight: 700;
		border-bottom: 3px double #8a7a55;
		padding-bottom: 8px;
		margin: 0 0 14px;
	}

	.wiki-article :global(h2) {
		font-size: 1.15rem;
		border-bottom: 1px solid #8a7a55;
		padding-bottom: 4px;
		margin: 1.4rem 0 0.6rem;
	}

	.wiki-article :global(h3) {
		font-size: 1rem;
		margin: 1.1rem 0 0.4rem;
	}

	.wiki-article :global(p) {
		margin: 0 0 0.8rem;
	}

	/* pending images are invisible until their own scanline turn: no ghost
	   preview, just empty paper where the picture has not arrived yet */
	.wiki-article :global(img.pending) {
		opacity: 0;
		min-height: 48px;
	}

	.wiki-article :global(img) {
		max-width: 100%;
		height: auto;
		border: 1px solid #8a7a55;
		padding: 3px;
		background: #fff;
	}

	.wiki-article :global(table) {
		border-collapse: collapse;
		font-size: calc(12.5px * var(--font-esc));
	}

	.wiki-article :global(td),
	.wiki-article :global(th) {
		border: 1px solid #8a7a55;
		padding: 4px 8px;
	}

	.wiki-article :global(blockquote) {
		border-left: 3px solid #8a7a55;
		margin: 0.8rem 0;
		padding-left: 12px;
		font-style: italic;
	}
</style>
