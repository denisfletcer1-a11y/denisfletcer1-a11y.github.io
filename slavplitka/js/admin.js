// Демо-админка: товары, фото, тексты, цены, скрытие, новые товары, контакты.
// В демо правки лежат в localStorage этого браузера (data.js применяет их на всех страницах).
(function () {
  'use strict';
  const SP = window.SP, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const KEY = 'sp-admin';
  const ADM = Object.assign({ edits: {}, added: [], settings: null }, SP.ADMIN || {});
  ADM.edits = ADM.edits || {}; ADM.added = ADM.added || [];
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const UNITS = ['м²', 'шт', 'пог. м', 'т'];
  const G5 = ['Серый', 'Красный, коричневый, чёрный, зелёный', 'Жёлтый, оранжевый', 'Белый', 'Колормикс'];
  const GM = ['Однотонный', 'Колормикс'];

  function toast(t) { const el = $('#admToast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }
  // ---------- сервер (PHP): если api/index.php отвечает, всё хранится там; иначе — демо в этом браузере ----------
  const API = 'api/index.php';
  let SERVER = false, CSRF = '', SERVER_LOGIN = '';
  async function api(a, body) {
    let r, j;
    try {
      r = await fetch(API + '?a=' + a, body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
      j = await r.json();
    } catch (e) { throw new Error('Нет связи с сервером. Проверьте интернет и повторите.'); }
    if (r.status === 401 && a !== 'login' && a !== 'passwd') { toast('Время входа истекло — войдите снова'); setTimeout(() => location.reload(), 1600); }
    if (!j || !j.ok) throw new Error((j && j.error) || 'Ошибка на сервере');
    return j;
  }
  let saving = null, again = false;
  function pushServer() {
    if (saving) { again = true; return; }
    // тексты и картинки страниц правятся на самом сайте — их не отправляем, чтобы не затереть
    const { texts, imgs, ...mine } = ADM;
    saving = api('save', { adm: mine })
      .then(j => {
        if (!again) ['edits', 'added', 'settings', 'theme', 'pages', 'colors', 'zones'].forEach(k => { ADM[k] = j.adm[k]; });
        if (j.rejected && j.rejected.length) alert('Эти файлы не загрузились — сайт не смог распознать их как документ, фото или видео:\n\n' + j.rejected.join('\n') + '\n\nСохраните файл в PDF или напишите разработчику.');
      })
      .catch(e => toast('Не сохранилось: ' + e.message))
      .finally(() => { saving = null; if (again) { again = false; pushServer(); } });
  }
  function save() {
    if (SERVER) { pushServer(); return true; }
    try { localStorage.setItem(KEY, JSON.stringify(ADM)); return true; }
    catch (e) { toast('В демо закончилось место для фото в браузере. В рабочей версии ограничения нет.'); return false; }
  }
  // текущий список: исходные товары с правками + добавленные
  function list() {
    const base = clone(SP.ORIGINAL).map(p => Object.assign(p, ADM.edits[p.id] || {}));
    return base.concat(clone(ADM.added));
  }
  const byId = id => list().find(p => p.id === id);
  const isAdded = id => ADM.added.some(p => p.id === id);
  const thumb = p => (Array.isArray(p.photos) ? p.photos[0] || SP.NO_PHOTO : (SP.defaultPhotos(p)[0] || p.photo || 'img/products/' + p.id + '.webp'));
  function priceText(p) {
    if (p.onRequest) return 'по запросу';
    const m = SP.minPrice(p);
    return isFinite(m) && m ? 'от ' + SP.money(m) + ' ₽/' + (p.unit || 'шт') : '—';
  }

  // ---------- вход ----------
  // Пароль хранится не открытым текстом, а как хэш с солью.
  // В демо — в localStorage этого браузера; в рабочей версии — на сервере (password_hash в PHP).
  const AUTH_KEY = 'sp-admin-auth';
  const DEF_AUTH = { login: 'admin', pass: 'demo' };
  function readAuth() { try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || null; } catch (e) { return null; } }
  function fnv(str) { // запасной хэш, если нет crypto.subtle (страница открыта с диска)
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
    return 'f' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
  async function hashPass(pass, salt) {
    const str = salt + '|' + pass;
    try {
      if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    return fnv(str);
  }
  async function checkAuth(login, pass) {
    const a = readAuth();
    if (!a) return login === DEF_AUTH.login && pass === DEF_AUTH.pass;
    return login === a.login && (await hashPass(pass, a.salt)) === a.hash;
  }
  const curLogin = () => SERVER ? SERVER_LOGIN : (readAuth() || DEF_AUTH).login;
  const logged = () => { try { return sessionStorage.getItem('sp-adm-in') === '1'; } catch (e) { return false; } };
  function enter() { $('#admLogin').hidden = true; $('#adm').hidden = false; renderList(); }
  if (readAuth()) { // свой пароль уже задан — убираем демо-подсказку и автозаполнение
    const lf = $('#admLoginForm'); lf.elements.login.value = ''; lf.elements.pass.value = '';
    $('#admLoginNote').textContent = 'Забыли пароль? Напишите разработчику — он сбросит пароль.';
  }
  $('#admLoginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, err = $('#admLoginErr');
    if (SERVER) {
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try {
        const j = await api('login', { login: f.elements.login.value.trim(), pass: f.elements.pass.value });
        CSRF = j.csrf; SERVER_LOGIN = j.login; err.hidden = true; enter(); loadLeadsBadge();
      } catch (er) { err.textContent = er.message; err.hidden = false; f.elements.pass.value = ''; f.elements.pass.focus(); }
      btn.disabled = false;
      return;
    }
    if (!(await checkAuth(f.elements.login.value.trim(), f.elements.pass.value))) { err.hidden = false; f.elements.pass.value = ''; f.elements.pass.focus(); return; }
    err.hidden = true;
    try { sessionStorage.setItem('sp-adm-in', '1'); } catch (er) {}
    enter();
  });
  $('#admOut').addEventListener('click', async () => {
    if (SERVER) { try { await api('logout', {}); } catch (e) {} }
    try { sessionStorage.removeItem('sp-adm-in'); } catch (e) {}
    location.reload();
  });

  // ---------- разделы ----------
  function show(sec) {
    $$('.adm-sec').forEach(s => s.classList.toggle('on', s.id === 'sec-' + sec));
    $$('.adm-nav button').forEach(b => b.classList.toggle('on', b.dataset.sec === sec || (sec === 'edit' && b.dataset.sec === 'products')));
    window.scrollTo(0, 0);
  }
  $$('.adm-nav button').forEach(b => b.addEventListener('click', () => {
    if (!b.dataset.sec) return;
    if (b.dataset.sec === 'new') return openEdit(null);
    if (b.dataset.sec === 'products') renderList();
    if (b.dataset.sec === 'settings') fillSettings();
    if (b.dataset.sec === 'access') fillAccess();
    if (b.dataset.sec === 'leads') loadLeads();
    if (b.dataset.sec === 'prices') $('#prDate').value = (ADM.settings && ADM.settings.PRICE_DATE) || SP.PRICE_DATE;
    show(b.dataset.sec);
  }));
  $('#admBack').addEventListener('click', () => { renderList(); show('products'); });

  // ---------- список товаров ----------
  [$('#admCat'), $('#prCat')].forEach(sel => Object.entries(SP.CATS).forEach(([k, v]) => sel.insertAdjacentHTML('beforeend', `<option value="${k}">${v}</option>`)));
  $('#admSearch').addEventListener('input', renderList);
  $('#admCat').addEventListener('change', renderList);
  function renderList() {
    const q = $('#admSearch').value.trim().toLowerCase(), cat = $('#admCat').value;
    const items = list().filter(p => (!cat || p.cat === cat) && (!q || (p.name + ' ' + p.form).toLowerCase().includes(q)));
    $('#admCount').textContent = items.length + ' из ' + list().length;
    $('#admTable').innerHTML = '<thead><tr><th></th><th>Название</th><th>Категория</th><th>Цена</th><th>На сайте</th><th>Хит</th><th></th></tr></thead><tbody>' +
      items.map(p => `<tr data-id="${esc(p.id)}" class="${p.hidden ? 'off' : ''}">
        <td><img src="${esc(thumb(p))}" alt="" loading="lazy"></td>
        <td><b>${esc(p.name)}</b><small>${esc(p.form || '')}${isAdded(p.id) ? ' · новый' : ADM.edits[p.id] ? ' · изменён' : ''}</small></td>
        <td>${esc(SP.CATS[p.cat] || '')}</td>
        <td>${esc(priceText(p))}</td>
        <td><label class="adm-sw"><input type="checkbox" data-act="vis" ${p.hidden ? '' : 'checked'}><i></i></label></td>
        <td><label class="adm-sw"><input type="checkbox" data-act="hit" ${p.hit ? 'checked' : ''}><i></i></label></td>
        <td class="adm-btns"><button type="button" class="btn btn-line btn-sm" data-act="edit">Изменить</button><a class="btn btn-ghost btn-sm" href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">На сайте ↗</a></td>
      </tr>`).join('') + '</tbody>';
  }
  $('#admTable').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    if (e.target.closest('[data-act="edit"]')) openEdit(tr.dataset.id);
  });
  $('#admTable').addEventListener('change', e => {
    const tr = e.target.closest('tr[data-id]'), act = e.target.dataset.act; if (!tr || !act) return;
    const p = byId(tr.dataset.id);
    if (act === 'vis') p.hidden = !e.target.checked;
    if (act === 'hit') p.hit = e.target.checked;
    store(p);
    tr.classList.toggle('off', !!p.hidden);
    toast(act === 'vis' ? (p.hidden ? 'Товар скрыт с сайта' : 'Товар снова на сайте') : (p.hit ? 'Отмечен как хит' : 'Снята отметка «хит»'));
  });

  // сохранить товар: добавленные целиком, исходные — только отличия
  function store(p) {
    if (isAdded(p.id)) { ADM.added = ADM.added.map(x => x.id === p.id ? p : x); return save(); }
    const o = SP.ORIGINAL.find(x => x.id === p.id), patch = {};
    new Set([...Object.keys(p), ...Object.keys(o)]).forEach(k => {
      const a = p[k] === undefined ? null : p[k], b = o[k] === undefined ? null : o[k];
      if (JSON.stringify(a) !== JSON.stringify(b) && !(a === false && b === null)) patch[k] = a;
    });
    if (Object.keys(patch).length) ADM.edits[p.id] = patch; else delete ADM.edits[p.id];
    return save();
  }

  // ---------- карточка товара ----------
  let cur = null, isNew = false;
  function openEdit(id) {
    isNew = !id;
    cur = id ? byId(id) : { id: 'n' + Date.now().toString(36), cat: 'blag', form: '', name: '', unit: 'шт', text: '', sizes: [[0, 0]], heights: [0], fixedPrice: 0, onlyColor: 'grey', photos: [] };
    $('#edTitle').textContent = isNew ? 'Новый товар' : cur.name;
    renderForm();
    show('edit');
  }
  function priceKind(p) { return p.onRequest ? 'request' : p.fixedPrice != null ? 'fixed' : p.blockPrice ? 'block' : p.prices ? 'table' : 'fixed'; }

  function renderForm() {
    const p = cur, kind = priceKind(p);
    const colorsSel = p.colors || (p.prices ? SP.BASE_COLORS : []);
    if (!Array.isArray(p.photos)) p.photos = isNew ? [] : SP.defaultPhotos(p).slice();   // исходные фото становятся обычными — их можно удалить или заменить
    $('#edForm').innerHTML = `
      <div class="adm-card">
        <h3>Основное</h3>
        <label>Название<input name="name" value="${esc(p.name)}" required placeholder="Например: Вазон «Квадро»"></label>
        <div class="adm-row">
          <label>Категория<select name="cat">${Object.entries(SP.CATS).map(([k, v]) => `<option value="${k}" ${p.cat === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label>Вид / форма<input name="form" value="${esc(p.form)}" placeholder="Например: Вазон"></label>
          <label>Единица<select name="unit">${UNITS.map(u => `<option ${p.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
        </div>
        <div class="adm-row">
          <label>Размеры, мм<input name="sizes" value="${esc((p.sizes || []).map(s => s.join('×')).join(', '))}" placeholder="200×100, 300×300"></label>
          <label>Толщина / высота, мм<input name="heights" value="${esc(SP.heightsOf(p).join(', '))}" placeholder="40, 60, 80" ${kind === 'table' ? 'readonly title="Толщины задаются в таблице цен ниже"' : ''}></label>
        </div>
        <label>Описание<textarea name="text" rows="4">${esc(p.text)}</textarea></label>
      </div>

      <div class="adm-card">
        <h3>Фото</h3>
        <p class="adm-note">Первое фото — главное, оно же в каталоге. Можно выбрать сразу несколько файлов.</p>
        <div class="adm-photos" id="edPhotos">${p.photos.map((u, i) => `<figure class="adm-ph"><img src="${esc(u)}" alt=""><figcaption>${i === 0 ? '<b>Главное</b>' : `<button type="button" data-main="${i}">Сделать главным</button>`}<label class="adm-ph-rep">Заменить<input type="file" accept="image/*" data-rep="${i}" hidden></label><button type="button" data-del="${i}">Удалить</button></figcaption></figure>`).join('')}
          <label class="adm-ph add"><input type="file" accept="image/*" multiple id="edFiles"><span>+ Добавить фото</span></label>
        </div>
      </div>

      <div class="adm-card">
        <h3>Цена</h3>
        <div class="adm-kinds">
          ${[['table', 'Таблица: толщина × фактура × цвет'], ['block', 'Своя цена у каждого цвета'], ['fixed', 'Одна цена'], ['request', 'По запросу']].map(([k, t]) => `<label class="adm-kind"><input type="radio" name="kind" value="${k}" ${kind === k ? 'checked' : ''} ${k === 'table' && !p.prices ? 'disabled' : ''}> ${t}</label>`).join('')}
        </div>
        <div id="edPrice"></div>
      </div>

      ${p.prices ? `<div class="adm-card"><h3>Цвета на сайте</h3><div class="adm-colors">${SP.COLORS.map(c => `<label class="adm-col"><input type="checkbox" name="color" value="${c.id}" ${colorsSel.includes(c.id) ? 'checked' : ''}><i style="background:${c.hex.length > 1 ? `linear-gradient(135deg,${c.hex.join(',')})` : c.hex[0]}"></i>${c.name}</label>`).join('')}</div></div>` : ''}

      <div class="adm-card">
        <label class="adm-inline"><input type="checkbox" name="hit" ${p.hit ? 'checked' : ''}> Хит продаж (показывать первым)</label>
        <label class="adm-inline"><input type="checkbox" name="hidden" ${p.hidden ? 'checked' : ''}> Скрыть с сайта</label>
      </div>

      <div class="adm-actions sticky">
        <button class="btn btn-main" type="submit">${isNew ? 'Добавить на сайт' : 'Сохранить'}</button>
        ${isNew ? '' : `<a class="btn btn-line" href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Посмотреть на сайте ↗</a>`}
        ${!isNew && isAdded(p.id) ? '<button class="btn btn-ghost" type="button" id="edDelete">Удалить товар</button>' : ''}
        ${!isNew && ADM.edits[p.id] ? '<button class="btn btn-ghost" type="button" id="edRevert">Вернуть как было</button>' : ''}
      </div>`;
    renderPrice();
    $$('#edForm input[name="kind"]').forEach(r => r.addEventListener('change', () => { readForm(); setKind(r.value); renderForm(); }));
    $('#edFiles').addEventListener('change', e => addFiles([...e.target.files]));
    $('#edPhotos').addEventListener('change', async e => {
      const i = e.target.dataset.rep; if (i === undefined || !e.target.files[0]) return;
      readForm();
      try { cur.photos[+i] = await shrink(e.target.files[0]); } catch (er) { return toast('Не удалось открыть файл'); }
      renderForm(); toast('Фото заменено. Нажмите «Сохранить».');
    });
    $('#edPhotos').addEventListener('click', e => {
      const d = e.target.dataset;
      if (d.del !== undefined) { if (!confirm('Убрать это фото у товара?')) return; readForm(); cur.photos.splice(+d.del, 1); renderForm(); if (!cur.photos.length) toast('Фото не осталось — на сайте будет заглушка. Добавьте новое фото.'); }
      if (d.main !== undefined) { readForm(); const [x] = cur.photos.splice(+d.main, 1); cur.photos.unshift(x); renderForm(); }
    });
    const del = $('#edDelete'); if (del) del.addEventListener('click', () => { if (!confirm('Удалить товар «' + cur.name + '»?')) return; ADM.added = ADM.added.filter(x => x.id !== cur.id); save(); toast('Товар удалён'); renderList(); show('products'); });
    const rev = $('#edRevert'); if (rev) rev.addEventListener('click', () => { if (!confirm('Вернуть товар к исходному виду?')) return; delete ADM.edits[cur.id]; save(); toast('Товар возвращён к исходному'); openEdit(cur.id); });
  }

  function setKind(k) {
    const p = cur, first = SP.minPrice(p) || 0;
    if (k !== 'fixed') delete p.fixedPrice;
    if (k !== 'block') delete p.blockPrice;
    p.onRequest = false;
    if (k === 'request') p.onRequest = true;
    if (k === 'fixed') { p.fixedPrice = isFinite(first) ? first : 0; if (!p.heights) p.heights = SP.heightsOf(p).length ? SP.heightsOf(p) : [0]; }
    if (k === 'block') { p.blockPrice = { grey: isFinite(first) ? first : 0 }; if (!p.heights) p.heights = SP.heightsOf(p).length ? SP.heightsOf(p) : [0]; }
    if (k === 'table' && cur.prices) { /* таблица остаётся как была */ }
  }

  function renderPrice() {
    const p = cur, kind = priceKind(p), host = $('#edPrice');
    if (kind === 'request') { host.innerHTML = '<p class="adm-note">На сайте вместо цены — кнопка «Узнать цену».</p>'; return; }
    if (kind === 'fixed') {
      host.innerHTML = `<div class="adm-row"><label>Цена, ₽ за ${esc(p.unit)}<input type="number" min="0" name="fixedPrice" value="${p.fixedPrice || 0}"></label>
        <label>Цвет<select name="onlyColor"><option value="">— не указан —</option>${SP.COLORS.map(c => `<option value="${c.id}" ${p.onlyColor === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label></div>`;
      return;
    }
    if (kind === 'block') {
      host.innerHTML = `<p class="adm-note">Отметьте цвета, которые выпускаете, и укажите цену за ${esc(p.unit)}.</p><div class="adm-bp">${SP.COLORS.map(c => {
        const v = p.blockPrice[c.id];
        return `<label class="adm-bpr"><input type="checkbox" data-bc="${c.id}" ${v !== undefined ? 'checked' : ''}><i style="background:${c.hex[0]}"></i><span>${c.name}</span><input type="number" min="0" data-bp="${c.id}" value="${v ?? ''}" placeholder="—"></label>`;
      }).join('')}</div>`;
      return;
    }
    // таблица
    host.innerHTML = Object.entries(p.prices).map(([h, row]) => `
      <div class="adm-pt"><h4>${h} мм <button type="button" class="adm-x" data-delh="${h}" title="Убрать толщину">×</button></h4>
      <div class="adm-table-wrap"><table class="adm-table adm-prices"><thead><tr><th>Фактура</th>${G5.map(g => `<th>${g}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(SP.SURFACES).map(([s, sn]) => {
        const arr = row[s];
        if (!arr) return `<tr class="off"><td>${sn}</td><td colspan="5"><button type="button" class="btn btn-ghost btn-sm" data-adds="${h}|${s}">+ Добавить фактуру</button></td></tr>`;
        const labels = s === 'marble' ? GM : G5;
        return `<tr><td>${sn} <button type="button" class="adm-x" data-dels="${h}|${s}" title="Убрать фактуру">×</button></td>${G5.map((g, i) => i < arr.length ? `<td><input type="number" min="0" data-pr="${h}|${s}|${i}" value="${arr[i]}" title="${labels[i]}" aria-label="${sn}, ${labels[i]}"></td>` : '<td class="na">—</td>').join('')}</tr>`;
      }).join('')}
      </tbody></table></div><p class="adm-note">Мрамор: первая колонка — однотонные цвета, вторая — колормикс.</p></div>`).join('') +
      `<div class="adm-row"><label>Добавить толщину, мм<input type="number" id="edNewH" placeholder="100"></label><button class="btn btn-line btn-sm" type="button" id="edAddH">Добавить</button></div>`;
    host.addEventListener('click', priceClicks);
  }
  function priceClicks(e) {
    const d = e.target.dataset;
    if (d.delh) { readForm(); if (Object.keys(cur.prices).length < 2) return toast('Должна остаться хотя бы одна толщина'); delete cur.prices[d.delh]; renderForm(); }
    if (d.dels) { readForm(); const [h, s] = d.dels.split('|'); if (s === 'smooth') return toast('Гладкую фактуру убрать нельзя: на ней считается цена'); cur.prices[h][s] = null; renderForm(); }
    if (d.adds) { readForm(); const [h, s] = d.adds.split('|'); const base = cur.prices[h].smooth; cur.prices[h][s] = s === 'marble' ? [base[0], base[base.length - 1]] : base.slice(); renderForm(); }
    if (e.target.id === 'edAddH') {
      readForm(); const h = +$('#edNewH').value; if (!h) return;
      const last = cur.prices[Object.keys(cur.prices).pop()];
      cur.prices[h] = clone(last); renderForm();
    }
  }

  // форма → объект товара
  function readForm() {
    const f = $('#edForm'), p = cur, v = n => f.elements[n] ? f.elements[n].value : undefined;
    p.name = v('name').trim(); p.cat = v('cat'); p.form = v('form').trim(); p.unit = v('unit'); p.text = v('text').trim();
    const sizes = v('sizes').split(/[,;]/).map(s => s.split(/[x×х*]/i).map(n => +n.trim()).filter(Boolean)).filter(a => a.length);
    if (sizes.length) p.sizes = sizes;
    const kind = priceKind(p);
    if (kind !== 'table') { const hs = v('heights').split(/[,;\s]+/).map(Number).filter(Boolean); p.heights = hs.length ? hs : [0]; }
    if (kind === 'fixed') { p.fixedPrice = +v('fixedPrice') || 0; const oc = v('onlyColor'); if (oc) p.onlyColor = oc; else delete p.onlyColor; }
    if (kind === 'block') {
      const bp = {};
      $$('#edPrice [data-bc]').forEach(cb => { if (cb.checked) bp[cb.dataset.bc] = +f.querySelector(`[data-bp="${cb.dataset.bc}"]`).value || 0; });
      p.blockPrice = Object.keys(bp).length ? bp : { grey: 0 };
    }
    if (kind === 'table') $$('#edPrice [data-pr]').forEach(inp => { const [h, s, i] = inp.dataset.pr.split('|'); p.prices[h][s][+i] = +inp.value || 0; });
    if (p.prices) { const prev = p.colors || SP.BASE_COLORS, cs = $$('#edForm input[name="color"]:checked').map(c => c.value).sort((x, y) => (prev.indexOf(x) + 1 || 99) - (prev.indexOf(y) + 1 || 99)); if (cs.length) p.colors = cs; }
    p.hit = f.elements.hit.checked; p.hidden = f.elements.hidden.checked;
    if (!p.photos || !p.photos.length) delete p.photos;
  }

  async function addFiles(files) {
    readForm(); cur.photos = cur.photos || [];
    for (const file of files) {
      try { cur.photos.push(await shrink(file)); } catch (e) { toast('Не удалось открыть файл ' + file.name); }
    }
    renderForm();
  }
  // уменьшаем фото до 1200 px, чтобы страница грузилась быстро
  function shrink(file) {
    return new Promise((ok, fail) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let d = c.toDataURL('image/webp', 0.8);
        if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', 0.82);
        ok(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); fail(); };
      img.src = url;
    });
  }

  $('#edForm').addEventListener('submit', e => {
    e.preventDefault();
    readForm();
    if (!cur.name) { toast('Укажите название'); return; }
    if (!cur.form) cur.form = cur.name;
    if (isNew) { ADM.added.push(cur); if (!save()) { ADM.added.pop(); return; } isNew = false; toast('Товар добавлен на сайт'); }
    else { if (!store(cur)) return; toast('Сохранено. На сайте уже обновилось'); }
    $('#edTitle').textContent = cur.name;
    renderForm();
  });

  // ---------- массовое изменение цен ----------
  $('#prApply').addEventListener('click', () => {
    const cat = $('#prCat').value, pct = +$('#prPct').value, step = +$('#prRound').value;
    const date = $('#prDate').value.trim();
    let n = 0;
    if (pct) {
      const k = 1 + pct / 100, r = x => Math.max(0, Math.round(x * k / step) * step);
      list().filter(p => !cat || p.cat === cat).forEach(p => {
        if (p.onRequest) return;
        if (p.fixedPrice) p.fixedPrice = r(p.fixedPrice);
        if (p.blockPrice) Object.keys(p.blockPrice).forEach(c => { p.blockPrice[c] = r(p.blockPrice[c]); });
        if (p.prices) Object.values(p.prices).forEach(row => Object.keys(row).forEach(s => { if (row[s]) row[s] = row[s].map(r); }));
        store(p); n++;
      });
    }
    if (date) { ADM.settings = Object.assign({}, ADM.settings || {}, { PRICE_DATE: date }); save(); }
    $('#prNote').textContent = (pct ? `Цены изменены на ${pct > 0 ? '+' : ''}${pct}% у ${n} товаров.` : 'Процент не указан — цены не менялись.') + (date ? ` Дата прайса: ${date}.` : '');
    toast('Готово');
  });

  // ---------- контакты ----------
  function fillSettings() {
    const f = $('#setForm'), s = Object.assign({ PHONE: SP.PHONE, EMAIL: SP.EMAIL, ADDRESS: SP.ADDRESS, HOURS: SP.HOURS }, ADM.settings || {});
    ['PHONE', 'EMAIL', 'ADDRESS', 'HOURS', 'MAX_URL', 'TG_URL'].forEach(k => { f.elements[k].value = s[k] || ''; });
  }
  $('#setForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    ADM.settings = Object.assign({}, ADM.settings || {}, ...['PHONE', 'EMAIL', 'ADDRESS', 'HOURS', 'MAX_URL', 'TG_URL'].map(k => ({ [k]: f.elements[k].value.trim() })));
    save(); toast('Контакты сохранены');
  });
  $('#admReset').addEventListener('click', () => {
    if (!confirm('Вернуть все товары, цены и контакты к исходным? Добавленные товары и загруженные фото удалятся.')) return;
    if (SERVER) {
      api('save', { adm: { edits: {}, added: [], settings: null } }).then(() => location.reload()).catch(e => toast('Не получилось: ' + e.message));
      return;
    }
    try { localStorage.removeItem(KEY); } catch (e) {}
    location.reload();
  });

  // ---------- заявки (только на сервере) ----------
  const ST = { new: 'Новая', work: 'В работе', done: 'Готово' };
  const fmtDate = s => { const m = /^\d{4}-(\d\d)-(\d\d) (\d\d:\d\d)/.exec(s || ''); return m ? `${m[2]}.${m[1]} ${m[3]}` : esc(s); };
  function leadsBadge(n) { const b = $('.adm-nav [data-sec=leads]'); b.textContent = 'Заявки' + (n ? ` (${n})` : ''); }
  async function loadLeads() {
    if (!SERVER) return;
    const host = $('#leadsLive');
    host.innerHTML = '<p class="adm-note">Загружаем заявки…</p>';
    try {
      const j = await api('leads');
      leadsBadge(j.new);
      if (!j.leads.length) { host.innerHTML = '<div class="adm-card"><p>Заявок пока нет. Как только покупатель отправит форму на сайте, она появится здесь и придёт вам на почту.</p></div>'; return; }
      host.innerHTML = `<div class="adm-table-wrap"><table class="adm-table adm-leads"><thead><tr><th>Дата</th><th>Откуда</th><th>Покупатель</th><th>Что выбрал</th><th>Статус</th><th></th></tr></thead><tbody>` +
        j.leads.map(l => `<tr data-id="${l.id}" class="st-${esc(l.status)}">
          <td>${fmtDate(l.created)}</td>
          <td>${esc(l.source)}</td>
          <td><b>${esc(l.name || '—')}</b><br><a href="tel:${esc(l.phone.replace(/[^\d+]/g, ''))}">${esc(l.phone)}</a></td>
          <td class="adm-lead-txt">${esc(l.summary)}${l.comment ? `<br><i>${esc(l.comment)}</i>` : ''}${l.file ? `<br><a href="${API}?a=file&id=${l.id}" target="_blank" rel="noopener">Фото к заявке ↗</a>` : ''}</td>
          <td><select data-act="st" aria-label="Статус">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
          <td><button class="adm-x" type="button" data-act="del" title="Удалить заявку">×</button></td></tr>`).join('') + '</tbody></table></div>';
    } catch (e) { host.innerHTML = `<p class="adm-err">${esc(e.message)}</p>`; }
  }
  $('#leadsLive').addEventListener('change', async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr || e.target.dataset.act !== 'st') return;
    try { await api('lead_set', { id: +tr.dataset.id, status: e.target.value }); tr.className = 'st-' + e.target.value; toast('Статус изменён'); loadLeadsBadge(); }
    catch (er) { toast(er.message); }
  });
  $('#leadsLive').addEventListener('click', async e => {
    const b = e.target.closest('[data-act=del]'); if (!b) return;
    const tr = b.closest('tr[data-id]');
    if (!confirm('Удалить эту заявку? Восстановить её будет нельзя.')) return;
    try { await api('lead_set', { id: +tr.dataset.id, delete: true }); tr.remove(); toast('Заявка удалена'); loadLeadsBadge(); }
    catch (er) { toast(er.message); }
  });
  async function loadLeadsBadge() { try { leadsBadge((await api('leads')).new); } catch (e) {} }

  // ---------- логин и пароль ----------
  function fillAccess() {
    const f = $('#accForm'); f.reset(); f.elements.login.value = curLogin(); $('#accErr').hidden = true;
  }
  $('#accShow').addEventListener('change', e => { ['cur', 'pass', 'pass2'].forEach(n => { $('#accForm').elements[n].type = e.target.checked ? 'text' : 'password'; }); });
  $('#accForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, err = $('#accErr'), fail = t => { err.textContent = t; err.hidden = false; };
    const cur = f.elements.cur.value, login = f.elements.login.value.trim(), pass = f.elements.pass.value, pass2 = f.elements.pass2.value;
    if (!SERVER && !(await checkAuth(curLogin(), cur))) return fail('Текущий пароль введён неверно.');
    if (login.length < 3) return fail('Логин — не короче 3 символов.');
    if (/\s/.test(login)) return fail('В логине не должно быть пробелов.');
    if (pass || pass2) {
      if (pass.length < 8) return fail('Новый пароль — не меньше 8 символов.');
      if (pass !== pass2) return fail('Новые пароли не совпадают. Введите одинаково в обоих полях.');
    }
    if (SERVER) {
      try { const j = await api('passwd', { cur, login, pass }); SERVER_LOGIN = j.login; }
      catch (er) { return fail(er.message); }
      err.hidden = true; f.reset(); f.elements.login.value = login;
      toast(pass ? 'Логин и пароль сохранены' : 'Логин сохранён');
      return;
    }
    const newPass = pass || cur;
    const salt = [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
    const rec = { login, salt, hash: await hashPass(newPass, salt), changed: new Date().toISOString() };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(rec)); } catch (er) { return fail('Не удалось сохранить. Попробуйте ещё раз.'); }
    err.hidden = true; f.reset(); f.elements.login.value = login;
    toast(pass ? 'Логин и пароль сохранены' : 'Логин сохранён');
  });

  // для разделов «Цвета плитки», «Страницы и документы», «Оформление» (js/admin-cms.js)
  window.ADM_CTX = { ADM, save, toast, show, esc, SP, server: () => SERVER };

  // ---------- старт: проверяем, есть ли сервер ----------
  (async () => {
    try {
      const r = await fetch(API + '?a=me', { credentials: 'same-origin' });
      const j = await r.json();
      if (j && j.server) {
        SERVER = true; CSRF = j.csrf; SERVER_LOGIN = j.login || '';
        document.body.classList.add('adm-server');
        const d = $('.adm-demo'); if (d) d.remove();
        $('#leadsDemo').remove(); $('#leadsLive').hidden = false;
        const lf = $('#admLoginForm'); lf.elements.login.value = ''; lf.elements.pass.value = '';
        $('#admLoginNote').textContent = 'Забыли пароль? Напишите разработчику — он сбросит пароль.';
        if (j.logged) { enter(); loadLeadsBadge(); }
        return;
      }
    } catch (e) { /* сервера нет — демо */ }
    if (logged()) enter();
  })();
})();
