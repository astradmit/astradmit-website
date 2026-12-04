(() => {
  'use strict';
  const picker = document.getElementById('hub-category');
  if (picker) picker.addEventListener('change', () => {
    const id = picker.value;
    location.href = id ? `/resources/${picker.dataset.education}/${id}.html` : picker.dataset.all;
  });
  const results = document.getElementById('hub-search-results');
  if (!results) return;
  const params = new URLSearchParams(location.search);
  const query = (params.get('q') || '').trim();
  const education = document.querySelector('.hub-search input[name=education]').value;
  const field = document.getElementById('hub-query');
  field.value = query;
  const normalize = text => text.toLocaleLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const cards = [...results.querySelectorAll('.hub-search-card')];
  const matches = cards.filter(card => card.dataset.education === education && terms.every(term => normalize(card.dataset.search).includes(term)));
  const status = document.getElementById('hub-search-status');
  const pager = document.getElementById('hub-search-pager');
  const size = 9;
  const total = Math.max(1, Math.ceil(matches.length / size));
  function show(page) {
    const visible = new Set(matches.slice((page - 1) * size, page * size));
    cards.forEach(card => { card.hidden = !visible.has(card); });
    status.textContent = matches.length ? `${matches.length} matching resource${matches.length === 1 ? '' : 's'}${query ? ` for “${query}”` : ''}. Page ${page} of ${total}.` : `No matching resources${query ? ` for “${query}”` : ''}. Try another keyword or browse a topic.`;
    pager.replaceChildren();
    if (total <= 1) return;
    for (let n = 1; n <= total; n++) {
      if (n !== 1 && n !== total && Math.abs(n-page)>2) continue;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn btn-outline'; btn.textContent = n;
      if (n === page) { btn.setAttribute('aria-current', 'page'); btn.disabled = true; }
      btn.addEventListener('click', () => { show(n); status.setAttribute('tabindex','-1'); status.focus(); });
      pager.append(btn);
    }
  }
  show(1);
})();
