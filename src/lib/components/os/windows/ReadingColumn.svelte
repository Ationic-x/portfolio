<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Shared reading-column shell (.reader/.reader-col in app.css): the
	 *  scroller fills the whole window, the inner column caps/centers content. */
	interface Props {
		children: Snippet;
		/** inner column padding (keep the window's previous value) */
		pad?: string;
		/** reading column cap */
		max?: string;
	}
	let { children, pad = '0px', max = '980px' }: Props = $props();
</script>

<div class="reader">
	<div class="reader-col" style:--reader-pad={pad} style:--reader-max={max}>
		{@render children()}
	</div>
</div>
