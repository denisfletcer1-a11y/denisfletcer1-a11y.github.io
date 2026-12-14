// Данные конструктора — меняются здесь, без правки 3D-кода.
// Цены опций — из прайса «Парус. Наши лодки». basePrice: null — цену лодки уточняем у производителя.
window.BOAT_CONFIG = {
  brand: 'Парус', slogan: 'Наши лодки',
  // заявки с конструктора — на почту производителя (FormSubmit); контакты показываются в окне заявки
  leadEmail: 'nahilodkiparus@mail.ru', leadMax: '+7 917 515-12-12',
  leadMaxUrl: '',   // личная ссылка MAX вида https://max.ru/u/… (в приложении: Контакты → + → Пригласить по ссылке) — появится кнопка «Написать в MAX»
  leadCc: '',       // копия заявок на вторую почту, например 'parus4545lodki@gmail.com'
  // Google Таблица цен (Файл → Поделиться → Опубликовать в интернете → CSV); пусто — цены ниже
  pricesUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTmt1K7tiP9eU3hs_0icG-gcpbBo3NAqCKV_YK_6s4hrUTpKDCutio47Pz5hoQg1O8FSutv9cPqtK5V/pub?gid=2071165877&single=true&output=csv',
  model: { id: '420j', engine: 'p420j', name: 'Парус 420 J', type: 'с консолью', size: '4,2 м · 3–4 человека · до 350 кг', note: 'Корпус из ПНД: днище 8 мм, борта 6 мм. Мотор до 10 л.с. Ветровое остекление, кокпит 2 м. Вес лодки 140 кг.', basePrice: 210000, oldPrice: 249000,
    base: ['Носовой рундук', 'Кормовой рундук', 'Передвижная лавка-рундук', '4 кормовые швартовочные утки', 'Носовой рым', 'Крепление для датчика эхолота', 'Крепление для страховки мотора (рым)', 'Сливная пробка', 'Петли и замки из морского пластика', 'Крепёж из нержавеющей стали', 'Стекло в консоли'] },
  // линейка производителя (цены с сайта nashilodki.com); 3D по файлам производителя — 420 J, DC, DCF, R
  lineup: [
    { id: '370j', name: '370 J', price: 190000, img: 'img/thumb-420j.webp' }, { id: '400j', name: '400 J', price: 197000, img: 'img/thumb-420j.webp' },
    { id: '420j', active: true, name: '420 J', price: 210000, img: 'img/thumb-p420j.webp?v=2', href: 'index.html' },
    { id: '420dc', name: '420 DC', price: 210000, img: 'img/thumb-p420dc.webp?v=2', href: 'p420dc.html' },
    { id: '420dcf', name: '420 DCF', price: 220000, img: 'img/thumb-p420dcf.webp?v=2', href: 'p420dcf.html', tag: 'новинка' },
    { id: '420r', name: '420 R', price: 175000, img: 'img/thumb-p420r.webp?v=2', href: 'p420r.html', tag: 'румпель' },
  ],
  graphics: [ { id: 'none', name: 'Без графики' }, { id: 'text', name: 'Надпись' }, { id: 'stripe', name: 'Надпись и полоса' } ],
  // цвет корпуса — только серый (письмо производителя 14.12)
  colors: [ { id: 'graphite', name: 'Серый', hex: '#3b3f45' } ],
  // группы опций — по заказ-наряду производителя (14.12.2026); visual — есть на 3D; needs — зависимость; off — взаимоисключение
  groups: [
    { title: 'Конструкция и усиление', items: [
      { id: 'redan', name: 'Реданы', qty: '2 шт.', price: 3000, visual: true },
      { id: 'keelguard', name: 'Кильгард', qty: '1 шт.', price: 4000, visual: true },
      { id: 'kring', name: 'Установка кринолинов', qty: '2 шт.', price: 10000 },
      { id: 'kring_hatch', name: 'Люки в кринолины', qty: '2 шт.', price: 7000, visual: true, needs: 'kring', needsText: 'Сначала добавьте кринолины' },
      { id: 'capot_plate', name: 'Усиление капота под электроякорь и лебёдку', qty: '1 шт.', price: 3000, inner: true, hint: 'внутри корпуса, подсветим на 3D' },
      { id: 'rails', name: 'Леера на капот', qty: '2 шт.', price: 3000, visual: true },
      { id: 'ladder_plate', name: 'Усиление потопчины под лестницу', qty: '1 шт.', price: 1500, inner: true, hint: 'внутри корпуса, подсветим на 3D' },
    ] },
    { title: 'Оснащение', items: [
      { id: 'luvers', name: 'Подготовка под люверсы ходового тента', qty: '1 шт.', price: 5000, visual: true },
      { id: 'echo_tub', name: 'Ванночка под датчик эхолота', qty: '1 шт.', price: 5000, visual: true },
      { id: 'floor_aft', name: 'Пол фанерный в заднем рундуке', qty: '1 шт.', price: 3000, visual: true, hint: 'видно, если открыть люк' },
      { id: 'floor_anchor', name: 'Пол в якорном рундуке', qty: '1 шт.', price: 1500, visual: true, hint: 'видно, если открыть люк' },
      { id: 'oars', name: 'Вёсла, уключины и подуключины', qty: '2 шт.', price: 8000, visual: true },
      { id: 'tow', name: 'Крепления для буксира лыжника и ватрушки', qty: '2 шт.', price: 4000 },
      { id: 'shelf_boxes', name: 'Рундуки в полках и под полкой', qty: '1 шт.', price: 5000, visual: true },
      { id: 'speakers', name: 'Подиум для колонок и магнитолы', qty: '1 шт.', price: 5000, visual: true },
    ] },
    { title: 'Комфорт', items: [
      { id: 'sofa_split', name: 'Диван на задний рундук, раздельный', qty: '1 шт.', price: 22000, off: 'sofa_solid' },
      { id: 'sofa_solid', name: 'Диван на задний рундук, цельный', qty: '1 шт.', price: 18000, off: 'sofa_split' },
    ] },
    { title: 'Дополнительно', items: [
      { id: 'film', name: 'Оклейка бортов плёнкой с 2 сторон', qty: '1 шт.', price: 19000 },
      { id: 'tent_run', name: 'Тент ходовой', qty: '1 шт.', price: 72000, visual: true, off: 'tent_trans' },
      { id: 'tent_trans', name: 'Тент транспортировочный', qty: '1 шт.', price: 3000, visual: true, off: 'tent_run', hint: 'на 3D закрывает остальные опции' },
    ] },
    { title: 'Прицеп: дополнительно', items: [
      { id: 'tr_straps', name: 'Автоматические стяжки', qty: '3 шт.', price: 10000, needs: 'trailer', needsText: 'Сначала выберите прицеп' },
      { id: 'tr_rollers', name: 'Ролики на ложементы', qty: '2 шт.', price: 5000, needs: 'trailer', needsText: 'Сначала выберите прицеп' },
      { id: 'tr_setup', name: 'Настройка прицепа', qty: '1 шт.', price: 1000, needs: 'trailer', needsText: 'Сначала выберите прицеп' },
    ] },
  ],
  seat: { price: 6000, bases: [ { id: 'tumba', name: 'Тумба под кресло (фанера)', price: 3000 } ] },
  // моторы и прицеп — по заказ-наряду производителя
  motors: [ { id: '', name: 'Без мотора', price: 0 }, { id: 'hangkai', name: 'Ханкай 9.9-20, комплект', price: 175000 }, { id: 'hangkai30', name: 'Ханкай 9.9-30, комплект', price: 195000 }, { id: 'hangkai40', name: 'Ханкай 9.9-40, комплект', price: 223000 } ],
  trailer: { name: 'Прицеп «Русич 450»', price: 77000 },
};
