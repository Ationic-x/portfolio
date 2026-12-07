<script lang="ts">
	import type { IconArt } from '#lib/os/apps';

	let { art }: { art: IconArt } = $props();
</script>

{#if art === 'file'}
	<!-- Text document: page with folded corner -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<path d="M7 2h13l6 6v22H7z" fill="#fdfcf7" />
		<path d="M20 2l6 6h-6z" fill="#c9d3e6" />
		<rect x="11" y="14" width="12" height="2" fill="#7c8bb0" />
		<rect x="11" y="18" width="12" height="2" fill="#7c8bb0" />
		<rect x="11" y="22" width="8" height="2" fill="#7c8bb0" />
	</svg>
{:else if art === 'folder'}
	<!-- Classic folder -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<path d="M3 6h10l3 3h13v5H3z" fill="#d9a83e" />
		<path d="M3 12h26v16H3z" fill="#f0c05a" />
		<rect x="4" y="13" width="24" height="1.6" fill="#f7d98c" />
	</svg>
{:else if art === 'mail'}
	<!-- Closed envelope -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<rect x="3" y="7" width="26" height="18" rx="2" fill="#fdfcf7" />
		<path d="M3 7h26l-13 10z" fill="#dfe5f0" />
	</svg>
{:else if art === 'cube'}
	<!-- 3D isometric cube -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<path d="M16 3l11 6v14l-11 6-11-6V9z" fill="#0e2a4a" />
		<path d="M16 3l11 6-11 6L5 9z" fill="#5eead4" />
		<path d="M5 9v14l11 6V15z" fill="#2dd4bf" />
		<path d="M27 9v14l-11 6V15z" fill="#14b8a6" />
	</svg>
{:else if art === 'palette'}
	<!-- Painter palette -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<path
			d="M16 3C8.8 3 3 8.6 3 15.4 3 22.3 8.8 28 16 28c2.1 0 3.4-1.2 3.4-2.7 0-.8-.3-1.3-.9-2-.6-.7-.9-1.3-.9-2 0-1.5 1.2-2.6 2.8-2.6h3.2c3.8 0 5.4-2.8 5.4-5.1C29 7.9 23.2 3 16 3z"
			fill="#e8b64c"
		/>
		<circle cx="10" cy="10" r="2" fill="#d02a20" />
		<circle cx="16" cy="8" r="2" fill="#2f6fd8" />
		<circle cx="22" cy="10" r="2" fill="#3aa655" />
		<circle cx="8" cy="16" r="2" fill="#ff6ad5" />
		<circle cx="24" cy="16" r="2" fill="#131a2e" />
		<circle cx="13" cy="21.5" r="2.6" fill="#8b5cf6" />
	</svg>
{:else if art === 'terminal'}
	<!-- Terminal: dark window with prompt -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<rect x="3" y="5" width="26" height="22" rx="3" fill="#0b0f14" />
		<rect x="3" y="5" width="26" height="4" rx="2" fill="#22d3ee" opacity="0.85" />
		<text x="7" y="22" font-family="monospace" font-size="10" fill="#3aa655">&gt;_</text>
	</svg>
{:else if art === 'globe'}
	<!-- Retro globe -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<circle cx="16" cy="16" r="13" fill="#2dd4bf" />
		<path d="M16 3a13 13 0 0 1 0 26 16.5 16.5 0 0 0 0-26z" fill="#14b8a6" />
		<path d="M4 13c4-2.5 8 2 12 0s8-2 12 0v-2c-4-2.5-8 2-12 0s-8-2-12 0z" fill="#7feadf" opacity="0.85" />
		<path d="M4 20c4-2.5 8 2 12 0s8-2 12 0v-2c-4-2.5-8 2-12 0s-8-2-12 0z" fill="#7feadf" opacity="0.65" />
		<ellipse cx="16" cy="16" rx="5.5" ry="13" fill="none" stroke="#0e7a72" stroke-width="1.4" />
	</svg>
{:else if art === 'trash'}
	<!-- Recycle bin -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<rect x="7" y="4" width="18" height="4" rx="1.5" fill="#c6c2b9" />
		<rect x="12" y="2" width="8" height="3" rx="1.5" fill="#c6c2b9" />
		<path d="M8 9h16l-1.6 19a2 2 0 0 1-2 1.8H11.6a2 2 0 0 1-2-1.8z" fill="#b3aFA8" />
		<path d="M12 12v14h1.5V12zM19 12v14h1.5V12z" fill="#8f8b82" />
	</svg>
{:else if art === 'monitor'}
	<!-- This PC: retro monitor with stand -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<rect x="3" y="5" width="26" height="19" rx="2" fill="#d8d4cc" />
		<rect x="5" y="7" width="22" height="13" rx="1" fill="#0b0f14" />
		<rect x="7" y="9" width="8" height="2" rx="1" fill="#35e0e8" opacity="0.9" />
		<rect x="7" y="12" width="14" height="2" rx="1" fill="#ff6ad5" opacity="0.7" />
		<rect x="13" y="24" width="6" height="3" fill="#b3afA8" />
		<rect x="8" y="27" width="16" height="2.5" rx="1" fill="#c6c2b9" />
	</svg>
{:else if art === 'gear'}
	<!-- Settings gear -->
	<svg viewBox="0 0 32 32" aria-hidden="true">
		<path
			d="M14 3h4l0.7 3.4a10 10 0 0 1 3.1 1.3l2.9-1.9 2.8 2.8-1.9 2.9a10 10 0 0 1 1.3 3.1L30 15v4l-3.4 0.7a10 10 0 0 1-1.3 3.1l1.9 2.9-2.8 2.8-2.9-1.9a10 10 0 0 1-3.1 1.3L18 31h-4l-0.7-3.4a10 10 0 0 1-3.1-1.3l-2.9 1.9-2.8-2.8 1.9-2.9a10 10 0 0 1-1.3-3.1L2 19v-4l3.4-0.7a10 10 0 0 1 1.3-3.1L4.8 8.3l2.8-2.8 2.9 1.9a10 10 0 0 1 3.1-1.3z"
			fill="#c6c2b9"
		/>
		<circle cx="16" cy="17" r="5.5" fill="#0b0f14" />
		<circle cx="16" cy="17" r="2.5" fill="#16a8a0" />
	</svg>
{/if}
