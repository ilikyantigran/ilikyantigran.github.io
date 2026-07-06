# Portfolio Site — Architecture Design

## 1. Overview

A personal portfolio: one page that introduces you at the top (bio, experience,
social links) and shows a grid of project cards (3 per row) that expand in place to
reveal full details — long text, an interaction GIF, an optional demo video, and a
GitHub link.

The single driving constraint is **not** scale or latency — a portfolio serves a
trickle of readers. It's the pair of requirements you stated: **as light as possible**
and **very easy to edit**. That is the whole design problem. Everything below is
chosen to make the site a bag of static files with a single content file you edit to
add a project — no server, no database, no build step, no framework runtime.

## 2. Requirements & assumptions

**Core capabilities**
- A top "about" section: centered text about you/your experience, plus links
  (LinkedIn, GitHub, others).
- A responsive project grid, 3 cards per row, each with a logo + short description.
- Click a card → it expands vertically to full detail (text, GIF, optional demo
  video, GitHub link). Click again (or another card) → collapse.
- Adding or editing a project must be a one-file, no-code operation.

**Non-functional forces**
- **Scale:** effectively zero — tens to low-hundreds of visitors a day. This removes
  any need for a backend, database, caching tier, or autoscaling.
- **Read/write:** 100% read for visitors. The only "writes" are you editing content,
  done in a text editor and re-deployed.
- **Latency / weight:** "as light as possible" is an explicit goal → minimize bytes
  and requests; ship no framework JS.
- **SEO / shareability:** a portfolio should be crawlable and produce nice link
  previews, so real HTML must be present in the served page (not rendered by JS).
- **Team / budget:** one person (you), $0 hosting target.
- **Maintainability:** editing content should not require knowing the code.

**Assumptions** (stated so you can correct them)
- You're comfortable editing a text/JSON file and running `git push` (or dragging a
  folder into a host). No CMS or admin UI is needed.
- Media (logos, GIFs, videos) are files you already have; a handful of MB total.
  Demo videos are short — small enough to self-host, or embedded from YouTube/Vimeo.
