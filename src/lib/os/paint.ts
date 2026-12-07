/** 56k page paint: a paper-colored cover sweeps down the document in jittered
 *  steps, so content paints top to bottom like a slow modem transfer. Shared by
 *  WikiArticle and the /blog pages. onNearEnd fires at `nearEndAt` (fraction of
 *  the sweep left, default 0.3) so images can load before the text finishes. */
export function paintReveal(
	node: HTMLElement,
	onDone: () => void,
	onNearEnd?: () => void,
	nearEndAt = 0.3
): { destroy: () => void } {
	const host = node.parentElement;
	if (!host) {
		onNearEnd?.();
		onDone();
		return { destroy: () => {} };
	}
	const cover = document.createElement('div');
	cover.className = 'paint-cover';
	// blend the cover with whatever page it paints over
	let bg = '';
	for (let el: HTMLElement | null = host; el && !bg; el = el.parentElement) {
		const c = getComputedStyle(el).backgroundColor;
		if (c && c !== 'rgba(0, 0, 0, 0)') bg = c;
	}
	if (bg) cover.style.background = bg;
	host.appendChild(cover);
	const total = Math.max(node.scrollHeight, node.clientHeight);
	// 50% slower than the modem-era baseline: longer pages crawl
	const duration = Math.min(12000, Math.max(2100, total * 1.65));
	const stepPx = Math.max(20, total / (duration / 110));
	let timer: ReturnType<typeof setTimeout> | null = null;
	let nearFired = false;
	let h = total;
	cover.style.height = `${h}px`;
	if (nearEndAt >= 1) {
		// images ride along from the very first painted pixel
		nearFired = true;
		onNearEnd?.();
	}
	const step = () => {
		h = Math.max(0, h - stepPx * (0.75 + Math.random() * 0.6));
		cover.style.top = `${total - h}px`;
		cover.style.height = `${h}px`;
		if (!nearFired && h <= total * nearEndAt) {
			nearFired = true;
			onNearEnd?.();
		}
		if (h > 0) timer = setTimeout(step, 70 + Math.random() * 90);
		else {
			cover.remove();
			onDone();
		}
	};
	timer = setTimeout(step, 120);
	return {
		destroy: () => {
			if (timer) clearTimeout(timer);
			cover.remove();
		}
	};
}
