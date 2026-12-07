<script lang="ts">
  /** Custom system cursor: paints .cur files (native cursor hidden via
   *  cursor:none), with an optional Win95 trail of fading ghosts. */
  type Kind =
    | "arrow"
    | "pointer"
    | "ibeam"
    | "wait"
    | "ns"
    | "ew"
    | "nwse"
    | "nesw"
    | "ew2"
    | "nwse2"
    | "nesw2";

  const KINDS: Kind[] = [
    "arrow",
    "pointer",
    "ibeam",
    "wait",
    "ns",
    "ew",
    "nwse",
    "nesw",
    "ew2",
    "nwse2",
    "nesw2",
  ];

  const CURSORS: Kind[] = [
    "arrow",
    "pointer",
    "ibeam",
    "wait",
    "ns",
    "ew",
    "nwse",
    "nesw",
  ];

  let kind = $state<Kind>("arrow");
  let visible = $state(false);
  let available = $state<Record<string, boolean>>({});
  let cursorEl = $state<HTMLElement | undefined>();
  let estelasEl = $state<HTMLElement | undefined>();

  import { desktop } from "#lib/os/desktop.svelte";
  import { staticUrl } from "#lib/paths";

  // /web passes its own pack (neon in dark mode) so it never touches the OS
  // config; in the OS the prop stays undefined and the configured pack rules
  let { packOverride }: { packOverride?: string } = $props();

  // .cur files live in static/cursors/<pack>/<kind>.cur; same names per pack
  const pack = $derived(packOverride ?? desktop.pointerPack);

  $effect(() => {
    // probe which .cur files exist in the active pack; missing kinds fall
    // back to the arrow. Re-probed when the pack changes.
    available = {};
    for (const k of CURSORS) {
      const img = new Image();
      img.onload = () => (available[k] = true);
      img.onerror = () => (available[k] = false);
      img.src = staticUrl(`/cursors/${pack}/${k}.cur`);
    }
  });

  // the pointer fires many moves over the same element: only re-walk the tree when it changes
  let lastTarget: Element | null = null;
  let lastKind: Kind = "arrow";

  function resolveKind(target: EventTarget | null): Kind {
    if (!(target instanceof Element)) return "arrow";
    if (target === lastTarget) return lastKind;
    lastTarget = target;
    if (target.closest(".busy")) {
      lastKind = "wait";
    } else {
      const hooked = target.closest("[data-cursor]")?.getAttribute("data-cursor");
      if (hooked && (KINDS as string[]).includes(hooked)) lastKind = hooked as Kind;
      else if (target.closest("a, animation, button, [role='button'], summary, select, .pcard")) lastKind = "pointer";
      // form controls are not text: pointer (ibeam only on real text fields)
      else if (target.closest('input[type="range"], input[type="checkbox"], input[type="radio"], input[type="file"], select')) lastKind = "pointer";
      else if (target.closest("input, textarea")) lastKind = "ibeam";
      else lastKind = "arrow";
    }
    return lastKind;
  }

  const POOL = 12;
  const MIN_DISTANCIA = 22; // px between ghosts
  let pool: HTMLElement[] = [];
  let poolIdx = 0;
  let lastTrailX = -999;
  let lastTrailY = -999;

  function soltarFantasma(x: number, y: number) {
    if (!desktop.trail || !estelasEl) return;
    if (!pool.length) {
      for (let i = 0; i < POOL; i++) {
        const ghost = document.createElement("div");
        ghost.className = "trail-ghost";
        estelasEl.appendChild(ghost);
        pool.push(ghost);
      }
    }
    const size = 32 * desktop.pointerScale;
    const ghost = pool[poolIdx];
    poolIdx = (poolIdx + 1) % pool.length;
    // a finished fill:forwards animation lingers forever; cancel it or
    // getAnimations() and style recalc grow with use
    ghost.getAnimations().forEach((animation) => animation.cancel());
    ghost.style.width = `${size}px`;
    ghost.style.height = `${size}px`;
    ghost.style.backgroundImage = `url("${cursorUrl}")`;
    ghost.style.backgroundSize = `${size}px ${size}px`;
    ghost.style.left = `${x}px`;
    ghost.style.top = `${y}px`;
    ghost.animate(
      [
        { opacity: desktop.trailOpacity, transform: "scale(1)" },
        { opacity: 0, transform: "scale(0.85)" },
      ],
      { duration: desktop.trailDuration, fill: "forwards" }
    );
  }

  /** Clears the trail when the option is turned off. */
  function limpiarEstela() {
    for (const ghost of pool) {
      ghost.getAnimations().forEach((animation) => animation.cancel());
      ghost.style.opacity = "0";
    }
    lastTrailX = -999;
    lastTrailY = -999;
  }

  function track(event: PointerEvent) {
    // Last coalesced sample of the frame: no lag relative to the pointer
    const samples = event.getCoalescedEvents?.() ?? [];
    const last = samples.length ? samples[samples.length - 1] : event;
    cursorEl?.style.setProperty(
      "transform",
      `translate3d(${last.clientX}px, ${last.clientY}px, 0)`
    );
    if (!visible) visible = true;
    const k = resolveKind(event.target);
    if (k !== kind) kind = k;
    if (
      desktop.trail &&
      Math.hypot(last.clientX - lastTrailX, last.clientY - lastTrailY) >=
        MIN_DISTANCIA
    ) {
      lastTrailX = last.clientX;
      lastTrailY = last.clientY;
      soltarFantasma(last.clientX, last.clientY);
    }
  }

  function hide(event: PointerEvent) {
    if (!event.relatedTarget) visible = false;
  }

  const cursor = $derived(
    (kind.endsWith("2") ? kind.slice(0, -1) : kind) as Kind
  );

  const cursorUrl = $derived.by(() => {
    // kind's .cur in the active pack; fallbacks: pack arrow, then default pack
    if (available[cursor] !== false) return staticUrl(`/cursors/${pack}/${cursor}.cur`);
    return available["arrow"] === false
      ? staticUrl("/cursors/default/arrow.cur")
      : staticUrl(`/cursors/${pack}/arrow.cur`);
  });

  const isCenteredCursorRight = $derived(
    ["ns", "ew", "nwse", "nesw"].includes(kind)
  );

  const isCenteredCursorLeft = $derived(
    ["ew2", "nwse2", "nesw2"].includes(kind)
  );

  $effect(() => {
    if (!desktop.trail) limpiarEstela();
  });
