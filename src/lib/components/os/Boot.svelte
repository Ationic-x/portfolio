<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { site } from '#lib/data/site';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	// boot timer re-arms on every reboot; long enough to be seen before login
	$effect(() => {
		if (desktop.power === 'boot') {
			const bootTimer = setTimeout(() => desktop.boot(), 3200);
			return () => clearTimeout(bootTimer);
		}
	});

/** Blue screen: repair percentage; at 100% a full page reload. */
let bsodPct = $state(0);
$effect(() => {
	if (desktop.power === 'error') {
		bsodPct = 0;
		const id = setInterval(() => {
			bsodPct = Math.min(100, bsodPct + Math.ceil(Math.random() * 9));
			if (bsodPct >= 100) {
				clearInterval(id);
				setTimeout(() => location.reload(), 800);
			}
		}, 260);
		return () => clearInterval(id);
	}
});

	const strings = $derived(ui[i18n.lang]);
</script>

{#if desktop.power === 'boot'}
	<div class="overlay boot busy" role="status" aria-label={strings.boot.status} onpointerdown={() => desktop.boot()}>
		<div class="boot-box">
			<div class="boot-logo">
				<span class="orb" aria-hidden="true"></span>
				<span class="boot-title">AT://OS</span>
			</div>
			<div class="boot-bar" aria-hidden="true"><span></span></div>
		</div>
	</div>
{:else if desktop.power === 'login'}
	<div class="overlay login" role="group" aria-label={strings.boot.selectUser}>
		<div class="login-box">
			<p class="login-os">AT://OS</p>
			<p class="login-sub">{strings.boot.selectUser}</p>
			<button class="user" onclick={() => desktop.enter()}>
				<span class="avatar"><span class="orb big" aria-hidden="true"></span></span>
				<span class="uname">{site[i18n.lang].name}</span>
			</button>
			<p class="login-hint">{strings.boot.loginHint}</p>
		</div>
	</div>
{:else if desktop.power === 'error'}
	<!-- Classic 95-style blue screen -->
	<div class="overlay bsod" role="alert">
		<div class="bsod-box">
			<p class="bsod-title">atOS</p>
			<p class="bsod-texto">
				Se ha producido un error irrecuperable 0E en 0028:C0034BA7 de VXD
				VFAT(01) + 0000A3D7. La aplicación actual se cerrará.
			</p>
			<p class="bsod-texto">
				* Se perderán los datos sin guardar en todas las aplicaciones.
				* Presione CTRL+ALT+SUPR para reiniciar el equipo.
			</p>
			<p class="bsod-continuar">
						{strings.boot.pressKey}
				<span class="bsod-cursor">_</span>
			</p>
		</div>
	</div>
{:else if desktop.power === 'off'}
	<div class="overlay off" role="status" aria-label={strings.boot.offTitle}>
		<div class="off-box">
			<p class="off-title">{strings.boot.offTitle}</p>
			<p class="off-sub">{strings.boot.offSub}</p>
			<button class="btn btn-primary" onclick={() => desktop.reboot()}>{strings.boot.powerOn}</button>
		</div>
	</div>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 5000;
		display: grid;
		place-items: center;
		user-select: none;
	}

	.boot {
		/* background always opaque: the desktop must not show through; the
		   CRT flicker is done by the content, not the background */
		background:
			radial-gradient(700px 380px at 50% 44%, rgba(59, 15, 110, 0.55), transparent 70%),
			#07030f;
	}

	.boot-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 26px;
		animation: boot-flicker 0.35s steps(2) 1;
	}

	.boot-logo {
		display: flex;
		align-items: center;
		gap: 14px;
	}

	.boot-logo .orb {
		width: 42px;
		height: 42px;
	}

	.boot-title {
		font-family: var(--font-display);
		font-weight: 900;
		font-size: 2.4rem;
		color: #fff;
		letter-spacing: 0.04em;
		text-shadow:
			-3px 0 #35e0e8,
			3px 0 #ff6ad5,
			0 0 30px rgba(255, 110, 213, 0.5);
	}

	.boot-bar {
		width: 240px;
		height: 14px;
		background: #12082e;
		border: 1px solid #4a2a7a;
		border-radius: 7px;
		box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.7);
		overflow: hidden;
	}

	.boot-bar span {
		display: block;
		height: 100%;
		width: 40%;
		border-radius: 7px;
		background: linear-gradient(90deg, #35e0e8, #b23ae0, #ff6ad5);
		box-shadow: 0 0 12px rgba(255, 110, 213, 0.7);
		animation: boot-load 3s cubic-bezier(0.35, 0.5, 0.45, 1) forwards;
	}

	.login {
		background:
			radial-gradient(1000px 560px at 50% 118%, rgba(255, 158, 100, 0.28), transparent 62%),
			radial-gradient(900px 500px at 50% -10%, rgba(59, 15, 110, 0.65), transparent 65%),
			linear-gradient(180deg, #0a0420 0%, #1c0838 55%, #3b0f6e 100%);
	}

	.login-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}

	.login-os {
		margin: 0;
		font-family: var(--font-display);
		font-weight: 900;
		font-size: 1.5rem;
		color: #fff;
		letter-spacing: 0.05em;
		text-shadow:
			-2px 0 #35e0e8,
			2px 0 #ff6ad5,
			0 0 24px rgba(255, 110, 213, 0.45);
	}

	.login-sub {
		margin: 0 0 18px;
		font-family: var(--font-mono);
		font-size: calc(11px * var(--font-esc));
		letter-spacing: 0.3em;
		text-transform: uppercase;
		color: #9fe8ff;
		text-shadow: 0 0 12px rgba(53, 224, 232, 0.5);
	}

	.user {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		padding: 18px 34px;
		background: none;
		border: 1px solid transparent;
		border-radius: 12px;
		font: inherit;
		color: inherit;
		transition:
			border-color 0.15s ease,
			background 0.15s ease,
			transform 0.15s ease;
	}

	.user:hover,
	.user:focus-visible {
		border-color: rgba(255, 110, 213, 0.5);
		background: rgba(59, 15, 110, 0.35);
		transform: translateY(-2px);
	}

	.avatar {
		width: 92px;
		height: 92px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--surface);
		border: 1px solid var(--edge-dark);
		box-shadow:
			var(--bevel-out),
			0 0 34px rgba(255, 110, 213, 0.4);
	}

	.orb.big {
		width: 54px;
		height: 54px;
	}

	.uname {
		font-family: var(--font-ui);
		font-size: calc(15px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.06em;
		color: #fff;
		text-shadow: 0 1px 3px rgba(10, 3, 30, 0.8);
	}

	.login-hint {
		margin: 10px 0 0;
		font-family: var(--font-mono);
		font-size: calc(11px * var(--font-esc));
		letter-spacing: 0.14em;
		color: #8f7ab5;
		animation: hint-pulse 2.2s ease-in-out infinite;
	}

	.off {
		background: #050308;
	}

	.bsod {
		background: #0000aa;
		display: grid;
		place-items: center;
		font-family: var(--font-mono);
	}

	/* text block like the classic BSOD: gray title box, monospaced lines */
	.bsod-box {
		width: min(76ch, 90vw);
		color: #fff;
		text-align: left;
		font-size: calc(13.5px * var(--font-esc));
		line-height: 1.65;
	}

	.bsod-title {
		display: block;
		width: fit-content;
		margin: 0 auto 28px;
		padding: 2px 24px;
		background: #c0c0c0;
		color: #0000aa;
		font-weight: 700;
		letter-spacing: 0.18em;
		text-transform: uppercase;
	}

	.bsod-texto {
		margin: 0 0 18px;
	}

	.bsod-continuar {
		margin: 26px 0 0;
		text-align: center;
	}

	.bsod-cursor {
		animation: bsod-cursor 1s steps(1) infinite;
	}

	@keyframes bsod-cursor {
		50% {
			opacity: 0;
		}
	}

	.off-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		text-align: center;
		padding: 20px;
	}

	.off-title {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 1.05rem;
		color: #ffb45e;
		text-shadow: 0 0 14px rgba(255, 180, 94, 0.5);
	}

	.off-sub {
		margin: 0 0 14px;
		font-family: var(--font-mono);
		font-size: calc(12px * var(--font-esc));
		color: #7a6f8a;
	}

	@keyframes boot-load {
		from {
			width: 6%;
		}

		to {
			width: 100%;
		}
	}

	@keyframes boot-flicker {
		0% {
			opacity: 0;
		}

		40% {
			opacity: 1;
		}

		60% {
			opacity: 0.4;
		}

		100% {
			opacity: 1;
		}
	}

	@keyframes hint-pulse {
		50% {
			opacity: 0.45;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.login-hint {
			animation: none;
		}
	}
</style>
