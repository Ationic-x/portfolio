<script lang="ts">
	import ReadingColumn from './ReadingColumn.svelte';
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const strings = $derived(ui[i18n.lang]);
	const pc = $derived(strings.pc);

	const drives = $derived([
		{ drive: 'C:', name: pc.driveSystem, total: '512 MB', libre: '128 MB' },
		{ drive: '\\\\Net:', name: pc.driveData, total: '1.44 MB', libre: '163 KB' }
	]);

	const details = $derived([
		{ k: pc.os, v: 'AT://OS v0.9' },
		{ k: pc.cpu, v: 'PixelCore 2 × 16 MHz' },
		{ k: pc.memory, v: '64 MB' },
		{ k: pc.kind, v: pc.systemType },
		{ k: pc.graphics, v: 'WebGL + SvelteKit' },
		{ k: pc.screen, v: `${typeof window !== 'undefined' ? window.innerWidth : 0}×${typeof window !== 'undefined' ? window.innerHeight : 0}` },
	]);
</script>

<ReadingColumn pad="12px 16px">
	<div class="pc">
		<p class="title">{pc.title}</p>

		<!-- Drive bands, like the My PC disks -->
		<p class="section">{pc.drives}</p>
		<div class="drives">
			{#each drives as unit (unit.drive)}
				<div class="drive">
					<span class="drive-ico" aria-hidden="true">💽</span>
					<div class="u-info">
						<p class="u-name">{unit.drive} {unit.name}</p>
						<div class="meter">
							<div class="meter-fill"></div>
						</div>
						<p class="u-detail">{pc.freeOf({ libre: unit.libre, total: unit.total })}</p>
					</div>
				</div>
			{/each}
		</div>

		<!-- System details -->
		<p class="section">{pc.details}</p>
		<dl class="details">
			{#each details as row (row.k)}
				<div class="row">
					<dt>{row.k}</dt>
					<dd>{row.v}</dd>
				</div>
			{/each}
		</dl>

		<p class="pie">
			{pc.footer}
		</p>
	</div>
</ReadingColumn>

<style>
	/* scroller + reading column come from ReadingColumn (app.css) */
	.pc {
		font-family: var(--font-ui);
	}

	.title {
		margin: 0 0 10px;
		font-family: var(--font-display);
		font-size: calc(17px * var(--font-esc));
		color: var(--ink);
	}

	.section {
		margin: 14px 0 6px;
		font-size: calc(11px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}

	.drives {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.drive {
		display: flex;
		gap: 10px;
		align-items: center;
		padding: 8px 10px;
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-in);
	}

	.drive-ico {
		font-size: calc(22px * var(--font-esc));
	}

	.u-name {
		margin: 0 0 4px;
		font-size: calc(12px * var(--font-esc));
		font-weight: 700;
		color: var(--ink);
	}

	.meter {
		height: 10px;
		background: var(--panel);
		border: 1px solid var(--edge-shadow);
		border-radius: 2px;
		overflow: hidden;
	}

	.meter-fill {
		width: 72%;
		height: 100%;
		background: linear-gradient(90deg, var(--teal), var(--led-proto));
	}

	.u-detail {
		margin: 4px 0 0;
		font-family: var(--font-mono);
		font-size: calc(10px * var(--font-esc));
		color: var(--ink-soft);
	}

	.details {
		margin: 0;
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		overflow: hidden;
	}

	.row {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 6px 10px;
		background: var(--paper);
		border-bottom: 1px solid var(--edge-shadow);
	}

	.row:last-child {
		border-bottom: none;
	}

	.row dt {
		font-size: calc(11.5px * var(--font-esc));
		color: var(--ink-soft);
	}

	.row dd {
		margin: 0;
		font-family: var(--font-mono);
		font-size: calc(11.5px * var(--font-esc));
		color: var(--ink);
		text-align: right;
	}

	.pie {
		margin: 14px 0 0;
		font-family: var(--font-mono);
		font-size: calc(10.5px * var(--font-esc));
		color: var(--ink-soft);
	}
</style>
