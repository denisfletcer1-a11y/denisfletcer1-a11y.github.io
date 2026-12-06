// Цены из Google Таблицы (опубликованной как CSV). Если таблица недоступна — остаются цены из config.js.
// Колонки: Модель (все / 420j / 420dc / 420dcf) | Код | Название | Цена, ₽ | Примечание
// Коды: base, old, lineup:<id>, <id опции>, seat, seat:<основание>, motor:<id>, trailer
window.BOAT_PRICES = (function () {
  const C = window.BOAT_CONFIG, url = C && C.pricesUrl;
  if (!url) return Promise.resolve();
  function parseCSV(t) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === ';') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  const num = s => { const v = String(s || '').replace(/[^\d]/g, ''); return v ? +v : null; };
  function apply(rows) {
    const me = C.model.id, map = {};
    for (const r of rows.slice(1)) {
      const m = (r[0] || '').trim().toLowerCase().replace(/\s/g, ''), code = (r[1] || '').trim();
      if (!code || (m && m !== 'все' && m !== 'all' && m !== me)) continue;
      if (m === me || !(code in map)) map[code] = num(r[3]);
    }
    const has = k => Object.prototype.hasOwnProperty.call(map, k);
    if (has('base')) C.model.basePrice = map.base;
    if (has('old')) C.model.oldPrice = map.old;
    (C.lineup || []).forEach(l => { if (has('lineup:' + l.id)) l.price = map['lineup:' + l.id]; });
    C.groups.forEach(g => g.items.forEach(i => { if (has(i.id)) i.price = map[i.id]; }));
    if (C.seat) { if (has('seat')) C.seat.price = map.seat; C.seat.bases.forEach(b => { if (has('seat:' + b.id)) b.price = map['seat:' + b.id]; }); }
    (C.motors || []).forEach(m => { if (m.id && has('motor:' + m.id)) m.price = map['motor:' + m.id]; });
    if (C.trailer && has('trailer')) C.trailer.price = map.trailer;
  }
  // Google отвечает за 1–5 с. Последний ответ храним в браузере: при повторном заходе цены сразу из него,
  // а свежая таблица подгружается в фоне (для следующего захода). Первый заход ждёт таблицу до 8 с.
  const KEY = 'boatPrices:' + url;
  let cached = null; try { cached = localStorage.getItem(KEY); } catch (e) {}
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  const fresh = fetch(url, { signal: ctl.signal, cache: 'no-store' }).then(r => (r.ok ? r.text() : Promise.reject(r.status)))
    .then(t => { try { localStorage.setItem(KEY, t); } catch (e) {} return t; }).finally(() => clearTimeout(timer));
  if (cached) {   // есть сохранённые цены: ждём свежую таблицу не дольше 1,5 с, иначе берём сохранённые
    const quick = new Promise(res => setTimeout(() => res(cached), 1500));
    return Promise.race([fresh.catch(() => cached), quick]).then(t => apply(parseCSV(t)));
  }
  return fresh.then(t => apply(parseCSV(t))).catch(e => console.warn('Таблица цен недоступна, цены из config.js', e));
})();
