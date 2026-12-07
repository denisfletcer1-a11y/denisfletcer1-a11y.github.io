// Страница из панели управления: stranica.html?p=<адрес>. Блоки рисует js/blocks.js.
(function () {
  'use strict';
  const SP = window.SP, $ = s => document.querySelector(s);
  const slug = new URLSearchParams(location.search).get('p') || '';
  const page = (SP.PAGES || []).find(p => p.slug === slug && !p.hidden);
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
  $('#cmsBody').innerHTML = SP.renderBlocks(page.blocks, page.title);
  if (SP.fixPriceLinks) SP.fixPriceLinks($('#cmsBody'));
})();
