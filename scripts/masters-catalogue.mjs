// Generate the catalogue from published Master’s guide HTML and the domain map.
// The existing guide layout uses one award-card per distinct degree title, with
// the first table cell listing a university. No network or browser JS is needed.
const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',eacute:'é'};
const plain = value => value.replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
  if (entity.startsWith('#')) {
    const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match;
  }
  return entities[entity.toLowerCase()] ?? match;
}).replace(/\s+/g, ' ').trim();
const rows = html => [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)];
const tbody = html => [...html.matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/g)].map(m => m[1]).join('');
// Count distinct displayed degree titles globally, without merging guide links or
// dropping university examples. A title may appear in multiple pathways.
const degreeKey = title => title.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const distinctDegrees = guides => new Set(guides.flatMap(g => g.degrees.map(d => d.key))).size;
const href = slug => `/resources/masters/${slug}.html`;
const validId = id => typeof id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
const plural = (n, singular) => `${n} ${singular}${n === 1 ? '' : 's'}`;
const icon = d => `<span class="family-icon"><svg aria-hidden="true" fill="none" height="25" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="25"><path d="${esc(d)}"></path></svg></span>`;

function guideData(post) {
  const cards = [...post.body.matchAll(/<details\b([^>]*\bclass="award-card"[^>]*)>([\s\S]*?)<\/details>/g)];
  const cardStarts = [...post.body.matchAll(/<details\b[^>]*\bclass="award-card"[^>]*>/g)].length;
  if (!cards.length || cards.length !== cardStarts) throw new Error(`${post.rel}: missing or malformed award-card degree catalogue`);
  const anchors = new Set();
  const degrees = cards.map(([, attrs, body]) => {
    const id = attrs.match(/\bid="([^"]+)"/)?.[1];
    const title = plain(body.match(/<summary\b[^>]*>\s*<span\b[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '');
    if (!id || !validId(id) || !id.startsWith(post.slug + '-degree-') || !title || anchors.has(id)) {
      throw new Error(`${post.rel}: missing, invalid or duplicate degree card ID/title (${id ?? 'no ID'})`);
    }
    anchors.add(id);
    const universities = rows(tbody(body)).map(([, tr]) => {
      const name = plain(tr.match(/<td\b[^>]*>([\s\S]*?)<\/td>/)?.[1] ?? '');
      if (!name) throw new Error(`${post.rel}: missing university in ${id}`);
      return name;
    });
    if (!universities.length) throw new Error(`${post.rel}: no university rows in ${id}`);
    return { id, title, key:degreeKey(title), universities, search:plain(body) };
  });
  const comparison = post.body.match(/<section\b[^>]*\bdata-nav="university-comparison"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  if (!comparison || !rows(tbody(comparison)).length) throw new Error(`${post.rel}: missing detailed university comparison`);
  // Keep displayed per-degree university counts and the At a glance count in sync.
  let i = 0;
  const body = post.body.replace(/<details\b([^>]*\bclass="award-card"[^>]*)>([\s\S]*?)<\/details>/g, (card) => {
    const n = degrees[i++].universities.length;
    return card.replace(/(<span class="award-meta">)\d+\s+(<span class="award-small">)universit(?:y|ies)(<\/span>)/,
      (_, start, label, end) => `${start}${n} ${label}${n === 1 ? 'university' : 'universities'}${end}`);
  }).replace(/>\d+ degree options?( →<\/a>)/, (_, tail) => `>${plural(degrees.length, 'degree option')}${tail}`);
  return {...post, body, degrees, examples: rows(tbody(comparison)).length};
}

/** Only published, non-draft guide posts (filtered by build-resources) are passed in. */
export function createMastersCatalogue(domainMap, publishedPosts) {
  if (!Array.isArray(domainMap)) throw new Error('content/masters/catalogue.json must contain an array of academic domains');
  const posts = new Map(publishedPosts.map(p => [p.slug, guideData(p)]));
  const assigned = new Set(), ids = new Set();
  const families = [];
  for (const family of domainMap) {
    if (!validId(family.id) || ids.has(family.id) || typeof family.label !== 'string' || !family.label.trim() ||
        typeof family.icon !== 'string' || !Array.isArray(family.guides)) {
      throw new Error(`Invalid or duplicate academic domain in catalogue.json: ${family.id}`);
    }
    ids.add(family.id);
    const guides = [];
    for (const entry of family.guides) {
      if (!validId(entry.slug) || typeof entry.label !== 'string' || !entry.label.trim() || assigned.has(entry.slug)) {
        throw new Error(`Invalid or duplicate programme-guide mapping in catalogue.json: ${entry.slug}`);
      }
      assigned.add(entry.slug);
      const post = posts.get(entry.slug);
      // Unpublished/draft/removed guide mappings do not create links or inflate counts.
      if (post) guides.push({...post, label:entry.label});
    }
    if (guides.length) families.push({...family, guides, degreeCount:distinctDegrees(guides)});
  }
  const unmapped = [...posts.keys()].filter(slug => !assigned.has(slug));
  if (unmapped.length) throw new Error(`Map each published Master’s guide to exactly one domain in catalogue.json: ${unmapped.join(', ')}`);
  const count = {domains:families.length, guides:posts.size, degrees:distinctDegrees([...posts.values()])};
  const description = family => `${plural(family.guides.length,'guide')} · ${plural(family.degreeCount,'degree option')}`;
  const familiesHTML = families.map(f => `<details class="family" data-family="${esc(f.id.toUpperCase())}" id="family-${esc(f.id)}"><summary>${icon(f.icon)}<span class="family-label"><strong>${esc(f.label)}</strong><small>${description(f)}</small></span><span aria-hidden="true" class="plus"></span></summary><div class="family-content">${f.guides.map(g => `<div class="pathway"><div class="path-head"><h3>${esc(g.label)}</h3><a class="inline-link" href="${href(g.slug)}">Read guide <span aria-hidden="true">→</span></a></div><ul class="course-list">${g.degrees.map(d => `<li class="course-link" data-degree-key="${esc(d.key)}" data-search="${esc([d.title,d.universities.join('; '),d.search,f.label,g.label].join(' ').toLowerCase())}"><a href="${href(g.slug)}#${esc(d.id)}"><span>${esc(d.title)}</span><span class="count">${d.universities.length} <span aria-hidden="true">›</span></span></a></li>`).join('')}</ul></div>`).join('')}</div></details>`).join('');
  const guideCards = families.flatMap(f => f.guides.map(g => `<a class="guide-index-card" data-search="${esc([g.title,g.summary,...(g.tags || []),f.label,g.label,...g.degrees.map(d=>d.title)].join(' ').toLowerCase())}" href="${href(g.slug)}">${icon(f.icon)}<span><small>${esc(f.label)}</small><strong>${esc(g.title)}</strong><span class="small muted">${plural(g.examples,'university example')}</span></span><span aria-hidden="true" class="arrow">›</span></a>`)).join('');
  const domainCards = families.map(f => `<a href="/resources/masters/index.html#family-${esc(f.id)}"><strong>${esc(f.label)}</strong><span>${description(f)}</span><b aria-hidden="true">›</b></a>`).join('');
  return {
    count, posts,
    render(template) {
      return template.replace(/\{\{MASTERS_(DOMAINS|GUIDES|DEGREES)\}\}/g, (_, key) => String(count[key.toLowerCase()]))
        .replace('<!--MASTERS:FAMILIES-->', familiesHTML)
        .replace('<!--MASTERS:GUIDE-CARDS-->', guideCards)
        .replace('<!--MASTERS:DOMAIN-CARDS-->', domainCards);
    },
    homepage(html) {
      for (const [key, n] of Object.entries(count)) {
        const marker = new RegExp(`(<strong data-master-count="${key}">)\\d+(</strong>)`, 'g');
        if ([...html.matchAll(marker)].length !== 1) throw new Error(`site/index.html must have exactly one data-master-count="${key}" marker`);
        html = html.replace(marker, (_, start, end) => `${start}${n}${end}`);
      }
      return html;
    }
  };
}
