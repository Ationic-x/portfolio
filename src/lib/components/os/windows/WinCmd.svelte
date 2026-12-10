<script lang="ts">
	import { desktop } from '#lib/os/desktop.svelte';
	import { DESKTOP_ICONS } from '#lib/os/apps';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const cmdStrings = $derived(ui[i18n.lang].cmd as unknown as Record<string, string | ((a: unknown) => string)>);
	const text = (key: string) => String(cmdStrings[key]);
	const textFormat = (key: string, value: unknown) => String((cmdStrings[key] as (arg: unknown) => string)(value));

	const locale = $derived(i18n.lang === 'es' ? 'es-ES' : 'en-GB');

	// Fake file system of the CMD
	interface FsDir {
		type: 'dir';
		children: Record<string, FsNode>;
	}
	interface FsFile {
		type: 'file';
		content: string;
	}
	type FsNode = FsDir | FsFile;

	/** Per-command help (help <command>); strings live in locales under cmd.help*. */
	const HELP: Record<string, string> = {
		cd: 'helpDetailCD',
		cls: 'helpDetailCLS',
		clear: 'helpDetailCLEAR',
		dir: 'helpDetailDIR',
		echo: 'helpDetailECHO',
		type: 'helpDetailTYPE',
		del: 'helpDetailDEL',
		erase: 'helpDetailERASE',
		mkdir: 'helpDetailMKDIR',
		md: 'helpDetailMD',
		rmdir: 'helpDetailRMDIR',
		rd: 'helpDetailRD',
		ren: 'helpDetailREN',
		rename: 'helpDetailRENAME',
		tree: 'helpDetailTREE',
		start: 'helpDetailSTART',
		ping: 'helpDetailPING',
		ipconfig: 'helpDetailIPCONFIG',
		systeminfo: 'helpDetailSYSTEMINFO',
		tasklist: 'helpDetailTASKLIST',
		date: 'helpDetailDATE',
		time: 'helpDetailTIME',
		vol: 'helpDetailVOL',
		whoami: 'helpDetailWHOAMI',
		hostname: 'helpDetailHOSTNAME',
		ver: 'helpDetailVER',
		exit: 'helpDetailEXIT'
	};

	/** The fake FS; folder names follow the system language (cmd.fs* keys). */
	function buildFs(): FsDir {
		return {
			type: 'dir',
			children: {
				c: {
					type: 'dir',
					children: {
						Users: {
							type: 'dir',
							children: {
								Ationic: {
									type: 'dir',
									children: {
										README: {
											type: 'file',
											content: text('readme')
										},
										'about': {
											type: 'file',
											content: text('aboutMe')
										},
										[text('fsDocuments')]: { type: 'dir', children: {} },
										[text('fsPictures')]: { type: 'dir', children: {} },
										// VIRTUAL folder: caminar() intercepts it and returns the real desktop
										[text('fsDesktop')]: { type: 'dir', children: {} }
									}
								},
								Public: { type: 'dir', children: {} }
							}
						},
						atOS: {
							type: 'dir',
							children: {
								System32: {
									type: 'dir',
									children: {
										'at-os.dll': { type: 'file', content: '01101000 01101111 01101100 01100001' }
									}
								}
							}
						},
						[text('fsProgramFiles')]: {
							type: 'dir',
							children: {
								paint: { type: 'dir', children: {} },
								cmd: { type: 'dir', children: {} },
								arcade: { type: 'dir', children: {} }
							}
						}
					}
				}
			}
		};
	}

	const FS = $derived(buildFs());

	let cwd = $state<string[]>(['C:', 'Users', 'Ationic']);

	function keyOf(dir: FsDir, name: string): string | undefined {
		return Object.keys(dir.children).find((k) => k.toLowerCase() === name.toLowerCase());
	}
	function hijoDe(dir: FsDir, name: string): FsNode | undefined {
		const key = keyOf(dir, name);
		return key ? dir.children[key] : undefined;
	}

	/** Which desktop folder the cwd is in: null = not in the Desktop tree,
	 *  carpeta=null = desktop root, carpeta=id inside a real folder. */
	function currentFolder(): { folder: string | null } | null {
		if (
			cwd.length < 4 ||
			cwd[0] !== 'C:' ||
			cwd[1].toLowerCase() !== 'users' ||
			cwd[2] !== 'Ationic' ||
			cwd[3].toLowerCase() !== text('fsDesktop').toLowerCase()
		) {
			return null;
		}
		let id: string | null = null;
		for (let i = 4; i < cwd.length; i++) {
			const seg = cwd[i].toLowerCase();
			const hijos = desktop.files.filter(
				(x) =>
					x.kind === 'folder' &&
					x.location === 'desktop' &&
					(x.parentId ?? null) === id
			);
			const file = hijos.find((x) => x.name.toLowerCase() === seg);
			if (!file) return null;
			id = file.id;
		}
		return { folder: id };
	}

	function esEscritorio(): boolean {
		return currentFolder() !== null;
	}

	/** Finds an element by name in a desktop folder (root: apps + files). */
	function findEntity(name: string, folderId: string | null = null): { kind: 'app' | 'file'; id: string } | null {
		const key = name.toLowerCase();
		if (folderId === null) {
			for (const id of DESKTOP_ICONS) {
				if (desktop.trashedApps.includes(id) || desktop.folderOfApp(id)) continue;
				if (desktop.iconLabel(id, id).toLowerCase() === key) return { kind: 'app', id };
			}
		} else {
			for (const id of desktop.folderApps[folderId] ?? []) {
				if (desktop.iconLabel(id, id).toLowerCase() === key) return { kind: 'app', id };
			}
		}
		const file = desktop.files.find(
			(x) =>
				x.location === 'desktop' &&
				(x.parentId ?? null) === folderId &&
				x.name.toLowerCase() === key
		);
		return file ? { kind: 'file', id: file.id } : null;
	}

	/** VIRTUAL node of a desktop folder (null = root), synced with the
	 *  screen so dir/tree/md/del/type/ren work on real icons. */
	function nodoCarpeta(folderId: string | null): FsDir {
		const children: Record<string, FsNode> = {};
		if (folderId === null) {
			for (const id of DESKTOP_ICONS) {
				if (desktop.trashedApps.includes(id) || desktop.folderOfApp(id)) continue;
				children[desktop.iconLabel(id, id)] = {
					type: 'file',
					content: `(Acceso directo: ${id})`
				};
			}
		} else {
			for (const id of desktop.folderApps[folderId] ?? []) {
				children[desktop.iconLabel(id, id)] = {
					type: 'file',
					content: `(Acceso directo: ${id})`
				};
			}
		}
		for (const file of desktop.files) {
			if (file.location !== 'desktop' || (file.parentId ?? null) !== folderId) continue;
			children[file.name] =
				file.kind === 'folder'
					? nodoCarpeta(file.id)
					: { type: 'file', content: file.kind === 'text' ? file.text || '(vacío)' : '(imagen)' };
		}
		return { type: 'dir', children };
	}

	/** Walks segments from the root case-insensitively, returning the node
	 *  and the path with the real FS capitalization. */
	function caminar(segs: string[]): { node: FsDir; canon: string[] } | null {
		let node: FsNode = FS;
		const canon: string[] = [];
		for (const raw of segs) {
			if (node.type !== 'dir') return null;
			// the drive may come capitalized ('C:' from the cwd): i flag
			const esUnidad = /^[a-z]:$/i.test(raw);
			const part = esUnidad ? 'C:' : raw;
			if (canon.join('/').toLowerCase() === 'c:/users/ationic' && part.toLowerCase() === text('fsDesktop').toLowerCase()) {
				node = nodoCarpeta(null);
				canon.push(text('fsDesktop'));
				continue;
			}
			// the drive is looked up without the colon
			const buscado = esUnidad ? 'c' : part;
			const key: string | undefined = Object.keys(node.children).find(
				(k) => k.toLowerCase() === buscado.toLowerCase()
			);
			if (!key) return null;
			const next: FsNode | undefined = node.children[key];
			if (!next || next.type !== 'dir') return null;
			node = next;
			canon.push(esUnidad ? 'C:' : key);
		}
		return { node: node as FsDir, canon };
	}

	function nodeAt(path: string[]): FsDir | null {
		const canonSegs: string[] = [];
		for (const raw of path) {
			canonSegs.push(/^[a-z]:$/i.test(raw) ? raw.toUpperCase() : raw);
		}
		return caminar(canonSegs)?.node ?? null;
	}

	function resolve(path: string): string[] | null {
		const norm = path.replace(/"/g, '');
		const segs = norm.split(/[\\/]+/).filter(Boolean);
		if (!segs.length) return null;
		let secuencia: string[];
		if (/^[a-z]:$/i.test(segs[0])) secuencia = [...segs];
		else if (/^[\\/]/.test(norm)) secuencia = ['C:', ...segs];
		else secuencia = [...cwd, ...segs];
		const final: string[] = [];
		for (const seg of secuencia) {
			if (seg === '.') continue;
			if (seg === '..') {
				if (final.length) final.pop();
				continue;
			}
			if (seg.toLowerCase() === '~') {
				final.length = 0;
				final.push('C:', 'Users', 'Ationic');
				continue;
			}
			final.push(seg);
		}
		const res = caminar(final);
		return res ? res.canon : null;
	}

	const prompt = $derived(cwd.join('\\') + '>');

	let lines = $state<string[]>([
		text('banner1'),
		text('bannerCopyright'),
		''
	]);
	let input = $state('');
	let history = $state<string[]>([]);
	let histIdx = $state<number | null>(null);
	let bodyEl = $state<HTMLElement | undefined>();
	let inputEl = $state<HTMLInputElement | undefined>();

	function push(...out: string[]) {
		lines.push(...out);
	}

	function run(raw: string) {
		const trimmed = raw.trim();
		if (!trimmed) {
			push('');
			return;
		}
		const parts = trimmed.split(/\s+/);
		const cmd = (parts[0] ?? '').toLowerCase();
		// separate Windows-style flags (/file /s /q…) from the arguments
		const flags = parts.filter((part) => part.startsWith('/') && part.length > 1).map((part) => part.toLowerCase());
		const argsWithoutFlags = parts.slice(1).filter((part) => !(part.startsWith('/') && part.length > 1));
		const arg = argsWithoutFlags.join(' ');
		const tiene = (...file: string[]) => file.every((x) => flags.includes(x));
		switch (cmd) {
			case 'help': {
				if (arg) {
					const key = HELP[arg.toLowerCase()];
					if (key) push(text(key), '');
					else push(text('helpDetailNone'), '');
					break;
				}
				push(
					text('helpIntro1'),
					text('helpIntro2'),
					text('helpCD'),
					text('helpCLS'),
					text('helpDIR'),
					text('helpECHO'),
					text('helpTYPE'),
					text('helpDEL'),
					text('helpMKDIR'),
					text('helpREN'),
					text('helpTREE'),
					text('helpSTART'),
					text('helpPING'),
					text('helpIPCONFIG'),
					text('helpSYSTEMINFO'),
					text('helpTASKLIST'),
					text('helpDATE'),
					text('helpVOL'),
					text('helpWHOAMI'),
					text('helpVER'),
					text('helpEXIT'),
					''
				);
				break;
			}
			case 'cd': {
				if (!arg) {
					push(cwd.join('\\'));
					break;
				}
				const target = resolve(arg);
				if (target) cwd = target;
				else push(text('pathNotFound'));
				break;
			}
			case 'cls':
			case 'clear':
				lines = [];
				break;
			case 'echo': {
				if (arg.toLowerCase() === 'on' || arg.toLowerCase() === 'off') {
					push(textFormat('echoState', arg.toLowerCase() === 'on' ? text('echoOn') : text('echoOff')));
					break;
				}
				push(arg);
				break;
			}
			case 'dir': {
				const dir = nodeAt(cwd);
				if (!dir) break;
				const fecha = new Date().toLocaleDateString(locale);
				if (flags.includes('/b')) {
					for (const name of Object.keys(dir.children)) push(name);
					break;
				}
				push(
					'',
					text('volNoLabel'),
					text('volSerial'),
					'',
					textFormat('directoryOf', cwd.join('\\')),
					''
				);
				let files = 0;
				let dirs = 0;
				for (const [name, node] of Object.entries(dir.children)) {
					if (node.type === 'dir') dirs++;
					else files++;
					const size =
						node.type === 'dir' ? '<DIR>         ' : `${String(node.content.length).padStart(9)} `;
					push(`${fecha}  ${size}  ${name}`);
				}
				push(
					'              ' + textFormat('files', files),
					'              ' + textFormat('dirs', dirs),
					''
				);
				break;
			}
			case 'type': {
				// inside the Desktop tree: reads real text notes
				if (esEscritorio()) {
					const ctx = currentFolder()!;
					const entity = findEntity(arg, ctx.folder);
					if (!entity) {
						push(text('noSuchFile'), '');
						break;
					}
					if (entity.kind === 'app') {
						push(textFormat('shortcutTo', entity.id), '');
						break;
					}
					const file = desktop.files.find((x) => x.id === entity.id)!;
					if (file.kind === 'folder') {
						push(text('accessDenied'), '');
						break;
					}
					push(file.kind === 'text' ? file.text || text('typeEmpty') : text('typeImage'), '');
					break;
				}
				const dir = nodeAt(cwd);
				const node = dir ? hijoDe(dir, arg) : undefined;
				if (node && node.type === 'dir') {
					push(text('accessDenied'), '');
					break;
				}
				if (node && node.type === 'file') push(node.content, '');
				else push(text('noSuchFile'), '');
				break;
			}
			case 'del':
			case 'erase': {
				// The absolute classic: DEL /F /S /Q deletes everything and the system says goodbye
				if (tiene('/file', '/s', '/q') || /system32/i.test(arg)) {
					push(
						text('delConfirm'),
						text('delSystem32'),
						text('delDll'),
						text('delUser'),
						text('delDesktop'),
						text('delSystem')
					);
					desktop.beginDeletion();
					break;
				}
				// inside the Desktop tree: sends the real icon to the recycle bin
				if (esEscritorio()) {
					const ctx = currentFolder()!;
					const entity = findEntity(arg, ctx.folder);
					if (!entity) {
						push(textFormat('notFound', arg || '*.*'), '');
						break;
					}
					if (entity.kind === 'app') desktop.trashApp(entity.id);
					else desktop.trashFile(entity.id);
					push(text('sentToTrash'), '');
					break;
				}
				const dir = nodeAt(cwd);
				if (!dir || !arg) {
					push(textFormat('notFound', arg || '*.*'), '');
					break;
				}
				const key = keyOf(dir, arg);
				const node = key ? dir.children[key] : undefined;
				if (!key || node?.type !== 'file') {
					push(textFormat('notFound', arg), '');
					break;
				}
				delete dir.children[key];
				const df = desktop.files.find((file) => file.name.toLowerCase() === arg.toLowerCase());
				if (df) desktop.trashFile(df.id);
				push(text('fileTrashed'), '');
				break;
			}
			case 'mkdir':
			case 'md': {
				// inside the Desktop tree: creates a real folder
				if (esEscritorio()) {
					const ctx = currentFolder()!;
					if (!arg) {
						push(text('missingDirectory'));
						break;
					}
					const yaHay = desktop.files.some(
						(x) =>
							x.location === 'desktop' &&
							(x.parentId ?? null) === ctx.folder &&
							x.name.toLowerCase() === arg.toLowerCase()
					);
					if (yaHay) {
						push(textFormat('alreadyExists', arg));
						break;
					}
					const id = desktop.createFolder(arg, undefined, undefined, ctx.folder);
					if (!id) {
						push(text('desktopFull'), '');
						break;
					}
					push('');
					break;
				}
				const dir = nodeAt(cwd);
				if (!dir || !arg) {
					push(text('missingDirectory'));
					break;
				}
				let creados = 0;
				// mkdir supports several: mkdir a b c
				for (const name of argsWithoutFlags) {
					if (dir.children[name]) {
						push(textFormat('alreadyExists', name));
						continue;
					}
					dir.children[name] = { type: 'dir', children: {} };
					creados++;
				}
				if (creados) push('');
				break;
			}
			case 'rmdir':
			case 'rd': {
				// inside the Desktop tree: like a real RD, only empty folders
				if (esEscritorio()) {
					const ctx = currentFolder()!;
					const entity = findEntity(arg, ctx.folder);
					if (!entity) {
						push(textFormat('noExist', arg), '');
						break;
					}
					if (entity.kind === 'app') {
						push(text('accessDenied'), '');
						break;
					}
					const file = desktop.files.find((x) => x.id === entity.id)!;
					if (file.kind !== 'folder') {
						push(text('noSuchFile'), '');
						break;
					}
					const contents = desktop.folderContents(file.id);
					if (contents.files.length + contents.apps.length > 0) {
						push(text('dirNotEmpty'));
						break;
					}
					desktop.trashFile(file.id);
					push(text('sentToTrash'), '');
					break;
				}
				const dir = nodeAt(cwd);
				if (!dir || !arg) {
					push(textFormat('notFound', arg || '*.*'), '');
					break;
				}
				const key = keyOf(dir, arg);
				if (!key) {
					push(textFormat('noExist', arg), '');
					break;
				}
				const node = dir.children[key];
				if (node && node.type === 'dir') {
					if (Object.keys(node.children).length > 0) {
						push(text('dirNotEmpty'));
						break;
					}
					delete dir.children[key];
				} else {
					push(textFormat('noExist', arg));
				}
				break;
			}
			case 'ren':
			case 'rename': {
				// inside the Desktop tree: renames real icons
				if (esEscritorio()) {
					const ctx = currentFolder()!;
					const [oldName, newName] = argsWithoutFlags;
					const entity = oldName ? findEntity(oldName, ctx.folder) : null;
					if (!entity || !newName) {
						push(text('renSyntax'));
						break;
					}
					if (desktop.files.some((x) => x.location === 'desktop' && (x.parentId ?? null) === ctx.folder && x.name.toLowerCase() === newName.toLowerCase())) {
						push(text('fileExists'));
						break;
					}
					desktop.confirmRename(entity.id, newName);
					break;
				}
				const dir = nodeAt(cwd);
				const [oldName, newName] = argsWithoutFlags;
				if (!dir || !oldName || !newName) {
					push(text('renPathSyntax'));
					break;
				}
				const key = keyOf(dir, oldName);
				const node = key ? dir.children[key] : undefined;
				if (!node) {
					push(textFormat('noExist', oldName));
					break;
				}
				if (keyOf(dir, newName)) {
					push(text('fileExists'));
					break;
				}
				delete dir.children[key!];
				dir.children[newName] = node;
				break;
			}
			case 'tree': {
				const drawTree = (dir: FsDir, prefix: string) => {
					const names = Object.keys(dir.children);
					names.forEach((name, i) => {
						const last = i === names.length - 1;
						push(prefix + (last ? '└── ' : '├── ') + name);
						const child = dir.children[name];
						if (child.type === 'dir') drawTree(child, prefix + (last ? '    ' : '│   '));
					});
				};
				const raiz = nodeAt(cwd);
				if (!raiz) break;
				push(textFormat('treeTitle', cwd.join('\\')), '');
				drawTree(raiz, '');
				push('');
				break;
			}
			case 'start': {
				const map: Record<string, string> = {
					readme: 'readme',
					sobre: 'about',
					projects: 'projects',
					correo: 'contact',
					arcade: 'arcade',
					paint: 'paint',
					internet: 'internet',
					trash: 'trash'
				};
				const target = map[arg.toLowerCase()];
				if (target) {
					desktop.open(target);
					push('');
				} else {
					push(textFormat('startNotOpen', arg), '');
				}
				break;
			}
			case 'ping': {
				push(
					textFormat('pinging', arg || 'ationic.dev'),
					''
				);
				for (let i = 0; i < 4; i++) {
					push(textFormat('pingReply', 28 + Math.floor(Math.random() * 9)));
				}
				push('');
				break;
			}
			case 'ipconfig':
				push(
					'',
					text('ipconfigTitle'),
					'',
					text('ipconfigAdapter'),
					'',
					text('ipconfigSuffix'),
					text('ipconfigIP'),
					text('ipconfigMask'),
					text('ipconfigGateway'),
					''
				);
				break;
			case 'systeminfo':
				push(
					'',
					text('sysinfoHost'),
					text('sysinfoOs'),
					text('sysinfoType'),
					text('sysinfoMemory'),
					text('sysinfoTimezone'),
					''
				);
				break;
			case 'tasklist': {
				push(
					'',
					text('tasklistTitle'),
					text('tasklistSep'),
					text('tasklistConsole')
				);
				for (const w of desktop.windows) {
					push(`${w.id.padEnd(21).slice(0, 21)} ${String(1000 + w.z).padStart(4)}   ${text('tasklistConsole')}`);
				}
				push('');
				break;
			}
			case 'date':
				push(
					textFormat(
						'dateOutput',
						new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
					),
					''
				);
				break;
			case 'time':
				push(
					textFormat('timeOutput', new Date().toLocaleTimeString(locale)),
					''
				);
				break;
			case 'vol':
				push(
					text('volNoLabel'),
					text('volSerial'),
					''
				);
				break;
			case 'whoami':
				push('ationic');
				break;
			case 'hostname':
				push('ATIONIC-PC');
				break;
			case 'ver':
				push(text('banner1'));
				break;
			case 'exit':
				desktop.close('cmd');
				break;
			default:
				push(textFormat('unknown', parts[0]), '');
		}
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const raw = input;
		push(prompt + ' ' + raw);
		// clear before running: a command that throws must not leave text behind
		input = '';
		histIdx = null;
		if (raw.trim()) {
			history.push(raw);
			run(raw.trim());
		}
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowUp' && history.length > 0) {
			event.preventDefault();
			histIdx = histIdx === null ? history.length - 1 : Math.max(0, histIdx - 1);
			input = history[histIdx];
		} else if (event.key === 'ArrowDown' && histIdx !== null) {
			event.preventDefault();
			histIdx = Math.min(history.length, histIdx + 1);
			input = histIdx === history.length ? '' : history[histIdx];
		}
	}

	// keep the last line always in view
	$effect(() => {
		if (bodyEl) bodyEl.scrollTop = bodyEl.scrollHeight;
	});

	// lang drives the FS names: reset home so cwd never points at a renamed folder
	$effect(() => {
		void i18n.lang;
		cwd = ['C:', 'Users', 'Ationic'];
	});

	function focusInput() {
		inputEl?.focus();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- Terminal: clicking anywhere returns focus to the input line -->
<div class="cmd" onpointerdown={focusInput}>
	<div class="out" bind:this={bodyEl}>
		{#each lines as line, i (i)}
			<part class="line">{line || ' '}</part>
		{/each}
		<form class="entry" onsubmit={submit}>
			<span class="prompt">{prompt}</span>
			<input
				bind:this={inputEl}
				bind:value={input}
				onkeydown={onKeydown}
				spellcheck="false"
				autocomplete="off"
				aria-label="cmd"
			/>
		</form>
	</div>
</div>

<style>
	.cmd {
		height: 100%;
		background: #0b0f14;
		border-radius: 3px;
		font-family: var(--font-mono);
		font-size: calc(12.5px * var(--font-esc));
		line-height: 1.5;
		color: #cfd8e3;
	}

	.out {
		height: 100%;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 10px 12px;
	}

	.line {
		/* part is an unknown element: inline by default, which glued the lines together */
		display: block;
		margin: 0;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.entry {
		display: flex;
		gap: 6px;
	}

	.entry input {
		flex: 1;
		min-width: 0;
		background: none;
		border: none;
		outline: none;
		color: #e7ecf5;
		font: inherit;
		padding: 0;
	}

	.prompt {
		color: #22d3ee;
		white-space: nowrap;
	}
</style>
