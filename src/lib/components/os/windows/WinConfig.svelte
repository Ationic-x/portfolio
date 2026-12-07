<script lang="ts">
  import OSWindow from "../OSWindow.svelte";
  import ReadingColumn from "./ReadingColumn.svelte";
  import { desktop, type ScreenConfig, type Win } from "#lib/os/desktop.svelte";
  import { i18n } from "#lib/i18n/lang.svelte";
  import { ui } from "#lib/i18n/ui";

  let { win }: { win: Win } = $props();

  const strings = $derived(ui[i18n.lang]);
  const config = $derived(strings.config);

  let fileInput = $state<HTMLInputElement | undefined>();

  // pending copy: nothing touches the system until Apply is pressed
  let pend = $state<ScreenConfig>(desktop.snapshotConfig());
  const dirty = $derived(desktop.configDiff(pend));
  // Reset active with pending changes or when the system is off factory values
  const revertActive = $derived(dirty || desktop.configDiffersFromFactory());

  function apply() {
    desktop.applyConfig({ ...pend });
    pend = desktop.snapshotConfig();
  }

  function revert() {
    pend = desktop.factoryConfig();
    desktop.applyConfig({ ...pend });
    pend = desktop.snapshotConfig();
  }

  function onWallpaper(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => (pend.wallpaperImg = String(reader.result));
    reader.readAsDataURL(file);
  }

  const fitOptions = $derived([
    { id: "cover", name: config.fitCover },
    { id: "contain", name: config.fitContain },
    { id: "center", name: config.fitCenter },
    { id: "stretch", name: config.fitStretch },
    { id: "tile", name: config.fitTile },
  ] as const);

  const packs = $derived([
    { id: "default", name: config.packClassic },
    { id: "gold", name: "Gold" },
    { id: "neon", name: "Neon" },
  ] as const);
</script>

