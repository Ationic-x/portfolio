<script lang="ts">
	import Wallpaper from '#lib/components/os/Wallpaper.svelte';
	import DesktopIcon from '#lib/components/os/DesktopIcon.svelte';
	import OSWindow from '#lib/components/os/OSWindow.svelte';
	import Taskbar from '#lib/components/os/Taskbar.svelte';
	import Boot from '#lib/components/os/Boot.svelte';
	import CustomCursor from '#lib/components/os/CustomCursor.svelte';
	import ContextMenu from '#lib/components/os/ContextMenu.svelte';
	import DesktopFileIcon from '#lib/components/os/DesktopFileIcon.svelte';
	import WinReadme from '#lib/components/os/windows/WinReadme.svelte';
	import WinAbout from '#lib/components/os/windows/WinAbout.svelte';
	import WinProjects from '#lib/components/os/windows/WinProjects.svelte';
	import WinProjectDetail from '#lib/components/os/windows/WinProjectDetail.svelte';
	import WinBestiary from '#lib/components/os/windows/WinBestiary.svelte';
	import WinContact from '#lib/components/os/windows/WinContact.svelte';
	import WinVisor3D from '#lib/arcade/WinVisor3D.svelte';
	import WinPaint from '#lib/components/os/windows/WinPaint.svelte';
	import WinCmd from '#lib/components/os/windows/WinCmd.svelte';
	import WinImage from '#lib/components/os/windows/WinImage.svelte';
	import WinText from '#lib/components/os/windows/WinText.svelte';
	import WinFolder from '#lib/components/os/windows/WinFolder.svelte';
	import PromptName from '#lib/components/os/PromptName.svelte';
	import SystemDialog from '#lib/components/os/SystemDialog.svelte';
	import MobileNotice from '#lib/components/os/MobileNotice.svelte';
	import MenuWindow from '#lib/components/os/MenuWindow.svelte';
	import WinInternet from '#lib/components/os/windows/WinInternet.svelte';
	import WinTrash from '#lib/components/os/windows/WinTrash.svelte';
	import WinPc from '#lib/components/os/windows/WinPc.svelte';
	import WinConfig from '#lib/components/os/windows/WinConfig.svelte';
	import { desktop } from '#lib/os/desktop.svelte';
	import {
		APPS,
		DESKTOP_ICONS,
		appLabel,
		desktopFileSlot
	} from '#lib/os/apps';
	import { projects as projectData } from '#lib/data/projects';
	import { site as siteData } from '#lib/data/site';
	import { i18n } from '#lib/i18n/lang.svelte';
	import { ui } from '#lib/i18n/ui';

	const lang = $derived(i18n.lang);
	const strings = $derived(ui[lang]);
	const site = $derived(siteData[lang]);
	const projects = $derived(projectData[lang]);

	let ctxMenu = $state<{ x: number; y: number } | null>(null);

	function openContextMenu(event: MouseEvent) {
		// text fields keep the native browser menu (copy/paste)
		if ((event.target as HTMLElement).closest('input, textarea')) return;
		event.preventDefault();
		const icon = (event.target as HTMLElement).closest('[data-icon-id]');
		if (icon) {
			const id = icon.getAttribute('data-icon-id') ?? '';
			desktop.iconMenu = {
				x: event.clientX,
				y: event.clientY,
				id,
				isApp: (icon as HTMLElement).classList.contains('dsk-icon')
			};
			return;
		}
		// inside a window: each window handles its own menu, no desktop menu here
		const inWindow = (event.target as HTMLElement).closest('.os-window');
		if (inWindow) return;
		desktop.iconMenu = null;
		ctxMenu = { x: event.clientX, y: event.clientY };
	}

	function globalPointerDown(event: PointerEvent) {
		if (ctxMenu && !(event.target as HTMLElement).closest('.ctx-menu')) ctxMenu = null;
		if (desktop.iconMenu && !(event.target as HTMLElement).closest('.ctx-menu')) {
			desktop.iconMenu = null;
		}
		if (desktop.windowMenu && !(event.target as HTMLElement).closest('.ctx-menu')) {
			desktop.closeWindowMenu();
		}
	}

	function globalKeyDown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			ctxMenu = null;
			desktop.closeWindowMenu();
		}
	}

	/** Wiki and encyclopedia links open tabs in the fake browser (internet.exe). */
	function globalClick(event: MouseEvent) {
		const link = (event.target as HTMLElement).closest('a.wiki-link, a.wiki-internal');
		if (!link) return;
		event.preventDefault();
		const title = link.getAttribute('data-wiki');
		if (title) desktop.openWikiTab(title);
	}

	/** Marquee selection: dragging the empty desktop selects icons inside the rect. */
	function startSelection(event: PointerEvent) {
		if (desktop.power !== 'on' || event.button !== 0) return;
		const target = event.target as HTMLElement;
		if (target.closest('.dsk-icon, .dfsk-icon, .os-window, .taskbar, .ctx-menu')) return;
		desktop.selectedIds = [];
		desktop.selRect = { x: event.clientX, y: event.clientY, w: 0, h: 0 };
		const sx = event.clientX;
		const sy = event.clientY;
		const onMove = (moveEvent: PointerEvent) => {
			desktop.selRect = {
				x: Math.min(sx, moveEvent.clientX),
				y: Math.min(sy, moveEvent.clientY),
				w: Math.abs(moveEvent.clientX - sx),
				h: Math.abs(moveEvent.clientY - sy)
			};
		};
		const onUp = (upEvent: PointerEvent) => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			const rect = desktop.selRect;
			desktop.selRect = null;
			if (!rect || rect.w < 6 || rect.h < 6) return;
			const ids: string[] = [];
			DESKTOP_ICONS.forEach((id) => {
				const p = desktop.appPosition(id);
				if (p.x + 92 > rect.x && p.x < rect.x + rect.w && p.y + 110 > rect.y && p.y < rect.y + rect.h) {
					ids.push(id);
				}
			});
			desktop.files
				.filter((file) => file.location === 'desktop')
				.forEach((file, i) => {
					const p = desktop.filePos[file.id] ?? desktopFileSlot(i);
					if (p.x + 92 > rect.x && p.x < rect.x + rect.w && p.y + 110 > rect.y && p.y < rect.y + rect.h) {
						ids.push(file.id);
					}
				});
			desktop.selectedIds = ids;
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
	}

	$effect(() => {
		document.body.dataset.theme = desktop.theme;
	});

	$effect(() => {
		document.documentElement.style.setProperty('--font-esc', String(desktop.fontScale));
	});
