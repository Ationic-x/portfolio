<script lang="ts">
	import type { Snippet } from 'svelte';
	import { desktop, type Win } from '#lib/os/desktop.svelte';
	import { getApp, appLabel } from '#lib/os/apps';
	import { holdRepeat } from '#lib/os/scrollhold';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	interface Props {
		win: Win;
		flush?: boolean;
		statusbar?: Snippet;
		children: Snippet;
	}

	let { win, flush = false, statusbar, children }: Props = $props();

	const meta = $derived(getApp(win.id));
	// file windows show the file name (it lives in the store)
	const label = $derived(
		win.id.startsWith('file:') || win.id.startsWith('text:') || win.id.startsWith('folder:')
			? (desktop.files.find((file) => file.id === win.id)?.name ?? 'folder')
			: appLabel(win.id, i18n.lang)
	);
	const strings = $derived(ui[i18n.lang]);
	const focused = $derived(desktop.focusedId() === win.id);

	let dragging = $state(false);

	// minimize/restore flies towards the window's taskbar button; origin, offset and
	// skew come from the store geometry, not the live rect
	let rootEl = $state<HTMLElement>();
	let originX = $state(50);
	let originY = $state(110);
	let flyX = $state(0);
	let flyY = $state(0);
	let flySkew = $state(0);

	$effect(() => {
		if (win.anim === 'close') {
			originX = 50;
			originY = 50;
			return;
		}
		if (win.anim !== 'minimize' && win.anim !== 'restore') return;
		originY = 110;
		const btn = document.querySelector(`[data-winbtn="${win.id}"]`);
		if (!btn || win.w <= 0) return;
		const b = btn.getBoundingClientRect();
		const btnCx = b.left + b.width / 2;
		const btnCy = b.top + b.height / 2;
		originX = Math.max(0, Math.min(100, ((btnCx - win.x) / win.w) * 100));
		const ox = win.x + (originX / 100) * win.w;
		const oy = win.y + win.h * 1.1;
		flyX = btnCx - ox;
		flyY = btnCy - oy;
		flySkew = Math.max(-22, Math.min(22, ((btnCx - (win.x + win.w / 2)) / win.w) * 30));
	});

	function startDrag(event: PointerEvent) {
		if (win.maximized) return;
		if ((event.target as HTMLElement).closest('button')) return;
		const startX = event.clientX - win.x;
		const startY = event.clientY - win.y;
		dragging = true;
		const element = event.currentTarget as HTMLElement;
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture: the element listeners are enough
		}
		const onMove = (event: PointerEvent) => {
			desktop.move(win.id, event.clientX - startX, event.clientY - startY);
		};
		const onUp = () => {
			dragging = false;
			element.removeEventListener('pointermove', onMove);
			element.removeEventListener('pointerup', onUp);
		};
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerup', onUp);
	}

	const MIN_W = 280;
	const MIN_H = 150;

	type ResizeDir = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

	// resizing by dragging sides/corners: the grabbed side moves, the rest stay anchored
	function startResize(event: PointerEvent, dir: ResizeDir) {
		if (event.button !== 0) return;
		event.preventDefault();
		desktop.focus(win.id);
		const element = event.currentTarget as HTMLElement;
		const sx = event.clientX;
		const sy = event.clientY;
		const start = { x: win.x, y: win.y, w: win.w, h: win.h };
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture: the element listeners are enough
		}
		const north = dir.startsWith('n');
		const south = dir.startsWith('s');
		const west = dir.endsWith('w');
		const east = dir.endsWith('e');
		const onMove = (event: PointerEvent) => {
			const dx = event.clientX - sx;
			const dy = event.clientY - sy;
			let { x, y, w, h } = start;
			if (east) w = start.w + dx;
			if (west) w = start.w - dx;
			if (south) h = start.h + dy;
			if (north) h = start.h - dy;
			w = Math.max(MIN_W, w);
			h = Math.max(MIN_H, h);
			if (west) x = start.x + (start.w - w);
			if (north) y = start.y + (start.h - h);
			if (x < 0) {
				x = 0;
				if (west) w = start.x + start.w;
			}
			if (y < 0) {
				y = 0;
				if (north) h = start.y + start.h;
			}
			if (typeof window !== 'undefined') {
				w = Math.min(w, window.innerWidth - x);
				h = Math.min(h, window.innerHeight - 46 - y);
			}
			desktop.resize(win.id, { x, y, w, h });
		};
		const onUp = () => {
			element.removeEventListener('pointermove', onMove);
			element.removeEventListener('pointerup', onUp);
		};
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerup', onUp);
	}

	// custom scrollbar (the native one ignores cursor:none)

	let bodyEl = $state<HTMLElement | undefined>();
	let metrics = $state({ scrollable: false, thumb: 30, pos: 0 });

	// scroll containers inside the window (config body, projects, cmd out…) each
	// get their own .vscroll spanning their container, not the whole window
	type InnerScroll = {
		element: HTMLElement;
		thumb: number;
		pos: number;
		top: number;
		h: number;
	};
	let inners = $state<InnerScroll[]>([]);
	let innerRaf = 0;

	function syncInners() {
		if (innerRaf) return;
		innerRaf = requestAnimationFrame(() => {
			innerRaf = 0;
			if (!bodyEl) return;
			// mid-animation the window is scaled: rects lie, so wait for the end
			if (win.anim === 'minimize' || win.anim === 'restore' || win.anim === 'close') return;
			const mainR = bodyEl.parentElement!.getBoundingClientRect();
			const found: InnerScroll[] = [];
			for (const element of Array.from(bodyEl.querySelectorAll<HTMLElement>('*'))) {
				const cs = getComputedStyle(element);
				if (!/auto|scroll/.test(cs.overflowY)) continue;
				if (element.clientHeight <= 0) continue;
				const maxScroll = element.scrollHeight - element.clientHeight;
				if (maxScroll <= 1) continue;
				const r = element.getBoundingClientRect();
				const top = Math.max(0, Math.round(r.top - mainR.top));
				const h = Math.max(0, Math.min(r.height, mainR.height - top));
				found.push({
					element,
					thumb: (element.clientHeight / element.scrollHeight) * 100,
					pos: maxScroll > 0 ? element.scrollTop / maxScroll : 0,
					top,
					h
				});
			}
			inners = found;
		});
	}

	function innerDrag(event: PointerEvent, element: HTMLElement) {
		event.stopPropagation();
		const track = (event.currentTarget as HTMLElement).parentElement as HTMLElement;
		if (!track) return;
		event.preventDefault();
		const trackH = track.clientHeight;
		const maxScroll = element.scrollHeight - element.clientHeight;
		if (maxScroll <= 0 || trackH <= 0) return;
		const thumbH = Math.max(24, (element.clientHeight / element.scrollHeight) * trackH);
		const travel = Math.max(1, trackH - thumbH);
		const startY = event.clientY;
		const startTop = element.scrollTop;
		const target = event.currentTarget as HTMLElement;
		try {
			target.setPointerCapture(event.pointerId);
		} catch {
			// no capture: the element listeners are enough
		}
		const onMove = (moveEvent: PointerEvent) => {
			element.scrollTop = startTop + ((moveEvent.clientY - startY) / travel) * maxScroll;
		};
		const onUp = () => {
			target.removeEventListener('pointermove', onMove);
			target.removeEventListener('pointerup', onUp);
		};
		target.addEventListener('pointermove', onMove);
		target.addEventListener('pointerup', onUp);
	}

	// press-and-hold: the step repeats on an interval until release
	function holdSteps(element: HTMLElement | undefined, dir: -1 | 1) {
		if (!element) return;
		holdRepeat(() => element.scrollBy({ top: dir * 48 }), 120);
	}

	// track press: pages towards the click, and keeps paging while held
	function trackPages(event: PointerEvent, element: HTMLElement | undefined, thumb: number, pos: number) {
		if (!element) return;
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const thumbH = Math.max(24, (thumb / 100) * rect.height);
		const thumbTop = pos * (rect.height - thumbH);
		const dir: -1 | 1 = event.clientY > rect.top + thumbTop + thumbH ? 1 : -1;
		holdRepeat(() => element.scrollBy({ top: dir * element.clientHeight }), 160);
	}

	function sync() {
		const element = bodyEl;
		if (!element || element.clientHeight === 0 || element.scrollHeight <= element.clientHeight + 1) {
			metrics = { scrollable: false, thumb: 30, pos: 0 };
			return;
		}
		const maxScroll = element.scrollHeight - element.clientHeight;
		metrics = {
			scrollable: true,
			thumb: (element.clientHeight / element.scrollHeight) * 100,
			pos: maxScroll > 0 ? element.scrollTop / maxScroll : 0
		};
	}

	$effect(() => {
		const element = bodyEl;
		if (!element) return;
		const ro = new ResizeObserver(() => {
			sync();
			syncInners();
		});
		ro.observe(element);
		for (const child of element.children) ro.observe(child);
		// content that grows or changes (for example a language switch) also resyncs
		const mo = new MutationObserver(() => {
			for (const child of element.children) ro.observe(child);
			sync();
			syncInners();
		});
		mo.observe(element, { childList: true, subtree: true });
		window.addEventListener('scroll', syncInners, { capture: true, passive: true });
		window.addEventListener('resize', syncInners);
		// the restore animation ends after the store clears anim: final resync
		const onAnimEnd = () => {
			sync();
			syncInners();
		};
		const root = rootEl;
		root?.addEventListener('animationend', onAnimEnd);
		sync();
		syncInners();
		return () => {
			ro.disconnect();
			mo.disconnect();
			window.removeEventListener('scroll', syncInners, { capture: true });
			window.removeEventListener('resize', syncInners);
			root?.removeEventListener('animationend', onAnimEnd);
		};
	});

	// the store clears anim (~260ms) before the CSS restore animation ends
	// (280ms), cancelling it, so animationend never fires: resync right there
	$effect(() => {
		if (win.anim) return;
		sync();
		syncInners();
	});

	function thumbDrag(event: PointerEvent) {
		event.stopPropagation();
		if (!bodyEl) return;
		event.preventDefault();
		const track = (event.currentTarget as HTMLElement).parentElement as HTMLElement;
		const trackH = track.clientHeight;
		const maxScroll = bodyEl.scrollHeight - bodyEl.clientHeight;
		if (maxScroll <= 0 || trackH <= 0) return;
		const thumbH = Math.max(24, (metrics.thumb / 100) * trackH);
		const travel = Math.max(1, trackH - thumbH);
		const startY = event.clientY;
		const startTop = bodyEl.scrollTop;
		const element = event.currentTarget as HTMLElement;
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture: the element listeners are enough
		}
		const onMove = (moveEvent: PointerEvent) => {
			if (!bodyEl) return;
			bodyEl.scrollTop = startTop + ((moveEvent.clientY - startY) / travel) * maxScroll;
		};
		const onUp = () => {
			element.removeEventListener('pointermove', onMove);
			element.removeEventListener('pointerup', onUp);
		};
		element.addEventListener('pointermove', onMove);
		element.addEventListener('pointerup', onUp);
	}

