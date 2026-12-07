// Панель управления: «Цвета плитки», «Страницы и документы», «Оформление», кнопка «Править страницы сайта».
(function () {
  'use strict';
  const C = window.ADM_CTX; if (!C) return;
  const { ADM, save, toast, show, esc, SP } = C;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const clone = o => JSON.parse(JSON.stringify(o));
  const GROUPS = ['Серый', 'Красный, коричневый, чёрный, зелёный', 'Жёлтый, оранжевый', 'Белый', 'Колормикс'];
  const readFile = f => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(f); });
  function shrink(file, max) {
    return new Promise((ok, fail) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let d = c.toDataURL('image/webp', 0.82);
        if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', 0.85);
        ok(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(); };
      img.src = url;
    });
  }

  // ---------- «Править страницы сайта» ----------
  $('#admEditSite').addEventListener('click', () => {
    try { localStorage.setItem('sp-edit', '1'); } catch (e) {}
    location.href = 'index.html';
  });

  // ---------- «Цвета плитки» ----------
  const swatch = hex => (hex.length > 1 ? `linear-gradient(135deg,${hex.join(',')})` : hex[0]);
  function colorsData() {
    ADM.colors = ADM.colors && typeof ADM.colors === 'object' && !Array.isArray(ADM.colors) ? ADM.colors : {};
    if (!ADM.colors.edits || Array.isArray(ADM.colors.edits)) ADM.colors.edits = {};   // PHP отдаёт пустой объект как []
    if (!Array.isArray(ADM.colors.added)) ADM.colors.added = [];
    return ADM.colors;
  }
  const isAddedColor = id => colorsData().added.some(c => c.id === id);
  function patchColor(id, patch) {
    const d = colorsData(), c = SP.COLORS.find(x => x.id === id); if (!c) return;
    Object.assign(c, patch);
    const a = d.added.find(x => x.id === id);
    if (a) Object.assign(a, patch); else d.edits[id] = Object.assign(d.edits[id] || {}, patch);
    save(); toast('Цвет сохранён');
  }
  function renderColors() {
    $('#clrGroup').innerHTML = GROUPS.map((g, i) => `<option value="${i}">${g}</option>`).join('');
    $('#clrTable').innerHTML = '<thead><tr><th>Образец</th><th>Название</th><th>Цвет</th><th>Цена как у группы</th><th>Фото поверхности</th><th></th></tr></thead><tbody>' +
      SP.COLORS.map(c => `<tr data-id="${esc(c.id)}">
        <td><i class="clr-sw" style="background:${esc(swatch(c.hex))}"></i></td>
        <td><input data-f="name" value="${esc(c.name)}" aria-label="Название цвета"></td>
        <td><input type="color" data-f="hex" value="${esc(c.hex[0])}" aria-label="Образец цвета">${c.hex.length > 1 ? '<small class="adm-note">меняется первый оттенок</small>' : ''}</td>
        <td><select data-f="g" aria-label="Ценовая группа">${GROUPS.map((g, i) => `<option value="${i}" ${+c.g === i ? 'selected' : ''}>${g}</option>`).join('')}</select></td>
        <td class="clr-tex">${c.tex ? `<img src="${esc(c.tex)}" alt="">` : '<span class="adm-note">нет — рисуется цветом</span>'}<label class="btn btn-line btn-sm">Заменить фото<input type="file" accept="image/*" data-f="tex" hidden></label></td>
        <td>${isAddedColor(c.id) ? '<button class="adm-x" type="button" data-f="del" title="Удалить цвет">×</button>' : ''}</td></tr>`).join('') + '</tbody>';
  }
  $('#clrTable').addEventListener('change', async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const id = tr.dataset.id, f = e.target.dataset.f, c = SP.COLORS.find(x => x.id === id);
    if (f === 'name') { const v = e.target.value.trim(); if (v) patchColor(id, { name: v }); }
    if (f === 'hex') { const hex = c.hex.slice(); hex[0] = e.target.value; patchColor(id, { hex }); tr.querySelector('.clr-sw').style.background = swatch(hex); }
    if (f === 'g') patchColor(id, { g: +e.target.value });
    if (f === 'tex' && e.target.files[0]) {
      try { const d = await shrink(e.target.files[0], 1024); patchColor(id, { tex: d }); renderColors(); }
      catch (er) { toast('Не удалось открыть фото'); }
    }
  });
  $('#clrTable').addEventListener('click', e => {
    const b = e.target.closest('[data-f=del]'); if (!b) return;
    const id = b.closest('tr').dataset.id;
    if (!confirm('Удалить этот цвет с сайта?')) return;
    const d = colorsData(); d.added = d.added.filter(c => c.id !== id);
    const i = SP.COLORS.findIndex(c => c.id === id); if (i >= 0) SP.COLORS.splice(i, 1);
    save(); renderColors(); toast('Цвет удалён');
  });
  $('#clrAdd').addEventListener('click', () => {
    const name = $('#clrName').value.trim(); if (!name) return toast('Укажите название цвета');
    const c = { id: 'c-' + Date.now().toString(36), name, hex: [$('#clrHex').value], g: +$('#clrGroup').value };
    colorsData().added.push(c); SP.COLORS.push(clone(c));
    save(); $('#clrName').value = ''; renderColors();
    toast('Цвет добавлен. Отметьте его в карточках товаров, у которых он есть.');
  });

  // ---------- «Оформление» ----------
  const DEF = { acc: '#9a5132', bg: '#f6f2ec' };
  const PRESETS = [['Терракота (исходный)', '#9a5132', '#f6f2ec'], ['Зелёный', '#3f6b45', '#f3f4ef'], ['Синий', '#2f5d8a', '#f2f4f7'], ['Графит', '#3b3f45', '#f3f3f1'], ['Бордовый', '#7a2e35', '#f7f1ef']];
  function themePreview() {
    const a = $('#thAcc').value, b = $('#thBg').value, p = $('#thPreview');
    p.style.background = b; p.querySelector('.th-btn').style.background = a; p.querySelector('a').style.color = a;
  }
  function renderTheme() {
    const t = ADM.theme || {};
    $('#thAcc').value = t.acc || DEF.acc; $('#thBg').value = t.bg || DEF.bg;
    $('#thPresets').innerHTML = PRESETS.map(([n, a, b]) => `<button type="button" class="th-pre" data-a="${a}" data-b="${b}"><i style="background:${a}"></i><i style="background:${b}"></i>${n}</button>`).join('');
    themePreview();
    const st = ADM.settings || {};
    $('#swOn').checked = st.SWITCH !== false; $('#swUrl').value = st.OLD_URL || 'https://slavplitka.ru/';
  }
  $('#swSave').addEventListener('click', () => {
    let url = $('#swUrl').value.trim(); if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    ADM.settings = Object.assign({}, ADM.settings || {}, { SWITCH: $('#swOn').checked, OLD_URL: url || 'https://slavplitka.ru/' });
    save(); toast($('#swOn').checked ? 'Переключатель включён' : 'Переключатель скрыт');
  });
  $('#thAcc').addEventListener('input', themePreview); $('#thBg').addEventListener('input', themePreview);
  $('#thPresets').addEventListener('click', e => { const b = e.target.closest('.th-pre'); if (!b) return; $('#thAcc').value = b.dataset.a; $('#thBg').value = b.dataset.b; themePreview(); });
  $('#thSave').addEventListener('click', () => { ADM.theme = { acc: $('#thAcc').value, bg: $('#thBg').value }; save(); toast('Оформление сохранено. Откройте сайт, чтобы посмотреть.'); });
  $('#thReset').addEventListener('click', () => { ADM.theme = null; save(); renderTheme(); toast('Вернули исходные цвета'); });

  // ---------- «Страницы и документы» ----------
  const PLACES = { footer: 'Ссылка внизу сайта', header: 'Ссылка в верхнем меню', none: 'Только по прямой ссылке' };
  const pages = () => { if (!Array.isArray(ADM.pages)) ADM.pages = clone(window.CMS_PAGES || []); return ADM.pages; };
  const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  const slugify = s => s.toLowerCase().split('').map(ch => TR[ch] ?? ch).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'stranica';
  function renderPages() {
    const P = pages();
    $('#pgList').innerHTML = P.map((p, i) => `<div class="adm-card pg-row" data-i="${i}">
      <div class="pg-main"><b>${esc(p.title)}</b><span class="adm-note">stranica.html?p=${esc(p.slug)}${p.hidden ? ' · скрыта' : ''}</span></div>
      <select data-act="place" aria-label="Где ссылка">${Object.entries(PLACES).map(([k, v]) => `<option value="${k}" ${(p.place || 'none') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label class="adm-inline"><input type="checkbox" data-act="vis" ${p.hidden ? '' : 'checked'}> На сайте</label>
      <div class="pg-btns"><button class="btn btn-main btn-sm" type="button" data-act="edit">Изменить</button><a class="btn btn-line btn-sm" href="stranica.html?p=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">Открыть ↗</a>
      <button class="adm-x" type="button" data-act="up" title="Выше">↑</button><button class="adm-x" type="button" data-act="down" title="Ниже">↓</button><button class="adm-x" type="button" data-act="del" title="Удалить страницу">×</button></div></div>`).join('');
  }
  $('#pgList').addEventListener('change', e => {
    const row = e.target.closest('[data-i]'); if (!row) return; const p = pages()[+row.dataset.i];
    if (e.target.dataset.act === 'place') { p.place = e.target.value; if (p.place === 'header') toast('В верхнем меню мало места: лучше не больше одной такой страницы.'); }
    if (e.target.dataset.act === 'vis') p.hidden = !e.target.checked;
    save(); renderPages(); toast('Сохранено');
  });
  $('#pgList').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'), row = e.target.closest('[data-i]'); if (!b || !row) return;
    const P = pages(), i = +row.dataset.i;
    if (b.dataset.act === 'edit') return openPage(i);
    if (b.dataset.act === 'up' && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
    else if (b.dataset.act === 'down' && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
    else if (b.dataset.act === 'del') { if (!confirm(`Удалить страницу «${P[i].title}»? Вернуть её будет нельзя.`)) return; P.splice(i, 1); }
    else return;
    save(); renderPages();
  });
  $('#pgNew').addEventListener('click', () => {
    const title = prompt('Название новой страницы, например: «Акции» или «Наши объекты»'); if (!title || !title.trim()) return;
    const P = pages(); let slug = slugify(title.trim()), n = 2; while (P.some(p => p.slug === slug)) slug = slugify(title) + '-' + n++;
    P.push({ slug, title: title.trim(), place: 'footer', lead: '', blocks: [{ t: 'text', html: '<p>Текст страницы.</p>' }] });
    save(); openPage(P.length - 1);
  });

  // ----- редактор страницы -----
  let curI = -1, cur = null;
  function openPage(i) {
    curZone = null; curI = i; cur = clone(pages()[i]);
    $('#pgTitleH').textContent = cur.title;
    renderPage(); show('page');
    $$('.adm-nav button').forEach(b => b.classList.toggle('on', b.dataset.sec === 'pages'));
  }
  const ext = u => (String(u).split('?')[0].split('.').pop() || '').slice(0, 5).toUpperCase();
  const fileExt = u => String(u).startsWith('data:') ? (/name=([^;]*)/.exec(u) ? decodeURIComponent(/name=([^;]*)/.exec(u)[1]).split('.').pop().toUpperCase() : 'ФАЙЛ') : ext(u);
  function blockHTML(b, k) {
    const head = n => `<div class="pb-head"><b>${n}</b><span><button class="adm-x" type="button" data-b="up" title="Выше">↑</button><button class="adm-x" type="button" data-b="down" title="Ниже">↓</button><button class="adm-x" type="button" data-b="del" title="Удалить блок">×</button></span></div>`;
    if (b.t === 'text') return `<div class="adm-card pb" data-k="${k}">${head('Текст')}
      <div class="pb-tools"><button type="button" data-cmd="bold"><b>Ж</b></button><button type="button" data-cmd="italic"><i>К</i></button><button type="button" data-cmd="h3">Подзаголовок</button><button type="button" data-cmd="p">Обычный текст</button><button type="button" data-cmd="insertUnorderedList">• Список</button><button type="button" data-cmd="link">Ссылка</button></div>
      <div class="pb-text prose" contenteditable="true">${SP.cleanHTML(b.html, true)}</div></div>`;
    if (b.t === 'photos') return `<div class="adm-card pb" data-k="${k}">${head('Фото')}
      <label>Заголовок над фото (можно оставить пустым)<input data-f="title" value="${esc(b.title || '')}"></label>
      <div class="pb-photos">${(b.items || []).map((it, j) => `<div class="pb-ph" data-j="${j}"><img src="${esc(it.src)}" alt=""><input data-f="cap" value="${esc(it.cap || '')}" placeholder="Подпись"><span><button class="adm-x" type="button" data-p="left" title="Левее">←</button><button class="adm-x" type="button" data-p="right" title="Правее">→</button><button class="adm-x" type="button" data-p="del" title="Убрать фото">×</button></span></div>`).join('')}
      <label class="adm-ph add"><input type="file" accept="image/*" multiple data-f="addph"><span>+ Добавить фото</span></label></div></div>`;
    if (b.t === 'files') return `<div class="adm-card pb" data-k="${k}">${head('Документы')}
      <label>Заголовок списка<input data-f="title" value="${esc(b.title || '')}" placeholder="Например: Сертификаты"></label>
      <div class="pb-files">${(b.items || []).map((it, j) => `<div class="pb-file" data-j="${j}"><span class="cms-ext">${esc(fileExt(it.url))}</span><input data-f="ftitle" value="${esc(it.title || '')}" placeholder="Название документа">${String(it.url).startsWith('data:') ? '<span class="adm-note">новый файл</span>' : `<a href="${esc(it.url)}" target="_blank" rel="noopener">открыть</a>`}
        <label class="btn btn-line btn-sm">Заменить<input type="file" data-f="refile" hidden></label><span><button class="adm-x" type="button" data-p="up" title="Выше">↑</button><button class="adm-x" type="button" data-p="down" title="Ниже">↓</button><button class="adm-x" type="button" data-p="del" title="Убрать документ">×</button></span></div>`).join('')}</div>
      <label class="btn btn-line btn-sm pb-addfile">+ Добавить документы<input type="file" multiple data-f="addfile" hidden></label>
      <p class="adm-note">Подойдёт любой документ до 40 МБ: PDF, Word, Excel, презентации, OpenOffice, RTF, текст, сканы (JPG, PNG, TIFF, DjVu), архивы ZIP, RAR, 7z. Можно выбрать сразу несколько файлов.</p></div>`;
    if (b.t === 'video') return `<div class="adm-card pb" data-k="${k}">${head('Видео')}
      <label>Заголовок над видео (можно оставить пустым)<input data-f="title" value="${esc(b.title || '')}" placeholder="Например: Видео о заводе"></label>
      <div class="pb-vlist">${(b.items || []).map((it, j) => `<div class="pb-vid" data-j="${j}">
        <span class="pb-vsrc" title="${esc(String(it.url).startsWith('data:') ? 'новый файл' : it.url)}">${String(it.url).startsWith('data:') ? '🎞 новый видеофайл' : SP.videoEmbed && SP.videoEmbed(it.url) ? '▶ ' + esc(it.url) : '🎞 ' + esc(String(it.url).split('/').pop())}</span>
        <input data-f="vcap" value="${esc(it.cap || '')}" placeholder="Подпись под видео">
        <span><button class="adm-x" type="button" data-p="up" title="Выше">↑</button><button class="adm-x" type="button" data-p="down" title="Ниже">↓</button><button class="adm-x" type="button" data-p="del" title="Убрать видео">×</button></span></div>`).join('') || '<p class="adm-note">Видео пока нет — добавьте ссылку или файл.</p>'}</div>
      <div class="pb-vadd"><button class="btn btn-main btn-sm" type="button" data-f="addvidurl">+ Видео по ссылке (YouTube, Rutube, VK)</button><label class="btn btn-line btn-sm">+ Загрузить видеофайл (MP4, до 40 МБ)<input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" data-f="addvidfile" hidden></label></div>
      <p class="adm-note">Большие ролики лучше загрузить на Rutube, VK или YouTube и вставить сюда ссылку — так сайт работает быстрее.</p></div>`;
    if (b.t === 'dealers') return `<div class="adm-card pb" data-k="${k}">${head('Дилеры / контакты')}
      <label>Заголовок над списком (можно оставить пустым)<input data-f="title" value="${esc(b.title || '')}"></label>
      <div class="pb-dl">${(b.items || []).map((it, j) => `<div class="pb-dl-row" data-j="${j}">
        <input data-f="zone" value="${esc(it.zone || '')}" placeholder="Район, например: Анапская зона">
        <input data-f="name" value="${esc(it.name || '')}" placeholder="ФИО или название">
        <input data-f="phone" value="${esc(it.phone || '')}" placeholder="+7 900 000-00-00">
        <input data-f="note" value="${esc(it.note || '')}" placeholder="Примечание: адрес, часы (необязательно)">
        <span><button class="adm-x" type="button" data-p="up" title="Выше">↑</button><button class="adm-x" type="button" data-p="down" title="Ниже">↓</button><button class="adm-x" type="button" data-p="del" title="Убрать">×</button></span></div>`).join('')}</div>
      <button class="btn btn-line btn-sm pb-addfile" type="button" data-f="adddl">+ Добавить дилера</button></div>`;
    return '';
  }
  function renderPage() {
    const top = curZone ? `<div class="adm-card"><p>Эти блоки показываются внизу страницы «${esc(ZONE_NAMES[curZone] || curZone)}», над подвалом сайта. Добавьте видео, фото, документы или текст и нажмите «Сохранить».</p></div>`
      : `<div class="adm-card">
        <div class="adm-row"><label>Заголовок страницы<input id="pgT" value="${esc(cur.title)}"></label><label>Название в меню (короче, необязательно)<input id="pgM" value="${esc(cur.menu || '')}"></label></div>
        <label>Вступление под заголовком<textarea id="pgL" rows="2">${esc(cur.lead || '')}</textarea></label>
        <p class="adm-note">Адрес страницы: stranica.html?p=${esc(cur.slug)}</p></div>`;
    const url = curZone ? curZone + '.html' : 'stranica.html?p=' + encodeURIComponent(cur.slug);
    $('#pgEdit').innerHTML = top + `
      <div id="pgBlocks">${(cur.blocks || []).map(blockHTML).join('')}</div>
      <div class="adm-card"><h3>Добавить блок</h3><div class="pb-add"><button class="btn btn-line btn-sm" type="button" data-add="text">+ Текст</button><button class="btn btn-line btn-sm" type="button" data-add="photos">+ Фото</button><button class="btn btn-line btn-sm" type="button" data-add="files">+ Документы</button><button class="btn btn-line btn-sm" type="button" data-add="dealers">+ Дилеры / контакты</button><button class="btn btn-line btn-sm" type="button" data-add="video">+ Видео</button></div></div>
      <div class="adm-actions pg-save"><button class="btn btn-main" type="button" id="pgSave">${curZone ? 'Сохранить блоки' : 'Сохранить страницу'}</button><a class="btn btn-line" href="${url}" target="_blank" rel="noopener">Открыть на сайте ↗</a></div>`;
  }
  // всё, что набрано на экране, — в объект страницы
  function readPage() {
    if (!curZone) { cur.title = $('#pgT').value.trim() || cur.title; cur.menu = $('#pgM').value.trim(); cur.lead = $('#pgL').value.trim(); }
    $$('#pgBlocks .pb').forEach(el => {
      const b = cur.blocks[+el.dataset.k];
      if (b.t === 'text') b.html = SP.cleanHTML(el.querySelector('.pb-text').innerHTML, true);
      const t = el.querySelector('[data-f=title]'); if (t) b.title = t.value.trim();
      el.querySelectorAll('.pb-ph').forEach(ph => { b.items[+ph.dataset.j].cap = ph.querySelector('[data-f=cap]').value.trim(); });
      el.querySelectorAll('.pb-file').forEach(f => { b.items[+f.dataset.j].title = f.querySelector('[data-f=ftitle]').value.trim(); });
      el.querySelectorAll('.pb-vid').forEach(r => { b.items[+r.dataset.j].cap = r.querySelector('[data-f=vcap]').value.trim(); });
      el.querySelectorAll('.pb-dl-row').forEach(r => { const it = b.items[+r.dataset.j]; ['zone', 'name', 'phone', 'note'].forEach(n => { it[n] = r.querySelector(`[data-f=${n}]`).value.trim(); }); });
    });
  }
  $('#pgEdit').addEventListener('click', e => {
    const tool = e.target.closest('[data-cmd]');
    if (tool) {
      e.preventDefault(); const c = tool.dataset.cmd;
      if (c === 'h3' || c === 'p') document.execCommand('formatBlock', false, c);
      else if (c === 'link') { const u = prompt('Адрес ссылки (https://… или телефон tel:+7…)'); if (u) document.execCommand('createLink', false, u.trim()); }
      else document.execCommand(c);
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) { readPage(); cur.blocks.push(add.dataset.add === 'text' ? { t: 'text', html: '<p>Новый текст.</p>' } : { t: add.dataset.add, title: '', items: add.dataset.add === 'dealers' ? [{ zone: '', name: '', phone: '', note: '' }] : [], ...(add.dataset.add === 'video' ? { title: 'Видео' } : {}) }); renderPage(); return; }
    const avu = e.target.closest('[data-f=addvidurl]');
    if (avu) {
      const u = (prompt('Вставьте ссылку на видео с YouTube, Rutube или VK (скопируйте её из адресной строки на странице видео)') || '').trim(); if (!u) return;
      if (!SP.videoEmbed(u)) return toast('Не получилось распознать ссылку. Нужна ссылка на конкретное видео с YouTube, Rutube или VK.');
      readPage(); cur.blocks[+avu.closest('.pb').dataset.k].items.push({ url: u, cap: '' }); renderPage(); toast('Видео добавлено. Не забудьте «Сохранить».');
      return;
    }
    const adl = e.target.closest('[data-f=adddl]');
    if (adl) { readPage(); cur.blocks[+adl.closest('.pb').dataset.k].items.push({ zone: '', name: '', phone: '', note: '' }); renderPage(); return; }
    const bb = e.target.closest('[data-b]');
    if (bb) {
      readPage(); const k = +bb.closest('.pb').dataset.k, B = cur.blocks;
      if (bb.dataset.b === 'up' && k > 0) [B[k - 1], B[k]] = [B[k], B[k - 1]];
      if (bb.dataset.b === 'down' && k < B.length - 1) [B[k + 1], B[k]] = [B[k], B[k + 1]];
      if (bb.dataset.b === 'del' && confirm('Удалить этот блок?')) B.splice(k, 1);
      renderPage(); return;
    }
    const pb = e.target.closest('[data-p]');
    if (pb) {
      readPage(); const k = +pb.closest('.pb').dataset.k, j = +pb.closest('[data-j]').dataset.j, I = cur.blocks[k].items, a = pb.dataset.p;
      if ((a === 'left' || a === 'up') && j > 0) [I[j - 1], I[j]] = [I[j], I[j - 1]];
      if ((a === 'right' || a === 'down') && j < I.length - 1) [I[j + 1], I[j]] = [I[j], I[j + 1]];
      if (a === 'del') I.splice(j, 1);
      renderPage();
    }
  });
  $('#pgEdit').addEventListener('change', async e => {
    const f = e.target.dataset.f; if (!['addph', 'addfile', 'refile', 'addvidfile'].includes(f)) return;
    if (f === 'addvidfile') {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      if (file.size > 40 * 1024 * 1024) return toast('Файл больше 40 МБ. Загрузите ролик на Rutube, VK или YouTube и добавьте его по ссылке.');
      readPage();
      try { cur.blocks[+e.target.closest('.pb').dataset.k].items.push({ url: (await readFile(file)).replace(';base64,', ';name=' + encodeURIComponent(file.name) + ';base64,'), cap: '' }); }
      catch (er) { return toast('Не удалось открыть файл'); }
      renderPage(); toast('Видео добавлено. Нажмите «Сохранить» — загрузка большого файла может занять минуту.');
      return;
    }
    readPage();
    const k = +e.target.closest('.pb').dataset.k, B = cur.blocks[k];
    try {
      for (const file of e.target.files) {
        if (f === 'addph') { B.items.push({ src: await shrink(file, 1600), cap: '' }); continue; }
        if (file.size > 40 * 1024 * 1024) { toast('Файл «' + file.name + '» больше 40 МБ — сожмите его'); continue; }
        const url = (await readFile(file)).replace(';base64,', ';name=' + encodeURIComponent(file.name) + ';base64,');
        if (f === 'addfile') B.items.push({ title: file.name.replace(/\.[^.]+$/, ''), url });
        else B.items[+e.target.closest('[data-j]').dataset.j].url = url;
      }
    } catch (er) { toast('Не удалось открыть файл'); }
    renderPage(); toast('Добавлено. Не забудьте «Сохранить страницу».');
  });
  $('#pgEdit').addEventListener('paste', e => {
    if (!e.target.closest('.pb-text')) return;
    e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
  });
  $('#pgEdit').addEventListener('click', e => { if (e.target.id !== 'pgSave') return;
    readPage();
    if (curZone) { zones()[curZone] = clone(cur.blocks); if (save()) toast('Блоки сохранены. На сайте уже обновилось.'); return; }
    pages()[curI] = clone(cur); $('#pgTitleH').textContent = cur.title;
    save(); toast('Страница сохранена. На сайте уже обновилось.');
  });
  $('#pgBack').addEventListener('click', () => { renderPages(); show('pages'); });

  // ----- блоки на обычных страницах сайта -----
  const ZONE_NAMES = { index: 'Главная', catalog: 'Продукция', konstruktor: 'Конструктор', primerka: 'Примерка на фото', about: 'О компании', gallery: 'Галерея', buyers: 'Покупателям', contacts: 'Контакты' };
  let curZone = null;
  const zones = () => { if (!ADM.zones || typeof ADM.zones !== 'object' || Array.isArray(ADM.zones)) ADM.zones = clone(window.CMS_ZONES || {}); return ADM.zones; };
  function renderZones() {
    const Z = (ADM.zones && !Array.isArray(ADM.zones)) ? ADM.zones : (window.CMS_ZONES || {});
    $('#zoneList').innerHTML = Object.entries(ZONE_NAMES).map(([k, n]) => {
      const c = (Z[k] || []).length;
      return `<button class="btn btn-line btn-sm" type="button" data-zone="${k}">${n}${c ? ` · блоков: ${c}` : ''}</button>`;
    }).join('');
  }
  function openZone(k) {
    curZone = k; curI = -1; cur = { blocks: clone(zones()[k] || []) };
    $('#pgTitleH').textContent = 'Блоки на странице «' + (ZONE_NAMES[k] || k) + '»';
    renderPage(); show('page');
    $$('.adm-nav button').forEach(b => b.classList.toggle('on', b.dataset.sec === 'pages'));
  }
  $('#zoneList').addEventListener('click', e => { const b = e.target.closest('[data-zone]'); if (b) openZone(b.dataset.zone); });
  // ссылка из режима правки: admin.html#zone=about — сразу открыть блоки этой страницы
  (function fromHash() {
    const m = /#(zone|page)=([\w-]+)/.exec(location.hash); if (!m) return;
    if ($('#adm').hidden) return setTimeout(fromHash, 400);
    if (m[1] === 'zone' && ZONE_NAMES[m[2]]) openZone(m[2]);
    else { const i = pages().findIndex(p => p.slug === m[2]); if (i >= 0) openPage(i); }
    history.replaceState(null, '', location.pathname);
  })();

  // ---------- прайс-лист для скачивания ----------
  const fileName = u => String(u).startsWith('data:') ? decodeURIComponent((/name=([^;]*)/.exec(u) || [])[1] || 'новый файл') : String(u).split('/').pop();
  function renderPriceFile() {
    const s = ADM.settings || {}, f = s.PRICE_FILE == null ? 'files/prajs.pdf' : s.PRICE_FILE;
    $('#pfCur').innerHTML = !f ? '<b>Сейчас прайс убран с сайта</b> — кнопки «Получить прайс» скрыты.'
      : String(f).startsWith('data:') ? `Загружен новый файл: <b>${esc(fileName(f))}</b> — сохраняется…`
      : `Сейчас на сайте: <a href="${esc(f)}" target="_blank" rel="noopener">${esc(fileName(f))} ↗</a>${s.PRICE_FILE == null ? ' (исходный прайс завода)' : ''}`;
    $('#pfReset').hidden = s.PRICE_FILE == null;
  }
  const setPrice = v => { ADM.settings = Object.assign({}, ADM.settings || {}); if (v === undefined) delete ADM.settings.PRICE_FILE; else ADM.settings.PRICE_FILE = v; };
  $('#pfFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 40 * 1024 * 1024) return toast('Файл больше 40 МБ — сожмите его или сохраните в PDF поменьше');
    let url; try { url = (await readFile(f)).replace(';base64,', ';name=' + encodeURIComponent(f.name) + ';base64,'); } catch (er) { return toast('Не удалось открыть файл'); }
    setPrice(url);
    if (save()) { renderPriceFile(); toast('Новый прайс загружен. Покупатели будут скачивать его.'); setTimeout(renderPriceFile, 2500); }
  });
  $('#pfOff').addEventListener('click', () => {
    if (!confirm('Убрать прайс с сайта? Кнопки «Получить прайс» и «Прайс-лист (PDF)» пропадут.')) return;
    setPrice(''); save(); renderPriceFile(); toast('Прайс убран с сайта');
  });
  $('#pfReset').addEventListener('click', () => {
    if (!confirm('Вернуть исходный прайс завода?')) return;
    setPrice(undefined); save(); renderPriceFile(); toast('Вернули исходный прайс');
  });

  // ---------- переходы по меню ----------
  $$('.adm-nav button[data-sec]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.sec === 'colors') renderColors();
    if (b.dataset.sec === 'pages') { renderPages(); renderZones(); }
    if (b.dataset.sec === 'theme') renderTheme();
    if (b.dataset.sec === 'prices') renderPriceFile();
  }));
})();
