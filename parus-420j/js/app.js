// Панель конструктора: опции, зависимости, цена, ссылка на комплектацию, смета PDF, заявка.
(function () {
  'use strict';
  // встроен блоком (iframe) на страницу nashilodki.com — прячем свой логотип, у сайта своя шапка
  try { if (window.self !== window.top) document.documentElement.classList.add('embed'); } catch (e) { document.documentElement.classList.add('embed'); }
  const C = window.BOAT_CONFIG, $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const rub = v => v.toLocaleString('ru-RU') + ' ₽';
  const allItems = C.groups.flatMap(g => g.items);
  const S = { color: C.colors[0].id, graphics: 'text', film: 'blue', uph: 'red', opts: new Set(), seats: 0, tumbas: 0, motor: '', trailer: false };
  const can = id => allItems.some(i => i.id === id && i.st === 'opt');   // можно ли выбрать опцию на этой модели

  const seatMax = C.seat?.max ?? 2;
  // ссылка на комплектацию (кнопка «Ссылка», смета, заявка): #k=1&c=graphite&o=a,b&s=2&m=20&t=1. Без k=1 адрес не читаем: сайт всегда открывается с голой лодкой (Денис, 24.12)
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);   // адрес сразу чистый: после обновления — снова базовая лодка
    if (p.get('k') !== '1') return;
    if (p.get('c') && C.colors.some(c => c.id === p.get('c'))) S.color = p.get('c');
    if (p.get('o')) p.get('o').split(',').forEach(id => can(id) && S.opts.add(id));
    if (p.get('s')) S.seats = Math.max(0, Math.min(seatMax, +p.get('s') || 0));
    if (C.seat?.noTumba) S.tumbas = 0; else if (p.get('tb')) S.tumbas = Math.max(0, Math.min(2, +p.get('tb') || 0)); else if (p.get('b')) S.tumbas = S.seats;   // b= — старые ссылки: тумба шла вместе с креслом
    if (p.get('m') && C.motors.some(m => m.id === p.get('m') && !m.blocked)) S.motor = p.get('m');
    if (p.get('t')) S.trailer = p.get('t') === '1';
    if (p.get('g') && C.graphics.some(g => g.id === p.get('g'))) S.graphics = p.get('g');
    if (p.get('f') && C.films.some(f => f.id === p.get('f'))) S.film = p.get('f');
    if (p.get('u') && C.uph.some(u => u.id === p.get('u'))) S.uph = p.get('u');
    if (S.graphics === 'film') S.opts.add('film'); else if (C.films.length && S.opts.has('film')) S.graphics = 'film';
    allItems.forEach(i => { if (i.off && S.opts.has(i.id)) S.opts.delete(i.off); });
  }
  function shareUrl() {
    const p = new URLSearchParams(); p.set('k', '1'); p.set('c', S.color);
    if (S.opts.size) p.set('o', [...S.opts].join(','));
    if (S.seats) p.set('s', S.seats); if (S.tumbas) p.set('tb', S.tumbas);
    if (S.motor) p.set('m', S.motor); if (S.trailer) p.set('t', '1'); if (S.graphics !== 'text') p.set('g', S.graphics); if (S.graphics === 'film') p.set('f', S.film);
    if (hasUph()) p.set('u', S.uph);
    return location.href.split('#')[0] + '#' + p.toString();
  }

  // ---- модель ----
  $('#mName').textContent = C.model.name; $('#mType').textContent = C.model.type; $('#mSize').textContent = C.model.size; $('#mNote').textContent = C.model.note;
  $('#title').textContent = C.model.name;
  const paintLineup = () => { $('#lineup').innerHTML = C.lineup.map(m => `<button type="button" class="lu${m.active ? ' on' : ''}${m.img ? ' img' : ''}" ${m.active || m.href ? '' : 'disabled'} ${m.href && !m.active ? `data-href="${m.href}"` : ''}>${m.img ? `<img src="${m.img}" alt="" loading="lazy"${m.active || m.href ? '' : ' class="dim"'}>` : ''}<b>${m.name}</b><span>${m.price ? rub(m.price) : 'цена по запросу'}</span>${m.active || m.href ? (m.tag ? `<small>${m.tag}</small>` : '') : '<small>3D после чертежа</small>'}</button>`).join(''); }; paintLineup();
  $('#lineup').addEventListener('click', e => { const b = e.target.closest('button[data-href]'); if (b) location.href = b.dataset.href; });   // другая модель открывается «голой», без опций (Анатолий, 23.12)
  $('#mBase').innerHTML = C.model.base.map(x => `<li>${x}</li>`).join('');
  $('#mSpecs').innerHTML = C.model.specs.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  const paintModel = () => { $('#mPrice').innerHTML = C.model.basePrice ? rub(C.model.basePrice) + (C.model.oldPrice ? ` <s>${rub(C.model.oldPrice)}</s>` : '') : 'цена по запросу'; }; paintModel();
  if (!C.seat) $('#sMinus').closest('.blk').hidden = true;
  if (C.motorNote) $('#mtNote').textContent = C.motorNote;

  // ---- цвета ----
  if (C.colors.length < 2) $('#colors').closest('.blk').hidden = true;
  $('#colors').innerHTML = C.colors.map(c => `<button type="button" role="radio" data-c="${c.id}" aria-label="${c.name}"><i style="background:${c.hex}"></i><span>${c.name}</span></button>`).join('');
  $('#colors').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.color = b.dataset.c; update(); } });

  // ---- опции ----
  const infoBtn = (k, n) => `<button type="button" class="inf" data-i="${k}" aria-label="Подробнее: ${n}" title="Подробнее">i</button>`;
  const optBtn = i => { const std = i.st === 'std', off = i.st === 'ask' || i.st === 'no';
    return `<div class="optw"><button type="button" class="opt${std ? ' std' : ''}" data-o="${i.id}" aria-pressed="${std}" ${std || off ? 'disabled' : ''}><b>${i.name}</b><span class="sw" aria-hidden="true"></span><small>${std ? '<span class="inb">Входит в базовую комплектацию</span>' : `<span class="pr">${i.price == null ? 'по запросу' : '+' + rub(i.price)}</span> · ${i.qty}${off ? ` · <span class="need">${i.stText}</span>` : `${i.visual ? ' · <span class="eye">видно на 3D</span>' : ''}${i.hint ? ' · ' + i.hint : ''}<span class="need"></span>`}`}</small></button>${infoBtn(i.id, i.name)}</div>`; };
  C.groups.filter(g => g.mount).forEach(g => { $(g.mount).innerHTML = g.items.map(optBtn).join(''); });   // диваны — рядом с креслами, дополнения к прицепу — под прицепом
  $('#groups').innerHTML = C.groups.filter(g => !g.mount).map((g, gi) => `<section class="blk"><h2><i>0${gi + 1}</i>${g.title}</h2>${g.items.map(optBtn).join('')}</section>`).join('');
  $('#scroll').addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b || b.disabled) return;
    const id = b.dataset.o, it = allItems.find(i => i.id === id);
    if (S.opts.has(id)) { S.opts.delete(id); allItems.filter(x => x.needs === id).forEach(x => S.opts.delete(x.id)); if (id === 'film' && C.films.length) S.graphics = 'text'; }
    else { S.opts.add(id); if (it.off) S.opts.delete(it.off); if (id === 'film' && C.films.length) S.graphics = 'film'; }
    update(); if (S.opts.has(id)) id === 'film' && C.films.length ? showFilm() : show(id);
  });
  // ---- подсказки «i»: фото и пояснение, саму опцию не переключают ----
  const infoOf = k => k === 'motor' ? { ...C.motorInfo, price: (C.motors.find(m => m.id === S.motor) || {}).price || null, name: S.motor ? 'Мотор ' + C.motors.find(m => m.id === S.motor).name : C.motorInfo.name, qty: 'комплект' } : k === 'seat' ? { ...C.seat, qty: '1 шт.', real: true } : k === 'tumba' ? { ...C.tumba, name: C.seat.bases[0].name, price: C.seat.bases[0].price, qty: '1 шт.', real: true } : k === 'trailer' ? { ...C.trailer, qty: '1 шт.', real: true } : allItems.find(i => i.id === k);
  const inf = $('#info'); $('#infoClose').onclick = () => inf.close(); inf.addEventListener('click', e => { if (e.target === inf) inf.close(); });
  document.addEventListener('click', e => { const b = e.target.closest('.inf'); if (!b) return; const i = infoOf(b.dataset.i); if (!i) return;
    $('#infoName').textContent = i.name; $('#infoText').textContent = i.info || ''; const im = $('#infoImg'), cap = $('#infoCap');
    im.hidden = cap.hidden = !i.photo; if (i.photo) { im.src = i.photo; im.alt = i.name; cap.textContent = i.real ? 'Фото производителя' : 'Изображение из 3D-конструктора'; im.onerror = () => { im.hidden = cap.hidden = true; }; }
    $('#infoPrice').textContent = i.st === 'std' ? 'Входит в базовую комплектацию' : (i.price == null ? i.noPrice || 'Цена по запросу' : rub(i.price)) + ' · ' + i.qty + (i.stText ? ' · ' + i.stText : ''); inf.showModal?.(); });
  // ---- кресла ----
  if (C.seat?.noTumba) { const b = $('#tMinus').closest('.blk'); $('#tMinus').closest('.optw').style.display = 'none'; b.querySelector('h2').textContent = 'Мебель: кресло'; $('#sMinus').closest('.row-q').querySelector('span').firstChild.textContent = C.seat.name + ' '; $('#uph').previousElementSibling.innerHTML = '<b>Цвет обивки кресла:</b>'; }
  $('#sMinus').onclick = () => { S.seats = Math.max(0, S.seats - 1); update(); };
  $('#sPlus').onclick = () => { S.seats = Math.min(seatMax, S.seats + 1); update(); show('seats'); };
  $('#tMinus').onclick = () => { S.tumbas = Math.max(0, S.tumbas - 1); update(); };
  $('#tPlus').onclick = () => { S.tumbas = Math.min(2, S.tumbas + 1); update(); show('tumbas'); };
  const seatP = () => C.seat.price, tumP = () => C.seat.bases[0].price;
  const paintSeat = () => { $('#sPrice').textContent = seatP() == null ? 'по запросу' : '+' + rub(seatP()) + ' / шт.'; $('#tPrice').textContent = tumP() == null ? 'по запросу' : '+' + rub(tumP()) + ' / шт.'; }; paintSeat();
  // ---- цвет обивки: один на кресла и диван ----
  const hasUph = () => S.seats > 0 || S.opts.has('sofa_split') || S.opts.has('sofa_solid'), uphName = () => C.uph.find(u => u.id === S.uph).name.toLowerCase();
  $('#uph').innerHTML = C.uph.map(u => `<button type="button" role="radio" data-u="${u.id}" aria-label="Обивка: ${u.name}"><i style="background:linear-gradient(135deg, ${u.a} 50%, ${u.b} 50%)"></i><span>${u.name}</span></button>`).join('');
  $('#uph').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.uph = b.dataset.u; update(); if (!hasUph()) toast('Цвет выбран. Добавьте кресло или диван, чтобы увидеть его на 3D'); });
  // ---- мотор и прицеп ----
  const paintMotors = () => { $('#motors').innerHTML = C.motors.map(m => `<button type="button" data-m="${m.id}" ${m.blocked ? `disabled title="Для этой модели — мотор до ${C.model.motorLimit} л.с."` : ''}>${m.name}${m.price ? ' · ' + rub(m.price) : ''}${m.blocked ? ' · мощнее допустимого' : ''}</button>`).join(''); }; paintMotors();
  $('#motors').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.motor = b.dataset.m; update(); if (S.motor) show('motor'); } });
  const sideView = () => { boat?.view('side'); $$('#views button').forEach(x => x.classList.toggle('on', x.dataset.view === 'side')); };   // графика на борту — показываем борт
  const filmP = () => allItems.find(i => i.id === 'film').price;
  const paintGfx = () => { $('#gfx').innerHTML = C.graphics.map(g => `<button type="button" data-g="${g.id}">${g.name}${g.id === 'film' && filmP() ? ' · +' + rub(filmP()) : ''}</button>`).join(''); }; paintGfx();
  $('#gfx').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.graphics = b.dataset.g; if (C.films.length) S.graphics === 'film' ? S.opts.add('film') : S.opts.delete('film'); update(); S.graphics === 'film' ? showFilm() : sideView(); } });
  // рисунки оклейки: кнопки-картинки в разделе «Графика» и сразу под опцией «Оклейка»; клик сам включает оклейку
  const filmBtns = '<p class="note">Выберите рисунок:</p>' + C.films.map(f => `<button type="button" data-f="${f.id}" aria-label="Оклейка: ${f.name}"><img src="img/film-${f.id}.webp?v=1" alt="" loading="lazy" width="2560" height="384"><span><i style="background:${f.hex}"></i>${f.name}</span></button>`).join('');
  if (C.films.length) { const o = $('.opt[data-o=film]'), d = document.createElement('div'); d.className = 'films'; o?.closest('.optw').after(d); $$('.films').forEach(b => { b.hidden = false; b.innerHTML = filmBtns; }); }
  const showFilm = () => { if (S.opts.has('tent_trans')) toast('Оклейка сейчас под тентом: выключите транспортировочный тент, чтобы её увидеть'); else sideView(); };
  $$('.films').forEach(d => d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.film = b.dataset.f; S.graphics = 'film'; S.opts.add('film'); update(); showFilm(); } }));
  const paintTrailer = () => { $('#trYes').textContent = 'Русич 450' + (C.trailer.price ? ' · +' + rub(C.trailer.price) : ''); }; paintTrailer();
  $('#trNo').onclick = () => { S.trailer = false; update(); }; $('#trYes').onclick = () => { S.trailer = true; update(); show('trailer'); };

  function price() {
    let sum = 0; const rows = [];
    rows.push([C.model.name + ' (' + C.model.type + '). В базе: ' + C.model.base.join(', '), C.model.basePrice || null]);
    if (C.model.basePrice) sum += C.model.basePrice;
    allItems.forEach(i => { if (S.opts.has(i.id)) { sum += i.price || 0; rows.push([i.name + (i.id === 'film' && C.films.length ? ', рисунок «' + C.films.find(f => f.id === S.film).name.toLowerCase() + '»' : '') + (i.id.startsWith('sofa_') ? ', обивка: ' + uphName() : '') + ' (' + i.qty + ')', i.price ?? null]); } });
    for (const [n, name, pr] of [[S.seats, C.seat.name, seatP()], [S.tumbas, C.seat.bases[0].name, tumP()]]) if (n) { rows.push([name + (name === C.seat.name ? ', обивка: ' + uphName() : '') + ' (' + n + ' шт.)', pr == null ? null : pr * n]); sum += (pr || 0) * n; }
    if (S.motor) { const m = C.motors.find(x => x.id === S.motor); rows.push(['Мотор: ' + m.name, m.price]); if (m.price) sum += m.price; }
    if (S.trailer) { rows.push([C.trailer.name, C.trailer.price]); if (C.trailer.price) sum += C.trailer.price; }
    return { sum, rows };
  }

  let boat = null;
  // камера подлетает к только что добавленной опции, чтобы сразу было видно, что изменилось
  const show = id => {
    if (!boat?.focus) return;
    const it = allItems.find(i => i.id === id), ok = boat.focus(id);
    if (ok) { $$('#views button').forEach(x => x.classList.remove('on')); if (it?.inner) toast('Усиление внутри корпуса — подсвечено на 3D'); }
    else if (it) toast(it.note3d || '«' + it.name + '» добавлено в смету');
  };
  function update() {
    // кнопки
    $$('#colors button').forEach(b => b.setAttribute('aria-checked', b.dataset.c === S.color));
    $$('.opt').forEach(b => {
      const it = allItems.find(i => i.id === b.dataset.o); if (it.st !== 'opt') return;
      const blocked = it.needs && (it.needs === 'seats' ? !S.seats : it.needs === 'trailer' ? !S.trailer : !S.opts.has(it.needs));
      if (blocked) S.opts.delete(it.id);
      b.disabled = !!blocked; b.querySelector('.need').textContent = blocked ? ' · ' + it.needsText : '';
      b.setAttribute('aria-pressed', S.opts.has(it.id));
    });
    $$('#uph button').forEach(b => b.setAttribute('aria-checked', b.dataset.u === S.uph));
    $('#sCnt').textContent = S.seats;
    $('#tCnt').textContent = S.tumbas; $('#seatNote').hidden = C.seat?.noTumba || !(S.seats > S.tumbas);
    $$('.films button').forEach(b => { const on = S.graphics === 'film' && b.dataset.f === S.film; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('#motors button').forEach(b => b.classList.toggle('on', b.dataset.m === S.motor));
    $('#engine').disabled = !S.motor; if (!S.motor && typeof eng !== 'undefined' && eng) { eng = false; engUi(); }
    $$('#gfx button').forEach(b => b.classList.toggle('on', b.dataset.g === S.graphics));
    $('#trNo').classList.toggle('on', !S.trailer); $('#trYes').classList.toggle('on', S.trailer);
    // цена
    const p = price();
    $('#total').textContent = rub(p.sum);
    $('#tlabel').textContent = C.model.basePrice ? 'Итого с лодкой' : 'Стоимость опций';
    const unknown = [!C.model.basePrice && 'лодки', (allItems.some(i => S.opts.has(i.id) && i.price == null) || (S.seats && C.seat.price == null)) && 'опций', S.motor && !C.motors.find(m => m.id === S.motor).price && 'мотора', S.trailer && !C.trailer.price && 'прицепа'].filter(Boolean);
    $('#tnote').textContent = unknown.length ? '+ цена ' + unknown.join(', ') + ' — по запросу' : 'Итоговая стоимость комплектации';
    $('#comp').innerHTML = p.rows.map(r => `<li>${r[0]} — ${r[1] == null ? 'по запросу' : r[1] ? rub(r[1]) : 'в базе'}</li>`).join('');
    const n = S.opts.size + S.seats + S.tumbas + (S.motor ? 1 : 0) + (S.trailer ? 1 : 0);
    $('#summary').textContent = (n ? 'опций: ' + n : 'базовая комплектация') + (S.motor ? ' · ' + C.motors.find(m => m.id === S.motor).name.split(',')[0] : '') + (S.trailer ? ' · на прицепе' : '');
    // 3D
    if (boat) boat.apply({ graphics: S.graphics, color: C.colors.find(c => c.id === S.color).hex, opts: [...S.opts], seats: S.seats, tumbas: S.tumbas, film: S.film, uph: S.uph, motor: S.motor, trailer: S.trailer });
  }

  // ---- 3D ----
  const view = $('#view'), hint = $('#hint');
  try { boat = window.Boat3D && Boat3D.createBoat(view, {
    model: C.model.engine, cams: C.cams,
    onFocus: () => { $$('#views button').forEach(x => x.classList.remove('on')); },
    onHatch: (open, all) => { $('#hatchState').textContent = open ? (open === all ? 'Все открыты' : 'Открыто: ' + open + ' из ' + all) : 'Все закрыты'; hatchUi(); },
    onAutoRotate: on => { mode('#mAuto', on); },
    onHover: t => { hint.textContent = t || 'Нажмите на люк или дверцу на лодке, чтобы открыть'; hint.classList.toggle('act', !!t); },
  }); } catch (err) { console.warn('3D', err); boat = null; }
  if (boat) requestAnimationFrame(() => view.classList.add('ready')); else { view.classList.add('no3d'); $('#load').innerHTML = '<b>3D не поддерживается этим браузером</b>Комплектацию, цену, смету и заявку можно собрать и без него — в списке опций. Чтобы увидеть лодку в 3D, откройте страницу в свежей версии Chrome, Яндекс Браузера или Safari.'; $('#hOpen').closest('.blk').hidden = true; }
  function hatchUi() {
    if (!boat) return;
    $('#hatchList').innerHTML = boat.hatchList().map((x, i) => `<button type="button" data-h="${i}" class="${x.open ? 'on' : ''}" aria-pressed="${x.open}">${x.label}</button>`).join('');
  }
  $('#hatchList').addEventListener('click', e => { const b = e.target.closest('button[data-h]'); if (b) { const i = +b.dataset.h, opening = !boat?.hatchList()[i]?.open; boat?.toggleHatch(i); if (opening) boat?.focusHatch?.(i); } });
  hatchUi();
  // сцена: студия / на воде / закат
  $$('.envs button').forEach(b => b.onclick = () => { boat?.setEnv(b.dataset.env); $$('.envs button').forEach(x => x.classList.toggle('on', x === b)); /* прицеп на воде просто не показывается (3D), из комплектации и цены не убираем */ });
  $$('#views button').forEach(b => b.onclick = () => { if (b.dataset.view === 'bottom') { const st = $('.envs button[data-env="studio"]'); if (st && !st.classList.contains('on')) st.click(); } boat?.view(b.dataset.view); $$('#views button').forEach(x => x.classList.toggle('on', x === b)); });
  function mode(id, on) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); }
  $('#mAuto').onclick = () => { const on = boat ? boat.setAutoRotate(!$('#mAuto').classList.contains('on')) : false; mode('#mAuto', on); };
  $('#mRot').onclick = () => { boat?.setPan(false); mode('#mRot', true); mode('#mPan', false); };
  $('#mPan').onclick = () => { boat?.setPan(true); mode('#mRot', false); mode('#mPan', true); };
  let dims = false; $('#mDim').onclick = () => { dims = !dims; boat?.setDims(dims); mode('#mDim', dims); };
  $('#zIn').onclick = () => boat?.zoom(0.8); $('#zOut').onclick = () => boat?.zoom(1.25);
  if (!document.fullscreenEnabled) $('#mFull').hidden = true;   // на iPhone полноэкранный режим для сайтов не работает — кнопку прячем
  $('#mFull').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
  let eng = false;
  const engUi = () => { $('#engine').classList.toggle('on', eng); $('#engT').textContent = eng ? 'Заглушить мотор' : 'Запустить мотор'; };
  $('#engine').onclick = () => { eng = boat ? boat.setEngine(!eng) : false; engUi(); if (eng) { boat.view('stern'); } };
  $('#hOpen').onclick = () => { boat?.setHatches(true); boat?.view('top'); $$('#views button').forEach(x => x.classList.toggle('on', x.dataset.view === 'top')); }; $('#hClose').onclick = () => boat?.setHatches(false);
  const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2200); };
  $('#mShare').onclick = () => { const u = shareUrl(); navigator.clipboard?.writeText(u).then(() => toast('Ссылка на комплектацию скопирована'), () => toast(u)); };

  // ---- смета PDF (печать в PDF из браузера) ----
  $('#pdf').onclick = () => {
    const p = price(), img = boat ? boat.snapshot() : '';
    const unknown = p.rows.some(r => r[1] == null), date = new Date().toLocaleDateString('ru-RU');
    $('#print').innerHTML = `<h2>Смета: ${C.model.name}</h2><p>${C.model.type}, ${C.model.size} · от ${date}</p>${img ? `<img src="${img}" alt="">` : ''}
      <table>${p.rows.map(r => `<tr><td>${r[0]}</td><td>${r[1] == null ? 'по запросу' : r[1] ? rub(r[1]) : 'в базе'}</td></tr>`).join('')}<tr><td><b>${C.model.basePrice ? 'Итого с лодкой' : 'Итого'}</b></td><td><b>${rub(p.sum)}</b></td></tr></table>
      ${unknown ? '<p>Позиции «по запросу» в итог не включены — их стоимость уточнит менеджер.</p>' : ''}
      <p>Открыть эту комплектацию в 3D на сайте: ${shareUrl()}</p><p>Смета предварительная. Сроки и доставку уточнит менеджер.</p>`;
    setTimeout(() => window.print(), 100);
  };
  // ---- заявка ----
  const dlg = $('#dlg');
  $('#lead').onclick = () => dlg.showModal?.(); $('#dlgClose').onclick = () => dlg.close();
  // телефон: не меньше 10 цифр, иначе форма не отправится и браузер покажет подсказку
  const phone = $('#leadForm input[name=phone]');
  const checkPhone = () => { const d = phone.value.replace(/\D/g, ''); phone.setCustomValidity(d.length >= 10 && d.length <= 12 ? '' : 'Введите номер полностью, например +7 900 123-45-67'); };
  phone.addEventListener('input', checkPhone); checkPhone();
  // заявка уходит на почту производителя через FormSubmit (formsubmit.co); при сбое — показываем контакты
  // контакты в окне заявки: почта, MAX (личная ссылка max.ru/u/… — если задана в config, иначе номер с набором)
  const tel = C.leadMax ? 'tel:' + C.leadMax.replace(/[^\d+]/g, '') : '';
  if (C.leadEmail || C.leadMax) $('#leadContacts').innerHTML = 'Или напишите нам: ' + [C.leadEmail && `<a href="mailto:${C.leadEmail}">${C.leadEmail}</a>`,
    C.leadMaxUrl ? `<a href="${C.leadMaxUrl}" target="_blank" rel="noopener">Написать в MAX</a>` : C.leadMax && `MAX <a href="${tel}">${C.leadMax}</a>`].filter(Boolean).join(' · ');
  $('#leadForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button[type=submit]'), p = price();
    if (!C.leadEmail) { dlg.close(); toast('Спасибо! Менеджер свяжется с вами'); return; }
    btn.disabled = true; btn.textContent = 'Отправляем…';
    const data = { _subject: 'Заявка с конструктора: ' + C.model.name, _template: 'table', _captcha: 'false', ...(C.leadCc ? { _cc: C.leadCc } : {}),
      'Имя': f.elements['name'].value, 'Телефон': f.elements['phone'].value, 'Модель': C.model.name,
      'Комплектация': p.rows.map(r => '• ' + r[0] + ' — ' + (r[1] == null ? 'по запросу' : r[1] ? rub(r[1]) : 'в базе')).join('\n'),
      'Итого': rub(p.sum), 'Ссылка на комплектацию': shareUrl() };
    try {
      const r = await fetch('https://formsubmit.co/ajax/' + C.leadEmail, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
      if (!r.ok) throw new Error(r.status);
      dlg.close(); f.reset(); checkPhone(); toast('Спасибо! Заявка отправлена, менеджер свяжется с вами');
    } catch (err) {
      toast('Не удалось отправить. Напишите нам: ' + [C.leadEmail, C.leadMax && 'MAX ' + C.leadMax].filter(Boolean).join(', '));
    } finally { btn.disabled = false; btn.textContent = 'Отправить'; }
  });

  window.addEventListener('hashchange', () => { if (new URLSearchParams(location.hash.slice(1)).get('k') === '1') location.reload(); });   // ссылку вставили в уже открытую вкладку
  readHash(); update();
  // свежие цены из Google Таблицы пришли позже — подставляем, выбор клиента не трогаем
  window.BOAT_PRICES?.then(ok => { if (!ok) return;
    paintLineup(); paintModel(); paintSeat(); paintMotors(); paintGfx(); paintTrailer();
    $$('.opt').forEach(b => { const i = allItems.find(x => x.id === b.dataset.o), e = b.querySelector('.pr'); if (e && i) e.textContent = i.price == null ? 'по запросу' : '+' + rub(i.price); });
    update(); });
})();
