import {
	getApp,
	DESKTOP_ICONS,
	PER_COL
} from './apps';
import { i18n } from '#lib/i18n/lang.svelte';
import { ui } from '#lib/i18n/ui';

/** Are we in the browser? (SSR-safe, without depending on $app/environment) */
const browser = typeof window !== 'undefined';

export interface WinRect {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface Win extends WinRect {
	id: string;
	z: number;
	minimized: boolean;
	maximized: boolean;
	anim?: 'minimize' | 'restore' | 'max' | 'close' | null;
	prev?: WinRect;
}

/** User-created files (paint PNGs, text notes): in-memory; deleted ones go to the recycle bin. */
export interface BaseFile {
		id: string;
		name: string;
		location: 'desktop' | 'trash';
		/** Container folder; null/undefined = desktop top level. */
	parentId?: string | null;
}

export interface ImageFile extends BaseFile {
	kind: 'image';
	dataUrl: string;
}

export interface TextFile extends BaseFile {
	kind: 'text';
	text: string;
}

export interface FolderFile extends BaseFile {
	kind: 'folder';
}

export type DesktopFile = ImageFile | TextFile | FolderFile;

export interface ScreenConfig {
	theme: 'synth' | 'classic';
	pointerPack: 'default' | 'gold' | 'neon';
	pointerScale: number;
	trail: boolean;
	trailDuration: number;
	trailOpacity: number;
	fontScale: number;
	iconScale: number;
	wallpaperImg: string | null;
	wallpaperFit: 'cover' | 'contain' | 'center' | 'stretch' | 'tile';
}

/** File ids (document/drawing/folder): positions live in filePos, not appPosition. */
export function isFileId(id: string): boolean {
	return id.startsWith('file:') || id.startsWith('text:') || id.startsWith('folder:');
}

function configDiffers(a: ScreenConfig, b: ScreenConfig): boolean {
	return (Object.keys(a) as (keyof ScreenConfig)[]).some((k) => a[k] !== b[k]);
}

/** Window manager of the AT:// OS desktop. */
class DesktopManager {
	windows = $state<Win[]>([]);
	iconPos = $state<Record<string, { x: number; y: number }>>({});
	power = $state<'boot' | 'login' | 'on' | 'off' | 'error'>('boot');
	#z = 10;

	/** Opens an app (or restores/focuses it if already open). */
	open(id: string) {
		// the Start menu recents (no recycle bin, no file windows)
		if (!isFileId(id) && id !== 'trash') {
			this.recents = [id, ...this.recents.filter((x) => x !== id)].slice(0, 5);
		}
		const existing = this.windows.find((w) => w.id === id);
		if (existing) {
			if (existing.anim === 'close') return; // being closed: do not revive
			if (existing.minimized) {
				existing.minimized = false;
				existing.anim = 'restore';
				this.focus(id);
				setTimeout(() => {
					const win = this.windows.find((x) => x.id === id);
					if (win) win.anim = null;
				}, 260);
			} else {
				this.focus(id);
			}
			return;
		}

		const meta = getApp(id);
		const n = this.windows.length;
		let { x, y, w, h } = meta;
		x += n * 26;
		y += n * 26;

		if (browser) {
			const small = window.innerWidth < 720;
			w = Math.min(w, window.innerWidth - 16);
			h = Math.min(h, window.innerHeight - 70);
			x = Math.min(Math.max(8, x), Math.max(8, window.innerWidth - w - 8));
			y = Math.min(Math.max(8, y), Math.max(8, window.innerHeight - h - 56));
			this.windows.push({
				id,
				x: small ? 0 : x,
				y: small ? 0 : y,
				w,
				h,
				z: ++this.#z,
				minimized: false,
				maximized: small
			});
		} else {
			// In SSR we use deterministic geometry (no viewport)
			this.windows.push({
				id,
				x,
				y,
				w,
				h,
				z: ++this.#z,
				minimized: false,
				maximized: false
			});
		}
	}

	close(id: string) {
		const w = this.windows.find((win) => win.id === id);
		if (!w || w.anim === 'close') return; // already closing
		w.anim = 'close';
		w.minimized = false;
		setTimeout(() => {
			this.windows = this.windows.filter((win) => win.id !== id);
			// closing internet.exe loses its wiki tabs (like a real OS)
			if (id === 'internet') {
				this.internetTabs = [];
				this.activeInternetTab = null;
			}
			// Unapplied Settings reverts to the committed state
			if (id === 'config') this.discardConfig();
		}, 210);
	}

	minimize(id: string) {
		const w = this.windows.find((w) => w.id === id);
		if (!w || w.minimized) return;
		w.anim = 'minimize';
		setTimeout(() => {
			const win = this.windows.find((x) => x.id === id);
			if (win) {
				win.minimized = true;
				win.anim = null;
			}
		}, 240);
	}

	toggleMaximize(id: string) {
		const w = this.windows.find((w) => w.id === id);
		if (!w) return;
		if (!w.maximized) {
			w.prev = { x: w.x, y: w.y, w: w.w, h: w.h };
			w.maximized = true;
		} else {
			w.maximized = false;
			if (w.prev) {
				w.x = w.prev.x;
				w.y = w.prev.y;
				w.w = w.prev.w;
				w.h = w.prev.h;
			}
		}
		w.anim = 'max';
		this.focus(id);
		setTimeout(() => {
			const win = this.windows.find((x) => x.id === id);
			if (win) win.anim = null;
		}, 300);
	}

	focus(id: string) {
		const w = this.windows.find((w) => w.id === id);
		if (w) w.z = ++this.#z;
	}

