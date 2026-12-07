/** Modem effect: reveals children one by one, like a 90s page load. */
export function streamLines(node: HTMLElement, opts?: { step?: number; cap?: number }) {
	const step = opts?.step ?? 110;
	const cap = opts?.cap ?? 6000;
	const kids = Array.from(node.children);
	kids.forEach((kid, i) => {
		const el = kid as HTMLElement;
		el.style.opacity = '0';
		el.style.animation = `stream-in 0.5s ease forwards`;
		el.style.animationDelay = `${Math.min(i * step, cap)}ms`;
	});
	return {
		destroy() {
			/* noop */
		}
	};
}
