<script lang="ts">
  import Placeholder from "./Placeholder.svelte";
  import type { Project } from "#lib/data/projects";
  import { i18n } from "#lib/i18n/lang.svelte";
  import { ui } from "#lib/i18n/ui";
  import { linkTerms } from "#lib/os/wiki";

  let {
    project,
    onopen,
  }: { project: Project; onopen: (slug: string) => void } = $props();

  const strings = $derived(ui[i18n.lang]);
</script>

<button
  class="pcard window"
  data-slug={project.slug}
  data-status={project.status}
  onclick={() => onopen(project.slug)}
>
  <div class="titlebar mini">
    <h3 class="tb-title">{project.title}</h3>
    <span class="tb-status">{strings.proj.status[project.status]}</span>
  </div>
  <div class="win-body">
    {#if project.shots[0]}
      <span class="preview">
        <img src={project.shots[0].src} alt="" loading="lazy" decoding="async" draggable="false" />
      </span>
    {:else}
      <Placeholder label={strings.proj.shot(project.title)} ratio="16 / 7" />
    {/if}
    <p class="blurb">{@html linkTerms(project.blurb, i18n.lang)}</p>
    <div class="chips">
      {#each project.tech.slice(0, 3) as tech (tech)}
        <span class="chip">{tech}</span>
      {/each}
    </div>
  </div>
  <div class="statusbar">
    <span class="panel">{strings.proj.type[project.type]}</span>
  </div>
</button>

<style>
  /* the status paints the card: one variable drives tint + glow + label */
  .pcard[data-status="released"] {
    --status: var(--led-done);
  }

  .pcard[data-status="inProgress"] {
    --status: var(--led-dev);
  }

  .pcard[data-status="onHold"] {
    --status: var(--led-proto);
  }

  .pcard {
    display: flex;
    flex-direction: column;
    color: inherit;
    text-decoration: none;
    font: inherit;
    text-align: left;
    padding: 0;
    border: 1px solid var(--edge-dark);
    transition:
      transform 0.16s ease,
      box-shadow 0.16s ease;
  }

  .pcard:hover {
    text-decoration: none;
    transform: translateY(-3px);
    box-shadow:
      var(--bevel-out),
      0 0 22px color-mix(in srgb, var(--status) 55%, transparent),
      0 30px 56px -18px rgba(3, 14, 26, 0.6);
  }

  .tb-status {
    flex: none;
    /* dark halo: the status color must survive the purple titlebar */
    text-shadow:
      0px 1px 5px var(--status),
      0px -1px 5px var(--status),
      1px 0px 5px var(--status),
      -1px 0px 5px var(--status);
    font-size: calc(8.5px * var(--font-esc));
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .titlebar.mini {
    padding: 4px 8px 4px 10px;
    font-size: calc(10.5px * var(--font-esc));
  }

  h3.tb-title {
    margin: 0;
    font-size: inherit;
    font-weight: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
  }

  /* fills the card height: the leftover goes under the description, chips + status bar stay at the bottom */
  .win-body {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 14px;
    flex: 1 0 auto;
  }

  /* same side inset as .win-body, so the panels line up with the chips */
  .statusbar {
    padding-left: 14px;
    padding-right: 14px;
  }

  :global(.placeholder) :global(.ph-ico) {
    width: 26px;
    height: 26px;
    font-size: calc(11px * var(--font-esc));
  }

  /* first image as the preview, never cropped: the paper matte shows on the gaps.
     The image is out of flow so the fixed ratio wins over the picture's own */
  .preview {
    display: block;
    position: relative;
    aspect-ratio: 16 / 9;
    background: var(--paper);
    border-radius: 4px;
    box-shadow: var(--bevel-in);
  }

  .preview img {
    position: absolute;
    inset: 4px;
    width: calc(100% - 8px);
    height: calc(100% - 8px);
    object-fit: contain;
  }

  .blurb {
    margin: 0;
    color: var(--ink-soft);
    font-size: calc(15px * var(--font-esc));
    flex: 1;
  }
</style>
