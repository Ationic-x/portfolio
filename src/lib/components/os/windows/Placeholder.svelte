<script lang="ts">
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	interface Props {
		label: string;
		ratio?: string;
		icon?: string;
	}

	let { label, ratio = '16 / 9', icon = '▦' }: Props = $props();

	const strings = $derived(ui[i18n.lang]);
</script>

<div class="placeholder" style:aspect-ratio={ratio}>
	<span class="ph-ico" aria-hidden="true">{icon}</span>
	<span>
		<strong>{label}</strong>
		<span class="ph-hint">{strings.common.placeholder}</span>
	</span>
</div>