</script>

<svelte:window
  onpointermove={track}
  onpointerdown={track}
  onpointerout={hide}
  onblur={() => (visible = false)}
/>

<div class="trails" bind:this={estelasEl} aria-hidden="true"></div>

<div
  bind:this={cursorEl}
  class="custom-cursor"
  class:hidden={!visible}
  class:centered-right={isCenteredCursorRight}
  class:centered-left={isCenteredCursorLeft}
  aria-hidden="true"
  style:width="{32 * desktop.pointerScale}px"
  style:height="{32 * desktop.pointerScale}px"
  style:background-size="{32 * desktop.pointerScale}px {32 * desktop.pointerScale}px"
  style:background-image={`url("${cursorUrl}")`}
></div>

<style>
  .custom-cursor {
    position: fixed;
    top: 0;
    left: 0;
    width: 32px;
    height: 32px;
    z-index: 10000;
    pointer-events: none;
    background-repeat: no-repeat;
    background-position: top left;
    will-change: transform;
  }

  .custom-cursor.centered-right {
    margin-top: -16px;
    margin-left: -12px;
    background-position: center;
  }

  .custom-cursor.centered-left {
    margin-top: -16px;
    margin-left: -20px;
    background-position: center;
  }

  .custom-cursor.hidden {
    opacity: 0;
  }

  .trails {
    position: fixed;
    inset: 0;
    z-index: 9999;
    pointer-events: none;
  }

  .trails :global(.trail-ghost) {
    position: fixed;
    width: 32px;
    height: 32px;
    background-repeat: no-repeat;
    background-position: top left;
    pointer-events: none;
    opacity: 0;
  }
</style>
