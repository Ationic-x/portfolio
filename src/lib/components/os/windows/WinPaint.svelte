<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const strings = $derived(ui[i18n.lang]);

	// fixed-resolution bitmap canvas, scaled by CSS without losing the stroke
	const CANVAS_W = 640;
	const CANVAS_H = 400;

	let canvasEl = $state<HTMLCanvasElement | undefined>();
	let fileInput = $state<HTMLInputElement | undefined>();
	let ctx: CanvasRenderingContext2D | null = null;

	const palette = [
		'#131a2e',
		'#5b667c',
		'#fdfcf7',
		'#d02a20',
		'#f2801e',
		'#f2b705',
		'#3aa655',
		'#2dd4bf',
		'#2f6fd8',
		'#8b5cf6',
		'#ff6ad5',
		'#8a4b2a'
	];

	type Tool = 'pencil' | 'eraser' | 'line' | 'rect' | 'ellipse';

	let color = $state('#131a2e');
	let size = $state(6);
	let tool = $state<Tool>('pencil');
	const toolName = $derived(strings.paint[tool]);
	let drawing = false;
	let last = { x: 0, y: 0 };
	let shapeStart = { x: 0, y: 0 };

	// undo stack (snapshots before each action) + redo stack
	const undoStack: ImageData[] = [];
	const redoStack: ImageData[] = [];
	let canUndo = $state(false);
	let canRedo = $state(false);

	/** Pushes state onto the undo stack, clears redo; returns the snapshot
	 *  that shape tools restore while previewing. */
	function capture(): ImageData | null {
		if (!ctx || !canvasEl) return null;
		const img = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
		undoStack.push(img);
		if (undoStack.length > 12) undoStack.shift();
		redoStack.length = 0;
		canUndo = true;
		canRedo = false;
		return img;
	}

	function undo() {
		if (!ctx || !canvasEl || undoStack.length === 0) return;
		redoStack.push(ctx.getImageData(0, 0, canvasEl.width, canvasEl.height));
		ctx.putImageData(undoStack.pop()!, 0, 0);
		canUndo = undoStack.length > 0;
		canRedo = true;
	}

	function redo() {
		if (!ctx || !canvasEl || redoStack.length === 0) return;
		undoStack.push(ctx.getImageData(0, 0, canvasEl.width, canvasEl.height));
		ctx.putImageData(redoStack.pop()!, 0, 0);
		canUndo = true;
		canRedo = redoStack.length > 0;
	}

	function onKeydown(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey)) return;
		const k = event.key.toLowerCase();
		if (k === 'z' && !event.shiftKey) {
			event.preventDefault();
			undo();
		} else if (k === 'y' || (k === 'z' && event.shiftKey)) {
			event.preventDefault();
			redo();
		}
	}

	$effect(() => {
		const element = canvasEl;
		if (!element || ctx) return;
		const c = element.getContext('2d');
		if (!c) return;
		c.fillStyle = '#ffffff';
		c.fillRect(0, 0, element.width, element.height);
		ctx = c;
	});

	function pt(event: PointerEvent) {
		const element = canvasEl!;
		const r = element.getBoundingClientRect();
		return {
			x: Math.min(Math.max(0, ((event.clientX - r.left) * element.width) / r.width), element.width),
			y: Math.min(Math.max(0, ((event.clientY - r.top) * element.height) / r.height), element.height)
		};
	}

	function strokeStyle() {
		if (!ctx) return;
		ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : color;
		ctx.fillStyle = tool === 'eraser' ? '#ffffff' : color;
		ctx.lineWidth = size;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
	}

	function plot(point: { x: number; y: number }) {
		if (!ctx) return;
		strokeStyle();
		ctx.beginPath();
		ctx.arc(point.x, point.y, size / 2, 0, Math.PI * 2);
		ctx.fill();
	}

	function freeLine(from: { x: number; y: number }, to: { x: number; y: number }) {
		if (!ctx) return;
		strokeStyle();
		ctx.beginPath();
		ctx.moveTo(from.x, from.y);
		ctx.lineTo(to.x, to.y);
		ctx.stroke();
	}

	/** Shapes redraw over the gesture-start snapshot (live preview). */
	function drawShape(from: { x: number; y: number }, to: { x: number; y: number }) {
		if (!ctx || !snapshotData) return;
		ctx.putImageData(snapshotData, 0, 0);
		strokeStyle();
		ctx.beginPath();
		if (tool === 'line') {
			ctx.moveTo(from.x, from.y);
			ctx.lineTo(to.x, to.y);
		} else if (tool === 'rect') {
			ctx.rect(
				Math.min(from.x, to.x),
				Math.min(from.y, to.y),
				Math.abs(to.x - from.x),
				Math.abs(to.y - from.y)
			);
		} else {
			ctx.ellipse(
				(from.x + to.x) / 2,
				(from.y + to.y) / 2,
				Math.abs(to.x - from.x) / 2,
				Math.abs(to.y - from.y) / 2,
				0,
				0,
				Math.PI * 2
			);
		}
		ctx.stroke();
	}

	let snapshotData: ImageData | null = null;

	function down(event: PointerEvent) {
		if (!ctx || event.button !== 0) return;
		const element = event.currentTarget as HTMLCanvasElement;
		try {
			element.setPointerCapture(event.pointerId);
		} catch {
			// no capture: local listeners
		}
		const point = pt(event);
		snapshotData = capture();
		if (tool === 'pencil' || tool === 'eraser') {
			plot(point);
			last = point;
		} else {
			shapeStart = point;
		}
		drawing = true;
	}

	function move(event: PointerEvent) {
		if (!drawing || !ctx) return;
		const point = pt(event);
		if (tool === 'pencil' || tool === 'eraser') {
			freeLine(last, point);
			last = point;
		} else {
			drawShape(shapeStart, point);
		}
	}

	function up() {
		drawing = false;
	}

	function clearCanvas() {
		if (!ctx || !canvasEl) return;
		capture();
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
	}

	function save() {
		if (!canvasEl) return;
		const a = document.createElement('a');
		a.href = canvasEl.toDataURL('image/png');
		a.download = 'ationic-paint.png';
		a.click();
	}

	function saveToDesktop() {
		if (!canvasEl) return;
		// first it asks for the name (system prompt); on confirm it is created
		desktop.openPrompt('drawing', { dataUrl: canvasEl.toDataURL('image/png') });
	}

	function openImage(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const blob = input.files?.[0];
		input.value = '';
		const element = canvasEl;
		const c = ctx;
		if (!blob || !element || !c) return;
		const url = URL.createObjectURL(blob);
		const img = new Image();
		img.onload = () => {
			capture();
			const scale = Math.min(element.width / img.width, element.height / img.height, 1);
			const w = img.width * scale;
			const h = img.height * scale;
			c.drawImage(img, (element.width - w) / 2, (element.height - h) / 2, w, h);
			URL.revokeObjectURL(url);
		};
		img.src = url;
	}
