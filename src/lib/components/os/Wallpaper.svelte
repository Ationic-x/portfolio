<script lang="ts">
  import { site } from "#lib/data/site";
  import { i18n } from "#lib/i18n/lang.svelte";
  import { desktop } from "#lib/os/desktop.svelte";

  const siteData = $derived(site[i18n.lang]);

  /** Sun bands: rise in a loop, growing 20px to 56px, each painting its gradient slice. */
  const BAND_COUNT = 5;
  const TRAVEL = 356; // 300 (sun height) + 56 (exit through the top)
  const bands = Array.from({ length: BAND_COUNT }, (_, i) => {
    const y = 300 - (i * TRAVEL) / BAND_COUNT;
    const h = 20 + ((300 - y) / TRAVEL) * 36;
    return { y, h, delay: -(i / BAND_COUNT) };
  });

  /** Twinkling stars: deterministic positions (SSR = client); mulberry32 PRNG. */
  function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
      a += 0x6d2b79f5;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const stars = Array.from({ length: 44 }, (_, i) => {
    const r = mulberry32(i * 7349 + 101);
    return {
      x: 1 + r() * 97,
      y: 1 + r() * 58,
      s: r() > 0.75 ? 2.4 : 1.4,
      dur: 2.5 + r() * 3.5,
      delay: -r() * 6
    };
  });

  /** Ground verticals: code-generated SVG fan, tight at the horizon,
   *  spreading by FAN_SPREAD towards the base. */
  const FAN_SPACING = 4; // line spacing AT the horizon
  const FAN_SPREAD = 40; // spread: base width / horizon width
  const fanLines = (() => {
    const cx = 500; // viewBox center (0..1000)
    const lines: { x1: number; x2: number }[] = [];
    // extra margin so side-leaving lines cover the top corners too
    const n = Math.ceil((cx * 1.3) / FAN_SPACING);
    for (let i = -n; i <= n; i++) {
      const xTop = cx + i * FAN_SPACING;
      lines.push({ x1: xTop, x2: cx + (xTop - cx) * FAN_SPREAD });
    }
    return lines;
  })();

  /** Stars/shooting stars only relocate while invisible, so the jump is never seen. */
  $effect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const starEls = [...document.querySelectorAll<HTMLElement>('.star')];
    const shootingEls = [...document.querySelectorAll<HTMLElement>('.shooting')];
    const timers: ReturnType<typeof setInterval>[] = [];

    timers.push(
      setInterval(() => {
        for (let k = 0; k < 3; k++) {
          const element = starEls[Math.floor(Math.random() * starEls.length)];
          if (!element) continue;
          if (parseFloat(getComputedStyle(element).opacity) > 0.35) continue; // visible: don't move it
          element.style.left = `${1 + Math.random() * 97}%`;
          element.style.top = `${1 + Math.random() * 58}%`;
        }
      }, 2600)
    );

    // poll often; skip while the cycle still shows the star
    for (const element of shootingEls) {
      timers.push(
        setInterval(() => {
          if (parseFloat(getComputedStyle(element).opacity) > 0.1) return;
          element.style.top = `${2 + Math.random() * 26}%`;
          element.style.right = `${5 + Math.random() * 80}%`;
        }, 1200)
      );
    }

    return () => timers.forEach(clearInterval);
  });
</script>

<div
  class="wallpaper"
  class:dark={desktop.deleteStep >= 4}
  class:clasico={desktop.theme === 'classic'}
  aria-hidden="true"