</script>

<svelte:head>
	<title>{site.name} — {site.role}</title>
</svelte:head>

	<svelte:window
		oncontextmenu={openContextMenu}
		onpointerdown={(event) => {
			globalPointerDown(event);
			startSelection(event);
		}}
		// middle click disabled: no autoscroll or pasting in the fake OS
		onmousedown={(event) => {
			if (event.button === 1) event.preventDefault();
		}}
		onauxclick={(event) => {
			if (event.button === 1) event.preventDefault();
		}}
		onkeydown={globalKeyDown}
		onclick={globalClick}
/>

<!-- Desktop and taskbar exist only with the system powered on: nothing shows during boot. -->
{#if desktop.power === 'on'}
<div class="desktop-area">
	<Wallpaper />

	<div class="icons">
		{#each DESKTOP_ICONS as id (id)}
			<DesktopIcon app={APPS[id]} label={appLabel(id, lang)} />
		{/each}
		<!-- Top-level desktop files; folder children live inside. -->
		{#each desktop.files.filter((file) => file.location === 'desktop' && !file.parentId) as file, i (file.id)}
			{@const slot = desktop.filePos[file.id] ?? desktopFileSlot(i)}
			<DesktopFileIcon {file} x={slot.x} y={slot.y} />
		{/each}
	</div>
	{#if desktop.selRect}
		<div
			class="sel-rect"
			style:left="{desktop.selRect.x}px"
			style:top="{desktop.selRect.y}px"
			style:width="{desktop.selRect.w}px"
			style:height="{desktop.selRect.h}px"
		></div>
	{/if}

	{#each desktop.windows as win (win.id)}
		{#if win.id === 'readme'}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">{strings.status.readCount}</span>
					<span class="panel grow right">{strings.status.utf}</span>
				{/snippet}
				<WinReadme />
			</OSWindow>
		{:else if win.id === 'about'}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">{strings.status.lnCol}</span>
					<span class="panel grow right">{strings.status.utf}</span>
				{/snippet}
				<WinAbout />
			</OSWindow>
		{:else if win.id === 'projects'}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">{strings.status.objects(projects.length)}</span>
					<span class="panel grow right">{strings.status.viewIcons}</span>
				{/snippet}
				<WinProjects />
			</OSWindow>
		{:else if win.id === 'contact'}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">{strings.status.demo}</span>
					<span class="panel grow right">{strings.status.noSmtp}</span>
				{/snippet}
				<WinContact />
			</OSWindow>
		{:else if win.id === 'arcade'}
			<OSWindow {win} flush>
				{#snippet statusbar()}
					<span class="panel">{strings.status.arcadeHint}</span>
					<span class="panel grow right">{projects.find((p) => p.slug === 'at-arcade')?.title}</span>
				{/snippet}
				<WinVisor3D />
			</OSWindow>
		{:else if win.id === 'paint'}
			<OSWindow {win} flush>
				{#snippet statusbar()}
					<span class="panel">bmp 640×400</span>
					<span class="panel grow right">AT://paint</span>
				{/snippet}
				<WinPaint />
			</OSWindow>
		{:else if win.id === 'cmd'}
			<OSWindow {win}>
				<WinCmd />
			</OSWindow>
		{:else if win.id === 'pc'}
			<OSWindow {win}>
				<WinPc />
			</OSWindow>
		{:else if win.id === 'config'}
			<WinConfig {win} />
		{:else if win.id === 'internet'}
			<OSWindow {win} flush>
				<WinInternet />
			</OSWindow>
		{:else if win.id === 'trash'}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">
							{strings.trash.elements(
								desktop.trashedApps.length +
									desktop.files.filter((file) => file.location === 'trash').length
							)}
						</span>
					<span class="panel grow right">{strings.status.trash}</span>
				{/snippet}
				<WinTrash />
			</OSWindow>
		{:else if win.id.startsWith('folder:')}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">
						{strings.trash.elements(
							desktop.folderContents(win.id).files.length + desktop.folderContents(win.id).apps.length
						)}
					</span>
					<span class="panel grow right">explorador</span>
				{/snippet}
				<WinFolder folderId={win.id} />
			</OSWindow>
		{:else if win.id.startsWith('file:') || win.id.startsWith('text:')}
		{@const file = desktop.files.find((file) => file.id === win.id)}
		<OSWindow {win}>
			{#snippet statusbar()}
				<span class="panel">{file?.name ?? ''}</span>
				<span class="panel grow right">{file?.kind === 'text' ? 'txt' : 'img'}</span>
			{/snippet}
			{#if file?.kind === 'image'}
				<WinImage {file} />
			{:else if file?.kind === 'text'}
				<WinText {file} />
			{/if}
		</OSWindow>
		{:else if win.id === 'project:at-arcade'}
			<!-- at-arcade opens the bestiary: 3D enemy ships with playable attack patterns -->
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel grow right">{projects.find((p) => p.slug === 'at-arcade')?.title}</span>
				{/snippet}
				<WinBestiary />
			</OSWindow>
		{:else if win.id.startsWith('project:')}
			{@const slug = win.id.slice('project:'.length)}
			{@const project = projects.find((p) => p.slug === slug)}
			<OSWindow {win}>
				{#snippet statusbar()}
					<span class="panel">{project ? strings.proj.status[project.status] : ''}</span>
					<span class="panel grow right">{project?.title}</span>
				{/snippet}
				<WinProjectDetail {slug} />
			</OSWindow>
		{/if}
	{/each}
</div>

	<Taskbar />
	<MobileNotice />
{/if}

	<Boot />
	<CustomCursor />
	<PromptName />
	<SystemDialog />
	<MenuWindow />
	{#if ctxMenu || desktop.iconMenu}
	<ContextMenu
		x={ctxMenu?.x ?? desktop.iconMenu?.x ?? 0}
		y={ctxMenu?.y ?? desktop.iconMenu?.y ?? 0}
		icon={desktop.iconMenu
			? { ...desktop.iconMenu, isTrash: desktop.iconMenu.id === 'trash' }
			: null}
		onclose={() => {
			ctxMenu = null;
			desktop.iconMenu = null;
		}}
	/>
	{/if}

{#if desktop.notice}
	<div class="notice" role="alert">{desktop.notice}</div>
{/if}

<style>
	.desktop-area {
		position: fixed;
		inset: 0 0 46px 0;
		overflow: hidden;
	}

	.icons {
		position: absolute;
		inset: 0;
		/* No z-index here: it would create a stacking context trapping dragged icons below windows */
		pointer-events: none;
	}

	.notice {
		position: fixed;
		left: 50%;
		bottom: 62px;
		transform: translateX(-50%);
		z-index: 400;
		background: var(--paper);
		border: 1px solid var(--edge-dark);
		border-radius: 4px;
		box-shadow:
			var(--bevel-out),
			0 8px 22px rgba(10, 3, 30, 0.4);
		padding: 10px 18px;
		font-family: var(--font-ui);
		font-size: calc(12px * var(--font-esc));
		font-weight: 700;
		color: #b31e12;
		text-align: center;
	}
</style>