</script>

<svelte:window onkeydown={onKeydown} />

<div class="paint">
	<div class="tools">
		<div class="toolbtns">
			<button
				class="sbtn"
				class:active={tool === 'pencil'}
				title={strings.paint.pencil}
				aria-label={strings.paint.pencil}
				onclick={() => (tool = 'pencil')}
			>✎</button>
			<button
				class="sbtn"
				class:active={tool === 'eraser'}
				title={strings.paint.eraser}
				aria-label={strings.paint.eraser}
				onclick={() => (tool = 'eraser')}
			>▨</button>
			<button
				class="sbtn"
				class:active={tool === 'line'}
				title={strings.paint.line}
				aria-label={strings.paint.line}
				onclick={() => (tool = 'line')}
			>╱</button>
			<button
				class="sbtn"
				class:active={tool === 'rect'}
				title={strings.paint.rect}
				aria-label={strings.paint.rect}
				onclick={() => (tool = 'rect')}
			>▭</button>
			<button
				class="sbtn"
				class:active={tool === 'ellipse'}
				title={strings.paint.ellipse}
				aria-label={strings.paint.ellipse}
				onclick={() => (tool = 'ellipse')}
			>◯</button>
			<button
				class="sbtn"
				title={strings.paint.undo}
				aria-label={strings.paint.undo}
				disabled={!canUndo}
				onclick={undo}
			>↩</button>
			<button
				class="sbtn"
				title={strings.paint.redo}
				aria-label={strings.paint.redo}
				disabled={!canRedo}
				onclick={redo}
			>↪</button>
		</div>
		<div class="readout">
			<span class="ro-tool">{toolName}</span>
			<span class="ro-color" style:background={tool === 'eraser' ? '#ffffff' : color}></span>
		</div>
		<div class="swatches" role="group" aria-label={strings.paint.pencil}>
			{#each palette as c (c)}
				<button
					class="swatch"
					class:active={color === c && tool !== 'eraser'}
					style:background={c}
					aria-label={c}
					onclick={() => {
						color = c;
						if (tool === 'eraser') tool = 'pencil';
					}}
				></button>
			{/each}
			<button
				class="swatch eraser"
				class:active={tool === 'eraser'}
				title={strings.paint.eraser}
				aria-label={strings.paint.eraser}
				onclick={() => (tool = 'eraser')}
			>◧</button>
		</div>
		<div class="sizerow">
			<label for="brush-size">{strings.paint.size}</label>
			<input id="brush-size" type="range" min="2" max="24" bind:value={size} data-cursor="pointer" />
			<!-- inline-positioned so it never displaces anything in the flow -->
			<span
				class="preview-wrap"
				style:position="relative"
				style:display="inline-block"
				style:width="26px"
				style:height="26px"
				style:flex="none"
			>
				<span
					class="preview"
					style:position="absolute"
					style:left="50%"
					style:top="50%"
					style:transform="translate(-50%, -50%)"
					style:width="{size}px"
					style:height="{size}px"
					style:background={tool === 'eraser' ? '#ffffff' : color}
				></span>
			</span>
		</div>
		<div class="actions">
			<input
				bind:this={fileInput}
				type="file"
				accept="image/*"
				class="hidden-input"
				aria-hidden="true"
				tabindex="-1"
				onchange={openImage}
			/>
			<button class="btn" onclick={() => fileInput?.click()} title={strings.paint.open}>
				{strings.paint.open}…
			</button>
			<button class="btn" onclick={clearCanvas}>{strings.paint.clear}</button>
			<button class="btn" onclick={saveToDesktop} title={strings.paint.desk}>
				{strings.paint.desk} ▸
			</button>
			<button class="btn btn-primary" onclick={save}>{strings.paint.save} ▸</button>
		</div>
	</div>

	<div class="canvas-wrap">
		<canvas
			bind:this={canvasEl}
			width={CANVAS_W}
			height={CANVAS_H}
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointerleave={up}
		></canvas>
	</div>
</div>

<style>
	.paint {
		display: flex;
		flex-direction: column;
		gap: 10px;
		height: 100%;
		padding: 12px;
	}

	.tools {
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
		padding: 8px 10px;
		background: var(--panel);
		border: 1px solid var(--edge-shadow);
		border-radius: 4px;
		box-shadow: var(--bevel-in);
	}

	.toolbtns {
		display: flex;
		gap: 4px;
	}

	.sbtn {
		width: 28px;
		height: 26px;
		display: grid;
		place-items: center;
		font-size: calc(13px * var(--font-esc));
		color: var(--ink);
		background: var(--surface);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-out);
		padding: 0;
	}

	.sbtn:hover:not(:disabled) {
		background: var(--panel);
	}

	.sbtn:disabled {
		opacity: 0.4;
		box-shadow: none;
	}

	.sbtn.active {
		background: var(--accent);
		color: #fff;
		box-shadow: var(--bevel-in);
	}

	.readout {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.ro-tool {
		font-family: var(--font-ui);
		font-size: calc(10px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--accent-2);
		background: var(--surface);
		border: 1px solid var(--edge-shadow);
		border-radius: 3px;
		box-shadow: var(--bevel-in);
		padding: 4px 8px;
		min-width: 92px;
		text-align: center;
	}

	.ro-color {
		width: 20px;
		height: 20px;
		border-radius: 3px;
		border: 1px solid var(--edge-dark);
		box-shadow: var(--bevel-out);
	}

	.swatches {
		display: flex;
		gap: 4px;
		flex-wrap: wrap;
	}

	.swatch {
		width: 22px;
		height: 22px;
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-out);
		padding: 0;
	}

	.swatch.active {
		box-shadow: var(--bevel-in), 0 0 0 2px var(--accent);
	}

	.swatch.eraser {
		font-size: calc(12px * var(--font-esc));
		color: var(--ink);
		background: repeating-linear-gradient(-45deg, #fff 0 4px, #dfe5f0 4px 8px);
	}

	.sizerow {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: 1;
		min-width: 150px;
	}

	.sizerow label {
		font-family: var(--font-ui);
		font-size: calc(10px * var(--font-esc));
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--ink-soft);
	}

	.sizerow input[type='range'] {
		flex: 1;
		accent-color: var(--accent);
	}

	.preview-wrap {
		width: 26px;
		height: 26px;
	}

	.preview {
		border-radius: 50%;
		border: 1px solid var(--edge-dark);
		transition: width 0.1s, height 0.1s;
	}

	.actions {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.hidden-input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		pointer-events: none;
	}

	.canvas-wrap {
		flex: 1;
		min-height: 0;
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 3px;
		box-shadow: var(--bevel-in);
		overflow: hidden;
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
	}
</style>
