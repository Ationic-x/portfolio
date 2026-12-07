/** Repeats `step` on an interval while the pointer is held; stops on release. */
export function holdRepeat(step: () => void, ms: number) {
	step();
	const timer = setInterval(step, ms);
	const stop = () => {
		clearInterval(timer);
		window.removeEventListener('pointerup', stop);
		window.removeEventListener('pointercancel', stop);
	};
	window.addEventListener('pointerup', stop);
	window.addEventListener('pointercancel', stop);
}
