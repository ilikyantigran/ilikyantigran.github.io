// =========================================================
//  Portfolio renderer — reads projects.json, builds the grid,
//  and handles click-to-expand. No dependencies.
//  You should not need to edit this file to add projects;
//  edit projects.json instead.
// =========================================================

// Footer year
document.getElementById("year").textContent = new Date().getFullYear();

const grid = document.getElementById("projects");
const fallback = document.getElementById("projects-fallback");

let PROJECTS = [];       // loaded content
let currentCols = 0;     // how many columns are currently rendered

init();

async function init() {
  try {
    const res = await fetch("projects.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    PROJECTS = await res.json();
    render();
    window.addEventListener("resize", onResize);
  } catch (err) {
    console.error("Failed to load projects.json:", err);
    grid.hidden = true;
    fallback.hidden = false;
  }
}

// 3 columns on desktop, 2 on tablet, 1 on phone.
function columnCount() {
  const w = window.innerWidth;
  return w > 900 ? 3 : w > 580 ? 2 : 1;
}

// Build N independent column stacks and deal projects across them
// round-robin: with 3 cols → 1st,4th,7th left · 2nd,5th,8th middle · 3rd,6th,9th right.
function render() {
  const n = columnCount();
  currentCols = n;
  grid.innerHTML = "";

  const cols = [];
  for (let i = 0; i < n; i++) {
    const col = document.createElement("div");
    col.className = "col";
    grid.appendChild(col);
    cols.push(col);
  }

  PROJECTS.forEach((p, i) => cols[i % n].appendChild(buildCard(p, i)));
}

// Only re-render when the number of columns actually changes (breakpoint cross).
let resizeTimer;
function onResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (columnCount() !== currentCols) render();
  }, 150);
}

function buildCard(p, index) {
  const card = document.createElement("article");
  card.className = "card";
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-expanded", "false");

  // ---- head (always visible): logo + title + short desc ----
  const head = document.createElement("div");
  head.className = "card-head";

  if (p.logo) {
    const logo = document.createElement("img");
    logo.className = "card-logo";
    logo.src = p.logo;
    logo.alt = `${p.title} logo`;
    logo.loading = "lazy";
    head.appendChild(logo);
  }

  const headText = document.createElement("div");
  headText.innerHTML = `
    <h3 class="card-title"></h3>
    <p class="card-short"></p>`;
  headText.querySelector(".card-title").textContent = p.title || "Untitled";
  headText.querySelector(".card-short").textContent = p.short || "";
  head.appendChild(headText);
  card.appendChild(head);

  // ---- detail (revealed on expand) ----
  const detail = document.createElement("div");
  detail.className = "card-detail";
  const inner = document.createElement("div");
  inner.className = "card-detail-inner";

  if (p.full) {
    const full = document.createElement("p");
    full.className = "card-full";
    full.textContent = p.full;         // white-space: pre-line honors \n
    inner.appendChild(full);
  }

  // media: GIF/image and/or video. Built lazily on first open.
  const media = document.createElement("div");
  media.className = "card-media-slot";
  inner.appendChild(media);

  if (p.github) {
    const links = document.createElement("p");
    links.className = "card-links";
    const a = document.createElement("a");
    a.href = p.github;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "View on GitHub →";
    links.appendChild(a);
    inner.appendChild(links);
  }

  detail.appendChild(inner);
  card.appendChild(detail);

  // ---- interaction ----
  const toggle = () => toggleCard(card, p, media);
  card.addEventListener("click", toggle);
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle();
    }
  });

  return card;
}

function toggleCard(card, p, mediaSlot) {
  // Each card toggles independently — opening one never collapses or
  // shifts another, so a column's neighbours are left untouched.
  const opening = !card.classList.contains("open");
  card.classList.toggle("open", opening);
  card.setAttribute("aria-expanded", String(opening));

  // Lazily insert heavy media only the first time the card opens
  if (opening && !mediaSlot.dataset.loaded) {
    mediaSlot.appendChild(buildMedia(p));
    mediaSlot.dataset.loaded = "true";
  }
}

function buildMedia(p) {
  const frag = document.createDocumentFragment();

  if (p.gif) {
    const img = document.createElement("img");
    img.className = "card-media";
    img.src = p.gif;
    img.alt = `${p.title} demo`;
    img.loading = "lazy";
    frag.appendChild(img);
  }

  if (p.video) {
    const wrap = document.createElement("div");
    wrap.className = "card-media";
    if (/\.(mp4|webm|ogg)$/i.test(p.video)) {
      // local video file → <video>
      const v = document.createElement("video");
      v.src = p.video;
      v.controls = true;
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      wrap.appendChild(v);
    } else {
      // embed URL (YouTube/Vimeo) → <iframe>
      const f = document.createElement("iframe");
      f.src = p.video;
      f.loading = "lazy";
      f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      f.allowFullscreen = true;
      f.title = `${p.title} demo video`;
      wrap.appendChild(f);
    }
    frag.appendChild(wrap);
  }

  return frag;
}
