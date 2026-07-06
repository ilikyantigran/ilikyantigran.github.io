# Portfolio Site

A light, static portfolio. No framework, no build step, no backend — just HTML, CSS,
and one small vanilla-JS file. All content lives in `projects.json` and your header
text in `index.html`.

## Files

| File | What it is | Do you edit it? |
|------|-----------|-----------------|
| `index.html` | Page + your about/header text & social links | ✅ yes — edit the header |
| `projects.json` | **Your projects** (the main content) | ✅ yes — add/edit projects here |
| `assets/` | Logos, GIFs, demo videos | ✅ drop media here |
| `styles.css` | Theme & layout (colors at the top) | optional — tweak `:root` variables |
| `app.js` | Renders the grid; handles expand | ❌ no need to touch |

## Add or edit a project

1. Drop the project's logo (and optional GIF/video) into `assets/`.
2. Add an object to `projects.json`:

```json
{
  "title": "My Project",
  "logo": "assets/myproject/logo.svg",
  "short": "One-line description shown on the card.",
  "full": "Long description.\n\nUse \\n\\n for paragraph breaks.",
  "gif": "assets/myproject/demo.gif",
  "video": "https://www.youtube.com/embed/VIDEO_ID",
  "github": "https://github.com/you/myproject"
}
```

Every field except `title` is optional — leave `gif`, `video`, or `github` as `""`
and that piece simply won't render. Order in the file = order on the page.

- **`video`** accepts either a local file (`assets/…/demo.mp4` → `<video>`) or an
  embed URL from YouTube/Vimeo (use the `/embed/` form → `<iframe>`).
- Prefer short muted **MP4/WebM** loops over GIFs — far smaller.

## Change the look

Edit the variables at the top of `styles.css` (`--bg`, `--accent`, `--text`, …).
That restyles the whole site.

## Run locally

The site uses `fetch()` for `projects.json`, which browsers block on `file://`.
Serve it over HTTP:

```bash
python3 -m http.server 4321
# open http://localhost:4321
```

## Deploy (free)

It's static files, so any static host works. Easiest options:

- **GitHub Pages** — push to a repo, Settings → Pages → deploy from branch. Done.
- **Cloudflare Pages** / **Netlify** — connect the repo (or drag-and-drop the folder);
  auto-deploys on every push. No build command needed.
