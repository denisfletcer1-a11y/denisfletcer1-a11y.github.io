// Режим правки прямо на сайте. Включается из панели управления кнопкой «Править страницы сайта».
// Тексты и картинки с меткой data-k (её ставит tools/build.py), фоны — data-kbg.
// Правки сохраняются в те же данные, что и панель: texts / imgs (на сервере — content/admin.js).
(function () {
  'use strict';
  const SP = window.SP, API = 'api/index.php', KEY = 'sp-admin';
  const ADM = JSON.parse(JSON.stringify(SP.ADMIN || {}));
  ADM.texts = ADM.texts || {}; ADM.imgs = ADM.imgs || {};
  const pend = { texts: {}, imgs: {}, drop: new Set() };   // несохранённые правки; drop — вернуть исходное
  let CSRF = '', ORIG = {};

  function stop(msg) { try { localStorage.removeItem('sp-edit'); } catch (e) {} if (msg) alert(msg); }
  async function init() {
    if (SP.SERVER) {
      try {
        const j = await (await fetch(API + '?a=me', { credentials: 'same-origin' })).json();
        if (!j.logged) return stop('Чтобы править страницы, войдите в панель управления.');
        CSRF = j.csrf;
      } catch (e) { return stop('Нет связи с сервером.'); }
    } else {
      let ok = false; try { ok = sessionStorage.getItem('sp-adm-in') === '1'; } catch (e) {}
      if (!ok) return stop();
    }
    // исходные тексты и картинки страницы — из самого файла страницы, до правок
    try {
      const doc = new DOMParser().parseFromString(await (await fetch(location.pathname, { cache: 'no-store' })).text(), 'text/html');
      doc.querySelectorAll('[data-k]').forEach(el => { ORIG[el.dataset.k] = el.tagName === 'IMG' ? el.getAttribute('src') : el.innerHTML; });
      doc.querySelectorAll('[data-kbg]').forEach(el => { const m = /url\(([^)]+)\)/.exec(el.getAttribute('style') || ''); ORIG[el.dataset.kbg] = m ? m[1].replace(/["']/g, '') : ''; });
    } catch (e) {}
    build();
  }

  // ---------- панель внизу ----------
  let bar, cnt, tip;
  function build() {
    document.body.classList.add('sp-editing');
    document.body.insertAdjacentHTML('beforeend', `
      <div class="spe-bar" role="region" aria-label="Режим правки">
        <div class="spe-txt"><b>Режим правки</b><span>${location.pathname.endsWith('stranica.html') ? 'Эта страница меняется в панели: «Страницы и документы».' : 'Нажмите на текст, чтобы изменить его, или на фото, чтобы заменить.'}</span></div>
        <label class="spe-go">Страница <select id="speGo" aria-label="Перейти на другую страницу сайта"></select></label>
        <button type="button" class="spe-btn spe-save" id="speSave" disabled>Сохранить <i id="speCnt"></i></button>
        <button type="button" class="spe-btn" id="speUndo" disabled>Отменить несохранённое</button>
        <a class="spe-btn" href="admin.html">Панель управления</a>
        <button type="button" class="spe-btn" id="speExit">Выйти из правки</button>
      </div>
      <div class="spe-tip" id="speTip" hidden><button type="button" id="speReset">↺ Вернуть как было</button><button type="button" id="speFollow" hidden>↗ Перейти по ссылке</button></div>
      <input type="file" id="speFile" accept="image/*" hidden>
      <div class="spe-toast" id="speToast" role="status" aria-live="polite"></div>`);
    bar = document.querySelector('.spe-bar'); cnt = document.getElementById('speCnt'); tip = document.getElementById('speTip');
    document.querySelectorAll('[data-kbg]').forEach(el => {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.insertAdjacentHTML('beforeend', '<button type="button" class="spe-bg">🖼 Сменить фон</button>');
    });
    document.getElementById('speSave').addEventListener('click', save);
    document.getElementById('speUndo').addEventListener('click', () => { if (confirm('Отменить все несохранённые правки на этой странице?')) location.reload(); });
    document.getElementById('speExit').addEventListener('click', () => {
      if (count() && !confirm('Есть несохранённые правки. Выйти без сохранения?')) return;
      stop(); location.reload();
    });
    document.getElementById('speReset').addEventListener('click', resetCur);
    // переход по страницам в режиме правки (ссылки меню сами правятся как текст)
    const PAGES_LIST = [['index.html', 'Главная'], ['catalog.html', 'Продукция'], ['konstruktor.html', 'Конструктор'], ['primerka.html', 'Примерка на фото'], ['about.html', 'О компании'],
      ['gallery.html', 'Галерея'], ['buyers.html', 'Покупателям'], ['contacts.html', 'Контакты'], ['politika.html', 'Политика конфиденциальности']]
      .concat((SP.PAGES || []).map(p => ['stranica.html?p=' + encodeURIComponent(p.slug), p.title + ' (своя страница)']));
    const file = location.pathname.split('/').pop() || 'index.html';
    const here = file === 'stranica.html' ? file + '?p=' + encodeURIComponent(new URLSearchParams(location.search).get('p') || '') : file;
    const go = document.getElementById('speGo');
    go.innerHTML = PAGES_LIST.map(([u, t]) => `<option value="${u}" ${u === here || (here === '' && u === 'index.html') ? 'selected' : ''}>${t}</option>`).join('');
    const leave = u => { if (count() && !confirm('Есть несохранённые правки. Перейти без сохранения?')) return false; pend.texts = {}; pend.imgs = {}; pend.drop.clear(); location.href = u; return true; };
    go.addEventListener('change', () => { if (!leave(go.value)) go.value = here; });
    document.getElementById('speFollow').addEventListener('click', () => { const a = cur && cur.closest('a[href]'); if (a) leave(a.getAttribute('href')); });
    // свои блоки на странице — кнопка «изменить в панели»
    document.querySelectorAll('[data-zone]').forEach(z => {
      z.insertAdjacentHTML('afterbegin', `<a class="spe-zone" href="admin.html#zone=${z.dataset.zone}">✎ Видео, фото, документы и текст на этой странице — добавить или изменить в панели</a>`);
    });
    document.getElementById('speFile').addEventListener('change', pickFile);
    addEventListener('beforeunload', e => { if (count()) { e.preventDefault(); e.returnValue = ''; } });
  }
  const count = () => Object.keys(pend.texts).length + Object.keys(pend.imgs).length + pend.drop.size;
  function changed() {
    const n = count();
    cnt.textContent = n ? '(' + n + ')' : '';
    document.getElementById('speSave').disabled = !n;
    document.getElementById('speUndo').disabled = !n;
  }
  function toast(t) { const el = document.getElementById('speToast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3200); }

  // ---------- текст ----------
  let cur = null;
  function showTip(el) {
    const r = el.getBoundingClientRect();
    tip.hidden = false;
    tip.style.top = Math.max(8, r.top + scrollY - 40) + 'px';
    tip.style.left = Math.max(8, r.left + scrollX) + 'px';
  }
  document.addEventListener('click', e => {
    if (!document.body.classList.contains('sp-editing') || e.target.closest('.spe-bar, .spe-tip, #speFile')) return;
    const bgBtn = e.target.closest('.spe-bg');
    if (bgBtn) { e.preventDefault(); e.stopPropagation(); cur = bgBtn.parentElement; document.getElementById('speFile').click(); return; }
    const el = e.target.closest('[data-k]');
    if (!el) { if (cur && cur.isContentEditable) cur.blur(); tip.hidden = true; cur = null; return; }
    e.preventDefault(); e.stopPropagation();
    cur = el; showTip(el);
    const lnk = el.closest('a[href]'); document.getElementById('speFollow').hidden = !(lnk && !/^(#|tel:|mailto:|javascript:)/.test(lnk.getAttribute('href')));
    if (el.tagName === 'IMG') { document.getElementById('speFile').click(); return; }
    if (!el.isContentEditable) {
      el.contentEditable = 'true';
      el.dataset.before = el.innerHTML;
      el.focus();
    }
  }, true);
  document.addEventListener('keydown', e => {
    const el = e.target.closest && e.target.closest('[contenteditable=true][data-k]');
    if (!el) return;
    if (e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak'); }
    if (e.key === 'Escape') { el.innerHTML = el.dataset.before; el.blur(); }
  });
  document.addEventListener('paste', e => {
    const el = e.target.closest && e.target.closest('[contenteditable=true][data-k]');
    if (!el) return;
    e.preventDefault();
    document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
  });
  document.addEventListener('focusout', e => {
    const el = e.target.closest && e.target.closest('[contenteditable=true][data-k]');
    if (!el) return;
    el.removeAttribute('contenteditable');
    const html = SP.cleanHTML(el.innerHTML).trim();
    if (html !== SP.cleanHTML(el.dataset.before).trim()) {
      if (!html) { el.innerHTML = el.dataset.before; toast('Пустой текст не сохраняем — чтобы убрать блок, напишите разработчику.'); return; }
      pend.texts[el.dataset.k] = html; pend.drop.delete(el.dataset.k); el.classList.add('spe-changed'); changed();
    }
  });

  // ---------- картинки и фоны ----------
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
  async function pickFile(e) {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !cur) return;
    let d; try { d = await shrink(f, cur.dataset.kbg ? 2200 : 1600); } catch (er) { return toast('Не удалось открыть файл. Нужна картинка JPG, PNG или WEBP.'); }
    const k = cur.dataset.kbg || cur.dataset.k;
    if (cur.dataset.kbg) cur.style.backgroundImage = `url("${d}")`; else { cur.src = d; cur.removeAttribute('srcset'); }
    pend.imgs[k] = d; pend.drop.delete(k); cur.classList.add('spe-changed'); changed();
    toast('Фото заменено. Не забудьте нажать «Сохранить».');
  }

  // ---------- вернуть исходное ----------
  function resetCur() {
    if (!cur) return;
    const k = cur.dataset.kbg || cur.dataset.k;
    if (!(k in ORIG)) return toast('Исходный вариант не найден.');
    if (cur.dataset.kbg) cur.style.backgroundImage = ORIG[k] ? `url("${ORIG[k]}")` : '';
    else if (cur.tagName === 'IMG') cur.src = ORIG[k];
    else { cur.innerHTML = ORIG[k]; cur.removeAttribute('contenteditable'); }
    delete pend.texts[k]; delete pend.imgs[k];
    if (k in ADM.texts || k in ADM.imgs) pend.drop.add(k);
    cur.classList.remove('spe-changed'); tip.hidden = true; changed();
    toast('Вернули как было. Нажмите «Сохранить», чтобы так стало и на сайте.');
  }

  // ---------- сохранение ----------
  async function save() {
    const btn = document.getElementById('speSave'); btn.disabled = true;
    const next = JSON.parse(JSON.stringify(ADM));
    Object.assign(next.texts, pend.texts); Object.assign(next.imgs, pend.imgs);
    pend.drop.forEach(k => { delete next.texts[k]; delete next.imgs[k]; });
    try {
      if (SP.SERVER) {
        // берём свежие тексты с сервера (могли поправить в другом окне) и шлём только тексты и картинки —
        // товары, цены и оформление сервер оставит как есть
        let base = { texts: next.texts, imgs: next.imgs };
        try {
          const fresh = await (await fetch('content/admin.json?' + Date.now(), { cache: 'no-store' })).json();
          if (fresh) {
            base = { texts: Object.assign({}, fresh.texts || {}, pend.texts), imgs: Object.assign({}, fresh.imgs || {}, pend.imgs) };
            pend.drop.forEach(k => { delete base.texts[k]; delete base.imgs[k]; });
          }
        } catch (e) {}
        const r = await fetch(API + '?a=save', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF }, body: JSON.stringify({ adm: base }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || 'Ошибка на сервере');
        Object.assign(ADM, j.adm);
      } else {
        localStorage.setItem(KEY, JSON.stringify(next));
        Object.assign(ADM, next);
      }
    } catch (e) { btn.disabled = false; return toast('Не сохранилось: ' + (e.message || 'нет связи') + '. Попробуйте ещё раз.'); }
    pend.texts = {}; pend.imgs = {}; pend.drop.clear(); changed();
    document.querySelectorAll('.spe-changed').forEach(el => el.classList.remove('spe-changed'));
    toast(SP.SERVER ? 'Сохранено. Посетители сайта уже видят изменения.' : 'Сохранено (демо: только в этом браузере).');
  }

  init();
})();