	moveIcon(id: string, x: number, y: number) {
		if (!browser) return;
		x = Math.min(Math.max(0, x), window.innerWidth - 92 * this.iconScale);
		y = Math.min(Math.max(0, y), window.innerHeight - 46 - 86 * this.iconScale);
		this.iconPos[id] = { x, y };
	}

	/** Restores factory positions in reading order; not-yet-placed files are
	 *  excluded from occupancy so their ghost slots don't block free cells. */
	organizeIcons() {
		this.iconPos = {};
		const visibleFiles = this.files.filter((f) => f.location === 'desktop' && !f.parentId);
		const pending = visibleFiles.map((f) => f.id);
		for (const f of visibleFiles) {
			pending.shift();
			const cell = this.#freeCell([...pending]);
			if (!cell) {
				this.warnFull();
				return;
			}
			this.filePos[f.id] = cell;
		}
	}

	selRect = $state<{ x: number; y: number; w: number; h: number } | null>(null);
	selectedIds = $state<string[]>([]);
	trashHot = $state(false); // a dragged icon is over the recycle bin
	trashedApps = $state<string[]>([]);

	/** Is the pointer over the bin? (same ±12px drop zone the icons use) */
	pointerOverTrash(x: number, y: number): boolean {
		if (!browser) return false;
		const trash = document.querySelector('[data-trash]');
		if (!trash) return false;
		const tr = trash.getBoundingClientRect();
		return (
			x >= tr.left - 12 &&
			x <= tr.right + 12 &&
			y >= tr.top - 12 &&
			y <= tr.bottom + 12
		);
	}

	trashApp(id: string) {
		// the recycle bin is pinned: it cannot be removed from the desktop
		if (id === 'trash') {
			this.warnPinned();
			return;
		}
		// the project explorer with its window open is locked
		if (this.iconLocked(id)) {
			this.warnFolderOpen();
			return;
		}
		// Easter egg: throwing this PC into the bin wipes the whole system
		if (id === 'pc') {
			this.beginDeletion();
			return;
		}
		if (!this.trashedApps.includes(id)) this.trashedApps.push(id);
		for (const [cid, apps] of Object.entries(this.folderApps)) {
			if (apps.includes(id)) this.folderApps[cid] = apps.filter((a) => a !== id);
		}
		// forget the dragged position: on restore it goes to its factory grid cell
		delete this.iconPos[id];
		this.trashHot = false;
	}

	restoreApp(id: string) {
		// same as the rest: first free grid cell in reading order; a name
		// conflict or a full desktop cancels the restore
		if (this.nameInUse(this.labels[id] ?? id)) {
			this.warnNameInUse();
			return;
		}
		const cell = this.#freeCell(id);
		if (!cell) {
			this.warnFull();
			return;
		}
		this.iconPos[id] = cell;
		this.trashedApps = this.trashedApps.filter((a) => a !== id);
		this.trashHot = false;
	}

	/** Drop over the bin: throws the whole selection (the bin never deletes itself). */
	trashDrop(draggedId: string) {
		const ids = this.selectedIds.includes(draggedId)
			? [...this.selectedIds]
			: [draggedId];
		for (const id of ids) {
			if (id === 'trash') continue;
			if (id.startsWith('file:') || id.startsWith('text:') || id.startsWith('folder:')) this.trashFile(id);
			else this.trashApp(id);
		}
		this.selectedIds = [];
	}

	iconMenu = $state<{ x: number; y: number; id: string; isApp: boolean } | null>(null);
	renamingId = $state<string | null>(null);
	/** Icon flying towards the bin (components run the delete animation). */
	flyingId = $state<string | null>(null);

	startRename(id: string) {
		if (this.iconLocked(id)) {
			this.warnFolderOpen();
			return;
		}
		this.renamingId = id;
	}

	/** Apps store their own label; files change their name (and window title). */
	confirmRename(id: string, name: string) {
		const trimmed = name.trim();
		this.renamingId = null;
		if (!trimmed) return;
		if (this.iconLocked(id)) {
			this.warnFolderOpen();
			return;
		}
		if (id.startsWith('file:') || id.startsWith('text:') || id.startsWith('folder:')) {
			const f = this.files.find((f) => f.id === id);
			if (f) f.name = trimmed;
		} else {
			this.labels[id] = trimmed;
		}
	}

	iconLabel(id: string, factoryLabel: string): string {
		return this.labels[id] ?? factoryLabel;
	}

	labels = $state<Record<string, string>>({});

	flyToTrash(id: string) {
		if (this.iconLocked(id)) {
			this.warnFolderOpen();
			return;
		}
		// the recycle bin is pinned: no flight, just the warning
		if (id === 'trash') {
			this.warnPinned();
			return;
		}
		this.flyingId = id;
	}

	confirmFly(id: string) {
		if (this.flyingId !== id) return;
		this.flyingId = null;
		this.trashDrop(id);
	}

	/* Easter egg: right-click deleting the bin, shrink, hide, pop back in. */

	trashPhase = $state<'visible' | 'leaving' | 'hidden' | 'entering'>('visible');
	#trashTimer: ReturnType<typeof setTimeout> | null = null;