>
  {#if desktop.wallpaperImg}
    <!-- Custom wallpaper from Display settings; tile repeats it -->
    {#if desktop.wallpaperFit === 'tile'}
      <div
        class="wallpaper-tile"
        style:background-image={`url("${desktop.wallpaperImg}")`}
      ></div>
    {:else}
      <img
        class="wallpaper-user"
        style:object-fit={desktop.wallpaperFit === 'cover' ? 'cover' : desktop.wallpaperFit === 'contain' ? 'contain' : desktop.wallpaperFit === 'center' ? 'none' : 'fill'}
        style:object-position={desktop.wallpaperFit === 'center' ? 'center' : undefined}
        style:width={desktop.wallpaperFit === 'stretch' ? '100%' : undefined}
        style:height={desktop.wallpaperFit === 'stretch' ? '100%' : undefined}
        src={desktop.wallpaperImg}
        alt=""
      />
    {/if}
  {:else}
  <div class="sky">
    <div class="stars">
      {#each stars as star, i (i)}
        <span
          class="star"
          style:left="{star.x}%"
          style:top="{star.y}%"
          style:width="{star.s}px"
          style:height="{star.s}px"
          style:animation-duration="{star.dur}s"
          style:animation-delay="{star.delay}s"
        ></span>
      {/each}
      <span class="shooting one"></span>
      <span class="shooting two"></span>
    </div>
  </div>
  <div class="elements">
    <div class="brand">
      <p class="os">AT://OS v0.9</p>
      <h1 class="display">{siteData.name}</h1>
      <p class="tag">{siteData.role}</p>
    </div>
    <div class="sun">
      <svg class="sun-svg" viewBox="0 0 300 225" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <linearGradient
            id="sun-grad"
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="0"
            y2="300"
          >
            <stop offset="0" stop-color="#ffe9a8" />
            <stop offset="0.38" stop-color="#ffb45e" />
            <stop offset="0.72" stop-color="#ff6e9c" />
            <stop offset="1" stop-color="#d9418f" />
          </linearGradient>
          <radialGradient id="sun-glow-grad">
            <stop offset="0" stop-color="#ffbe8c" stop-opacity="0.45" />
            <stop offset="0.5" stop-color="#ff82c8" stop-opacity="0.2" />
            <stop offset="1" stop-color="#ff82c8" stop-opacity="0" />
          </radialGradient>
          <clipPath id="sun-circle">
            <circle cx="150" cy="150" r="150" />
          </clipPath>
        </defs>
        <circle cx="150" cy="150" r="150" fill="url(#sun-glow-grad)" />
        <g clip-path="url(#sun-circle)">
          {#each bands as band, i (i)}
            <rect
              class="band"
              x="0"
              width="300"
              y={band.y}
              height={band.h}
              fill="url(#sun-grad)"
              style:animation-delay={`calc(var(--sun-time) * ${band.delay})`}
            />
          {/each}
        </g>
      </svg>
    </div>
    <div class="floor">
      <div class="horizon"></div>
      <svg class="grid-fan" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
        {#each fanLines as l, i (i)}
          <line x1={l.x1} y1="0" x2={l.x2} y2="300" />
        {/each}
      </svg>
      <div class="grid-3d">
        <div class="grid-plane"></div>
      </div>
    </div>
  </div>
  {/if}
</div>

<style>
  .wallpaper {
    position: absolute;
    inset: 0;
    overflow: hidden;
    z-index: 0;
    user-select: none;
    -webkit-user-select: none;
    --sun-time: 50s;
  }

  /* During the sudo rm -rf: the whole background goes dark */
  .sky,
  .stars,
  .sun,
  .grid-fan,
  .grid-3d,
  .horizon,
  .brand {
    transition: opacity 0.6s ease;
  }

  .wallpaper.dark .sky,
  .wallpaper.dark .stars,
  .wallpaper.dark .sun,
  .wallpaper.dark .grid-fan,
  .wallpaper.dark .grid-plane,
  .wallpaper.dark .horizon,
  .wallpaper.dark .brand {
    opacity: 0;
  }

  /* the horizon pulses its own opacity: the animation must be overridden too */
  .wallpaper.dark .horizon,
  .wallpaper.clasico .horizon {
    animation: none;
  }

  .wallpaper-user {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .wallpaper-tile {
    position: absolute;
    inset: 0;
    background-repeat: repeat;
    background-size: 96px auto;
  }

  /* Classic 95 theme: flat teal desktop, no synthwave */
  .wallpaper.clasico .sky {
    background: #008080;
  }

  .wallpaper.clasico .stars,
  .wallpaper.clasico .sun,
  .wallpaper.clasico .grid-fan,
  .wallpaper.clasico .grid-plane {
    opacity: 0;
  }

  .wallpaper.clasico .horizon {
    opacity: 0;
    animation: none;
  }

  .wallpaper.clasico .os {
    color: #c0c0c0;
    text-shadow: 1px 1px 0 #000;
  }

  .wallpaper.clasico .display {
    color: #fff;
    text-shadow: 2px 2px 0 #000;
  }

  .wallpaper.clasico .tag {
    color: #c0c0c0;
    text-shadow: 1px 1px 0 #000;
  }

  .sky {
    position: absolute;
    inset: 0;
    background: radial-gradient(
        900px 420px at 50% 108%,
        rgba(255, 158, 100, 0.35),
        transparent 70%
      ),
      linear-gradient(
        180deg,
        #12082e 0%,
        #3b0f6e 42%,
        #8b1e8f 68%,
        #d9418f 84%,
        #ff9e64 100%
      );
  }

  .elements {
    position: absolute;
    display: flex;
    width: 100%;
    height: 100%;
    flex-direction: column;
  }

  /* The sun fills the whole gap between title and horizon, bottom-aligned
     so its flat top edge always rests on the horizon line */
  .sun {
    position: relative;
    flex: 1;
    min-height: 0;
    margin-top: 18px;
  }

  .sun-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .band {
    animation: stripe-rise var(--sun-time) linear infinite;
  }

  @keyframes stripe-rise {
    from {
      y: 300px;
      height: 20px;
    }

    to {
      y: -56px;
      height: 56px;
    }
  }

  .stars {
    position: absolute;
    inset: 0 0 35% 0;
  }

  .star {
    position: absolute;
    border-radius: 50%;
    background: #fff;
    animation: twinkle 3s ease-in-out infinite;
  }

  /* stars vanish completely (opacity 0) so the client-side relocation is never seen */
  @keyframes twinkle {
    0%,
    100% {
      opacity: 0;
      box-shadow: none;
    }

    50% {
      opacity: 1;
      box-shadow: 0 0 6px rgba(255, 255, 255, 0.9);
    }
  }

  /* bright head front-left, trail fading up-right; rotated to match its path */
  .shooting {
    position: absolute;
    width: 220px;
    height: 2px;
    border-radius: 2px;
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0));
    opacity: 0;
    animation: shoot 14s linear infinite;
    transform: rotate(-18deg);
  }

  .shooting.one {
    top: 6%;
    right: 8%;
  }

  .shooting.two {
    top: 20%;
    right: 45%;
    height: 1.5px;
    width: 170px;
    animation-duration: 19s;
    animation-delay: 9s;
  }

  @keyframes shoot {
    0%,
    88% {
      opacity: 0;
      transform: translate(0, 0) rotate(-18deg);
    }

    89.5% {
      opacity: 1;
    }

    96% {
      opacity: 0;
      transform: translate(-640px, 210px) rotate(-18deg);
    }

    100% {
      opacity: 0;
      transform: translate(-640px, 210px) rotate(-18deg);
    }
  }

  .floor {
    position: relative;
    flex: 0 0 32%;
    min-height: 180px;
  }

  .horizon {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(255, 170, 200, 0.5) 15%,
      rgba(255, 170, 200, 0.5) 85%,
      transparent
    );
    box-shadow:
      0 0 10px rgba(255, 140, 190, 0.4),
      0 0 26px rgba(255, 140, 190, 0.22);
    animation: horizon-pulse 3.4s ease-in-out infinite;
    z-index: 2;
  }

  @keyframes horizon-pulse {
    0%,
    100% {
      opacity: 0.6;
    }

    50% {
      opacity: 1;
    }
  }

  /* code-generated SVG verticals; non-scaling-stroke keeps 1.6px */
  .grid-fan {
    position: absolute;
    top: 2px;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .grid-fan line {
    stroke: rgba(255, 110, 213, 0.42);
    stroke-width: 1.6;
    vector-effect: non-scaling-stroke;
  }

  /* Animated horizontals: the outer layer carries the 3D perspective and
     clips; the INNER one only animates translateY (GPU-composited, no
     repaints). The loop shifts exactly one period, so the jump back is
     invisible: the pattern is periodic. */
  .grid-3d {
    position: absolute;
    top: 2px;
    left: -200%;
    right: -200%;
    bottom: 0;
    transform-origin: 50% 0;
    transform: perspective(300px) rotateX(55deg);
    overflow: hidden;
  }

  .grid-plane {
    position: absolute;
    top: -28px; /* one period of margin at the top for the loop */
    left: 0;
    right: 0;
    bottom: 0;
    background: repeating-linear-gradient(
      0deg,
      rgba(255, 110, 213, 0.4) 0 2px,
      transparent 2px 28px
    );
    animation: grid-flow 3s linear infinite;
    will-change: transform;
  }

  @keyframes grid-flow {
    from {
      transform: translateY(0);
    }

    to {
      transform: translateY(28px);
    }
  }

  .brand {
    text-align: center;
    width: 100%;
  }

  .os {
    margin: 20px 0 6px;
    font-family: var(--font-mono);
    font-size: calc(12px * var(--font-esc));
    letter-spacing: 0.35em;
    text-transform: uppercase;
    color: #9fe8ff;
    text-shadow: 0 0 12px rgba(53, 224, 232, 0.6);
  }

  h1 {
    margin: 0;
    font-size: clamp(2.2rem, 6vw, 4.2rem);
    letter-spacing: 0.02em;
    color: #fff;
    text-shadow:
      -3px 0 #35e0e8,
      3px 0 #ff6ad5,
      0 0 26px rgba(255, 110, 213, 0.45),
      0 6px 30px rgba(10, 3, 30, 0.8);
  }

  .tag {
    margin: 10px 0 0;
    font-family: var(--font-mono);
    font-size: clamp(11px, 1.4vw, 13px);
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: #ffe1f2;
    text-shadow: 0 1px 3px rgba(10, 3, 30, 0.9);
  }

  @media (prefers-reduced-motion: reduce) {
    .band {
      animation: none;
    }

    .horizon {
      animation: none;
    }

    .grid-fan,
    .grid-plane {
      animation: none;
    }

    .star {
      animation: none;
      opacity: 0.8;
    }

    .shooting {
      animation: none;
      opacity: 0;
    }
  }
</style>
