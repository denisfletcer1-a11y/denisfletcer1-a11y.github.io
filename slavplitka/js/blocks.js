// Блоки из панели управления: текст, фото, документы, дилеры, видео.
// Используются на своих страницах (stranica.html) и в «Блоках на странице» любой страницы сайта (div[data-zone]).
(function () {
  'use strict';
  const SP = window.SP; if (!SP) return;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ext = u => (String(u).split('?')[0].split('.').pop() || '').toUpperCase();

  // ссылка на видео YouTube / Rutube / VK → адрес плеера для встраивания
  function videoEmbed(u) {
    u = String(u || '').trim(); let m;
    if ((m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(u))) return 'https://www.youtube.com/embed/' + m[1];
    if ((m = /rutube\.ru\/(?:video|play\/embed|shorts)\/([\da-f]{32})/i.exec(u))) return 'https://rutube.ru/play/embed/' + m[1];
    if ((m = /vk(?:video)?\.(?:com|ru)\/(?:.*?)(?:video|clip)(-?\d+)_(\d+)/.exec(u))) return 'https://vk.com/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2';
    return null;
  }
  const isVideoFile = u => /^data:video\//.test(u) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(u));

  function renderBlocks(blocks, fallbackAlt) {
    return (blocks || []).map(b => {
      const h = b.title ? `<h2>${esc(b.title)}</h2>` : '';
      if (b.t === 'text') return `<div class="prose cms-text">${SP.cleanHTML(b.html, true)}</div>`;
      if (b.t === 'photos') {
        const it = (b.items || []).filter(i => i.src); if (!it.length) return '';
        return `<section class="cms-photos">${h}<div class="cms-grid">${it.map(i =>
          `<figure data-zoom="${esc(i.src)}"><img src="${esc(i.src)}" alt="${esc(i.cap || fallbackAlt || '')}" loading="lazy">${i.cap ? `<figcaption>${esc(i.cap)}</figcaption>` : ''}</figure>`).join('')}</div></section>`;
      }
      if (b.t === 'files') {
        const it = (b.items || []).filter(i => i.url); if (!it.length) return '';
        return `<section class="cms-files">${h}<ul>${it.map(i =>
          `<li><a href="${esc(i.url)}" target="_blank" rel="noopener"><span class="cms-ext">${esc(ext(i.url))}</span><span>${esc(i.title || 'Документ')}</span></a></li>`).join('')}</ul></section>`;
      }
      if (b.t === 'dealers') {
        const it = (b.items || []).filter(i => i.name || i.zone); if (!it.length) return '';
        return `<section class="cms-dealers">${h}<div class="cms-dl">${it.map(i => {
          const tel = String(i.phone || '').replace(/[^\d+]/g, '').replace(/^8(?=\d{10}$)/, '+7');
          return `<div class="cms-dl-card">${i.zone ? `<span class="cms-dl-zone">${esc(i.zone)}</span>` : ''}<b>${esc(i.name)}</b>${i.phone ? `<a href="tel:${esc(tel)}">${esc(i.phone)}</a>` : ''}${i.note ? `<p>${esc(i.note)}</p>` : ''}</div>`;
        }).join('')}</div></section>`;
      }
      if (b.t === 'video') {
        const it = (b.items || []).filter(i => i.url && (videoEmbed(i.url) || isVideoFile(i.url))); if (!it.length) return '';
        return `<section class="cms-videos">${h}<div class="cms-vgrid">${it.map(i => {
          const e = videoEmbed(i.url);
          const player = e ? `<iframe src="${esc(e)}" title="${esc(i.cap || 'Видео')}" loading="lazy" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>`
            : `<video src="${esc(i.url)}" controls preload="metadata" playsinline></video>`;
          return `<figure class="cms-video"><div class="cms-vbox">${player}</div>${i.cap ? `<figcaption>${esc(i.cap)}</figcaption>` : ''}</figure>`;
        }).join('')}</div></section>`;
      }
      return '';
    }).join('');
  }

  // «Блоки на странице» — правятся в панели: «Страницы и документы» → «Блоки на страницах сайта»
  const ZONES = (SP.ADMIN && SP.ADMIN.zones && typeof SP.ADMIN.zones === 'object' && !Array.isArray(SP.ADMIN.zones)) ? SP.ADMIN.zones : (window.CMS_ZONES || {});
  document.querySelectorAll('[data-zone]').forEach(z => {
    const html = renderBlocks(ZONES[z.dataset.zone], document.title);
    z.innerHTML = html;
    if (SP.fixPriceLinks) SP.fixPriceLinks(z);
  });

  SP.renderBlocks = renderBlocks; SP.videoEmbed = videoEmbed; SP.isVideoFile = isVideoFile; SP.ZONES = ZONES;
})();