	trashEasterEgg() {
		if (this.trashPhase !== 'visible') return;
		this.trashPhase = 'leaving';
		this.#trashTimer = setTimeout(() => {
			this.trashPhase = 'hidden';
			this.#trashTimer = setTimeout(() => {
				this.trashPhase = 'entering';
				this.#trashTimer = setTimeout(() => (this.trashPhase = 'visible'), 480);
			}, 2600);
		}, 620);
	}

	theme = $state<'synth' | 'classic'>('synth');
	/** Cursor pack: static/cursors/<pack>/<kind>.cur ('classic' = factory cursors). */
	pointerPack = $state<'default' | 'gold' | 'neon'>('default');
	pointerScale = $state(1);
	trail = $state(false);
	trailDuration = $state(600);
	trailOpacity = $state(1);
	fontScale = $state(1);
	iconScale = $state(1);

	/* The panel edits a pending copy: nothing applies until Apply (closing
	   without it reverts; Reset returns the controls to factory values). */

	#FACTORY_CONFIG: ScreenConfig = {
		theme: 'synth',
		pointerPack: 'default',
		pointerScale: 1,
		trail: false,
		trailDuration: 600,
		trailOpacity: 1,
		fontScale: 1,
		iconScale: 1,
		wallpaperImg: null,
		wallpaperFit: 'cover'
	};

	#committed = $state({ ...this.#FACTORY_CONFIG });
	configChanged = $state(false);

	snapshotConfig(): ScreenConfig {
		return {
			theme: this.theme,
			pointerPack: this.pointerPack,
			pointerScale: this.pointerScale,
			trail: this.trail,
			trailDuration: this.trailDuration,
			trailOpacity: this.trailOpacity,
			fontScale: this.fontScale,
			iconScale: this.iconScale,
			wallpaperImg: this.wallpaperImg,
			wallpaperFit: this.wallpaperFit
		};
	}

	#applyValues(c: ScreenConfig) {
		this.theme = c.theme;
		this.pointerPack = c.pointerPack;
		this.pointerScale = c.pointerScale;
		this.trail = c.trail;
		this.trailDuration = c.trailDuration;
		this.trailOpacity = c.trailOpacity;
		this.fontScale = c.fontScale;
		this.iconScale = c.iconScale;
		this.wallpaperImg = c.wallpaperImg;
		this.wallpaperFit = c.wallpaperFit;
	}

	configDiff(pend: ScreenConfig): boolean {
		return configDiffers(pend, this.#committed);
	}

	/** Committed state off factory values (keeps Reset active)? */
	configDiffersFromFactory(): boolean {
		return configDiffers(this.#committed, this.#FACTORY_CONFIG);
	}

	/** Applies the panel; if the icon scale changed, every element must fit
	 *  the new grid or nothing is applied (full-desktop warning). */
	applyConfig(pend: ScreenConfig) {
		const scaleChanged = pend.iconScale !== this.#committed.iconScale;
		if (scaleChanged) {
			const elements =
				DESKTOP_ICONS.filter((id) => !this.trashedApps.includes(id) && !this.folderOfApp(id)).length +
				this.files.filter((f) => f.location === 'desktop' && !f.parentId).length;
			if (elements > this.#gridCells(pend.iconScale).length) {
				this.warnFull();
				return;
			}
		}
		this.#applyValues(pend);
		this.#committed = { ...pend };
		this.configChanged = false;
		if (scaleChanged) this.regridIcons();
	}

	/** Factory values for the panel (pending until Apply). */
	factoryConfig(): ScreenConfig {
		return { ...this.#FACTORY_CONFIG };
	}

	discardConfig() {
		this.#applyValues(this.#committed);
	}

	/** After a scale change, re-fits the whole desktop into the new grid in
	 *  reading order, so computed free cells match what is on screen. */
	regridIcons() {
		const visibleFiles = this.files.filter((f) => f.location === 'desktop' && !f.parentId);
		const readingOrder: { id: string; isFile: boolean; p: { x: number; y: number } }[] = [];
		for (const id of DESKTOP_ICONS) {
			if (this.trashedApps.includes(id) || this.folderOfApp(id)) continue;
			readingOrder.push({ id, isFile: false, p: this.appPosition(id) });
		}
		for (const f of visibleFiles) {
			readingOrder.push({ id: f.id, isFile: true, p: this.filePos[f.id] ?? this.#fileSlot(visibleFiles.indexOf(f)) });
		}
		readingOrder.sort((a, b) => a.p.x - b.p.x || a.p.y - b.p.y);
		const cells = this.#gridCells();
		readingOrder.forEach((it, i) => {
			if (i >= cells.length) return; // full desktop: stays where it is
			const cell = cells[i];
			if (it.isFile) this.filePos[it.id] = cell;
			else this.iconPos[it.id] = cell;
		});
	}

	/** Factory cell of a file without a saved position (current grid, 3rd column on). */
	#fileSlot(i: number): { x: number; y: number } {
		const cells = this.#gridCells();
		const { rows, cols } = this.#dims();
		const capacity = Math.max(1, rows);
		const col = Math.min(2 + Math.floor(i / capacity), cols - 1);
		const row = i % capacity;
		return cells[Math.min(col * rows + row, cells.length - 1)];
	}
	wallpaperImg = $state<string | null>(null);
	wallpaperFit = $state<'cover' | 'contain' | 'center' | 'stretch' | 'tile'>('cover');

	setWallpaper(dataUrl: string | null) {
		this.wallpaperImg = dataUrl;
		this.wallpaperFit = 'cover';
	}

	recents = $state<string[]>([]);

	/* Wiki entries from texts live as internet.exe tabs, not loose windows. */

	internetTabs = $state<string[]>([]);
	activeInternetTab = $state<string | null>(null);

	openWikiTab(title: string) {
		this.open('internet');
		if (!this.internetTabs.includes(title)) {
			this.internetTabs = [...this.internetTabs, title];
		}
		this.activeInternetTab = title;
	}

	closeInternetTab(title: string) {
		const i = this.internetTabs.indexOf(title);
		this.internetTabs = this.internetTabs.filter((t) => t !== title);
		if (this.activeInternetTab === title) {
			this.activeInternetTab = this.internetTabs[Math.min(i, this.internetTabs.length - 1)] ?? null;
		}
	}

	#groupOrigins: Record<string, { x: number; y: number }> = {};

	beginGroupMove() {
		this.#groupOrigins = {};
		for (const id of this.selectedIds) {
			if (isFileId(id)) {
				const idx = this.files
					.filter((f) => f.location === 'desktop')
					.findIndex((f) => f.id === id);
				this.#groupOrigins[id] = this.filePos[id] ?? this.#fileSlot(Math.max(0, idx));
			} else {
				this.#groupOrigins[id] = this.appPosition(id);
			}
		}
	}

	moveGroup(dx: number, dy: number) {
		for (const [id, origin] of Object.entries(this.#groupOrigins)) {
			if (isFileId(id)) {
				this.moveFilePos(id, origin.x + dx, origin.y + dy);
			} else {
				this.moveIcon(id, origin.x + dx, origin.y + dy);
			}
		}
	}

	/* Easter egg: sudo rm -rf / */

	/** 0 = system intact; 1..5 = the deletion advances; at the end, error. */
	deleteStep = $state(0);
	#deletionTimer: ReturnType<typeof setInterval> | null = null;

	beginDeletion() {
		if (this.deleteStep > 0 || this.power !== 'on') return;
		const step = () => {
			this.deleteStep += 1;
			if (this.deleteStep === 1) this.windows = []; // windows, gone
			if (this.deleteStep === 3) this.files = []; // files, gone
			if (this.deleteStep >= 5) {
				if (this.#deletionTimer) clearInterval(this.#deletionTimer);
				this.#deletionTimer = null;
				this.iconPos = {};
				this.filePos = {};
				this.selectedIds = [];
				this.power = 'error'; // fake error screen
			}
		};
		step();
		this.#deletionTimer = setInterval(step, 750);
	}

	files = $state<DesktopFile[]>([]);
	#fileSeq = 0;
	#textSeq = 0;
	#folderSeq = 0;

	filePos = $state<Record<string, { x: number; y: number }>>({});

	moveFilePos(id: string, x: number, y: number) {
		if (!browser) return;
		x = Math.min(Math.max(0, x), window.innerWidth - 92 * this.iconScale);
		y = Math.min(Math.max(0, y), window.innerHeight - 46 - 86 * this.iconScale);
		this.filePos[id] = { x, y };
	}

	saveImageFile(dataUrl: string, name?: string): string | null {
		// gap computed before adding it (otherwise it blocks itself)
		const pos = this.#freeCell();
		if (!pos) {
			// full desktop: not saved (the drawing stays on the canvas)
			this.warnFull();
			return null;
		}
		this.#fileSeq += 1;
		const id = `file:${this.#fileSeq}`;
		this.files.push({
			id,
			name: name?.trim() || `dibujo-${this.#fileSeq}`,
			kind: 'image',
			location: 'desktop',
			dataUrl
		});
		// stable from creation: later add/remove does not reshuffle this icon
		this.filePos[id] = pos;
		return id;
	}

	/** Creates a text note: magnet cell near (atX, atY) or first grid gap;
	 *  with `parentId` inside that folder. Full desktop: null + warning. */
	newTextFile(atX?: number, atY?: number, name?: string, parentId: string | null = null): string | null {
		const pos = parentId
			? null
			: atX !== undefined && atY !== undefined
				? this.#magnetCell({ x: atX, y: atY })
				: this.#freeCell();
		if (!parentId && !pos) {
			this.warnFull();
			return null;
		}
		this.#textSeq += 1;
		const id = `text:${this.#textSeq}`;
		this.files.push({
			id,
			name: name?.trim() || `documento-${this.#textSeq}`,
			kind: 'text',
			location: 'desktop',
			parentId,
			text: ''
		});
		if (pos) this.filePos[id] = pos;
		return id;
	}

	/** Creates a note with its own name (from the CMD: mkdir on Desktop). */
	createTextFile(name: string): string | null {
		const trimmed = name.trim();
		if (!trimmed) return null;
		const pos = this.#freeCell();
		if (!pos) {
			this.warnFull();
			return null;
		}
		this.#textSeq += 1;
		const id = `text:${this.#textSeq}`;
		this.files.push({ id, name: trimmed, kind: 'text', location: 'desktop', text: '' });
		this.filePos[id] = pos;
		return id;
	}

	/** Apps put inside desktop folders: folderId to appIds. */
	folderApps = $state<Record<string, string[]>>({});

	/** Creates a folder (magnet cell or inside `parentId`); the name gets
	 *  a (2), (3)… suffix on conflict. */
	createFolder(name?: string, atX?: number, atY?: number, parentId: string | null = null): string | null {
		const pos = parentId
			? null
			: atX !== undefined && atY !== undefined
				? this.#magnetCell({ x: atX, y: atY })
				: this.#freeCell();
		if (!parentId && !pos) {
			this.warnFull();
			return null;
		}
		this.#folderSeq += 1;
		const id = `folder:${this.#folderSeq}`;
		const base = (name ?? '').trim() || (i18n.lang === 'es' ? 'Nueva carpeta' : 'New folder');
		const names = new Set(
			this.files.filter((f) => (f.parentId ?? null) === parentId && f.location === 'desktop').map((f) => f.name.toLowerCase())
		);
		let finalName = base;
		let n = 2;
		while (names.has(finalName.toLowerCase())) finalName = `${base} (${n++})`;
		this.files.push({ id, name: finalName, kind: 'folder', location: 'desktop', parentId });
		if (pos) this.filePos[id] = pos;
		return id;
	}

	folderContents(folderId: string): { files: DesktopFile[]; apps: string[] } {
		return {
			files: this.files.filter((f) => f.parentId === folderId && f.location === 'desktop'),
			apps: this.folderApps[folderId] ?? []
		};
	}

	folderOfApp(id: string): string | null {
		for (const [cid, apps] of Object.entries(this.folderApps)) {
			if (apps.includes(id)) return cid;
		}
		return null;
	}

	#isFolderInside(descendant: string, container: string): boolean {
		let cur = this.files.find((f) => f.id === descendant);
		while (cur?.parentId) {
			if (cur.parentId === container) return true;
			cur = this.files.find((f) => f.id === cur!.parentId);
		}
		return false;
	}

	/** Moves an element into a folder (leaves any previous one). */
	putInFolder(id: string, folderId: string, isApp: boolean): boolean {
		const folder = this.files.find((f) => f.id === folderId && f.kind === 'folder' && f.location === 'desktop');
		if (!folder) return false;
		if (!isApp) {
			const f = this.files.find((x) => x.id === id && x.location === 'desktop');
			if (f?.kind === 'folder' && this.isFolderOpen(id)) {
				this.warnFolderOpen();
				return false;
			}
		}
		if (isApp) {
			if (id === 'trash') return false;
			const apps = this.folderApps[folderId] ?? [];
			if (apps.includes(id)) return false;
			for (const [cid, others] of Object.entries(this.folderApps)) {
				if (cid !== folderId && others.includes(id)) this.folderApps[cid] = others.filter((a) => a !== id);
			}
			this.folderApps[folderId] = [...apps, id];
		} else {
			const f = this.files.find((x) => x.id === id && x.location === 'desktop');
			if (!f || f.id === folderId) return false;
			if (f.kind === 'folder' && this.#isFolderInside(folderId, f.id)) return false;
			f.parentId = folderId;
		}
		return true;
	}

	/** Takes an element out of its folder back to the desktop (magnet cell
	 *  or first gap); a name conflict cancels with a warning. */
	takeOutOfFolder(id: string, isApp: boolean, x?: number, y?: number): boolean {
		if (isApp) {
			for (const [cid, apps] of Object.entries(this.folderApps)) {
				if (!apps.includes(id)) continue;
				const cell =
					x !== undefined && y !== undefined
						? this.#magnetCell({ x, y }, id)
						: this.#freeCell(id);
				if (!cell) {
					this.warnFull();
					return false;
				}
				this.folderApps[cid] = apps.filter((a) => a !== id);
				if (Object.keys(this.folderApps).some((k) => this.folderApps[k].length === 0)) {
					for (const k of Object.keys(this.folderApps)) if (this.folderApps[k].length === 0) delete this.folderApps[k];
				}
				this.iconPos[id] = cell;
				return true;
			}
			return false;
		}
		const f = this.files.find((x) => x.id === id && x.parentId);
		if (!f) return false;
		if (this.nameInUse(f.name)) {
			this.warnNameInUse();
			return false;
		}
		const cell =
			x !== undefined && y !== undefined ? this.#magnetCell({ x, y }, id) : this.#freeCell(id);
		if (!cell) {
			this.warnFull();
			return false;
		}
		f.parentId = null;
		this.filePos[id] = cell;
		return true;
	}

	folderAtPoint(x: number, y: number, exclude?: string): string | null {
		const W = 92 * this.iconScale;
		const H = 86 * this.iconScale;
		for (const f of this.files) {
			if (f.kind !== 'folder' || f.location !== 'desktop' || f.parentId) continue;
			if (f.id === exclude) continue;
			const p = this.filePos[f.id];
			if (!p) continue;
			if (x >= p.x - 6 && x <= p.x + W + 6 && y >= p.y - 6 && y <= p.y + H + 6) return f.id;
		}
		return null;
	}

	/** Open window under the point; topmost z wins. */
	windowAtPoint(x: number, y: number): string | null {
		if (!browser) return null;
		const sorted = [...this.windows].sort((a, b) => b.z - a.z);
		for (const w of sorted) {
			const el = document.querySelector(`[data-win-id="${w.id}"]`);
			if (!el) continue;
			const r = el.getBoundingClientRect();
			if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return w.id;
		}
		return null;
	}

	folderWindowAtPoint(x: number, y: number): string | null {
		const id = this.windowAtPoint(x, y);
		return id?.startsWith('folder:') ? id : null;
	}

	removeFile(id: string) {
		this.trashFile(id);
	}

	/** Sends a file to the bin (never destroyed); forgets its position. */
	trashFile(id: string) {
		const f = this.files.find((f) => f.id === id);
		if (!f || f.location === 'trash') return;
		if (this.iconLocked(id)) {
			this.warnFolderOpen();
			return;
		}
		f.location = 'trash';
		delete this.filePos[id];
		this.close(id);
		this.trashHot = false;
		this.folderHot = null;
	}

	folderHot = $state<string | null>(null);
	dialog = $state<{ title: string; text: string } | null>(null);

	/** Context menu inside windows; lives in the store so it renders
	 *  outside the window (backdrop-filter anchors position:fixed). */
	windowMenu = $state<{
		x: number;
		y: number;
		/** folder mode: create items (background) or rename/delete (item) */
		folderId?: string;
		itemId?: string;
		isApp?: boolean;
		/** projects mode: folder menu but everything is denied */
		protected?: boolean;
	} | null>(null);

	openWindowMenu(opts: {
		x: number;
		y: number;
		folderId?: string;
		itemId?: string;
		isApp?: boolean;
		protected?: boolean;
	}) {
		this.windowMenu = opts;
	}

	closeWindowMenu() {
		this.windowMenu = null;
	}

	showDialog(title: string, text: string) {
		this.dialog = { title, text };
	}

	closeDialog() {
		this.dialog = null;
	}

	permissionDialog() {
		this.showDialog(ui[i18n.lang].errors.accessDenied, ui[i18n.lang].errors.permission);
	}

	/** Name prompt before creating; `dataUrl` = pending drawing, `parentId` = target folder. */
	namePrompt = $state<{
		kind: 'text' | 'folder' | 'drawing';
		dataUrl?: string;
		atX?: number;
		atY?: number;
		parentId?: string | null;
		error: string | null;
	} | null>(null);

	openPrompt(
		kind: 'text' | 'folder' | 'drawing',
		opts: { dataUrl?: string; atX?: number; atY?: number; parentId?: string | null } = {}
	) {
		this.namePrompt = { kind, error: null, ...opts };
	}

	closePrompt() {
		this.namePrompt = null;
	}

	suggestedName(kind: 'text' | 'folder' | 'drawing'): string {
		if (kind === 'text') return `documento-${this.#textSeq + 1}`;
		if (kind === 'drawing') return `dibujo-${this.#fileSeq + 1}`;
		// folders count on their own sequence, like documents and drawings
		return i18n.lang === 'es'
			? `Nueva carpeta ${this.#folderSeq + 1}`
			: `New folder ${this.#folderSeq + 1}`;
	}

	nameInUse(name: string): boolean {
		const lower = name.trim().toLowerCase();
		if (!lower) return false;
		return this.files.some(
			(f) => f.location === 'desktop' && !f.parentId && f.name.toLowerCase() === lower
		);
	}

	/** A used name keeps the prompt open; an empty name uses the factory one. */
	confirmPrompt(name: string): boolean {
		const p = this.namePrompt;
		if (!p) return false;
		const trimmed = name.trim();
		if (trimmed && this.nameInUse(trimmed)) {
			p.error = ui[i18n.lang].desktop.promptDuplicate;
			return false;
		}
		const parentId = p.parentId ?? null;
		let id: string | null = null;
		if (p.kind === 'text') {
			id = this.newTextFile(p.atX, p.atY, trimmed || undefined, parentId);
			if (!id) return false; // full desktop (already warned)
			if (!parentId) this.open(id);
		} else if (p.kind === 'folder') {
			id = this.createFolder(trimmed || undefined, p.atX, p.atY, parentId);
			if (!id) return false;
			if (!parentId) this.open(id);
		} else {
			id = this.saveImageFile(p.dataUrl ?? '', trimmed || undefined);
			if (!id) return false;
		}
		this.namePrompt = null;
		return true;
	}

	warnNameInUse() {
		this.notice = ui[i18n.lang].desktop.nameInUse;
		if (this.#noticeTimer) clearTimeout(this.#noticeTimer);
		this.#noticeTimer = setTimeout(() => (this.notice = null), 4500);
	}

	warnFolderOpen() {
		this.notice = ui[i18n.lang].desktop.folderOpen;
		if (this.#noticeTimer) clearTimeout(this.#noticeTimer);
		this.#noticeTimer = setTimeout(() => (this.notice = null), 4500);
	}

	warnPinned() {
		this.notice = ui[i18n.lang].desktop.pinned;
		if (this.#noticeTimer) clearTimeout(this.#noticeTimer);
		this.#noticeTimer = setTimeout(() => (this.notice = null), 4500);
	}

	isFolderOpen(id: string): boolean {
		if (!id.startsWith('folder:')) return false;
		return this.isWindowOpen(id);
	}

	isWindowOpen(id: string): boolean {
		return this.windows.some((w) => w.id === id);
	}

	/** Icon locked while its window is open: no move/rename/delete. */
	iconLocked(id: string): boolean {
		if (id.startsWith('folder:') || id === 'projects') return this.isWindowOpen(id);
		return false;
	}

	/** Icons sliding back after a failed action (CSS left/top transition). */
	animReturn = $state<string[]>([]);

	moveWithReturnAnim(id: string, x: number, y: number, isApp: boolean) {
		this.animReturn = [...this.animReturn, id];
		setTimeout(() => {
			if (isApp) this.moveIcon(id, x, y);
			else this.moveFilePos(id, x, y);
		}, 30);
		setTimeout(() => {
			this.animReturn = this.animReturn.filter((a) => a !== id);
		}, 430);
	}

	revertGroupAnimated() {
		for (const [id, p] of Object.entries(this.#groupOrigins)) {
			this.moveWithReturnAnim(id, p.x, p.y, !isFileId(id));
		}
	}

	appAtPoint(x: number, y: number, exclude?: string): string | null {
		const W = 92 * this.iconScale;
		const H = 86 * this.iconScale;
		for (const id of DESKTOP_ICONS) {
			if (id === exclude || this.trashedApps.includes(id) || this.folderOfApp(id)) continue;
			const p = this.appPosition(id);
			if (x >= p.x - 6 && x <= p.x + W + 6 && y >= p.y - 6 && y <= p.y + H + 6) return id;
		}
		return null;
	}

	/** How many icons cover p (visible files + live apps, minus `ignore`).
	 *  Box is 92×86: tighter and adjacent grid gaps would always collide. */
	#occupancy(p: { x: number; y: number }, ignore?: string | string[]): number {
		const W = 92 * this.iconScale;
		const H = 86 * this.iconScale;
		const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }) =>
			a.x < b.x + W && a.x + W > b.x && a.y < b.y + H && a.y + H > b.y;
		const excluded = new Set(Array.isArray(ignore) ? ignore : ignore ? [ignore] : []);
		let n = 0;
		const visibleFiles = this.files.filter(
			(f) => f.location === 'desktop' && !f.parentId && !excluded.has(f.id)
		);
		for (const f of visibleFiles) {
			if (overlaps(p, this.filePos[f.id] ?? this.#fileSlot(visibleFiles.indexOf(f)))) n++;
		}
		for (const id of DESKTOP_ICONS) {
			if (excluded.has(id) || this.trashedApps.includes(id) || this.folderOfApp(id)) continue;
			if (overlaps(p, this.appPosition(id))) n++;
		}
		return n;
	}

	#hitsIcon(p: { x: number; y: number }, ignore?: string | string[]): boolean {
		return this.#occupancy(p, ignore) > 0;
	}

	notice = $state<string | null>(null);
	#noticeTimer: ReturnType<typeof setTimeout> | null = null;
	warnFull() {
		this.notice = ui[i18n.lang].desktop.full;
		if (this.#noticeTimer) clearTimeout(this.#noticeTimer);
		this.#noticeTimer = setTimeout(() => (this.notice = null), 4500);
	}

	/** Grid dimensions for the viewport and icon scale (explicit scale = pending grid). */
	#dims(scale: number = this.iconScale): { cols: number; rows: number; stepX: number; step: number } {
		const boxH = 86 * scale;
		const boxW = 92 * scale;
		const stepX = 96 * scale;
		const availH =
			typeof window !== 'undefined' ? window.innerHeight - 46 : 560;
		const width =
			typeof window !== 'undefined' ? window.innerWidth : 1280;
		const cols = Math.max(2, Math.floor((width - 12 - boxW) / stepX) + 1);
		// floor keeps the step >= the icon box; the last row leans on the bar
		const rows = Math.max(2, Math.floor((availH - 12 - boxH) / (100 * scale)) + 1);
		const step = rows > 1 ? (availH - 12 - boxH) / (rows - 1) : 100 * scale;
		return { cols, rows, stepX, step };
	}

	/** The desktop grid, ordered column by column (the fill order for
	 *  restores/creations); the last row rests on the taskbar edge. */
	#gridCells(scale: number = this.iconScale): { x: number; y: number }[] {
		const { cols, rows, stepX, step } = this.#dims(scale);
		const cells: { x: number; y: number }[] = [];
		for (let col = 0; col < cols; col++) {
			for (let row = 0; row < rows; row++) {
				cells.push({ x: 12 + col * stepX, y: 12 + row * step });
			}
		}
		return cells;
	}

	/** Factory cell within the current grid (apps.ts fixed positions were
	 *  only valid at ×1); surplus rows flow to the next column. */
	#factoryPosition(id: string): { x: number; y: number } {
		// unknown ids go to the first cell instead of crashing at index -1
		const i = Math.max(0, DESKTOP_ICONS.indexOf(id));
		const { rows, cols } = this.#dims();
		const cells = this.#gridCells();
		const capacity = Math.min(PER_COL, rows);
		const col = Math.min(Math.floor(i / capacity), cols - 1);
		const row = i % capacity;
		return cells[Math.min(col * rows + row, cells.length - 1)];
	}

	appPosition(id: string): { x: number; y: number } {
		return this.iconPos[id] ?? this.#factoryPosition(id);
	}

	/** First grid gap in reading order; open windows do not reserve cells.
	 *  No stacking: null when full (the caller warns). */
	#freeCell(ignore?: string | string[]): { x: number; y: number } | null {
		const cells = this.#gridCells();
		const free = cells.filter((c) => this.#occupancy(c, ignore) === 0);
		return free[0] ?? null;
	}

	#magnetCell(
		p: { x: number; y: number },
		ignore?: string | string[]
	): { x: number; y: number } | null {
		const candidates = this.#gridCells()
			.map((c) => ({
				c,
				n: this.#occupancy(c, ignore),
				d: (c.x - p.x) ** 2 + (c.y - p.y) ** 2
			}))
			.sort((a, b) => a.n - b.n || a.d - b.d);
		if (candidates[0].n > 0) return null; // not a single free cell
		return candidates[0].c;
	}

	/** Drops the selection into a folder; failures warn and animate back. */
	moveSelectionToFolder(folderId: string) {
		for (const id of [...this.selectedIds]) {
			if (id === 'trash') {
				this.warnPinned();
				const origin = this.#groupOrigins[id];
				if (origin) this.moveWithReturnAnim(id, origin.x, origin.y, true);
				continue;
			}
			const ok = this.putInFolder(id, folderId, !isFileId(id));
			if (!ok) {
				const origin = this.#groupOrigins[id];
				if (origin) this.moveWithReturnAnim(id, origin.x, origin.y, !isFileId(id));
			}
		}
		this.selectedIds = [];
	}

	revertGroup() {
		for (const [id, p] of Object.entries(this.#groupOrigins)) {
			if (isFileId(id)) {
				this.moveFilePos(id, p.x, p.y);
			} else {
				this.moveIcon(id, p.x, p.y);
			}
		}
	}

	/** Grid magnet: snaps the icon/selection to the closest cell where all
	 *  fit; otherwise each member goes to its nearest free cell. */
	magnetSnap(anchorId: string, isApp: boolean): boolean {
		const ids = this.selectedIds.includes(anchorId)
			? [...this.selectedIds]
			: [anchorId];
		const anchorPos = isApp
			? this.appPosition(anchorId)
			: (this.filePos[anchorId] ?? { x: 12, y: 12 });
		const posOf = (id: string) =>
			isFileId(id)
				? (this.filePos[id] ?? { x: 12, y: 12 })
				: this.appPosition(id);
		const candidates = this.#gridCells()
			.map((c) => ({
				c,
				n: this.#occupancy(c, ids),
				d: (c.x - anchorPos.x) ** 2 + (c.y - anchorPos.y) ** 2
			}))
			.sort((a, b) => a.n - b.n || a.d - b.d);
		// candidates that force a member against an edge would stack them: discard
		const scale = this.iconScale;
		const maxX = (typeof window !== 'undefined' ? window.innerWidth : 1280) - 92 * scale;
		const maxY = (typeof window !== 'undefined' ? window.innerHeight : 800) - 46 - 86 * scale;
		for (const { c } of candidates) {
			const dx = c.x - anchorPos.x;
			const dy = c.y - anchorPos.y;
			// whole group fits: inside limits, covering nobody, no self-overlap
			const destinations = ids.map((id) => {
				const p = posOf(id);
				return { x: p.x + dx, y: p.y + dy };
			});
			const fits =
				destinations.every(
					(d) =>
						d.x >= 0 &&
						d.y >= 0 &&
						d.x <= maxX &&
						d.y <= maxY &&
						!this.#hitsIcon(d, ids)
				) &&
				destinations.every((a, i) =>
					destinations.every(
						(b, j) =>
							i === j ||
							a.x >= b.x + 92 * scale ||
							a.x + 92 * scale <= b.x ||
							a.y >= b.y + 86 * scale ||
							a.y + 86 * scale <= b.y
					)
				);
			if (!fits) continue;
			for (const id of ids) {
				const p = posOf(id);
				if (isFileId(id)) {
					this.moveFilePos(id, p.x + dx, p.y + dy);
				} else {
					this.moveIcon(id, p.x + dx, p.y + dy);
				}
			}
			return true;
		}
		// Plan B: no block fits, each member to its nearest free cell; a full desktop warns
		const free = this.#gridCells().filter((c) => this.#occupancy(c, ids) === 0);
		if (!free.length) {
			this.warnFull();
			return false;
		}
		const readingOrder = ids
			.map((id) => ({ id, p: posOf(id) }))
			.sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x);
		const used: { x: number; y: number }[] = [];
		for (const m of readingOrder) {
			let best = free[0];
			let bestD = Infinity;
			for (const c of free) {
				if (used.some((u) => u.x === c.x && u.y === c.y)) continue;
				const d = (c.x - m.p.x) ** 2 + (c.y - m.p.y) ** 2;
				if (d < bestD) {
					bestD = d;
					best = c;
				}
			}
			used.push(best);
			if (isFileId(m.id)) {
				this.moveFilePos(m.id, best.x, best.y);
			} else {
				this.moveIcon(m.id, best.x, best.y);
			}
		}
		return true;
	}

	/** Restores a file from the bin: magnet cell near the drop point or
	 *  first grid gap; full desktop or name clash cancels with a warning. */
	restoreFile(id: string, x?: number, y?: number) {
		const f = this.files.find((f) => f.id === id);
		if (!f || f.location !== 'trash') return;
		if (this.nameInUse(f.name)) {
			this.warnNameInUse();
			return;
		}
		let cell: { x: number; y: number } | null;
		if (x !== undefined && y !== undefined) {
			cell = this.#magnetCell({ x, y }, id);
		} else {
			cell = this.#freeCell(id);
		}
		if (!cell) {
			this.warnFull();
			return;
		}
		f.location = 'desktop';
		f.parentId = null; // a thrown folder child returns to the top level
		this.filePos[id] = cell;
		this.trashHot = false;
	}

	resize(id: string, rect: { x?: number; y?: number; w?: number; h?: number }) {
		const w = this.windows.find((win) => win.id === id);
		if (!w || w.maximized) return;
		if (rect.x !== undefined) w.x = rect.x;
		if (rect.y !== undefined) w.y = rect.y;
		if (rect.w !== undefined) w.w = rect.w;
		if (rect.h !== undefined) w.h = rect.h;
	}

	move(id: string, x: number, y: number) {
		const w = this.windows.find((w) => w.id === id);
		if (!w || w.maximized) return;
		if (!browser) return;
		w.x = Math.min(Math.max(-w.w + 120, x), window.innerWidth - 120);
		w.y = Math.min(Math.max(0, y), window.innerHeight - 46 - 36);
	}

	openProject(slug: string) {
		this.open(`project:${slug}`);
	}

	focusedId(): string | undefined {
		let best: Win | undefined;
		for (const w of this.windows) {
			if (w.minimized) continue;
			if (!best || w.z > best.z) best = w;
		}
		return best?.id;
	}

	boot() {
		this.power = 'login';
	}

	enter() {
		this.power = 'on';
	}

	shutdown() {
		this.power = 'off';
	}

	reboot() {
		this.windows = [];
		this.files = [];
		this.iconPos = {};
		this.filePos = {};
		this.selectedIds = [];
		this.selRect = null;
		this.trashHot = false;
		this.deleteStep = 0;
		this.internetTabs = [];
		this.activeInternetTab = null;
		this.power = 'boot';
	}
}

export const desktop = new DesktopManager();

// On boot the three main sections open; 'projects' last so it stays focused.
desktop.open('about');
desktop.open('contact');
desktop.open('projects');

// Icon positions are no longer persisted: clear leftovers from older versions.
if (browser) {
	try {
		localStorage.removeItem('at-os-iconpos');
	} catch {
		// noop
	}
}
