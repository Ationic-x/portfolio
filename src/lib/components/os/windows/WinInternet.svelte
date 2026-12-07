<script lang="ts">
  import { i18n } from "#lib/i18n/lang.svelte";
  import { ui } from "#lib/i18n/ui";
  import { desktop } from "#lib/os/desktop.svelte";
  import WikiArticle from "./WikiArticle.svelte";
  import { rich } from "#lib/i18n/rich";
  import { paintReveal } from "#lib/os/paint";
  import { encyclopedia } from "#lib/os/wiki";
  import { streamLines } from "#lib/os/stream";

  const strings = $derived(ui[i18n.lang]);
  // active tab: null = normal web view; a title = a wiki entry opened from a text
  const tabActive = $derived(desktop.activeInternetTab);

  type Page =
    | "inicio"
    | "enciclopedia"
    | "wiki"
    | "blog"
    | "blog-post"
    | "error";
  let phase = $state<"connecting" | "browsing">("connecting");
  let lines = $state<string[]>([]);
  let page = $state<Page>("inicio");
  let wikiTitle = $state("sombreado");
  let blogIdx = $state(0);
  let address = $state("at-net://inicio");
  let timers: ReturnType<typeof setTimeout>[] = [];
  let pageEl = $state<HTMLElement | undefined>();

  $effect(() => {
    const seq: [string, number][] = [
      [strings.internet.init, 0],
      [strings.internet.dial, 1200],
      [strings.internet.verify, 2600],
      [strings.internet.speed, 3900],
    ];
    for (const [text, at] of seq)
      timers.push(setTimeout(() => lines.push(text), at));
    timers.push(
      setTimeout(() => {
        lines.push(strings.internet.connected);
        phase = "browsing";
      }, 5000)
    );
    return () => timers.forEach(clearTimeout);
  });

  type Entry = { page: Page; path: string; wiki: string; blog: number };
  let history = $state<Entry[]>([
    { page: "inicio", path: "inicio", wiki: "sombreado", blog: 0 },
  ]);
  let hIdx = $state(0);
  const canBack = $derived(hIdx > 0);
  const canForward = $derived(hIdx < history.length - 1);

  function go(page: Page, addr: string) {
    // any navigation closes the wiki tab view (like leaving the article)
    desktop.activeInternetTab = null;
    // cuts the "forward" branch: like a real browser
    const entry: Entry = {
      page: page,
      path: addr,
      wiki: wikiTitle,
      blog: blogIdx,
    };
    history = [...history.slice(0, hIdx + 1), entry];
    hIdx = history.length - 1;
    show(entry);
  }

  function show(entry: Entry) {
    page = entry.page;
    address = `at-net://${entry.path}`;
    wikiTitle = entry.wiki;
    blogIdx = entry.blog;
  }

  function back() {
    if (hIdx > 0) {
      hIdx -= 1;
      show(history[hIdx]);
    }
  }

  function forward() {
    if (hIdx < history.length - 1) {
      hIdx += 1;
      show(history[hIdx]);
    }
  }

  function openWiki(title: string) {
    wikiTitle = title;
    go("wiki", `enciclopedia/${title}`);
  }

  function submitUrl(event: SubmitEvent) {
    event.preventDefault();
    const v = address
      .replace("at-net://", "")
      .trim()
      .toLowerCase()
      .replace(/\/+$/, "");
    if (v === "inicio") go("inicio", "inicio");
    else if (v === "enciclopedia") go("enciclopedia", "enciclopedia");
    else if (v.startsWith("enciclopedia/")) {
      const raw = v.split("enciclopedia/")[1];
      if (raw) {
        const match = encArticles.find(
          (article) =>
            article.title.toLowerCase() ===
            decodeURIComponent(raw).toLowerCase()
        );
        if (match) {
          wikiTitle = match.title;
          go("wiki", `enciclopedia/${match.title}`);
          return;
        }
        // a wrong article name IS a 404
        go("error", v);
        return;
      }
      go("enciclopedia", "enciclopedia");
    } else if (v === "blog") go("blog", "blog");
    else if (v.startsWith("blog/")) {
      const idx = parseInt(v.split("blog/")[1], 10);
      if (!isNaN(idx) && idx >= 0 && idx < blogPosts.length) {
        blogIdx = idx;
        go("blog-post", `blog/${idx}`);
      } else go("blog", "blog");
    } else go("error", v || "inicio");
  }

  // entries exist while the .po carries blogN.title; none means the wip card
  const blogPosts = $derived.by(() => {
    const posts: { title: string; date: string; tag: string; text: string }[] = [];
    for (let n = 1; strings.internet["blog" + n]?.title; n++) {
      const t = strings.internet["blog" + n];
      posts.push({
        title: t.title as string,
        date: t.date as string,
        tag: t.tag as string,
        text: t.text as string,
      });
    }
    return posts;
  });

  const encArticles = $derived(encyclopedia(i18n.lang));

  // encyclopedia index: search + pagination over all terms
  const ENC_PAGE = 8;
  let encQuery = $state("");
  let encPage = $state(0);
  const encFiltered = $derived(
    encArticles.filter((event) => {
      const q = encQuery.trim().toLowerCase();
      if (!q) return true;
      return event.title.toLowerCase().includes(q);
    })
  );
  const encPages = $derived(
    Math.max(1, Math.ceil(encFiltered.length / ENC_PAGE))
  );
  const encSafe = $derived(Math.min(encPage, encPages - 1));
  const encVisible = $derived(
    encFiltered.slice(encSafe * ENC_PAGE, encSafe * ENC_PAGE + ENC_PAGE)
  );

  // a new search always starts at page 1
  $effect(() => {
    void encQuery;
    encPage = 0;
  });

  function homeStream(node: HTMLElement) {
    streamLines(node, { step: 130, cap: 800 });
  }
  function encStream(node: HTMLElement) {
    streamLines(node, { step: 70, cap: 700 });
  }
  function blogStream(node: HTMLElement) {
    streamLines(node, { step: 100, cap: 1000 });
  }
  // the blog entries paint like the wiki articles: full 56k page draw
  function blogPaint(node: HTMLElement) {
    return paintReveal(node, () => {});
  }

  /** Right click: text fields keep native copy/paste; the pages block the menu. */
  function ctx(event: MouseEvent) {
    if ((event.target as HTMLElement).closest("input, textarea")) return;
    event.preventDefault();
    event.stopPropagation();
  }
