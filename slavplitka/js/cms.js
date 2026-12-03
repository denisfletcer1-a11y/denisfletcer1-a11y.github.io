// Страница из панели управления: stranica.html?p=<адрес>. Блоки: текст, фото, документы.
(function () {
  'use strict';
  const SP = window.SP, $ = s => document.querySelector(s);
  const slug = new URLSearchParams(location.search).get('p') || '';
  const page = (SP.PAGES || []).find(p => p.slug === slug && !p.hidden);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  if (!page) {
    $('#cmsTitle').textContent = 'Страница не найдена';
    $('#cmsBody').innerHTML = '<p>Возможно, её убрали с сайта. <a href="index.html">На главную</a></p>';
    return;
  }
  document.title = page.title + ' — Славянская плитка';
  $('#cmsTitle').textContent = page.title;
  $('#cmsCrumb').textContent = page.title;
  if (page.lead) { $('#cmsLead').textContent = page.lead; $('#cmsLead').hidden = false; }
  const nav = document.querySelector(`.menu [data-nav="cms-${slug}"]`); if (nav) nav.classList.add('on');
  const ext = u => (String(u).split('?')[0].split('.').pop() || '').toUpperCase();
  const blocks = (page.blocks || []).map(b => {
    const h = b.title ? `<h2>${esc(b.title)}</h2>` : '';
    if (b.t === 'text') return `<div class="prose cms-text">${SP.cleanHTML(b.html, true)}</div>`;
    if (b.t === 'photos') return `<section class="cms-photos">${h}<div class="cms-grid">${(b.items || []).filter(i => i.src).map(i =>
      `<figure data-zoom="${esc(i.src)}"><img src="${esc(i.src)}" alt="${esc(i.cap || page.title)}" loading="lazy">${i.cap ? `<figcaption>${esc(i.cap)}</figcaption>` : ''}</figure>`).join('')}</div></section>`;
    if (b.t === 'files') return `<section class="cms-files">${h}<ul>${(b.items || []).filter(i => i.url).map(i =>
      `<li><a href="${esc(i.url)}" target="_blank" rel="noopener"><span class="cms-ext">${esc(ext(i.url))}</span><span>${esc(i.title || 'Документ')}</span></a></li>`).join('')}</ul></section>`;
    if (b.t === 'dealers') return `<section class="cms-dealers">${h}<div class="cms-dl">${(b.items || []).filter(i => i.name || i.zone).map(i => {
      const tel = String(i.phone || '').replace(/[^\d+]/g, '').replace(/^8(?=\d{10}$)/, '+7');
      return `<div class="cms-dl-card">${i.zone ? `<span class="cms-dl-zone">${esc(i.zone)}</span>` : ''}<b>${esc(i.name)}</b>${i.phone ? `<a href="tel:${esc(tel)}">${esc(i.phone)}</a>` : ''}${i.note ? `<p>${esc(i.note)}</p>` : ''}</div>`;
    }).join('')}</div></section>`;
    return '';
  });
  $('#cmsBody').innerHTML = blocks.join('');
  if (SP.fixPriceLinks) SP.fixPriceLinks($('#cmsBody'));
})();
