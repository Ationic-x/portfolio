<script lang="ts">
	import { projects } from '#lib/data/projects';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';
	import { rich } from '#lib/i18n/rich';
	import { linkTerms } from '#lib/os/wiki';

	// body shared by every project window (detail and the at-arcade bestiary): description + features + tech + images + links
	// wikilinks = false in /web (no encyclopedia there)
	let {
		slug,
		onopen,
		wikilinks = true
	}: { slug: string; onopen?: (index: number, opener: HTMLElement) => void; wikilinks?: boolean } = $props();

	const strings = $derived(ui[i18n.lang]);
	const project = $derived(projects[i18n.lang].find((project) => project.slug === slug));
</script>

{#if project}
	{#each project.description as paragraph (paragraph)}
		<p class="body-text">{@html wikilinks ? linkTerms(paragraph, i18n.lang) : rich(paragraph)}</p>
	{/each}

	{#if project.features.length}
		<h3 class="display">{strings.proj.features}</h3>
		<hr class="etch" />
		<ul class="feat">
			{#each project.features as feature (feature)}
				<li>{@html rich(feature)}</li>
			{/each}
		</ul>
	{/if}

	{#if project.tech.length}
		<h3 class="display">{strings.proj.tech}</h3>
		<hr class="etch" />
		<div class="chips">
			{#each project.tech as tech (tech)}
				<span class="chip">{tech}</span>
			{/each}
		</div>
	{/if}

	{#if project.shots.length}
		<h3 class="display">{strings.proj.shots}</h3>
		<hr class="etch" />
		<div class="shots">
			{#each project.shots as shot, i (shot.src)}
				<button class="shot" onclick={(event) => onopen?.(i, event.currentTarget)} title={shot.caption}>
					<span class="frame">
						<img src={shot.src} alt="" loading="lazy" decoding="async" draggable="false" />
					</span>
					{#if shot.caption}<span class="cap">{shot.caption}</span>{/if}
				</button>
			{/each}
		</div>
	{/if}

	{#if project.links.length}
		<div class="links">
			{#each project.links as link (link.label)}
				<a class="btn btn-primary" href={link.href} target="_blank">{link.label} ▸</a>
			{/each}
		</div>
	{/if}
{/if}

<style>
	.body-text {
		font-size: calc(15px * var(--font-esc, 1));
		color: var(--ink-soft);
	}

	h3 {
		font-size: 0.95rem;
		margin: 1.1rem 0 0.2rem;
	}

	.feat {
		margin: 0 0 0.8rem;
		padding: 0;
		list-style: none;
	}

	.feat li {
		padding: 6px 2px;
		border-bottom: 1px solid var(--edge-shadow);
		font-size: calc(15px * var(--font-esc, 1));
	}

	/* auto-fit: a lone image keeps a sane width instead of stretching over the whole row */
	.shots {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 0.9rem;
	}

	.shot {
		display: flex;
		flex-direction: column;
		gap: 6px;
		max-width: 340px;
		padding: 0;
		font: inherit;
		color: inherit;
		text-align: left;
		background: none;
		border: 0;
		transition: transform 0.16s ease;
	}

	.shot:hover {
		transform: translateY(-2px);
	}

	/* never cropped: portrait and wide images letterbox on the paper matte.
	   The image is out of flow so the fixed ratio wins over the picture's own */
	.frame {
		display: block;
		position: relative;
		aspect-ratio: 16 / 10;
		background: var(--paper);
		border-radius: 4px;
		box-shadow: var(--bevel-in);
		transition: box-shadow 0.16s ease;
	}

	.shot:hover .frame,
	.shot:focus-visible .frame {
		box-shadow: var(--bevel-out), 0 0 0 2px color-mix(in srgb, var(--accent) 60%, transparent);
	}

	.frame img {
		position: absolute;
		inset: 4px;
		width: calc(100% - 8px);
		height: calc(100% - 8px);
		object-fit: contain;
	}

	/* two lines at most under a thumbnail; the viewer shows the whole caption */
	.cap {
		font-size: calc(11.5px * var(--font-esc, 1));
		line-height: 1.35;
		color: var(--ink-soft);
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.links {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
		margin-top: 1.2rem;
	}
</style>