<OSWindow {win}>
  {#snippet statusbar()}
    <!-- Apply/Reset: the window's foot statusbar row (dimmed when disabled) -->
    <div class="actions">
      <button class="btn btn-primary" disabled={!dirty} onclick={apply}>
        {config.apply}
      </button>
      <button class="btn" disabled={!revertActive} onclick={revert}>
        {config.revert}
      </button>
    </div>
  {/snippet}

  <ReadingColumn pad="12px 16px">
    <div class="config">
      <h2 class="title">{config.title}</h2>

      <!-- Theme -->
      <h3 class="section">{config.sectionTheme}</h3>
      <div class="temas" role="group" aria-label={config.sectionTheme}>
        <button
          class="theme"
          class:active={pend.theme === "synth"}
          onclick={() => (pend.theme = "synth")}
        >
          <span class="mini synth" aria-hidden="true"></span>
          {config.themeSynth}
        </button>
        <button
          class="theme"
          class:active={pend.theme === "classic"}
          onclick={() => (pend.theme = "classic")}
        >
          <span class="mini clasico" aria-hidden="true"></span>
          {config.themeClassic}
        </button>
      </div>

      <!-- Icons -->
      <label class="slider">
        <span>{config.iconSize}</span>
        <kbd>×{Math.round(pend.iconScale * 100) / 100}</kbd>
        <input
          type="range"
          min="0.75"
          max="1.5"
          step="0.05"
          bind:value={pend.iconScale}
        />
      </label>

      <!-- Font size -->
      <label class="slider">
        <span>{config.fontNote}</span>
        <kbd>×{pend.fontScale}</kbd>
        <input
          type="range"
          min="0.85"
          max="1.3"
          step="0.05"
          bind:value={pend.fontScale}
        />
      </label>

      <!-- pointer -->      
      <h3 class="section">{config.sectionPointer}</h3>
      <div class="packs" role="group" aria-label={config.pointerPack}>
        {#each packs as pack (pack.id)}
          <button
            class="pack"
            class:active={pend.pointerPack === pack.id}
            onclick={() => (pend.pointerPack = pack.id)}
          >
            {pack.name}
          </button>
        {/each}
      </div>
      <div class="options-row">
        <label class="op">
          <input type="checkbox" bind:checked={pend.trail} />
          {config.trailShow}
        </label>
      </div>
      <label class="slider">
        <span>{config.pointerSize}</span>
        <kbd>×{pend.pointerScale}</kbd>
        <input
          type="range"
          min="0.75"
          max="1.5"
          step="0.25"
          bind:value={pend.pointerScale}
        />
      </label>
      <label class="slider" class:off={!pend.trail}>
        <span>{config.trailLength}</span>
        <kbd>{pend.trailDuration}ms</kbd>
        <input
          type="range"
          min="300"
          max="1400"
          step="100"
          bind:value={pend.trailDuration}
          disabled={!pend.trail}
        />
      </label>
      <label class="slider" class:off={!pend.trail}>
        <span>{config.trailOpacity}</span>
        <kbd>×{Math.round(pend.trailOpacity * 100) / 100}</kbd>
        <input
          type="range"
          min="0.2"
          max="1"
          step="0.1"
          bind:value={pend.trailOpacity}
          disabled={!pend.trail}
        />
      </label>

      <!-- Wallpaper -->
      <h3 class="section">{config.sectionWallpaper}</h3>
      <div class="options-row">
        <label class="op">
          <input
            type="radio"
            name="wallpaper"
            checked={pend.wallpaperImg === null}
            onchange={() => (pend.wallpaperImg = null)}
          />
          {config.wallpaperDefault}
        </label>
        <button class="btn" onclick={() => fileInput?.click()}>
          {config.wallpaperImage}
        </button>
        <input
          bind:this={fileInput}
          type="file"
          accept="image/*"
          class="hidden-input"
          onchange={onWallpaper}
        />
      </div>
      {#if pend.wallpaperImg}
        <h4 class="section-sub">{config.wallpaperFit}</h4>
        <div class="options" role="group" aria-label={config.wallpaperFit}>
          {#each fitOptions as option (option.id)}
            <button
              class="option"
              class:active={pend.wallpaperFit === option.id}
              onclick={() => (pend.wallpaperFit = option.id)}
            >
              {option.name}
            </button>
          {/each}
        </div>
        <div
          class="previa"
          class:mosaico={pend.wallpaperFit === "tile"}
          style:background-image={pend.wallpaperFit === "tile"
            ? `url("${pend.wallpaperImg}")`
            : undefined}
        >
          <img
            src={pend.wallpaperImg}
            alt={config.wallpaperCustom}
            class:wallpaper-cover={pend.wallpaperFit === "cover"}
            class:wallpaper-contain={pend.wallpaperFit === "contain"}
            class:wallpaper-center={pend.wallpaperFit === "center"}
            class:wallpaper-stretch={pend.wallpaperFit === "stretch"}
          />
          <button class="btn quitar" onclick={() => (pend.wallpaperImg = null)}>
            {config.wallpaperRemove}
          </button>
        </div>
      {/if}
    </div>
  </ReadingColumn>
</OSWindow>

<style>
  /* scroll-zone edge shading is system-wide (app.css .reader::before/::after) */
  .config {
    font-family: var(--font-ui);
  }

  .actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    width: 100%;
  }

  .title {
    margin: 0 0 10px;
    font-family: var(--font-display);
    font-size: calc(17px * var(--font-esc, 1));
    color: var(--ink);
  }

  .section {
    margin: 26px 0 6px;
    font-size: calc(11px * var(--font-esc, 1));
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-soft);
  }

  .section-sub {
    margin: 10px 0 4px;
    font-size: calc(11px * var(--font-esc, 1));
    font-weight: 700;
    color: var(--ink-soft);
  }

  .temas {
    display: flex;
    gap: 8px;
  }

  .theme {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 10px 8px;
    background: var(--paper);
    border: 1px solid var(--edge-dark);
    border-radius: 3px;
    font-family: var(--font-ui);
    font-size: calc(11px * var(--font-esc, 1));
    font-weight: 700;
    color: var(--ink);
  }

  .theme.active {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .mini {
    width: 100%;
    height: 38px;
    border-radius: 2px;
    border: 1px solid var(--edge-shadow);
  }

  .mini.synth {
    background: linear-gradient(180deg, #12082e, #8b1e8f 60%, #ff9e64);
  }

  .mini.clasico {
    background: #008080;
    box-shadow:
      inset 2px 2px 0 #dfdfdf,
      inset -2px -2px 0 #7f7f7f;
  }

  .options-row {
    display: flex;
    gap: 14px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 10px;
  }

  .op {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: calc(12px * var(--font-esc, 1));
    color: var(--ink);
  }

  .packs,
  .options {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 6px;
  }

  .pack,
  .option {
    padding: 4px 10px;
    background: var(--panel);
    border: 1px solid var(--edge-shadow);
    border-radius: 3px;
    font-family: var(--font-ui);
    font-size: calc(11px * var(--font-esc, 1));
    font-weight: 700;
    color: var(--ink);
  }

  .pack.active,
  .option.active {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
    background: var(--paper);
  }

  .slider {
    display: flex;
    gap: 10px;
    align-items: center;
    font-size: calc(12px * var(--font-esc, 1));
    color: var(--ink);
    margin-top: 10px;
  }

  .slider span {
    min-width: 190px;
  }

  .slider kbd {
    font-family: var(--font-mono);
    font-size: calc(11px * var(--font-esc, 1));
    background: var(--panel);
    border: 1px solid var(--edge-shadow);
    border-radius: 3px;
    padding: 1px 5px;
    margin-left: auto;
  }

  .slider input {
    width: 100%;
    max-width: 200px;
  }

  /* a slider whose master checkbox is off reads as muted */
  .slider.off {
    color: var(--ink-soft);
  }

  .slider.off span,
  .slider.off kbd {
    opacity: 0.55;
  }

  .btn {
    padding: 4px 10px;
    font-size: calc(11px * var(--font-esc, 1));
  }

  .hidden-input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }

  .previa {
    margin-top: 10px;
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .previa img {
    width: 150px;
    height: 88px;
    border: 1px solid var(--edge-dark);
    border-radius: 3px;
  }

  .wallpaper-cover {
    object-fit: cover;
  }

  .wallpaper-contain {
    object-fit: contain;
    background: var(--panel);
  }

  .wallpaper-center {
    object-fit: none;
    object-position: center;
    background: var(--panel);
  }

  .wallpaper-stretch {
    width: 100%;
    height: 100%;
  }

  .previa.mosaico {
    width: 150px;
    height: 88px;
    background-repeat: repeat;
    background-size: 48px auto;
    border: 1px solid var(--edge-dark);
    border-radius: 3px;
  }

  .previa.mosaico img {
    display: none;
  }

  .quitar {
    flex: none;
  }
</style>
