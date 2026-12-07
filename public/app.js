(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  let data = { settings: {}, categories: [], products: [] };
  const state = { cat: 'all', q: '', sort: 'default' };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const catById = id => data.categories.find(c => c.id === id);

  // описание по умолчанию для товаров, у которых оно ещё не заполнено
  const DESC_BY_CAT = {
    uteplitel: 'Тепло- и звукоизоляционный материал для кровли, стен и перекрытий.',
    plenki: 'Рулонный паро- и ветрозащитный материал для подкровельного пространства.',
    krovlya: 'Кровельный материал и доборные элементы для устройства кровли.',
    gidroizol: 'Материал для гидроизоляции кровли, фундамента и влажных помещений.',
    gkl: 'Элемент каркаса или облицовки на основе гипсокартона.',
    plity: 'Листовой материал для черновой отделки, настила и мебельного производства.',
    pena: 'Монтажная пена для заполнения швов и крепления строительных элементов.',
    sayding: 'Фасадный сайдинг и доборный профиль для облицовки здания.',
    vodostok: 'Элемент водосточной системы для организованного отвода дождевой воды.',
    metall: 'Листовой металлопрокат для кровли, фасада и ограждений.',
    antiseptik: 'Защитное средство для древесины от влаги и биопоражений.',
    smesi: 'Сухая строительная смесь для кладочных и отделочных работ.'
  };
  function descriptionFor(p) {
    if (p.description && p.description.trim()) return p.description;
    const cat = catById(p.categoryId);
    const base = (cat && DESC_BY_CAT[cat.id]) || 'Строительный материал для ремонта и отделки.';
    const spec = Object.values(p.specs || {}).find(v => String(v || '').trim());
    return base + (spec ? ' Размер/фасовка: ' + spec + '.' : '') + ' Наличие и актуальную цену уточняйте у менеджера.';
  }

  function specRows(p) {
    const cat = catById(p.categoryId);
    if (!cat) return [];
    return cat.fields
      .map(f => ({ label: f.label, value: (p.specs && p.specs[f.id]) ? p.specs[f.id] + (f.unit ? ' ' + f.unit : '') : '' }))
      .filter(r => r.value);
  }

  function priceTag(p, large) {
    const t = el('span', 'tag' + (large ? ' tag--lg' : '') + (p.price > 0 ? '' : ' tag--ask'));
    t.appendChild(document.createTextNode(p.price > 0 ? fmt.format(p.price) + ' ₽' : 'Цена по запросу'));
    if (p.price > 0 && p.priceUnit) t.appendChild(el('small', null, p.priceUnit));
    return t;
  }

  function image(p, cls, srcOverride) {
    const src = srcOverride || p.image;
    if (src) {
      const img = document.createElement('img');
      img.src = src; img.alt = p.name; img.loading = 'lazy';
      img.decoding = 'async';
      return img;
    }
    const ph = el('div', 'ph', 'Фото появится позже');
    return ph;
  }

  function variantList(p) {
    if (Array.isArray(p.variants) && p.variants.length > 1) return p.variants.filter(v => v && v.image);
    return [];
  }

  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = data.products.filter(p => {
      if (state.cat !== 'all' && p.categoryId !== state.cat) return false;
      if (!q) return true;
      const cat = catById(p.categoryId);
      return (p.name + ' ' + (cat ? cat.name : '') + ' ' + (p.description || '')).toLowerCase().includes(q);
    });
    if (state.sort === 'asc') list = list.slice().sort((a, b) => a.price - b.price);
    if (state.sort === 'desc') list = list.slice().sort((a, b) => b.price - a.price);
    if (state.sort === 'name') list = list.slice().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return list;
  }

  function renderChips() {
    const box = $('chips');
    box.textContent = '';
    const counts = {};
    data.products.forEach(p => { counts[p.categoryId] = (counts[p.categoryId] || 0) + 1; });
    const add = (id, name, n) => {
      const b = el('button', 'chip', name);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.cat === id));
      b.appendChild(el('small', null, String(n)));
      b.addEventListener('click', () => { state.cat = id; renderChips(); renderGrid(); toResults(); });
      box.appendChild(b);
    };
    add('all', 'Все', data.products.length);
    data.categories.filter(c => counts[c.id]).forEach(c => add(c.id, c.name, counts[c.id]));
    const active = box.querySelector('[aria-pressed="true"]');
    if (active && box.scrollWidth > box.clientWidth) {
      box.scrollLeft = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2;
    }
  }

  // после смены фильтра — к началу списка, если пользователь уже ушёл ниже
  function toResults() {
    const tools = $('tools');
    const top = $('results').getBoundingClientRect().top - (tools.classList.contains('is-stuck') ? tools.offsetHeight : 0);
    if (top < 0) window.scrollBy({ top: top - 8, behavior: 'smooth' });
  }

  function renderGrid() {
    const list = filtered();
    const grid = $('grid');
    grid.textContent = '';
    $('empty').hidden = list.length > 0;
    $('count').textContent = list.length ? 'Найдено: ' + list.length : '';
    list.forEach(p => {
      const cat = catById(p.categoryId);
      const card = el('button', 'card');
      card.type = 'button';
      const vars = variantList(p);
      const imgBox = el('div', 'card__img');
      const imgNode = image(p, null, vars[0] ? vars[0].image : p.image);
      imgBox.appendChild(imgNode);
      if (vars.length) {
        const sw = el('div', 'swatches swatches--card');
        const nameElRef = null;
        vars.forEach((v, i) => {
          const b = el('button', 'swatch' + (i===0 ? ' is-active' : ''));
          b.type = 'button';
          b.title = v.label || '';
          b.setAttribute('aria-label', v.label || ('Цвет ' + (i+1)));
          if (v.image) { const t = document.createElement('img'); t.src=v.image; t.alt=v.label||''; t.loading='lazy'; b.appendChild(t); }
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            sw.querySelectorAll('.swatch').forEach(x=>x.classList.remove('is-active'));
            b.classList.add('is-active');
            if (imgNode.tagName === 'IMG') imgNode.src = v.image;
          });
          sw.appendChild(b);
        });
        imgBox.appendChild(sw);
      }
      const body = el('div', 'card__body');
      body.appendChild(el('span', 'card__cat', cat ? cat.name : ''));
      body.appendChild(el('h3', 'card__name', p.name));
      body.appendChild(el('p', 'card__desc', descriptionFor(p)));
      const rows = specRows(p).slice(0, 3);
      if (rows.length) {
        const dl = el('dl', 'specs');
        rows.forEach(r => { dl.appendChild(el('dt', null, r.label)); dl.appendChild(el('dd', null, r.value)); });
        body.appendChild(dl);
      }
      const foot = el('div', 'card__foot');
      foot.appendChild(priceTag(p));
      foot.appendChild(el('span', 'stock' + (p.inStock ? ' ok' : ''), p.inStock ? 'В наличии' : 'Под заказ'));
      body.appendChild(foot);
      card.append(imgBox, body);
      card.addEventListener('click', () => openProduct(p.id));
      grid.appendChild(card);
    });
  }

  /* окно товара */
  const dlg = $('dlg');
  function openProduct(id, skipHash) {
    const p = data.products.find(x => x.id === id);
    if (!p) return;
    const cat = catById(p.categoryId);
    const body = $('dlgBody');
    body.textContent = '';
    const vars = variantList(p);
    const imgBox = el('div', 'dlg__img');
    const mainImg = image(p, null, vars[0] ? vars[0].image : p.image);
    imgBox.appendChild(mainImg);
    let activeLabel = vars[0] ? vars[0].label : '';
    if (vars.length) {
      const sw = el('div', 'swatches swatches--dlg');
      vars.forEach((v, i) => {
        const b = el('button', 'swatch' + (i===0 ? ' is-active' : ''));
        b.type='button'; b.title=v.label||''; b.setAttribute('aria-label', v.label || ('Цвет '+(i+1)));
        if (v.image) { const t=document.createElement('img'); t.src=v.image; t.alt=v.label||''; t.loading='lazy'; b.appendChild(t); }
        const cap = el('span','swatch__label', v.label || '');
        b.appendChild(cap);
        b.addEventListener('click', () => {
          sw.querySelectorAll('.swatch').forEach(x=>x.classList.remove('is-active'));
          b.classList.add('is-active');
          if (mainImg.tagName==='IMG') mainImg.src = v.image;
          activeLabel = v.label || '';
          const sub = info.querySelector('.dlg__variant');
          if (sub) sub.textContent = activeLabel ? ('Цвет: ' + activeLabel) : '';
        });
        sw.appendChild(b);
      });
      imgBox.appendChild(sw);
    }
    const info = el('div', 'dlg__info');
    info.appendChild(el('span', 'card__cat', cat ? cat.name : ''));
    const h = el('h2', null, p.name); h.id = 'dlgTitle';
    info.appendChild(h);
    if (vars.length) {
      const vnote = el('p', 'dlg__variant', activeLabel ? ('Цвет: ' + activeLabel) : '');
      info.appendChild(vnote);
    }
    const rows = specRows(p);
    if (rows.length) {
      const t = el('table', 'table');
      rows.forEach(r => {
        const tr = document.createElement('tr');
        tr.appendChild(el('th', null, r.label));
        tr.appendChild(el('td', null, r.value));
        t.appendChild(tr);
      });
      info.appendChild(t);
    }
    info.appendChild(el('p', 'dlg__desc', descriptionFor(p)));
    const pr = el('div', 'dlg__price');
    pr.appendChild(priceTag(p, true));
    pr.appendChild(el('span', 'stock' + (p.inStock ? ' ok' : ''), p.inStock ? 'В наличии' : 'Под заказ'));
    info.appendChild(pr);
    const s = data.settings;
    if (s.phone) {
      const tel = 'tel:' + s.phone.replace(/[^\d+]/g, '');
      const c = el('p', 'dlg__contact', 'Уточнить наличие и условия: ');
      const a = el('a', null, s.phone);
      a.href = tel;
      c.appendChild(a);
      info.appendChild(c);
      const call = el('a', 'dlg__call', 'Позвонить');
      call.href = tel;
      info.appendChild(call);
    }
    body.append(imgBox, info);
    const hash = '#p=' + encodeURIComponent(id);
    if (!dlg.open) {
      dlg.showModal();
      document.documentElement.classList.add('is-locked');
      dlg.scrollTop = 0;
      // отдельная запись в истории: кнопка «Назад» на телефоне закроет окно, а не уведёт с сайта
      if (!skipHash) { history.pushState({ dlg: 1 }, '', hash); pushed = true; }
    } else if (!skipHash) history.replaceState(history.state, '', hash);
  }
  let pushed = false;
  function closeDialog() { if (dlg.open) dlg.close(); }
  $('dlgClose').addEventListener('click', closeDialog);
  dlg.addEventListener('click', e => { if (e.target === dlg) closeDialog(); });
  dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('is-locked');
    if (pushed) { pushed = false; history.back(); }
    else history.replaceState(null, '', location.pathname + location.search);
  });
  window.addEventListener('popstate', () => {
    if (dlg.open) { pushed = false; dlg.close(); }
    else {
      const m = location.hash.match(/^#p=(.+)$/);
      if (m) openProduct(decodeURIComponent(m[1]), true);
    }
  });

  /* липкая панель поиска и кнопка «наверх» */
  const tools = $('tools'), totop = $('totop');
  const sentinel = document.createElement('div');
  tools.before(sentinel);
  new IntersectionObserver(([e]) => tools.classList.toggle('is-stuck', !e.isIntersecting)).observe(sentinel);
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { totop.hidden = window.scrollY < 1200; ticking = false; });
  }, { passive: true });
  totop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  /* настройки сайта */
  function applySettings() {
    const s = data.settings;
    $('siteName').textContent = s.siteName || 'СтройРезерв';
    document.title = (s.siteName || 'СтройРезерв') + ' — стройматериалы в Чите';
    const logo = $('logoImg');
    if (logo && s.logo) logo.src = s.logo;
    $('dealerLine').textContent = s.dealerLine || 'Официальный дилер';
    $('brands').textContent = s.brands || '';
    $('tagline').textContent = s.tagline || '';
    const ph = $('phone');
    $('phoneText').textContent = s.phone || '';
    ph.hidden = !s.phone;
    if (s.phone) ph.href = 'tel:' + s.phone.replace(/[^\d+]/g, '');
    $('hours').textContent = s.hours || '';
    $('note').textContent = s.priceNote || '';
    const addr = $('address');
    addr.textContent = '';
    [s.address, s.email].filter(Boolean).forEach((line, i) => {
      if (i) addr.appendChild(document.createElement('br'));
      addr.appendChild(document.createTextNode(line));
    });
  }

  $('q').addEventListener('input', e => { state.q = e.target.value; renderGrid(); });
  // Enter на телефоне: спрятать клавиатуру, чтобы были видны результаты
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); toResults(); } });
  $('sort').addEventListener('change', e => { state.sort = e.target.value; renderGrid(); toResults(); });

  fetch('/api/catalog', { cache: 'no-store' })
    .then(r => r.json())
    .then(d => {
      data = d;
      applySettings(); renderChips(); renderGrid();
      const m = location.hash.match(/^#p=(.+)$/);
      if (m) openProduct(decodeURIComponent(m[1]), true);
    })
    .catch(() => { $('count').textContent = 'Не удалось загрузить каталог. Обновите страницу.'; });
})();