- No contact form, no analytics-that-need-a-server, no auth, no user accounts. (If a
  contact form is later wanted, it's a third-party embed, not a backend — see §11.)
- English/single-language, single author.

## 3. Architecture overview

**Decomposition: none. This is a single static site — no services, no backend, no
database.**

Here's the honest reasoning. Services and databases exist to manage *concurrent
writes, shared mutable state, independent scaling, and blast-radius isolation*. A
portfolio has none of those: the content changes when *you* change it, there's one
author, and the traffic is negligible. Introducing even a single "backend service"
here would be pure over-engineering — it adds a thing to run, secure, monitor, and
pay for, in exchange for nothing. The lightest correct machine is a folder of static
files served by a CDN.

The one real design decision is **how the content is authored and rendered**, and I'm
committing to: **hand-written `index.html` + one `styles.css` + one small vanilla-JS
file, with all project content in a single `projects.json` data file.** Adding a
project = append an object to `projects.json` and drop its images in `/assets`. No
framework, no build tool, no `node_modules`, no compile step. This is the most
literal possible reading of "as light as possible and very easy to edit."

> **Chose plain static over a static-site generator (Astro/Eleventy/Hugo):** an SSG
> would give nicer templating, but it reintroduces Node, a `build` step, and a
> dependency tree you must maintain — the opposite of "as light as possible." For a
> one-page site the plain approach wins. See §11 for exactly when you'd graduate to
> Astro.

## 4. System diagram

```mermaid
flowchart LR
    subgraph Author["You (author)"]
        editor["Text editor<br/>edit projects.json + drop media"]
    end

    subgraph Repo["Git repository (source = deploy artifact)"]
        html["index.html"]
        css["styles.css"]
        js["app.js (vanilla)"]
        data["projects.json<br/>(the content)"]
        assets["/assets<br/>logos, GIFs, videos"]
    end

    subgraph Host["Static host + CDN (free tier)"]
        cdn["GitHub Pages /<br/>Cloudflare Pages /<br/>Netlify"]
    end

    visitor["Visitor's browser"]

    editor -->|git push / drag-drop| Repo
    Repo -->|auto-deploy on push| cdn
    cdn -->|HTML + CSS + JS| visitor
    js -.->|fetch at load| data
    cdn -->|media on demand| visitor

    classDef store fill:#eef6ff,stroke:#4a90d9;
    class data,assets store;
```

There is no application server and no database in this diagram — and that absence is
the point.

## 5. Services & responsibilities

There are no backend services. The "system" is a handful of static files with clear
single responsibilities. The equivalent table, at the file level:

| File | Responsibility | Owns / data | Talks to |
|------|----------------|-------------|----------|
| `index.html` | Page skeleton: the about/header section + an empty `<section id="projects">` container | Static markup, your bio text, social links | Loads `styles.css`, `app.js` |
| `styles.css` | All styling: light theme, centered header, responsive 3-per-row grid, expand/collapse animation | Design tokens (colors, spacing) | — |
| `app.js` | Fetch `projects.json`, render cards into the grid, handle click-to-expand | No data of its own | Reads `projects.json`, references `/assets/*` |
| `projects.json` | **The content.** Ordered list of projects | Each project: title, logo, short + full description, gif, video, github url | Consumed by `app.js` |
| `/assets/*` | Media files | Logos, interaction GIFs, demo videos | Referenced by paths in `projects.json` |

**`projects.json` — the one file you edit.** Its shape is the contract of the whole
site:

```json
[
  {
    "title": "TaskFlow",
    "logo": "assets/taskflow/logo.svg",
    "short": "A tiny Kanban board that syncs offline.",
    "full": "TaskFlow is a … (long description, can include \n line breaks).",
    "gif": "assets/taskflow/demo.gif",
    "video": "https://www.youtube.com/embed/XXXX",
    "github": "https://github.com/you/taskflow"
  }
]
```

Rules that keep editing trivial: every media field is **optional** — omit `gif`,
`video`, or `github` and `app.js` simply doesn't render that piece. `video` accepts
either a local file path or an embed URL. Order in the file = order on the page.

> **Chose JSON over Markdown files-per-project:** Markdown-per-project reads nicely
> but needs a parser/bundler to turn into HTML — another dependency. A single JSON
> array is editable by hand, needs zero tooling, and `fetch()` + `JSON.parse` is
> built into the browser. If long-form prose in JSON ever feels cramped, §11 notes
> the Markdown upgrade path.

## 6. Data & storage

**No database. No object storage service. No cache tier.**

| "Store" | Type | Concrete choice | Holds | Why this and not a DB |
|---------|------|-----------------|-------|-----------------------|
| `projects.json` | Flat file (document-ish) | A JSON file in the repo | All project content, ordered | The dataset is a dozen records, read-only at runtime, edited by one human. A database would add a server to run and a query layer to write for data you can see in one screen of text. A file is the right shape. |
| `/assets` | Files | Static files in the repo, served by the CDN | Logos, GIFs, demo videos | These are immutable blobs referenced by URL. The CDN serves them directly with caching for free; S3/object storage would be the same idea with an extra account and bill for a few MB. |

The CDN edge cache **is** the only "cache," and it's automatic — static hosts cache
your files globally with zero configuration. That's why the scale requirement needs
no design work: a static file behind a CDN already scales far past anything a
portfolio will ever see.

Keep total media lean to honor "as light as possible": compress GIFs (or better,
use short muted MP4/WebM loops, which are dramatically smaller than GIFs), keep logos
as SVG where possible, and lazy-load below-the-fold media (§8).

## 7. Communication & integration

There is no service-to-service communication because there is one deliverable and no
services. The only "integration" is the browser fetching static assets:

- **Page load:** browser requests `index.html`, `styles.css`, `app.js` from the CDN
  (plain HTTP GET, cached at the edge).
- **Content load:** `app.js` does one `fetch('projects.json')` and renders the grid.
- **Media:** `<img>`/`<video>`/`<iframe>` load from `/assets` or an embed host on
  demand.
- **No API gateway, no BFF, no auth, no tokens** — nothing is protected because
  everything is public, read-only, static content.

> **Note on the one JS-render caveat:** because cards are drawn by `app.js` from
> JSON, the project section isn't in the initial HTML — a minor SEO/no-JS gap. The
> *about* header (your name, bio, links — the part that matters most for search and
> link previews) is hard-coded in `index.html`, so it's always crawlable. If you ever
> want the project cards pre-rendered into the HTML too, that's the trigger to adopt
> Astro (§11) — it would emit the same cards as static HTML at build time.

## 8. Frontend

**Committed stack: no framework. Hand-written HTML5, modern CSS, and a single small
vanilla-JavaScript file (~1 file, no bundler).**

- **Rendering strategy: static, served as-is, with client-side hydration of the
  project grid only.** The header is static HTML (good for SEO and instant first
  paint); the grid is populated by a tiny script from `projects.json`. There is no
  SSR server and no build step — "static" here literally means the files you wrote
  are the files served.

  > **Chose static + a sprinkle of JS over a SPA (React/Vue) or an SSG:** a SPA
  > framework would ship 40–150 KB of runtime to render what is essentially a
  > document — a bad trade against "as light as possible." Plain static ships only
  > your own bytes.

- **State management:** none needed. The only UI state is "which card is expanded,"
  held in a single variable / a CSS class toggle. No store, no reactivity library.

- **Layout:** CSS Grid with `grid-template-columns: repeat(3, 1fr)` on desktop,
  collapsing to 2 then 1 column via a couple of media queries (or
  `repeat(auto-fill, minmax(280px, 1fr))` for automatic responsiveness). The expand
  interaction is a CSS `max-height`/`grid-row` transition toggled by a class — smooth
  and JS-light.

- **Theme ("light colors"):** define the palette as CSS custom properties at
  `:root` (e.g. `--bg`, `--surface`, `--text`, `--accent`). Changing the whole look
  is then editing ~5 lines — part of "very easy to edit."

- **How it talks to the backend:** there is no backend. It reads one static JSON file.

- **Performance touches** (to earn "as light as possible"): lazy-load GIFs/videos
  with `loading="lazy"`; prefer looping muted `<video>` over GIF; inline the small
  CSS/JS or keep them as 2 cached files; no web fonts unless you want one (system
  font stack is free and instant).

## 9. Cross-cutting concerns

Proportional to a static personal site — most of this is "not applicable," which is
itself a feature of the design.

- **Auth & authz:** none. All content is public and read-only.
- **Observability:** no server to monitor. For visitor stats, use a lightweight,
  privacy-friendly, script-only analytics (e.g. Cloudflare Web Analytics or Plausible)
  — a single `<script>` tag, still no backend of your own. Optional.
- **Deployment & infra:** the repo *is* the artifact. Point a free static host at it:
  **GitHub Pages** (natural if the code lives on GitHub), **Cloudflare Pages**, or
  **Netlify** — each auto-deploys on `git push`, gives HTTPS and a global CDN for
  free, and supports a custom domain. Pick one; I'd default to **GitHub Pages** for a
  developer portfolio since your code is likely already on GitHub. No containers, no
  orchestration, no cloud account beyond the host.
- **Security:** attack surface is nearly nil (no inputs, no DB, no auth). Just serve
  over HTTPS (automatic) and, if you like, add a basic Content-Security-Policy header
  via the host's config.
- **Backups / versioning:** Git history is your backup and your rollback.

## 10. Key flows

**Flow A — Visitor loads the page and expands a project**

```mermaid
sequenceDiagram
    participant B as Browser
    participant CDN as Static host / CDN
    participant J as app.js

    B->>CDN: GET index.html, styles.css, app.js
    CDN-->>B: static files (edge-cached)
    Note over B: About/header renders instantly (static HTML)
    J->>CDN: fetch projects.json
    CDN-->>J: JSON array of projects
    J->>B: render 3-per-row grid of cards (logo + short desc)
    B->>B: user clicks a card
    B->>B: toggle "expanded" class → CSS animates open
    Note over B: full text shows; GIF/video lazy-load now
    B->>CDN: GET assets/…/demo.gif (only on expand)
    CDN-->>B: media (edge-cached)
```

**Flow B — You add a new project (the edit experience)**

```mermaid
sequenceDiagram
    participant You
    participant Repo as Local files
    participant Host as Static host

    You->>Repo: drop logo/gif into /assets/newproj/
    You->>Repo: append one object to projects.json
    You->>Repo: git commit && git push
    Repo->>Host: webhook triggers auto-deploy
    Host-->>You: live in ~30s, no build config touched
```

Flow B is the whole "very easy to edit" promise made concrete: one folder, one JSON
object, one push.

## 11. Trade-offs, risks & alternatives considered

**What this design is deliberately bad at (and why that's fine here):**
- **Non-technical editing.** Editing JSON assumes you're comfortable in a text
  editor. For *you* (a developer) that's ideal; for a non-coder it wouldn't be. If a
  non-technical person ever needs to edit it, that's the trigger for a git-based CMS
  (Decap/Netlify CMS) or a headed SSG — not now.
- **Project cards aren't in the initial HTML** (they're JS-rendered), a small SEO/
  no-JS compromise. Mitigated by keeping the important bio/links static (§7).
- **Rich long-form content in JSON** is a bit awkward for very long descriptions
  (escaping, line breaks).

**Top risks:**
- **Media bloat** silently making the site heavy — the one thing that can violate
  "as light as possible." Mitigation: compress, prefer WebM/MP4 over GIF, lazy-load,
  and consider embedding long demo videos from YouTube/Vimeo instead of self-hosting.
- **Bit-rot of the JSON contract** if fields are added ad hoc. Mitigation: keep the
  documented shape in §5 as the source of truth; treat missing fields as optional.

**Alternatives considered and rejected:**
- **Astro / Eleventy / Hugo (static-site generator):** the strongest alternative.
  Gives real templating, Markdown content, and pre-rendered HTML for the cards (fixes
  the SEO caveat), while still deploying as static files. Rejected *for now* only
  because it adds Node + a build step, cutting against "as light as possible." **This
  is the clean upgrade path**: if the site grows to many projects, multiple pages
  (blog, per-project pages), or you want Markdown, move to Astro — the same
  `projects` data and assets carry straight over, and Astro ships ~0 KB JS by default.
- **React/Next.js SPA:** rejected — ships a framework runtime to render a document;
  wrong weight class for a portfolio.
- **A backend + database (Go/Postgres, a headless CMS with an API):** rejected —
  there is no concurrent write load, no shared state, and no scale to justify a
  server. It would be infrastructure to maintain for content that fits in one file.
- **Contact form:** if wanted later, use a form-as-a-service (Formspree/Basin) via a
  plain `<form action=…>` — keeps the site static, no backend introduced.

## 12. Build order

**MVP slice (build first — a working site in one sitting):**
1. `index.html` with the static header: your name, centered bio/experience text, and
   the social links (LinkedIn/GitHub/…).
2. `styles.css` with the light theme via CSS variables and the responsive 3-column
   grid.
3. `projects.json` with **2–3 real projects** (short + full text, logo, one GIF).
4. `app.js`: `fetch` the JSON, render cards, wire up click-to-expand (CSS class
   toggle).
5. Deploy: push to a repo, enable GitHub Pages (or Cloudflare/Netlify). Site is live.

**Then layer in (in order of payoff):**
6. Expand animation polish + lazy-loading of GIFs/videos.
7. Demo-video support (local `<video>` or embedded iframe), rendered only when the
   `video` field is present.
8. Mobile breakpoints (3 → 2 → 1 column) and a11y pass (keyboard-expandable cards,
   alt text).
9. Optional: privacy-friendly analytics snippet; custom domain.

**Where the design will need to change as it grows:** the moment you want *multiple
pages*, *per-project permalink URLs*, *a blog*, or *Markdown authoring* — or you
simply have enough projects that pre-rendered HTML matters for SEO — graduate the
project from plain static to **Astro**. Nothing else in the design changes: same
light theme, same content model, same free static hosting. Until then, staying plain
is the right, lightest call.
```