</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- window click-to-focus is window-manager behavior; the titlebar buttons
     are keyboard accessible -->
<section
	class="os-window window"
	bind:this={rootEl}
	aria-label={label}
	data-win-id={win.id}
	data-tone={meta.tone}
	data-focused={focused}
	data-minimized={win.minimized}
	data-maximized={win.maximized}
	data-anim={win.anim ?? undefined}
	class:dragging
	style:left="{win.x}px"
	style:top="{win.y}px"
	style:width="{win.w}px"
	style:height="{win.h}px"
	style:z-index={win.z}
	style:transform-origin="{originX}% {originY}%"
	style:--fly-x="{flyX}px"
	style:--fly-y="{flyY}px"
	style:--fly-skew="{flySkew}deg"
	onpointerdown={() => desktop.focus(win.id)}
>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<!-- dragging is a pointer affordance; the keyboard has the titlebar buttons -->
	<div
		class="titlebar drag-zone"
		onpointerdown={startDrag}
		ondblclick={() => desktop.toggleMaximize(win.id)}
		title={label}
	>
		<span class="tb-ico" aria-hidden="true">{meta.icon}</span>
		<span class="tb-title">{label}</span>
		<span class="winbtns">
			<button class="wbtn min" aria-label={strings.win.minimize} onclick={() => desktop.minimize(win.id)}>
				<span aria-hidden="true">_</span>
			</button>
			<button class="wbtn max" aria-label={strings.win.maximize} onclick={() => desktop.toggleMaximize(win.id)}>
				<span aria-hidden="true">▢</span>
			</button>
			<button class="wbtn close" aria-label={strings.win.close} onclick={() => desktop.close(win.id)}>
				<span aria-hidden="true">✕</span>
			</button>
		</span>
	</div>

	<div class="win-main" class:flush>
		<div class="win-body" class:flush bind:this={bodyEl} onscroll={sync}>
			{@render children()}
		</div>
		{#if !flush && metrics.scrollable}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<!-- custom Win95-style scrollbar: the native one ignores cursor:none -->
			<div class="vscroll" aria-hidden="true">
				<span
					class="vs-btn"
					onpointerdown={(event) => {
						event.preventDefault();
						holdSteps(bodyEl, -1);
					}}
				>▲</span>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="vs-track" onpointerdown={(event) => trackPages(event, bodyEl, metrics.thumb, metrics.pos)}>
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="vs-thumb"
						style:height="{metrics.thumb}%"
						style:top="{metrics.pos * (100 - metrics.thumb)}%"
						onpointerdown={thumbDrag}
					></div>
				</div>
				<span
					class="vs-btn"
					onpointerdown={(event) => {
						event.preventDefault();
						holdSteps(bodyEl, 1);
					}}
				>▼</span>
			</div>
		{/if}
		{#each inners as inner, i (i)}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<!-- the same scrollbar for the app's inner scroll containers,
			     spanning only that container's box -->
			<div
				class="vscroll vscroll-inner"
				aria-hidden="true"
				style:top="{inner.top}px"
				style:height="{inner.h}px"
			>
				<span
					class="vs-btn"
					onpointerdown={(event) => {
						event.preventDefault();
						holdSteps(inner.element, -1);
					}}
				>▲</span>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="vs-track" onpointerdown={(event) => trackPages(event, inner.element, inner.thumb, inner.pos)}>
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class="vs-thumb"
						style:height="{inner.thumb}%"
						style:top="{inner.pos * (100 - inner.thumb)}%"
						onpointerdown={(event) => innerDrag(event, inner.element)}
					></div>
				</div>
				<span
					class="vs-btn"
					onpointerdown={(event) => {
						event.preventDefault();
						holdSteps(inner.element, 1);
					}}
				>▼</span>
			</div>
		{/each}
	</div>

	{#if statusbar}
		<div class="statusbar">
			{@render statusbar()}
		</div>
	{/if}

	{#if !win.maximized}
		<!-- resize zones: corners and sides, like a real OS -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<span class="rz rz-n" data-cursor="ns" aria-hidden="true" onpointerdown={(event) => startResize(event, 'n')}></span>
		<span class="rz rz-s" data-cursor="ns" aria-hidden="true" onpointerdown={(event) => startResize(event, 's')}></span>
		<span class="rz rz-e" data-cursor="ew" aria-hidden="true" onpointerdown={(event) => startResize(event, 'e')}></span>
		<span class="rz rz-w" data-cursor="ew2" aria-hidden="true" onpointerdown={(event) => startResize(event, 'w')}></span>
		<span class="rz rz-nw" data-cursor="nwse2" aria-hidden="true" onpointerdown={(event) => startResize(event, 'nw')}></span>
		<span class="rz rz-se" data-cursor="nwse" aria-hidden="true" onpointerdown={(event) => startResize(event, 'se')}></span>
		<span class="rz rz-ne" data-cursor="nesw" aria-hidden="true" onpointerdown={(event) => startResize(event, 'ne')}></span>
		<span class="rz rz-sw" data-cursor="nesw2" aria-hidden="true" onpointerdown={(event) => startResize(event, 'sw')}></span>
	{/if}
</section>

<style>
	.os-window {
		position: absolute;
		display: flex;
		flex-direction: column;
		min-width: 500px;
		min-height: 300px;
		/* window animations: shrink on minimize, expand on restore */
		transition:
			opacity 0.22s ease,
			transform 0.22s ease;
	}

	/* minimize: the window deforms towards its taskbar button */
	.os-window[data-anim='minimize'] {
		transform: perspective(620px) translate(var(--fly-x, 0px), var(--fly-y, 0px))
			rotateX(-26deg) skewX(var(--fly-skew, 0deg)) scale(0.06);
		opacity: 0;
		pointer-events: none;
	}

	.os-window[data-anim='restore'] {
		animation: win-restore 0.28s cubic-bezier(0.2, 0.7, 0.3, 1);
	}

	/* close: shrink towards the window's own center */
	.os-window[data-anim='close'] {
		transform: scale(0.05);
		opacity: 0;
		pointer-events: none;
	}

	@keyframes win-restore {
		from {
			transform: perspective(620px) translate(var(--fly-x, 0px), var(--fly-y, 0px))
				rotateX(-26deg) skewX(var(--fly-skew, 0deg)) scale(0.06);
			opacity: 0.2;
		}
	}

	/* during the maximize toggle the inline geometry animates */
	.os-window[data-anim='max'] {
		transition:
			left 0.26s ease,
			top 0.26s ease,
			width 0.26s ease,
			height 0.26s ease;
	}

	.os-window[data-minimized='true'] {
		display: none;
	}

	.os-window[data-maximized='true'] {
		left: 0 !important;
		top: 0 !important;
		width: 100% !important;
		height: 100% !important;
		border-radius: 0;
	}

	.os-window[data-focused='false'] {
		box-shadow:
			var(--bevel-out),
			0 14px 30px -14px rgba(3, 14, 26, 0.55);
	}

	.os-window[data-focused='false'] .titlebar {
		filter: saturate(0.55) opacity(0.82);
	}

	/* classic 95 theme: light-blue gradient titlebar, white text */
	:global(body[data-theme='classic']) .titlebar {
		background: linear-gradient(90deg, #000080, #1084d0);
	}

	:global(body[data-theme='classic']) .os-window[data-focused='false'] .titlebar {
		background: linear-gradient(90deg, #7f7f7f, #b8b8b8);
		filter: none;
	}

	.os-window[data-focused='true'] {
		box-shadow:
			var(--bevel-out),
			0 0 0 1px rgba(236, 72, 153, 0.35),
			0 26px 60px -16px rgba(18, 4, 36, 0.7),
			0 0 42px -6px rgba(236, 72, 153, 0.22);
	}

	.drag-zone {
		touch-action: none;
		user-select: none;
	}

	.os-window[data-maximized='true'] .titlebar {
		padding-left: 12px;
	}

	.win-main {
		flex: 1;
		min-height: 0;
		min-width: 0;
		display: flex;
		position: relative; /* anchors the inner .vscroll bars */
	}

	.os-window .win-body {
		flex: 1;
		min-width: 0;
		overflow-x: hidden;
	}

	.os-window .win-body::-webkit-scrollbar {
		display: none;
	}

	.os-window .win-main.flush .win-body {
		overflow: hidden;
	}

	.vscroll {
		flex: none;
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

	/* inner scrollbars: overlaid on their container's top-right corner */
	.vscroll-inner {
		position: absolute;
		z-index: 5;
		right: 0;
		height: 100%;
	}

	.wbtn {
		width: 24px;
		height: 19px;
		display: grid;
		place-items: center;
		font-family: var(--font-ui);
		font-size: calc(10px * var(--font-scale));
		font-weight: 700;
		line-height: 1;
		color: var(--ink);
		background: var(--surface);
		border: none;
		border-radius: 3px;
		box-shadow: var(--bevel-out);
		padding: 0;
	}

	.wbtn:hover {
		background: var(--panel);
	}

	.wbtn:active {
		box-shadow: var(--bevel-in);
	}

	/* hover: one colour per button (red close, amber minimize, green maximize);
	   the fills are the --wbtn-* tokens in tokens.css */
	.wbtn.min:hover,
	.wbtn.max:hover,
	.wbtn.close:hover {
		box-shadow: inset 1px 1px 0 rgba(255, 255, 255, 0.4);
	}

	.wbtn.close:hover {
		background: var(--wbtn-close);
		color: #fff;
	}

	.wbtn.min:hover {
		background: var(--wbtn-min);
	}

	.wbtn.max:hover {
		background: var(--wbtn-max);
	}

	/* bright fills: the glyph goes dark and loses the titlebar's shadow */
	.wbtn.min:hover,
	.wbtn.max:hover {
		color: var(--ink);
		text-shadow: none;
	}

	/* resize zones (invisible but grabbable) */
	.rz {
		position: absolute;
		z-index: 30;
		touch-action: none;
	}

	.rz-n {
		top: 0;
		left: 18px;
		right: 18px;
		height: 6px;
	}

	.rz-s {
		bottom: 0;
		left: 18px;
		right: 18px;
		height: 6px;
	}

	.rz-e {
		right: 0;
		top: 18px;
		bottom: 18px;
		width: 6px;
	}

	.rz-w {
		left: 0;
		top: 18px;
		bottom: 18px;
		width: 6px;
	}

	.rz-nw,
	.rz-ne,
	.rz-sw,
	.rz-se {
		width: 18px;
		height: 18px;
	}

	.rz-nw {
		top: 0;
		left: 0;
	}

	.rz-ne {
		top: 0;
		right: 0;
	}

	.rz-sw {
		bottom: 0;
		left: 0;
	}

	.rz-se {
		bottom: 0;
		right: 0;
	}
</style>
