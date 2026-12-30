#!/usr/bin/env node
/*
  Astradmit: builds the Resources pages (articles and videos) from Markdown files.

  Input : content/posts/*.md           (one file per post; files starting with _ are ignored)
  Output: site/resources/<slug>.html   (one page per post)
          site/resources.html          (Knowledge Hub, page 1)
          site/resources/<education>/<cluster>.html (category pages)
          site/resources/search.html   (noindex search)
          site/resources/page-N.html   (list pages 2, 3, ...)
          site/feed.xml, site/sitemap.xml, site/llms.txt (updated)

  Uses only Node.js built-in modules. Runs automatically in GitHub Actions before every deploy.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMastersCatalogue } from './masters-catalogue.mjs';

const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');
const OUT_DIR = path.join(SITE, 'resources');
const PAGE_SIZE = 6;
const MASTERS_DIR = path.join(ROOT, 'content', 'masters');
// Education pathways are configured here; add a second pathway when it launches.
const PATHWAYS = {
  'mba-masters': { title: "MBA / Master's", clusters: {
    'planning-career-strategy': ['Planning & Career Strategy', 'Clarify career goals, degree choices and application timelines.', 'M3 17l6-6 4 4 8-9 M15 6h6v6'],
    'profile-evaluation-development': ['Profile Evaluation & Development', 'Assess your readiness, identify gaps and strengthen your candidacy.', 'M4 20V10h4v10 M10 20V6h4v14 M16 20V3h4v17'],
    'test-preparation': ['GMAT, GRE & Test Preparation', 'Choose the right test and plan your preparation.', 'M4 4h16v16H4z M8 9h8 M8 13h8 M8 17h4'],
    'school-selection-roi-scholarships': ['School Selection, ROI & Scholarships', 'Choose suitable schools, evaluate return on investment and explore funding.', 'M3 9l9-5 9 5z M5 11v8 M10 11v8 M14 11v8 M19 11v8 M3 21h18'],
    'essays-application-materials': ['Essays & Application Materials', 'Develop your application narrative, essays, CV and recommendations.', 'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6'],
    'interviews-admission-outcomes': ['Interviews & Admission Outcomes', 'Prepare for interviews and navigate admission decisions and next steps.', 'M3 4h18v13H9l-6 4z M8 9h8 M8 13h5']
  }}
};
const DEFAULT_PATHWAY = 'mba-masters';
const clusterHref = (education, cluster, n = 1) => `/resources/${education}/${cluster}${n === 1 ? '' : '/page-' + n}.html`;
const searchHref = education => education === DEFAULT_PATHWAY ? '/resources/search.html' : `/resources/${education}/search.html`;
const allHref = (education, n = 1) => education === DEFAULT_PATHWAY ? (n === 1 ? '/resources.html' : `/resources/page-${n}.html`) : clusterHref(education, 'all', n);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const errors = [], warnings = [];
const fail = (file, msg) => errors.push({ file, msg });
const warn = (file, msg) => warnings.push({ file, msg });
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const rssDate = (iso) => new Date(`${iso}T09:00:00+05:30`).toUTCString();
const read = (p) => fs.readFileSync(p, 'utf8');

// ------------------------------------------------------------------ site shell (taken from resources.html)
const resourcesPath = path.join(SITE, 'resources.html');
if (!fs.existsSync(resourcesPath)) { console.error('site/resources.html not found'); process.exit(1); }
const resourcesSrc = read(resourcesPath);
const block = (name) => { const m = resourcesSrc.match(new RegExp(`<!--${name}:START-->[\\s\\S]*?<!--${name}:END-->`)); if (!m) { console.error(`Marker ${name} missing in site/resources.html`); process.exit(1); } return m[0]; };
const absolutize = (html) => html.replace(/\b(href|src)="(?!https?:|\/|#|mailto:|tel:|data:)([^"]+)"/g, '$1="/$2"');
const GA = block('GA');
const HEADER = absolutize(block('HEADER')).replace('<a href="/resources.html">', '<a href="/resources.html" aria-current="page">');
const FOOTER = absolutize(block('FOOTER'));
// Preserve the original full-width resource sections on the main Knowledge Hub page.
const RESOURCE_EXTRAS = absolutize(block('RESOURCE-EXTRAS'));
const ORIGIN = (resourcesSrc.match(/<link rel="canonical" href="(https?:\/\/[^"\/]+)\/resources\.html"/) || [])[1];
if (!ORIGIN) { console.error('Could not read the website address from site/resources.html (canonical link)'); process.exit(1); }
const ORG_ID = `${ORIGIN}/#organization`, PERSON_ID = `${ORIGIN}/about.html#priyanka-khandelwal`;
const DEFAULT_IMG = `${ORIGIN}/assets/img/og-image.png`;
const FOUNDER_NAME = 'Priyanka Khandelwal';
const BOOK = (HEADER.match(/class="btn btn-gold" href="([^"]+)"/) || [])[1] || '/contact.html';
const BOOK_ATTR = /^https?:/.test(BOOK) ? ' target="_blank" rel="noopener"' : '';

function shell({ title, desc, canonical, ogType = 'website', ogImage = DEFAULT_IMG, robots = 'index, follow, max-image-preview:large', schema = [], body, extraMeta = '', masters = false, authorName = FOUNDER_NAME }) {
  const ld = schema.map((o) => `<script type="application/ld+json">${JSON.stringify(o, null, 1)}</script>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${GA}
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="${robots}">
<meta name="author" content="${esc(authorName)}">
<meta name="theme-color" content="#1E3A8A">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg"><link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="Astradmit resources" href="/feed.xml">
<meta property="og:type" content="${ogType}"><meta property="og:site_name" content="Astradmit"><meta property="og:locale" content="en_IN"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}"><meta property="og:image" content="${ogImage}">${extraMeta}
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${ogImage}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/${masters ? 'masters.css' : 'style.css'}">
<script>document.documentElement.className='js';</script>
${ld}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${HEADER}
<main id="main">
${body}
</main>
${FOOTER}
<script src="/assets/js/main.js" defer></script>
${masters ? '<button id="back-top" class="back-top" hidden aria-label="Back to top">↑</button><script src="/assets/js/masters.js" defer></script>' : ''}
</body>
</html>
`;
}

// ------------------------------------------------------------------ Markdown (small, safe subset)
function inline(text) {
  const codes = [];
  let t = text.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  t = esc(t);
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, src) => `<img src="${/^(https?:|\/)/.test(src) ? src : '/' + src}" alt="${alt}" loading="lazy" decoding="async">`);
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, label, url) => {
    const ext = /^https?:\/\//.test(url);
    const href = ext || /^(\/|#|mailto:|tel:)/.test(url) ? url : '/' + url;
    return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  t = t.replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>').replace(/(^|[^_\w])_([^_\s][^_]*?)_(?!_)/g, '$1<em>$2</em>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[Number(i)])}</code>`);
}

function ytId(v) {
  if (!v) return null;
  const s = String(v).trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
function videoFrame(id, title, image) {
  const img = image ? `<img src="${esc(normPath(image))}" alt="" loading="lazy" decoding="async">` : '';
  return `<div class="video-frame" data-yt="${id}" data-title="${esc(title)}">${img}<button type="button" aria-label="Play video: ${esc(title)}"><span><span class="play">${PLAY}</span><span>Play video</span></span></button></div>
<p class="meta"><a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">Watch on YouTube</a></p>`;
}
const normPath = (p) => (/^(https?:|\/)/.test(p) ? p : '/' + p);

function markdown(src, title) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  const isBlank = (l) => /^\s*$/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }
    // fenced code
    if (/^```/.test(line)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    // youtube shortcode
    const yt = line.match(/^\{\{\s*youtube\s+(\S+)\s*\}\}\s*$/i);
    if (yt) { const id = ytId(yt[1]); out.push(id ? videoFrame(id, title) : `<p><em>Video link not recognised.</em></p>`); i++; continue; }
    // raw html block
    if (/^<[a-zA-Z!]/.test(line)) { const buf = []; while (i < lines.length && !isBlank(lines[i])) buf.push(lines[i++]); out.push(buf.join('\n')); continue; }
    // headings (# and ## become h2 so each page keeps a single h1)
    const h = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) { const lvl = h[1].length <= 2 ? 2 : h[1].length === 3 ? 3 : 4; out.push(`<h${lvl}>${inline(h[2])}</h${lvl}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
    // blockquote
    if (/^>/.test(line)) { const buf = []; while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${markdown(buf.join('\n'), title)}</blockquote>`); continue; }
    // lists
    const ul = /^\s*[-*+]\s+/, ol = /^\s*\d+[.)]\s+/;
    if (ul.test(line) || ol.test(line)) {
      const ordered = ol.test(line), re = ordered ? ol : ul, items = [];
      while (i < lines.length && !isBlank(lines[i]) && (re.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
        if (re.test(lines[i])) items.push(lines[i].replace(re, '')); else items[items.length - 1] += ' ' + lines[i].trim();
        i++;
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    // paragraph
    const buf = [];
    while (i < lines.length && !isBlank(lines[i]) && !/^(#{1,6}\s|```|>|\s*[-*+]\s|\s*\d+[.)]\s|\{\{)/.test(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { buf.push(lines[i++]); }
    const only = buf.length === 1 && buf[0].match(/^!\[[^\]]*\]\([^)]+\)$/);
    out.push(only ? `<figure>${inline(buf[0])}</figure>` : `<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

// ------------------------------------------------------------------ read posts
function parseFront(text, file) {
  const m = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) { fail(file, 'The file must start with a block of details between two lines of three dashes (---).'); return null; }
  const meta = {};
  for (const ln of m[1].split('\n')) {
    if (!ln.trim() || ln.trim().startsWith('#')) continue;
    const k = ln.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
    if (!k) { fail(file, `Could not read this line in the details block: "${ln}". Each line must look like  name: value`); continue; }
    let v = k[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    meta[k[1].toLowerCase()] = v;
  }
  return { meta, body: m[2] };
}

const posts = [];
const mastersPosts = [];
if (fs.existsSync(POSTS_DIR)) {
  const slugs = new Map();
  for (const f of fs.readdirSync(POSTS_DIR).sort()) {
    if (!f.endsWith('.md') || f.startsWith('_')) continue;
    const rel = `content/posts/${f}`;
    const parsed = parseFront(read(path.join(POSTS_DIR, f)), rel);
    if (!parsed) continue;
    const { meta, body } = parsed;
    if (/^(true|yes)$/i.test(meta.draft || '')) { console.log(`Skipping draft: ${f}`); continue; }
    const before = errors.length;
    const type = (meta.type || 'article').toLowerCase();
    if (!['article', 'video'].includes(type)) fail(rel, 'type must be "article" or "video".');
    if (!meta.title) fail(rel, 'Missing title.');
    if (!meta.summary) fail(rel, 'Missing summary (one or two sentences).');
    if (!meta.date || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date) || isNaN(Date.parse(meta.date))) fail(rel, 'date must look like 2026-11-14 (year-month-day).');
    const yid = type === 'video' ? ytId(meta.youtube) : null;
    if (type === 'video' && !yid) fail(rel, 'A video post needs  youtube: <link or 11-character video ID>.');
    if (meta.image && !/^https?:/.test(meta.image) && !fs.existsSync(path.join(SITE, meta.image.replace(/^\//, '')))) fail(rel, `Image not found: ${meta.image}. Upload the picture to the site/assets/img/ folder first.`);
    if (errors.length > before) continue;
    const slug = (meta.slug || f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '')).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug) { fail(rel, 'Could not make a web address from the file name.'); continue; }
    if (slugs.has(slug)) { fail(rel, `Two posts would use the same web address (${slug}). Rename one file. The other is ${slugs.get(slug)}.`); continue; }
    if (slug === 'search' || /^page-\d+$/.test(slug)) { fail(rel, `Reserved Knowledge Hub slug: ${slug}`); continue; }
    slugs.set(slug, rel);
    if (meta.layout === 'masters-guide') {
      if (['index', 'guides'].includes(slug)) { fail(rel, 'Reserved Master’s guide slug.'); continue; }
      mastersPosts.push({file:f, rel, slug, type:'article', title:meta.title, date:meta.date, updated:meta.updated && /^\d{4}-\d{2}-\d{2}$/.test(meta.updated) ? meta.updated : meta.date, summary:meta.summary, seoTitle:meta.seo_title || meta.title, metaDescription:meta.meta_description || meta.summary, image:meta.image || '', tags:(meta.tags || '').split(',').map(t=>t.trim()).filter(Boolean), author:meta.author || 'Astradmit', body});
      continue;
    }
    const education = meta.education || DEFAULT_PATHWAY;
    const cluster = meta.cluster || '';
    if (!Object.hasOwn(PATHWAYS, education)) { fail(rel, `Unknown education pathway: ${education}`); continue; }
    if (cluster && !Object.hasOwn(PATHWAYS[education].clusters, cluster)) { fail(rel, `Unknown knowledge cluster: ${cluster}`); continue; }
    if (!cluster) warn(rel, 'Missing cluster; post stays visible in All articles. Add cluster metadata to classify it.');
    const seoTitle = meta.seo_title || meta.title;
    if (seoTitle.length > 62) warn(rel, `SEO title is ${seoTitle.length} characters. Search results usually show about 60, so consider shortening it.`);
    if (meta.summary.length > 160) warn(rel, `Summary is ${meta.summary.length} characters. About 150 to 160 is ideal for search results.`);
    const tags = (meta.tags || '').replace(/^\[|\]$/g, '').split(',').map((t) => t.trim()).filter(Boolean);
    posts.push({ file: f, rel, slug, type, education, cluster, title: meta.title, seoTitle, date: meta.date, updated: meta.updated && /^\d{4}-\d{2}-\d{2}$/.test(meta.updated) ? meta.updated : meta.date,
      summary: meta.summary, image: meta.image || '', yid, tags, author: meta.author || FOUNDER_NAME, body });
  }
}
if (errors.length) {
  for (const e of errors) console.error(`::error file=${e.file}::${e.msg}`);
  console.error(`\nBuild stopped: ${errors.length} problem(s) found. Fix the file(s) above and commit again.`);
  process.exit(1);
}
for (const w of warnings) console.log(`::warning file=${w.file}::${w.msg}`);
posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.file < b.file ? 1 : -1));
// Derive the catalogue from published guide bodies and the academic-domain map.
// Validate the complete catalogue and homepage markers before regenerating any pages.
const catalogue = createMastersCatalogue(JSON.parse(read(path.join(MASTERS_DIR, 'catalogue.json'))), mastersPosts);
const homePath = path.join(SITE, 'index.html');
const updatedHome = catalogue.homepage(read(homePath));
const masterTemplate = file => catalogue.render(read(path.join(MASTERS_DIR, file)));
fs.writeFileSync(homePath, updatedHome);


// ------------------------------------------------------------------ pages
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
const masterHref = p => `/resources/masters/${p.slug}.html`;
const url = (p) => `${ORIGIN}/resources/${p.slug}.html`;
const guideURL = p => ORIGIN+masterHref(p);
const allPosts = [...mastersPosts, ...posts].sort((a,b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
const publicURL = p => mastersPosts.includes(p) ? guideURL(p) : url(p);
const imgAbs = (p) => (p.image ? (/^https?:/.test(p.image) ? p.image : ORIGIN + normPath(p.image)) : DEFAULT_IMG);

function card(p) {
  const isVideo = p.type === 'video';
  const thumb = p.image ? `<img src="${esc(normPath(p.image))}" alt="" loading="lazy" decoding="async">` : (isVideo ? PLAY : '');
  return `<article class="post-card"><a class="thumb" href="/resources/${p.slug}.html" tabindex="-1" aria-hidden="true">${thumb}</a><div class="pc-body"><div class="meta"><span class="badge${isVideo ? ' video' : ''}">${isVideo ? 'Video' : 'Article'}</span><time datetime="${p.date}">${fmtDate(p.date)}</time></div><h3><a href="/resources/${p.slug}.html">${esc(p.title)}</a></h3><p>${esc(p.summary)}</p><a class="more" href="/resources/${p.slug}.html">${isVideo ? 'Watch now' : 'Read article'}</a></div></article>`;
}
const indexableListings = [];
const hero = (crumbs, h1, lead) => `<section class="page-hero"><div class="container"><p class="crumbs">${crumbs}</p><h1>${h1}</h1>${lead}</div></section>`;
const CTA = `<section class="cta-band"><div class="container reveal"><h2>Want help turning this into a plan?</h2><p>Book a free 15-minute Consultation and we will look at your profile, goals and timeline together.</p><a class="btn btn-gold" href="${BOOK}"${BOOK_ATTR}>Book a free 15-minute Consultation</a></div></section>`;
const hubIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
function sidebar(education, cluster, search = false) {
  const links = Object.entries(PATHWAYS[education].clusters).map(([id, [title, , icon]]) => `<a href="${clusterHref(education,id)}"${!search && cluster === id ? ' aria-current="page"' : ''}>${hubIcon(icon)}<span>${esc(title)}</span></a>`).join('');
  const all = `<a href="${allHref(education)}"${!search && !cluster ? ' aria-current="page"' : ''}>${hubIcon('M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z')}<span>All articles</span></a>`;
  return `<aside class="hub-sidebar"><h2>Browse resources</h2><nav aria-label="Knowledge clusters" class="hub-clusters">${all}${links}</nav></aside>`;
}
function pager(n, total, href) {
  if (total <= 1) return '';
  const parts = [];
  if (n > 1) parts.push(`<a href="${href(n - 1)}" rel="prev">Newer</a>`);
  for (let k = 1; k <= total; k++) {
    if (k !== 1 && k !== total && Math.abs(k-n)>2) { if (k===2 || k===total-1) parts.push('<span aria-hidden="true">…</span>'); continue; }
    parts.push(k === n ? `<span aria-current="page">${k}</span>` : `<a href="${href(k)}">${k}</a>`);
  }
  if (n < total) parts.push(`<a href="${href(n + 1)}" rel="next">Older</a>`);
  return `<nav class="pager" aria-label="Resources pages">${parts.join('')}</nav>`;
}
function hubBody(education, cluster, heading, description, listing, search = false, mainPage = false) {
  const pathway = PATHWAYS[education];
  const links = Object.entries(PATHWAYS).map(([id, p]) => `<a href="${allHref(id)}"${id===education?' aria-current="page"':''}>${esc(p.title)}</a>`).join('');
  const options = `<option value="">All articles</option>` + Object.entries(pathway.clusters).map(([id,[title]])=>`<option value="${id}"${id===cluster?' selected':''}>${esc(title)}</option>`).join('');
  return hero('<a href="/index.html">Home</a> / <a href="/resources.html">Resources</a>' + (cluster ? ' / '+esc(heading) : ''), 'Astradmit Knowledge Hub', '<p class="lead">Practical, honest guidance at every stage of your admissions journey.</p>') +
    `<section class="hub-section"${mainPage ? ' id="admissions-guidance"' : ''}><div class="container">${mainPage ? read(path.join(MASTERS_DIR, 'jump-nav.html')) : ''}<p class="kicker">Explore by topic</p>${Object.keys(PATHWAYS).length>1?`<nav class="hub-pathways" aria-label="Education pathways">${links}</nav>`:''}<h2>${esc(pathway.title)}</h2><p class="hub-intro">Find the guidance you need, wherever you are in your journey.</p><div class="hub-layout">${sidebar(education,cluster,search)}<div class="hub-results"><form class="hub-search" action="${searchHref(education)}" method="get" role="search"><label class="sr-only" for="hub-query">Search guides and articles</label><input type="search" name="q" id="hub-query" placeholder="Search guides and articles…" required><input type="hidden" name="education" value="${education}"><button class="btn btn-gold" type="submit">Search</button></form><div class="hub-mobile"><label for="hub-category">Browse by topic</label><select id="hub-category" data-education="${education}" data-all="${allHref(education)}">${options}</select></div><h2 class="hub-heading">${esc(heading)}</h2><p class="hub-intro">${esc(description)}</p>${listing}</div></div></div></section><script src="/assets/js/knowledge-hub.js" defer></script>`;
}
function breadcrumbs(canonical, title, education, cluster) {
  const list = [{name:'Home',item:ORIGIN+'/'},{name:'Knowledge Hub',item:ORIGIN+'/resources.html'}];
  if (canonical !== ORIGIN+'/resources.html') {
    if (cluster && canonical !== ORIGIN+clusterHref(education,cluster)) list.push({name:PATHWAYS[education].clusters[cluster][0],item:ORIGIN+clusterHref(education,cluster)});
    list.push({name:title,item:canonical});
  }
  return {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:list.map((x,i)=>({'@type':'ListItem',position:i+1,...x}))};
}
function writePage(href, html) { const dest=path.join(SITE,href); fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.writeFileSync(dest,html); }
let listCount = 0;
for (const [education, pathway] of Object.entries(PATHWAYS)) {
  for (const cluster of ['', ...Object.keys(pathway.clusters)]) {
    const matches=posts.filter(p=>p.education===education && (!cluster || p.cluster===cluster));
    const [heading, description] = cluster ? pathway.clusters[cluster] : ['All articles', `Explore ${pathway.title} admissions guides on career planning, profile evaluation, tests, school selection, applications and interviews.`];
    const total=Math.max(1, Math.ceil(matches.length/PAGE_SIZE));
    const href=n=>cluster?clusterHref(education,cluster,n):allHref(education,n);
    for(let n=1;n<=total;n++) {
      const slice=matches.slice((n-1)*PAGE_SIZE,n*PAGE_SIZE);
      const canonical=ORIGIN+href(n);
      const title=(cluster ? heading : (n===1 && education===DEFAULT_PATHWAY?'Knowledge Hub – MBA & Master’s Guides':pathway.title+' Resources'))+(n>1?' – Page '+n:'');
      const listing=(slice.length?`<div class="post-grid">${slice.map(card).join('')}</div>`:'<div class="empty">New guides are being prepared for this topic. <a href="'+allHref(education)+'">Browse all articles</a>.</div>')+pager(n,total,href);
      const schema=[{'@context':'https://schema.org','@type':'CollectionPage',name:title,description,url:canonical,isPartOf:{'@id':ORIGIN+'/#website'},publisher:{'@id':ORG_ID},mainEntity:{'@type':'ItemList',itemListElement:slice.map((p,i)=>({'@type':'ListItem',position:(n-1)*PAGE_SIZE+i+1,url:url(p),name:p.title}))}},breadcrumbs(canonical,title,education,cluster)];
      writePage(href(n),shell({title:title+' | Astradmit',desc:description+(href(n)==='/resources.html'?' Also explore short videos, a free application tracker and official test information.':n>1?' Page '+n+'.':''),canonical,robots:matches.length || !cluster?'index, follow, max-image-preview:large':'noindex, follow',schema,body:hubBody(education,cluster,heading+(n>1?' – Page '+n:''),description,listing,false,href(n)==='/resources.html')+(href(n)==='/resources.html' ? masterTemplate('resources-section.html')+RESOURCE_EXTRAS : '')}));
      if (matches.length && href(n)!=='/resources.html') indexableListings.push({href:href(n),updated:matches.map(p=>p.updated).sort().at(-1)});
      listCount++;
    }
  }
}
// Search is a separate noindex page; its static cards remain useful without JS.
// Each pathway has its own search page and static article cards.
for (const education of Object.keys(PATHWAYS)) {
const searchListing = `<p id="hub-search-status" role="status" aria-live="polite"></p><div class="post-grid" id="hub-search-results">${posts.filter(p=>p.education===education).map(p=>`<div class="hub-search-card" data-education="${esc(p.education)}" data-search="${esc([p.title,p.summary,...p.tags,p.cluster ? PATHWAYS[p.education].clusters[p.cluster][0] : ''].join(' '))}">${card(p)}</div>`).join('')}</div><nav class="pager" id="hub-search-pager" aria-label="Search results pages"></nav><noscript><p>JavaScript is required to filter search results. Browse the categories to find relevant guides.</p></noscript>`;
writePage(searchHref(education),shell({title:'Search the Knowledge Hub | Astradmit',desc:'Search Astradmit admissions guides.',canonical:ORIGIN+searchHref(education),robots:'noindex, follow',body:hubBody(education,'','Search results','Search by article title, description or topic.',searchListing,true)}));
}

// post pages
posts.forEach((p, idx) => {
  const newer = posts[idx - 1], older = posts[idx + 1];
  const related = posts.filter(x => x.slug !== p.slug && x.education === p.education && p.cluster && x.cluster === p.cluster).slice(0,3);
  const words = p.body.split(/\s+/).filter(Boolean).length, mins = Math.max(1, Math.round(words / 200));
  const bodyHtml = markdown(p.body, p.title);
  const isVideo = p.type === 'video';
  const crumbs = `<a href="/index.html">Home</a> / <a href="/resources.html">Resources</a> / ${p.cluster ? `<a href="${clusterHref(p.education,p.cluster)}">${esc(PATHWAYS[p.education].clusters[p.cluster][0])}</a> / ` : ''}${esc(p.title)}`;
  const metaLine = `<p class="meta" style="color:#B8C4DD"><span class="badge${isVideo ? ' video' : ''}">${isVideo ? 'Video' : 'Article'}</span><time datetime="${p.date}">${fmtDate(p.date)}</time><span>By ${esc(p.author)}</span>${isVideo ? '' : `<span>${mins} min read</span>`}</p>`;
  const nav = (newer || older) ? `<nav class="post-nav" aria-label="More posts">${older ? `<a href="/resources/${older.slug}.html" rel="prev"><small>Older</small>${esc(older.title)}</a>` : '<span></span>'}${newer ? `<a href="/resources/${newer.slug}.html" rel="next"><small>Newer</small>${esc(newer.title)}</a>` : '<span></span>'}</nav>` : '';
  const body = hero(crumbs, esc(p.title), metaLine)
    + `<section><div class="container"><article class="post">
${isVideo ? videoFrame(p.yid, p.title, p.image) : (p.image ? `<img src="${esc(normPath(p.image))}" alt="${esc(p.title)}" width="1200" height="630" class="post-hero-img" decoding="async">` : '')}
<p class="quick"><strong>In short:</strong> ${esc(p.summary)}</p>
<div class="post-body">
${bodyHtml}
</div>
${p.tags.length ? `<p class="meta" style="margin-top:2em">Topics: ${p.tags.map(esc).join(', ')}</p>` : ''}
${p.cluster ? `<p><a class="btn btn-outline" href="${clusterHref(p.education,p.cluster)}">Explore more: ${esc(PATHWAYS[p.education].clusters[p.cluster][0])}</a></p>` : ''}
${related.length ? `<section class="hub-related"><h2>Related articles</h2><ul>${related.map(x=>`<li><a href="/resources/${x.slug}.html">${esc(x.title)}</a></li>`).join('')}</ul></section>` : ''}
${nav}
</article></div></section>` + CTA;
  const author = { '@type': 'Person', '@id': PERSON_ID, name: p.author, url: `${ORIGIN}/about.html` };
  const publisher = { '@type': 'Organization', '@id': ORG_ID, name: 'Astradmit', logo: { '@type': 'ImageObject', url: `${ORIGIN}/assets/img/logo.svg` } };
  const posting = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.summary, image: [imgAbs(p)], datePublished: `${p.date}T09:00:00+05:30`,
    dateModified: `${p.updated}T09:00:00+05:30`, author, publisher, mainEntityOfPage: { '@type': 'WebPage', '@id': url(p) }, inLanguage: 'en', ...(p.tags.length ? { keywords: p.tags.join(', ') } : {}) };
  const schema = [posting];
  if (isVideo) schema.push({ '@context': 'https://schema.org', '@type': 'VideoObject', name: p.title, description: p.summary, thumbnailUrl: [imgAbs(p)], uploadDate: `${p.date}T09:00:00+05:30`,
    embedUrl: `https://www.youtube.com/embed/${p.yid}`, url: url(p), publisher, author });
  schema.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${ORIGIN}/` }, { '@type': 'ListItem', position: 2, name: 'Resources', item: `${ORIGIN}/resources.html` }, ...(p.cluster ? [{ '@type': 'ListItem', position: 3, name: PATHWAYS[p.education].clusters[p.cluster][0], item: ORIGIN+clusterHref(p.education,p.cluster) }] : []), { '@type': 'ListItem', position: p.cluster ? 4 : 3, name: p.title, item: url(p) }] });
  const extra = `<meta property="article:published_time" content="${p.date}"><meta property="article:modified_time" content="${p.updated}"><meta property="article:author" content="${esc(p.author)}">`;
  fs.writeFileSync(path.join(OUT_DIR, `${p.slug}.html`), shell({ title: `${p.seoTitle} | Astradmit`, desc: p.summary, canonical: url(p), ogType: 'article', ogImage: imgAbs(p), schema, body, extraMeta: extra }));
});

// ------------------------------------------------------------------ Master's programme guides (approved content in content/posts)
const masterHome = '/resources/masters/index.html';
const masterIndex = '/resources/masters/guides.html';
const masterLatest = mastersPosts.map(p => p.updated).sort().at(-1);
const masterListings = [];
const masterCrumbs = (canonical, title) => ({'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
  {name:'Home',item:ORIGIN+'/'},{name:'Knowledge Hub',item:ORIGIN+'/resources.html'},
  {name:'Master’s programme guides',item:ORIGIN+masterHome},
  ...(canonical===ORIGIN+masterHome?[]:[{name:title,item:canonical}])
].map((x,i)=>({'@type':'ListItem',position:i+1,...x}))});
if (mastersPosts.length) {
  for (const [file, href, title, desc] of [
    ['index.html', masterHome, 'Find your Master’s programme', 'Explore Master’s degrees by academic domain, compare university options and find admissions guides for your goals.'],
    ['guides.html', masterIndex, 'All Master’s programme guides', 'Browse Master’s programme guides covering degree options, eligibility, university comparisons and career pathways.']
  ]) {
    const canonical=ORIGIN+href;
    const schema=[{'@context':'https://schema.org','@type':'CollectionPage',name:title,description:desc,url:canonical,isPartOf:{'@id':ORIGIN+'/#website'},publisher:{'@id':ORG_ID},mainEntity:{'@type':'ItemList',itemListElement:mastersPosts.map((p,i)=>({'@type':'ListItem',position:i+1,url:guideURL(p),name:p.title}))}},masterCrumbs(canonical,title)];
    writePage(href,shell({title:title+' | Astradmit',desc,canonical,schema,masters:true,authorName:'Astradmit',body:masterTemplate(file)}));
    masterListings.push({href,updated:masterLatest});
  }
  for (const p of mastersPosts) {
    const canonical=guideURL(p);
    const publisher={'@type':'Organization','@id':ORG_ID,name:'Astradmit',logo:{'@type':'ImageObject',url:ORIGIN+'/assets/img/logo.svg'}};
    const schema=[{'@context':'https://schema.org','@type':'Article',headline:p.title,description:p.summary,image:[imgAbs(p)],datePublished:p.date,dateModified:p.updated,author:{'@type':'Organization','@id':ORG_ID,name:'Astradmit'},publisher,mainEntityOfPage:{'@type':'WebPage','@id':canonical},inLanguage:'en'},masterCrumbs(canonical,p.title)];
    writePage(masterHref(p),shell({title:p.seoTitle+' | Astradmit',desc:p.metaDescription,canonical,ogType:'article',ogImage:imgAbs(p),schema,masters:true,authorName:'Astradmit',body:catalogue.posts.get(p.slug).body,extraMeta:`<meta property="article:published_time" content="${p.date}"><meta property="article:modified_time" content="${p.updated}">`}));
  }
}

// ------------------------------------------------------------------ feed, sitemap, llms.txt
const feedItems = allPosts.slice(0, 30).map((p) => `  <item><title>${esc(p.title)}</title><link>${publicURL(p)}</link><guid isPermaLink="true">${publicURL(p)}</guid><pubDate>${rssDate(p.date)}</pubDate><description>${esc(p.summary)}</description>${p.tags.map((t) => `<category>${esc(t)}</category>`).join('')}</item>`).join('\n');
fs.writeFileSync(path.join(SITE, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
  <title>Astradmit: articles and videos</title><link>${ORIGIN}/resources.html</link><atom:link href="${ORIGIN}/feed.xml" rel="self" type="application/rss+xml"/>
  <description>Practical, honest guidance for MBA and Master's applicants from Astradmit.</description><language>en</language>
${feedItems}
</channel></rss>
`);

const smPath = path.join(SITE, 'sitemap.xml');
if (fs.existsSync(smPath)) {
  let sm = read(smPath).replace(/\s*<url><loc>[^<]*\/resources\/[^<]*<\/loc>[^]*?<\/url>/g, '');
  const latest = allPosts.length ? allPosts.map(p=>p.updated).sort().at(-1) : null;
  if (latest) sm = sm.replace(/(<loc>[^<]*\/resources\.html<\/loc><lastmod>)[^<]*/, `$1${latest}`);
  const add = [...posts.map((p) => `  <url><loc>${url(p)}</loc><lastmod>${p.updated}</lastmod></url>`), ...mastersPosts.map(p=>`  <url><loc>${guideURL(p)}</loc><lastmod>${p.updated}</lastmod></url>`), ...[...indexableListings,...masterListings].map(x=>`  <url><loc>${ORIGIN}${x.href}</loc><lastmod>${x.updated}</lastmod></url>`)].join('\n');
  fs.writeFileSync(smPath, sm.replace('</urlset>', `${add ? add + '\n' : ''}</urlset>`));
}
const llmsPath = path.join(SITE, 'llms.txt');
if (fs.existsSync(llmsPath) && posts.length) {
  const base = read(llmsPath).replace(/\n## (?:Knowledge clusters|Articles and videos)[\s\S]*$/, '\n');
  fs.writeFileSync(llmsPath, `${base.trimEnd()}\n\n## Knowledge clusters\n${indexableListings.filter(x=>!x.href.includes('/page-') && !/\/page-\d+\.html$/.test(x.href)).map(x=>{const parts=x.href.split('/');const id=parts.at(-1).replace('.html','');return PATHWAYS[parts[2]]?.clusters[id] ? `- [${PATHWAYS[parts[2]].clusters[id][0]}](${ORIGIN}${x.href}): ${PATHWAYS[parts[2]].clusters[id][1]}` : '';}).filter(Boolean).join('\n')}\n\n## Articles and videos\n${posts.map((p) => `- [${p.title}](${url(p)}): ${p.summary}`).join('\n')}\n\n## Master’s programme guides\n- [Programme Explorer](${ORIGIN}${masterHome})\n- [All programme guides](${ORIGIN}${masterIndex})\n${mastersPosts.map(p=>`- [${p.title}](${guideURL(p)}): ${p.summary}`).join('\n')}\n`);
}
console.log(`Resources built: ${posts.length} admissions post(s), ${mastersPosts.length} Master’s guide(s), ${listCount} admissions list page(s), ${masterListings.length} Master’s directory page(s).`);
