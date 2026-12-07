'use strict';
/**
 * Информационный сайт строительных материалов.
 * Без внешних зависимостей: нужен только Node.js 18+.
 *
 *   node server.js
 *
 * При первом запуске создаётся data/config.json: секретный адрес админки и пароль.
 * Они печатаются в консоль ОДИН раз. Чтобы сбросить — удалите data/config.json.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const UPLOADS = path.join(DATA_DIR, 'uploads');
const PUBLIC = path.join(ROOT, 'public');
const ADMIN = path.join(ROOT, 'admin');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CFG_FILE = path.join(DATA_DIR, 'config.json');
const PORT = Number(process.env.PORT) || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// HOST=127.0.0.1 — принимать подключения только с этого компьютера (для работы через туннель)
const HOST = process.env.HOST || undefined;

fs.mkdirSync(UPLOADS, { recursive: true });

/* ---------- утилиты ---------- */
const uid = (n = 8) => crypto.randomBytes(n).toString('hex');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};

function writeJson(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function checkPassword(password, cfg) {
  const a = Buffer.from(hashPassword(String(password), cfg.salt), 'hex');
  const b = Buffer.from(cfg.passHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- конфиг (секретный путь + пароль) ---------- */
function loadConfig() {
  if (fs.existsSync(CFG_FILE)) return JSON.parse(fs.readFileSync(CFG_FILE, 'utf8'));
  const adminPath = (process.env.ADMIN_PATH || 'panel-' + uid(6)).replace(/[^a-zA-Z0-9_-]/g, '');
  const password = process.env.ADMIN_PASSWORD || uid(6);
  const salt = uid(16);
  const cfg = { adminPath, salt, passHash: hashPassword(password, salt) };
  writeJson(CFG_FILE, cfg);
  console.log('\n==============================================');
  console.log(' Админ-панель создана. СОХРАНИТЕ ЭТИ ДАННЫЕ:');
  console.log('   Адрес:  http://localhost:' + PORT + '/' + adminPath);
  console.log('   Пароль: ' + password);
  console.log(' Больше они показаны не будут.');
  console.log(' Пароль можно сменить в админке (Настройки).');
  console.log('==============================================\n');
  return cfg;
}
let config = loadConfig();

/* ---------- база данных ---------- */
function seed() {
  const f = (label, unit) => ({ id: 'f' + uid(3), label, unit });
  const cats = [
    { id: 'kirpich', name: 'Кирпич и блоки', fields: [f('Размер', 'мм'), f('Марка прочности', ''), f('Вес', 'кг')] },
    { id: 'plitka', name: 'Плитка', fields: [f('Размер', 'см'), f('Площадь в упаковке', 'м²'), f('Толщина', 'мм')] },
    { id: 'gkl', name: 'Гипсокартон', fields: [f('Размер листа', 'мм'), f('Площадь листа', 'м²'), f('Толщина', 'мм')] },
    { id: 'uteplitel', name: 'Утеплители', fields: [f('Размер плиты', 'мм'), f('Площадь в упаковке', 'м²'), f('Толщина', 'мм')] },
    { id: 'les', name: 'Пиломатериалы', fields: [f('Сечение', 'мм'), f('Длина', 'м'), f('Сорт', '')] }
  ];
  const byId = Object.fromEntries(cats.map(c => [c.id, c]));
  const P = (cat, name, price, priceUnit, vals, description) => ({
    id: 'p' + uid(4), categoryId: cat, name, price, priceUnit, inStock: true, visible: true, image: '',
    specs: Object.fromEntries(byId[cat].fields.map((fl, i) => [fl.id, vals[i] || ''])), description: description || ''
  });
  return {
    settings: {
      siteName: 'СтройРезерв', tagline: 'Стройматериалы в Чите: цены, размеры и наличие',
      dealerLine: 'Официальный дилер стройматериалов в Чите',
      brands: 'KNAUF · Ондулин · Ондутис · Grand Line · Кроноспан · ТехноНиколь',
      logo: '/logo.jpg', phone: '+7 (914) 464-72-09', email: '',
      address: 'Трактовая ул., 18, 1 этаж, Чита, 672014',
      hours: 'Пн–Пт 9:00–17:30 · Сб 10:00–13:00 · Вс выходной',
      priceNote: 'Цены на сайте носят информационный характер. Актуальную стоимость и наличие уточняйте по телефону.'
    },
    categories: cats,
    products: [
      P('kirpich', 'Кирпич керамический полнотелый (ПРИМЕР)', 18, 'за шт', ['250×120×65', 'М150', '3.5'], 'Демонстрационный товар. Удалите или измените его в админке.'),
      P('kirpich', 'Газоблок D500 (ПРИМЕР)', 4200, 'за м³', ['600×300×200', 'В2.5', '14'], ''),
      P('plitka', 'Керамогранит серый матовый (ПРИМЕР)', 1450, 'за м²', ['60×60', '1.44', '10'], ''),
      P('plitka', 'Плитка настенная белая (ПРИМЕР)', 890, 'за м²', ['30×60', '1.62', '8'], ''),
      P('gkl', 'Гипсокартон стандартный (ПРИМЕР)', 420, 'за лист', ['2500×1200', '3.0', '12.5'], ''),
      P('uteplitel', 'Минеральная вата 50 мм (ПРИМЕР)', 1250, 'за упаковку', ['1000×600', '6.0', '50'], ''),
      P('les', 'Доска обрезная 50×150 (ПРИМЕР)', 22000, 'за м³', ['50×150', '6', '1'], ''),
      P('les', 'Брус 100×100 (ПРИМЕР)', 24500, 'за м³', ['100×100', '6', '1'], '')
    ]
  };
}
let db;
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
else { db = seed(); writeJson(DB_FILE, db); }

/* ---------- проверка и очистка данных из админки ---------- */
const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const IMG_RE = /^\/uploads\/[a-f0-9]{16,}\.(jpg|png|webp)$/;
const LOGO_RE = /^\/(?:logo\.(?:svg|png|jpg|webp)|uploads\/[a-f0-9]{16,}\.(?:jpg|png|webp))$/;

function sanitize(input) {
  if (!input || typeof input !== 'object') throw new Error('Неверные данные');
  const s = input.settings || {};
  const settings = {
    siteName: str(s.siteName, 80) || 'СтройРезерв', tagline: str(s.tagline, 160),
    dealerLine: str(s.dealerLine, 120), brands: str(s.brands, 500),
    logo: LOGO_RE.test(s.logo || '') ? s.logo : '/logo.jpg',
    phone: str(s.phone, 40), email: str(s.email, 80), address: str(s.address, 160),
    hours: str(s.hours, 120), priceNote: str(s.priceNote, 300)
  };
  const catIds = new Set();
  const categories = (Array.isArray(input.categories) ? input.categories : []).slice(0, 100).map(c => {
    let id = /^[a-zA-Z0-9_-]{1,40}$/.test(c.id || '') ? c.id : 'c' + uid(3);
    while (catIds.has(id)) id = 'c' + uid(3);
    catIds.add(id);
    const fIds = new Set();
    const fields = (Array.isArray(c.fields) ? c.fields : []).slice(0, 20).map(fl => {
      let fid = /^[a-zA-Z0-9_-]{1,40}$/.test(fl.id || '') ? fl.id : 'f' + uid(3);
      while (fIds.has(fid)) fid = 'f' + uid(3);
      fIds.add(fid);
      return { id: fid, label: str(fl.label, 60) || 'Параметр', unit: str(fl.unit, 16) };
    });
    return { id, name: str(c.name, 80) || 'Без названия', fields };
  });
  const catMap = Object.fromEntries(categories.map(c => [c.id, c]));
  const prodIds = new Set();
  const products = (Array.isArray(input.products) ? input.products : []).slice(0, 5000).map(p => {
    if (!catMap[p.categoryId]) throw new Error('У товара «' + str(p.name, 60) + '» не выбрана категория');
    let id = /^[a-zA-Z0-9_-]{1,40}$/.test(p.id || '') ? p.id : 'p' + uid(4);
    while (prodIds.has(id)) id = 'p' + uid(4);
    prodIds.add(id);
    const price = Math.round(Number(p.price) * 100) / 100;
    const specs = {};
    for (const fl of catMap[p.categoryId].fields) specs[fl.id] = str(p.specs && p.specs[fl.id], 80);
    const variants = (Array.isArray(p.variants) ? p.variants : []).slice(0, 20).map(v => ({
      label: str(v && v.label, 60),
      image: IMG_RE.test((v && v.image) || '') ? v.image : ''
    })).filter(v => v.label || v.image);
    return {
      id, categoryId: p.categoryId, name: str(p.name, 160) || 'Товар без названия',
      price: Number.isFinite(price) && price >= 0 ? price : 0, priceUnit: str(p.priceUnit, 24),
      inStock: p.inStock !== false, visible: p.visible !== false,
      image: IMG_RE.test(p.image || '') ? p.image : '', specs, description: str(p.description, 2000),
      variants
    };
  });
  return { settings, categories, products };
}

function saveDb(next) {
  if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, path.join(DATA_DIR, 'db.backup.json'));
  writeJson(DB_FILE, next);
  db = next;
}

/* ---------- сессии и защита от перебора ---------- */
const sessions = new Map();       // token -> expires
const attempts = new Map();       // ip -> {n, until}
const SESSION_MS = 12 * 3600 * 1000;

function clientIp(req) {
  if (TRUST_PROXY && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}
function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function isAuthed(req) {
  const t = parseCookies(req).sid;
  const exp = t && sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}

/* ---------- http ---------- */
function send(res, code, body, headers = {}) {
  res.writeHead(code, Object.assign({
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY'
  }, headers));
  res.end(body);
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
const notFound = res => send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });

const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'";

function serveFile(res, file, extra = {}) {
  fs.readFile(file, (err, buf) => {
    if (err) return notFound(res);
    send(res, 200, buf, Object.assign({ 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Content-Security-Policy': CSP }, extra));
  });
}
function serveFrom(dir, rel, res, extra) {
  const file = path.normalize(path.join(dir, rel));
  if (!file.startsWith(dir + path.sep)) return notFound(res);
  serveFile(res, file, extra);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('Слишком большой файл')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, limit = 5 * 1024 * 1024) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new Error('Неверный тип запроса');
  return JSON.parse((await readBody(req, limit)).toString('utf8') || '{}');
}

function detectImage(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);
    const A = '/' + config.adminPath;

    /* --- публичная часть --- */
    if (req.method === 'GET' && p === '/api/catalog') {
      const visible = db.products.filter(x => x.visible);
      return json(res, 200, { settings: db.settings, categories: db.categories, products: visible });
    }
    if (req.method === 'GET' && p.startsWith('/uploads/')) {
      const name = path.basename(p);
      if (!/^[a-f0-9]{16,}\.(jpg|png|webp)$/.test(name)) return notFound(res);
      return serveFile(res, path.join(UPLOADS, name), { 'Cache-Control': 'public, max-age=2592000, immutable' });
    }
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return serveFile(res, path.join(PUBLIC, 'index.html'));
    if (req.method === 'GET' && ['/style.css', '/app.js', '/favicon.svg', '/logo.svg', '/logo.png', '/logo.jpg', '/logo.webp'].includes(p)) return serveFrom(PUBLIC, p.slice(1), res);
    if (req.method === 'GET' && p === '/robots.txt') return send(res, 200, 'User-agent: *\nAllow: /\n', { 'Content-Type': MIME['.txt'] });

    /* --- админка: страница под секретным адресом --- */
    if (req.method === 'GET' && p === A) return send(res, 302, '', { Location: A + '/', 'Cache-Control': 'no-store' });
    if (req.method === 'GET' && p === A + '/') {
      return serveFile(res, path.join(ADMIN, 'admin.html'), { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    }
    if (req.method === 'GET' && (p === A + '/admin.js' || p === A + '/admin.css')) {
      return serveFrom(ADMIN, p.slice(A.length + 1), res, { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
    }

    /* --- админка: API (скрыто под тем же секретным префиксом) --- */
    if (p.startsWith(A + '/api/')) {
      const route = p.slice(A.length + 4);
      const ip = clientIp(req);

      if (req.method === 'POST' && route === '/login') {
        const a = attempts.get(ip) || { n: 0, until: 0 };
        if (a.until > Date.now()) return json(res, 429, { error: 'Слишком много попыток. Подождите 15 минут.' });
        let body; try { body = await readJson(req, 4096); } catch (e) { return json(res, 400, { error: e.message }); }
        if (checkPassword(body.password || '', config)) {
          attempts.delete(ip);
          const token = uid(32);
          sessions.set(token, Date.now() + SESSION_MS);
          return send(res, 200, '{"ok":true}', {
            'Content-Type': MIME['.json'],
            'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}` + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '')
          });
        }
        a.n += 1; if (a.n >= 5) { a.until = Date.now() + 15 * 60 * 1000; a.n = 0; }
        attempts.set(ip, a);
        await new Promise(r => setTimeout(r, 600));
        return json(res, 401, { error: 'Неверный пароль' });
      }

      if (!isAuthed(req)) return json(res, 401, { error: 'Нужен вход' });

      if (req.method === 'POST' && route === '/logout') {
        sessions.delete(parseCookies(req).sid);
        return send(res, 200, '{"ok":true}', { 'Content-Type': MIME['.json'], 'Set-Cookie': 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      }
      if (req.method === 'GET' && route === '/data') return json(res, 200, db);
      if (req.method === 'PUT' && route === '/data') {
        try { const next = sanitize(await readJson(req)); saveDb(next); return json(res, 200, next); }
        catch (e) { return json(res, 400, { error: e.message }); }
      }
      if (req.method === 'POST' && route === '/upload') {
        try {
          const buf = await readBody(req, 6 * 1024 * 1024);
          const ext = detectImage(buf);
          if (!ext) return json(res, 400, { error: 'Нужна картинка JPG, PNG или WebP' });
          const name = uid(12) + '.' + ext;
          fs.writeFileSync(path.join(UPLOADS, name), buf);
          return json(res, 200, { url: '/uploads/' + name });
        } catch (e) { return json(res, 400, { error: e.message }); }
      }
      if (req.method === 'POST' && route === '/password') {
        let body; try { body = await readJson(req, 4096); } catch (e) { return json(res, 400, { error: e.message }); }
        if (!checkPassword(body.current || '', config)) return json(res, 400, { error: 'Текущий пароль неверный' });
        if (String(body.next || '').length < 8) return json(res, 400, { error: 'Новый пароль — минимум 8 символов' });
        const salt = uid(16);
        config = Object.assign({}, config, { salt, passHash: hashPassword(String(body.next), salt) });
        writeJson(CFG_FILE, config);
        return json(res, 200, { ok: true });
      }
      return notFound(res);
    }

    notFound(res);
  } catch (e) {
    console.error(e);
    send(res, 500, 'Server error', { 'Content-Type': 'text/plain; charset=utf-8' });
  }
});

server.listen(PORT, HOST, () => {
  console.log('Сайт запущен: http://localhost:' + PORT + (HOST ? ' (только ' + HOST + ')' : ''));
});
