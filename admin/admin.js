(function () {
  'use strict';
  const API = location.pathname.replace(/\/?$/, '/') + 'api';
  const root = document.getElementById('app');
  const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const UNITS = ['за шт', 'за м²', 'за м³', 'за пог. м', 'за упаковку', 'за лист', 'за мешок', 'за кг', 'за тонну'];

  let db = null;
  let dirty = false;
  let tab = 'products';
  const flt = { q: '', cat: 'all' };

  /* ---------- помощники ---------- */
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden') n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return n;
  }
  function toast(text, isErr) {
    const t = h('div', { class: 'toast' + (isErr ? ' err' : ''), role: 'status' }, text);
    document.body.append(t);
    setTimeout(() => t.remove(), isErr ? 5000 : 2200);
  }
  async function api(method, route, body, raw) {
    const opt = { method, headers: {}, credentials: 'same-origin' };
    if (raw) { opt.body = raw; opt.headers['Content-Type'] = 'application/octet-stream'; }
    else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    const r = await fetch(API + route, opt);
    let data = {};
    try { data = await r.json(); } catch (e) { /* пусто */ }
    if (r.status === 401 && route !== '/login') { db = null; render(); throw new Error('Войдите снова'); }
    if (!r.ok) throw new Error(data.error || 'Ошибка ' + r.status);
    return data;
  }
  const catOf = id => db.categories.find(c => c.id === id);
  const newId = p => p + Math.random().toString(16).slice(2, 10);
  function markDirty() { dirty = true; updateSaveState(); }
  function updateSaveState() {
    const s = document.getElementById('saveState');
    const b = document.getElementById('saveBtn');
    if (!s || !b) return;
    s.textContent = dirty ? 'Есть несохранённые изменения' : 'Всё сохранено';
    s.className = 'state' + (dirty ? ' dirty' : '');
    b.disabled = !dirty;
  }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  async function save() {
    const b = document.getElementById('saveBtn');
    if (b) b.disabled = true;
    try {
      db = await api('PUT', '/data', db);
      dirty = false;
      toast('Сохранено — сайт обновлён');
      render();
    } catch (e) { toast(e.message, true); updateSaveState(); }
  }

  /* ---------- вход ---------- */
  function loginView() {
    const err = h('div', { class: 'msg err', hidden: true });
    const pass = h('input', { type: 'password', autocomplete: 'current-password', required: true, autofocus: true });
    const form = h('form', {
      onsubmit: async e => {
        e.preventDefault();
        err.hidden = true;
        try {
          await api('POST', '/login', { password: pass.value });
          db = await api('GET', '/data');
          render();
        } catch (ex) { err.textContent = ex.message; err.hidden = false; pass.select(); }
      }
    },
      h('h1', null, 'Управление каталогом'),
      h('label', { class: 'f' }, h('span', null, 'Пароль'), pass),
      h('button', { class: 'btn btn--primary', type: 'submit' }, 'Войти'),
      err
    );
    return h('div', { class: 'login' }, form);
  }

  /* ---------- каркас ---------- */
  function shell(content) {
    const tabs = [['products', 'Товары'], ['prices', 'Цены'], ['categories', 'Категории'], ['settings', 'Настройки']];
    return h('div', null,
      h('div', { class: 'bar' }, h('div', { class: 'bar__in' },
        h('strong', null, 'Каталог'),
        h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, name]) =>
          h('button', { class: 'tab', role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; render(); } }, name))),
        h('div', { class: 'save' },
          h('span', { id: 'saveState', class: 'state' }),
          h('button', { id: 'saveBtn', class: 'btn btn--primary', onclick: save }, 'Сохранить'),
          h('a', { class: 'btn', href: '/', target: '_blank', rel: 'noopener', style: 'text-decoration:none;color:#fff' }, 'Открыть сайт'),
          h('button', { class: 'btn', onclick: async () => {
            if (dirty && !confirm('Есть несохранённые изменения. Выйти без сохранения?')) return;
            dirty = false; try { await api('POST', '/logout'); } catch (e) { /* ок */ } db = null; render();
          } }, 'Выйти')
        )
      )),
      h('main', null, content)
    );
  }

  /* ---------- товары ---------- */
  function productsView() {
    const wrap = h('div');
    const search = h('input', { type: 'search', placeholder: 'Поиск по названию', value: flt.q, oninput: e => { flt.q = e.target.value; fill(); } });
    const catSel = h('select', { onchange: e => { flt.cat = e.target.value; fill(); } },
      h('option', { value: 'all' }, 'Все категории'),
      db.categories.map(c => h('option', { value: c.id, selected: flt.cat === c.id }, c.name)));
    const tbody = h('tbody');
    const countEl = h('p', { class: 'hint' });

    function fill() {
      tbody.textContent = '';
      const q = flt.q.trim().toLowerCase();
      const list = db.products.filter(p => (flt.cat === 'all' || p.categoryId === flt.cat) && (!q || p.name.toLowerCase().includes(q)));
      countEl.textContent = 'Показано: ' + list.length + ' из ' + db.products.length;
      if (!list.length) tbody.append(h('tr', null, h('td', { colspan: 5, class: 'empty' },
        db.products.length ? 'Ничего не найдено' : 'Товаров пока нет. Нажмите «Добавить товар».')));
      list.forEach(p => tbody.append(row(p)));
    }
    function row(p) {
      const cat = catOf(p.categoryId);
      const tr = h('tr', { class: p.visible ? '' : 'hidden-row' });
      const img = p.image ? h('img', { class: 'thumb', src: p.image, alt: '' }) : h('div', { class: 'thumb thumb--empty' }, 'нет фото');
      const price = h('input', { class: 'price-in', type: 'number', min: 0, step: '0.01', value: p.price, 'aria-label': 'Цена: ' + p.name,
        oninput: e => { p.price = Number(e.target.value) || 0; markDirty(); } });
      const stock = h('label', { class: 'pill' }, h('input', { type: 'checkbox', checked: p.inStock, onchange: e => { p.inStock = e.target.checked; markDirty(); } }), 'В наличии');
      const vis = h('label', { class: 'pill' }, h('input', { type: 'checkbox', checked: p.visible, onchange: e => { p.visible = e.target.checked; tr.classList.toggle('hidden-row', !p.visible); markDirty(); } }), 'Показывать');
      tr.append(
        h('td', null, img),
        h('td', { class: 'name-cell' }, p.name, h('small', null, cat ? cat.name : '')),
        h('td', null, price, h('div', { class: 'hint' }, p.priceUnit)),
        h('td', null, stock, h('br'), vis),
        h('td', null, h('div', { class: 'cell-actions' },
          h('button', { class: 'btn', onclick: () => editProduct(p) }, 'Изменить'),
          h('button', { class: 'btn btn--danger', onclick: () => {
            if (!confirm('Удалить «' + p.name + '»?')) return;
            db.products = db.products.filter(x => x !== p); markDirty(); fill();
          } }, 'Удалить')))
      );
      return tr;
    }

    wrap.append(
      h('h2', null, 'Товары'),
      h('div', { class: 'toolbar' }, search, catSel,
        h('button', { class: 'btn btn--primary', onclick: () => {
          if (!db.categories.length) return toast('Сначала создайте категорию', true);
          editProduct(null);
        } }, '+ Добавить товар')),
      h('table', { class: 'list' },
        h('thead', null, h('tr', null, ['', 'Название', 'Цена, ₽', 'Статус', ''].map(t => h('th', null, t)))),
        tbody),
      countEl,
      h('p', { class: 'hint' }, 'Цену можно менять прямо в таблице. Изменения попадут на сайт после нажатия «Сохранить».')
    );
    fill();
    return wrap;
  }

  /* ---------- окно товара ---------- */
  function editProduct(orig) {
    const isNew = !orig;
    const p = isNew
      ? { id: newId('p'), categoryId: (flt.cat !== 'all' ? flt.cat : db.categories[0].id), name: '', price: 0, priceUnit: 'за шт', inStock: true, visible: true, image: '', specs: {}, description: '' }
      : JSON.parse(JSON.stringify(orig));
    const dlg = h('dialog');
    const err = h('div', { class: 'msg err', hidden: true });
    const specsBox = h('div', { class: 'row' });
    const imgBox = h('div', { class: 'imgbox' });

    function drawSpecs() {
      specsBox.textContent = '';
      const cat = catOf(p.categoryId);
      if (!cat || !cat.fields.length) { specsBox.append(h('p', { class: 'hint' }, 'У этой категории нет характеристик. Добавьте их во вкладке «Категории».')); return; }
      cat.fields.forEach(f => specsBox.append(h('label', { class: 'f' },
        h('span', null, f.label + (f.unit ? ', ' + f.unit : '')),
        h('input', { type: 'text', value: p.specs[f.id] || '', oninput: e => { p.specs[f.id] = e.target.value; } }))));
    }
    function drawImage() {
      imgBox.textContent = '';
      imgBox.append(p.image ? h('img', { src: p.image, alt: '' }) : h('div', { class: 'thumb--empty' }, 'нет фото'));
      const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: async e => {
        const f = e.target.files[0]; if (!f) return;
        err.hidden = true;
        try { p.image = await upload(f); drawImage(); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
      } });
      imgBox.append(h('div', null,
        h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, p.image ? 'Заменить фото' : 'Загрузить фото'),
        p.image ? h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => { p.image = ''; drawImage(); } }, 'Убрать') : null,
        h('p', { class: 'hint' }, 'JPG, PNG или WebP. Большие фото уменьшатся сами.'), file));
    }
    drawSpecs(); drawImage();

    const nameIn = h('input', { type: 'text', value: p.name, required: true, oninput: e => { p.name = e.target.value; } });
    const catIn = h('select', { onchange: e => { p.categoryId = e.target.value; drawSpecs(); } },
      db.categories.map(c => h('option', { value: c.id, selected: c.id === p.categoryId }, c.name)));
    const priceIn = h('input', { type: 'number', min: 0, step: '0.01', value: p.price, oninput: e => { p.price = Number(e.target.value) || 0; } });
    const unitList = h('datalist', { id: 'units' }, UNITS.map(u => h('option', { value: u })));
    const unitIn = h('input', { type: 'text', list: 'units', value: p.priceUnit, oninput: e => { p.priceUnit = e.target.value; } });
    const desc = h('textarea', { oninput: e => { p.description = e.target.value; } }); desc.value = p.description;

    dlg.append(
      h('div', { class: 'dlg__head' }, h('h3', null, isNew ? 'Новый товар' : 'Изменить товар'),
        h('button', { class: 'btn btn--ghost', onclick: () => dlg.close() }, 'Закрыть')),
      h('div', { class: 'dlg__body' },
        h('label', { class: 'f' }, h('span', null, 'Название'), nameIn),
        h('div', { class: 'row' },
          h('label', { class: 'f' }, h('span', null, 'Категория'), catIn),
          h('label', { class: 'f' }, h('span', null, 'Цена, ₽'), priceIn),
          h('label', { class: 'f' }, h('span', null, 'Цена указана'), unitIn), unitList),
        h('div', { class: 'checks' },
          h('label', { class: 'pill' }, h('input', { type: 'checkbox', checked: p.inStock, onchange: e => { p.inStock = e.target.checked; } }), 'В наличии (иначе «Под заказ»)'),
          h('label', { class: 'pill' }, h('input', { type: 'checkbox', checked: p.visible, onchange: e => { p.visible = e.target.checked; } }), 'Показывать на сайте')),
        imgBox,
        h('div', null, h('strong', null, 'Характеристики'), h('div', { style: 'height:8px' }), specsBox),
        h('label', { class: 'f' }, h('span', null, 'Описание (необязательно)'), desc),
        err),
      h('div', { class: 'dlg__foot' },
        h('button', { class: 'btn', onclick: () => dlg.close() }, 'Отмена'),
        h('button', { class: 'btn btn--primary', onclick: () => {
          if (!p.name.trim()) { err.textContent = 'Введите название'; err.hidden = false; nameIn.focus(); return; }
          if (isNew) db.products.unshift(p);
          else db.products[db.products.indexOf(orig)] = p;
          markDirty(); dlg.close(); render();
        } }, 'Применить'))
    );
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    nameIn.focus();
  }

  /* загрузка с уменьшением */
  async function upload(file) {
    let blob = file;
    try {
      const bmp = await createImageBitmap(file);
      const max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (k < 1 || file.size > 1.5 * 1024 * 1024) {
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
        blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
      }
    } catch (e) { blob = file; }
    const res = await api('POST', '/upload', undefined, blob);
    return res.url;
  }

  /* ---------- массовое изменение цен ---------- */
  function pricesView() {
    let scope = 'all', pct = 5, round = 1;
    const out = h('p', { class: 'preview' });
    const btn = h('button', { class: 'btn btn--primary' }, 'Применить');
    const targets = () => db.products.filter(p => scope === 'all' || p.categoryId === scope);
    const calc = p => {
      let v = p.price * (1 + pct / 100);
      if (round > 0) v = Math.round(v / round) * round;
      return Math.max(0, Math.round(v * 100) / 100);
    };
    function preview() {
      const t = targets();
      btn.disabled = !t.length || !pct;
      if (!t.length) { out.textContent = 'В выбранной категории нет товаров.'; return; }
      const s = t[0];
      out.textContent = 'Будет изменено товаров: ' + t.length + '. Пример: «' + s.name + '» — ' + fmt.format(s.price) + ' ₽ → ' + fmt.format(calc(s)) + ' ₽.';
    }
    btn.onclick = () => {
      const t = targets();
      if (!confirm('Изменить цены у ' + t.length + ' товаров на ' + pct + '%?')) return;
      t.forEach(p => { p.price = calc(p); });
      markDirty(); toast('Цены изменены. Нажмите «Сохранить», чтобы обновить сайт.');
      render();
    };
    const v = h('div', null,
      h('h2', null, 'Изменить цены сразу'),
      h('div', { class: 'panel' },
        h('div', { class: 'row' },
          h('label', { class: 'f' }, h('span', null, 'Где менять'), h('select', { onchange: e => { scope = e.target.value; preview(); } },
            h('option', { value: 'all' }, 'Во всём каталоге'), db.categories.map(c => h('option', { value: c.id }, c.name)))),
          h('label', { class: 'f' }, h('span', null, 'На сколько процентов (минус — снизить)'), h('input', { type: 'number', step: '0.1', value: pct, oninput: e => { pct = Number(e.target.value) || 0; preview(); } })),
          h('label', { class: 'f' }, h('span', null, 'Округлять до'), h('select', { onchange: e => { round = Number(e.target.value); preview(); } },
            h('option', { value: 1, selected: true }, '1 ₽'), h('option', { value: 10 }, '10 ₽'), h('option', { value: 100 }, '100 ₽'), h('option', { value: 0 }, 'Не округлять')))),
        out, h('div', { style: 'height:12px' }), btn),
      h('p', { class: 'hint' }, 'Отдельную цену можно поменять во вкладке «Товары».')
    );
    preview();
    return v;
  }

  /* ---------- категории ---------- */
  function categoriesView() {
    const v = h('div', null, h('h2', null, 'Категории и характеристики'),
      h('p', { class: 'hint' }, 'Для каждой категории свой набор характеристик: например, у плитки — размер, площадь упаковки и толщина. Они появятся в карточке товара.'));
    db.categories.forEach(c => {
      const fieldsBox = h('div', { class: 'fields' });
      const drawFields = () => {
        fieldsBox.textContent = '';
        c.fields.forEach(f => fieldsBox.append(h('div', { class: 'field-row' },
          h('input', { type: 'text', value: f.label, placeholder: 'Название, например «Толщина»', 'aria-label': 'Название характеристики', oninput: e => { f.label = e.target.value; markDirty(); } }),
          h('input', { type: 'text', value: f.unit, placeholder: 'Единица: мм', 'aria-label': 'Единица измерения', oninput: e => { f.unit = e.target.value; markDirty(); } }),
          h('button', { class: 'btn btn--danger', onclick: () => {
            if (!confirm('Убрать характеристику «' + f.label + '»? Значения у товаров будут потеряны после сохранения.')) return;
            c.fields = c.fields.filter(x => x !== f); markDirty(); drawFields();
          } }, 'Убрать'))));
      };
      drawFields();
      const n = db.products.filter(p => p.categoryId === c.id).length;
      v.append(h('div', { class: 'panel' },
        h('div', { class: 'cat-head' },
          h('input', { type: 'text', value: c.name, 'aria-label': 'Название категории', oninput: e => { c.name = e.target.value; markDirty(); } }),
          h('button', { class: 'btn btn--danger', onclick: () => {
            if (n) return toast('В категории есть товары (' + n + '). Сначала удалите их или перенесите.', true);
            if (!confirm('Удалить категорию «' + c.name + '»?')) return;
            db.categories = db.categories.filter(x => x !== c); markDirty(); render();
          } }, 'Удалить')),
        h('p', { class: 'hint' }, 'Товаров: ' + n),
        fieldsBox,
        h('button', { class: 'btn', onclick: () => { c.fields.push({ id: newId('f'), label: '', unit: '' }); markDirty(); drawFields(); } }, '+ Характеристика')));
    });
    v.append(h('button', { class: 'btn btn--primary', onclick: () => {
      db.categories.push({ id: newId('c'), name: 'Новая категория', fields: [{ id: newId('f'), label: 'Размер', unit: 'мм' }] });
      markDirty(); render();
    } }, '+ Добавить категорию'));
    return v;
  }

  /* ---------- настройки ---------- */
  function settingsView() {
    const s = db.settings;
    const f = (key, label, wide) => h('label', { class: 'f' }, h('span', null, label),
      wide ? Object.assign(h('textarea', { oninput: e => { s[key] = e.target.value; markDirty(); } }), { value: s[key] || '' })
        : h('input', { type: 'text', value: s[key] || '', oninput: e => { s[key] = e.target.value; markDirty(); } }));
    const cur = h('input', { type: 'password', autocomplete: 'current-password' });
    const nxt = h('input', { type: 'password', autocomplete: 'new-password' });
    const pmsg = h('div', { class: 'msg', hidden: true });
    return h('div', null,
      h('h2', null, 'Настройки сайта'),
      h('div', { class: 'panel' },
        h('div', { class: 'row' },
          f('siteName', 'Название'), f('tagline', 'Заголовок на главной'),
          f('dealerLine', 'Подпись вверху'), f('phone', 'Телефон'),
          f('email', 'Почта'), f('address', 'Адрес'), f('hours', 'Часы работы'),
          f('brands', 'Производители (через ·)', true),
          f('logo', 'Путь к логотипу')),
        h('p', { class: 'hint' }, 'Логотип: /logo.svg, /logo.png, /logo.webp или путь загруженного фото из /uploads/.Файл /logo.svg можно просто заменить своим изображением.'),
        h('div', { style: 'height:12px' }), f('priceNote', 'Примечание внизу сайта (про цены)', true)),
      h('h2', null, 'Пароль'),
      h('div', { class: 'panel' },
        h('div', { class: 'row' },
          h('label', { class: 'f' }, h('span', null, 'Текущий пароль'), cur),
          h('label', { class: 'f' }, h('span', null, 'Новый пароль (от 8 символов)'), nxt)),
        h('div', { style: 'height:12px' }),
        h('button', { class: 'btn', onclick: async () => {
          pmsg.hidden = true;
          try {
            await api('POST', '/password', { current: cur.value, next: nxt.value });
            pmsg.className = 'msg ok'; pmsg.textContent = 'Пароль изменён'; cur.value = nxt.value = '';
          } catch (e) { pmsg.className = 'msg err'; pmsg.textContent = e.message; }
          pmsg.hidden = false;
        } }, 'Сменить пароль'), pmsg)
    );
  }

  /* ---------- отрисовка ---------- */
  function render() {
    root.textContent = '';
    if (!db) { root.append(loginView()); return; }
    const view = { products: productsView, prices: pricesView, categories: categoriesView, settings: settingsView }[tab]();
    root.append(shell(view));
    updateSaveState();
  }

  api('GET', '/data').then(d => { db = d; render(); }).catch(() => render());
})();