</script>

{#if phase === "connecting"}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="dial" oncontextmenu={ctx}>
    <div class="modem" aria-hidden="true">
      <span class="led"></span><span class="led"></span><span class="led slow"
      ></span>
    </div>
    {#each lines as line, i (i)}<page class="dial-line">{line}</page>{/each}
    <span class="cursor" aria-hidden="true">▮</span>
  </div>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="browser" oncontextmenu={ctx}>
    <!-- tab bar always visible, like a real browser -->
    <div class="tabstrip">
      <button
        class="tab tab-web"
        class:active={!tabActive}
        onclick={() => (desktop.activeInternetTab = null)}
      >
        {strings.internet.webTab}
      </button>
      {#each desktop.internetTabs as tabTitle (tabTitle)}
        <span class="tab" class:active={tabActive === tabTitle}>
          <button
            class="tab-name"
            title={tabTitle}
            onclick={() => (desktop.activeInternetTab = tabTitle)}
          >
            {tabTitle}
          </button>
          <button
            class="tab-x"
            aria-label={strings.internet.closeTab}
            title={strings.internet.closeTab}
            onclick={() => desktop.closeInternetTab(tabTitle)}
          >
            ✕
          </button>
        </span>
      {/each}
    </div>
    {#if tabActive}
      <div class="page-area tabpage">
        <WikiArticle title={tabActive} />
      </div>
    {:else}
      <div class="toolbar">
        <button
          class="btn nav-btn"
          onclick={back}
          disabled={!canBack}
          title="Atrás"
        >
          ◀
        </button>
        <button
          class="btn nav-btn"
          onclick={forward}
          disabled={!canForward}
          title="Adelante"
        >
          ▶
        </button>
        <button class="btn" onclick={() => go("inicio", "inicio")}>
          {strings.internet.home}
        </button>
        <form class="urlbar" onsubmit={submitUrl}>
          <input bind:value={address} aria-label="url" spellcheck="false" />
          <button class="btn btn-primary" type="submit">
            {strings.internet.go}
          </button>
        </form>
      </div>
      <div class="page-area">
        {#if page === "inicio"}
          <!-- .reader scrolls the framed page; .reader-col caps the column -->
          <div class="net-home reader" use:homeStream>
            <div class="reader-col">
              <page class="net-title">{strings.internet.homeTitle}</page>
              <page class="net-body">
                {@html rich(strings.internet.homeBody)}
              </page>
              <hr class="etch" />
              <page class="net-links">
                <button
                  class="btn"
                  onclick={() => go("enciclopedia", "enciclopedia")}
                >
                  {strings.internet.enciclopedia}
                </button>
                <button class="btn" onclick={() => go("blog", "blog")}>
                  {strings.internet.myBlog}
                </button>
              </page>
              <page class="hint">
                AT://Net · 56.6 kbps · mejor visto con paciencia
              </page>
            </div>
          </div>
        {:else if page === "enciclopedia"}
          <div class="net-page reader" use:encStream>
            <div class="reader-col">
              <page class="enc-title">{strings.wiki.home}</page>
              <page class="hint">{strings.internet.encSubtitle}</page>
              <div class="enc-bar">
                <input
                  class="enc-search"
                  bind:value={encQuery}
                  placeholder={strings.internet.encSearch}
                  aria-label={strings.internet.encSearch}
                  spellcheck="false"
                />
                <span class="panel">
                  {strings.internet.encPageOf({
                    p: encSafe + 1,
                    n: encPages,
                  })}
                </span>
                <button
                  class="btn nav-btn"
                  disabled={encSafe === 0}
                  onclick={() => (encPage = encSafe - 1)}
                >
                  ◀
                </button>
                <button
                  class="btn nav-btn"
                  disabled={encSafe >= encPages - 1}
                  onclick={() => (encPage = encSafe + 1)}
                >
                  ▶
                </button>
              </div>
              <ul class="enc-list">
                {#each encVisible as entry (entry.title)}
                  <li>
                    <button
                      class="enc-link"
                      onclick={() => openWiki(entry.title)}
                    >
                      {entry.title}
                    </button>
                  </li>
                {/each}
                {#if !encVisible.length}
                  <li>
                    <span class="enc-desc">{strings.internet.encNoMatch}</span>
                  </li>
                {/if}
              </ul>
            </div>
          </div>
        {:else if page === "wiki"}
          <WikiArticle title={wikiTitle} />
        {:else if page === "blog"}
          <div class="net-page blog reader" use:blogStream>
            <div class="reader-col">
              <page class="enc-title">{strings.internet.blogTitle}</page>
              {#if blogPosts.length}
                {#each blogPosts as post, i (post.title)}
                  <article class="blog-entry">
                    <h2>{post.title}</h2>
                    <page class="meta">{post.date} · {post.tag}</page>
                    <page class="excerpt">{post.text.slice(0, 120)}…</page>
                    <button
                      class="btn enc-link"
                      onclick={() => {
                        blogIdx = i;
                        go("blog-post", `blog/${i}`);
                      }}
                    >
                      {strings.internet.read}
                    </button>
                  </article>
                {/each}
              {:else}
                <div class="blog-wip">
                  <span class="wip-ico" aria-hidden="true">🚧</span>
                  <p class="wip-title">{strings.internet.blogWip}</p>
                  <p class="wip-text">{strings.internet.blogWipBody}</p>
                </div>
              {/if}
            </div>
          </div>
        {:else if page === "blog-post"}
          <div class="net-page reader">
            <div class="reader-col" use:blogPaint>
              <button class="btn back-btn" onclick={() => go("blog", "blog")}>
                ← {strings.internet.backToBlog}
              </button>
              <article class="blog-post-full">
                <h2 class="display">{blogPosts[blogIdx]?.title}</h2>
                <page class="meta">
                  {blogPosts[blogIdx]?.date} · {blogPosts[blogIdx]?.tag}
                </page>
                <page class="post-full">{blogPosts[blogIdx]?.text}</page>
              </article>
            </div>
          </div>
        {:else}
          <div class="net-page reader">
            <div class="reader-col">
              <p class="err-404">404</p>
              <p class="err-title">
                {@html rich(strings.internet.pageError)}
			  </p>
              <p class="body-text">
                {@html rich(strings.internet.pageErrorBody({ a: address }))}
			  </p>
            </div>
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .dial {
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    padding: 20px 26px;
    background: #0b0f14;
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: calc(12.5px * var(--font-esc));
    color: #9fe8b0;
  }
  .modem {
    display: flex;
    gap: 8px;
    margin-bottom: 14px;
  }
  .led {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #34c759;
    box-shadow: 0 0 8px rgba(52, 199, 89, 0.8);
    animation: led-blink 0.9s steps(2) infinite;
  }
  .led:nth-child(2) {
    animation-delay: 0.3s;
  }
  .led.slow {
    animation: led-blink 1.6s steps(2) infinite;
  }
  .dial-line {
    margin: 0;
    white-space: pre-wrap;
  }
  .cursor {
    color: #34c759;
    animation: led-blink 1s steps(2) infinite;
    width: 8px;
  }
  @keyframes led-blink {
    50% {
      opacity: 0.15;
    }
  }
  .browser {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tabstrip {
    display: flex;
    gap: 4px;
    align-items: flex-end;
    flex-wrap: wrap;
  }
  .tab {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px 4px;
    background: var(--panel);
    border: 1px solid var(--edge-dark);
    border-bottom: none;
    border-radius: 4px 4px 0 0;
    font-size: calc(11px * var(--font-esc));
    color: var(--ink-soft);
    max-width: 160px;
  }
  .tab.active {
    background: #fdfcf7;
    color: var(--ink);
  }
  .tab-web {
    font-family: var(--font-ui);
    font-size: calc(11px * var(--font-esc));
  }
  .tab-name {
    background: none;
    border: none;
    padding: 0;
    font-family: var(--font-ui);
    font-size: calc(11px * var(--font-esc));
    font-weight: 700;
    color: inherit;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 120px;
  }
  .tab-x {
    background: none;
    border: none;
    padding: 0 2px;
    font-size: calc(10px * var(--font-esc));
    color: inherit;
  }
  .tab-x:hover {
    color: var(--ink);
  }
  .tabpage {
    padding: 0;
  }
  .toolbar {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 0 10px;
  }
  .nav-btn {
    font-size: calc(9px * var(--font-esc));
    padding: 4px 8px;
  }
  .nav-btn:disabled {
    opacity: 0.45;
  }
  .urlbar {
    flex: 1;
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .urlbar input {
    flex: 1;
    min-width: 0;
    font-family: var(--font-mono);
    font-size: calc(12px * var(--font-esc));
  }
  .page-area {
    position: relative;
    flex: 1;
    min-height: 0;
    background: #fdfcf7;
    border: 1px solid var(--edge-dark);
    border-radius: 3px;
    box-shadow: var(--bevel-in);
    overflow: hidden;
  }
  .net-home {
    --reader-pad: 26px 30px;
    text-align: center;
  }
  .net-title {
    font-family: var(--font-display);
    font-weight: 900;
    font-size: 1.5rem;
    margin: 0 0 8px;
    background: linear-gradient(92deg, var(--accent), var(--accent-2));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .net-body {
    color: var(--ink-soft);
    font-size: calc(15px * var(--font-esc));
    max-width: 46ch;
    margin: 0 auto 1rem;
  }
  .net-links {
    display: flex;
    gap: 0.5rem;
    justify-content: center;
    flex-wrap: wrap;
  }
  .net-page {
    --reader-pad: 20px 26px;
    position: relative;
  }
  .enc-title {
    font-family: var(--font-display);
    font-weight: 900;
    font-size: 1.4rem;
    margin: 0 0 4px;
  }
  .enc-bar {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: 10px 0 4px;
    flex-wrap: wrap;
  }
  .enc-search {
    flex: 1;
    min-width: 140px;
    font-family: var(--font-mono);
    font-size: calc(12px * var(--font-esc));
    background: #fff;
    border: 1px solid var(--edge-shadow);
    border-radius: 3px;
    padding: 5px 8px;
  }
  .enc-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .enc-list li {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 9px 2px;
    border-bottom: 1px solid var(--edge-shadow);
  }
  .enc-link {
    background: none;
    border: none;
    padding: 0;
    font-family: var(--font-ui);
    font-size: calc(15px * var(--font-esc));
    font-weight: 700;
    color: var(--accent);
  }
  .enc-link:hover {
    text-decoration: underline;
  }
  .enc-desc {
    color: var(--ink-soft);
    font-size: calc(12.5px * var(--font-esc));
  }
  .blog-entry {
    margin-bottom: 1.2rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--edge-shadow);
  }
  .blog-entry h2 {
    font-size: 1.05rem;
    margin: 0 0 2px;
  }
  .meta {
    font-family: var(--font-mono);
    font-size: calc(10.5px * var(--font-esc));
    color: var(--ink-soft);
    margin: 0 0 6px;
  }
  .excerpt {
    color: var(--ink-soft);
    font-size: calc(15px * var(--font-esc));
    margin: 0 0 8px;
  }

  .blog-wip {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    margin-top: 1rem;
    padding: 14px 16px;
    background: var(--panel);
    box-shadow: var(--bevel-in);
    border-radius: 3px;
  }

  .wip-ico {
    font-size: calc(20px * var(--font-esc));
  }

  .wip-title {
    margin: 0;
    font-weight: 700;
    font-size: calc(14px * var(--font-esc));
    color: var(--ink);
  }

  .wip-text {
    margin: 0;
    font-size: calc(13px * var(--font-esc));
    color: var(--ink-soft);
  }
  .back-btn {
    margin-bottom: 1rem;
    font-size: calc(11px * var(--font-esc));
  }
  .blog-post-full h2 {
    font-size: 1.3rem;
    margin: 0 0 4px;
  }
  .post-full {
    font-size: calc(15px * var(--font-esc));
    color: var(--ink-soft);
    line-height: 1.7;
  }
  .err-title {
    font-family: var(--font-display);
    font-weight: 900;
    font-size: 1.3rem;
    margin: 0 0 8px;
  }

  .err-404 {
    font-family: var(--font-display);
    font-weight: 900;
    font-size: 3rem;
    letter-spacing: 0.06em;
    color: var(--accent);
    margin: 0 0 10px;
  }
  .body-text {
    color: var(--ink-soft);
    font-size: calc(15px * var(--font-esc));
  }
</style>
