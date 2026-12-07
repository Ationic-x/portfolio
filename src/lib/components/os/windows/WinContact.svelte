<script lang="ts">
	import ReadingColumn from './ReadingColumn.svelte';
	import { site as siteData } from '#lib/data/site';
	import { rich } from '#lib/i18n/rich';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	let name = $state('');
	let email = $state('');
	let message = $state('');
	let sent = $state(false);

	const strings = $derived(ui[i18n.lang]);
	const site = $derived(siteData[i18n.lang]);

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		sent = true;
	}

	/** Right click: text fields keep native copy/paste; the rest blocks the menu. */
	function ctx(event: MouseEvent) {
		if ((event.target as HTMLElement).closest('input, textarea')) return;
		event.preventDefault();
		event.stopPropagation();
	}
</script>

<ReadingColumn>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="contact" oncontextmenu={ctx}>
		<p class="lead">{@html rich(strings.contact.intro(site.availability))}</p>

		<form onsubmit={handleSubmit}>
			<div class="field">
				<label for="name">{strings.contact.name}</label>
				<input id="name" type="text" bind:value={name} placeholder={strings.contact.phName} required />
			</div>
			<div class="field">
				<label for="email">{strings.contact.email}</label>
				<input id="email" type="email" bind:value={email} placeholder={strings.contact.phEmail} required />
			</div>
			<div class="field">
				<label for="message">{strings.contact.message}</label>
				<textarea id="message" bind:value={message} placeholder={strings.contact.phMsg} required></textarea>
			</div>
			<div class="send-row">
				<button class="btn btn-primary" type="submit">{strings.contact.send}</button>
				<span class="send-hint">{strings.contact.sendHint}</span>
			</div>

			{#if sent}
				<div class="dialog sent">
					<span class="dicon warn" aria-hidden="true">!</span>
					<p>
						<strong>{strings.contact.sentTitle}</strong><br />
						{@html rich(strings.contact.sentBody)}
					</p>
				</div>
			{/if}
		</form>

		<hr class="etch" />

		<div class="groupbox" role="group" aria-label={strings.contact.addrBook}>
			<span class="gb-legend">{strings.contact.addrBook}</span>
			<div class="addr">
				<span class="k">{strings.contact.mailKey}</span>
				<a class="mail" href={`mailto:${site.email}`}>{site.email}</a>
			</div>
			{#each site.socials as social (social.label)}
				<div class="addr">
					<span class="k">{social.label.toLowerCase()}</span>
					<a href={social.href} target="_blank"> {social.handle}</a>
				</div>
			{/each}
		</div>
	</div>
</ReadingColumn>

<style>
	/* scroller + reading column come from ReadingColumn (app.css) */

	.lead {
		color: var(--ink-soft);
		font-size: calc(15px * var(--font-esc));
		margin-bottom: 1rem;
	}

	form {
		max-width: 420px;
	}

	.send-row {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.send-hint {
		font-size: calc(11.5px * var(--font-esc));
		font-style: italic;
		color: var(--ink-soft);
	}

	.sent {
		margin-top: 1rem;
		max-width: 420px;
	}

	.sent p {
		margin: 0;
		font-size: calc(12.5px * var(--font-esc));
		color: var(--ink-soft);
	}

	hr {
		margin: 1.3rem 0;
	}

	.addr {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		padding: 6px 2px;
		font-size: calc(15px * var(--font-esc));
	}

	.addr .k {
		font-family: var(--font-ui);
		font-size: calc(10px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}

	.mail {
		font-family: var(--font-mono);
		font-size: calc(12px * var(--font-esc));
		word-break: break-all;
	}
</style>
