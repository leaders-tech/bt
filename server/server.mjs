import { createServer } from 'node:http';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8080);
const DB_PATH = process.env.DB_PATH || join(root, 'data', 'bt.sqlite3');
const HTML_PATH = process.env.HTML_PATH || join(root, 'dist', 'index.html');
const SESSION_DAYS = 180;
const MAX_BODY = 12 * 1024 * 1024;
const MAX_PROJECT = 10 * 1024 * 1024;
const MAX_PROJECTS = 300;

let db = null, q = null;
try {
mkdirSync(dirname(DB_PATH), { recursive: true });
db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    login TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass TEXT NOT NULL,
    created INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created INTEGER NOT NULL,
    expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS projects (
    uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pid TEXT NOT NULL,
    name TEXT NOT NULL,
    bpm REAL,
    updated INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (uid, pid)
  );
`);

q = {
  userByLogin: db.prepare('SELECT * FROM users WHERE login = ?'),
  addUser: db.prepare('INSERT INTO users (id, login, pass, created) VALUES (?, ?, ?, ?)'),
  setPass: db.prepare('UPDATE users SET pass = ? WHERE id = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  addSession: db.prepare('INSERT INTO sessions (token, uid, created, expires) VALUES (?, ?, ?, ?)'),
  session: db.prepare('SELECT s.uid, s.expires, u.login FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  delOtherSessions: db.prepare('DELETE FROM sessions WHERE uid = ? AND token != ?'),
  cleanSessions: db.prepare('DELETE FROM sessions WHERE expires < ?'),
  list: db.prepare('SELECT pid, name, bpm, updated FROM projects WHERE uid = ? ORDER BY updated DESC'),
  count: db.prepare('SELECT COUNT(*) AS n FROM projects WHERE uid = ?'),
  get: db.prepare('SELECT data FROM projects WHERE uid = ? AND pid = ?'),
  has: db.prepare('SELECT 1 FROM projects WHERE uid = ? AND pid = ?'),
  put: db.prepare(`INSERT INTO projects (uid, pid, name, bpm, updated, data) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (uid, pid) DO UPDATE SET name = excluded.name, bpm = excluded.bpm, updated = excluded.updated, data = excluded.data`),
  del: db.prepare('DELETE FROM projects WHERE uid = ? AND pid = ?'),
};
q.cleanSessions.run(Date.now());
} catch (e) {
  console.error('database unavailable, accounts are off:', e.message);
  db = null;
}

const scryptP = (pw, salt) => new Promise((res, rej) => scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k)));
async function hashPass(pw) {
  const salt = randomBytes(16);
  return 's1$' + salt.toString('base64') + '$' + (await scryptP(pw, salt)).toString('base64');
}
async function checkPass(pw, stored) {
  const [v, salt, hash] = String(stored).split('$');
  if (v !== 's1' || !salt || !hash) return false;
  const a = await scryptP(pw, Buffer.from(salt, 'base64'));
  const b = Buffer.from(hash, 'base64');
  return a.length === b.length && timingSafeEqual(a, b);
}
const DUMMY = await hashPass('dummy-password');
const sha = s => createHash('sha256').update(s).digest('base64url');

const fails = new Map();
function limited(key) {
  const f = fails.get(key);
  if (!f) return false;
  if (Date.now() - f.t > 10 * 60e3) { fails.delete(key); return false; }
  return f.n >= 10;
}
function failed(key) {
  const f = fails.get(key);
  if (!f || Date.now() - f.t > 10 * 60e3) fails.set(key, { n: 1, t: Date.now() });
  else f.n++;
}
setInterval(() => { const now = Date.now(); for (const [k, f] of fails) if (now - f.t > 10 * 60e3) fails.delete(k); if (db) q.cleanSessions.run(now); }, 10 * 60e3).unref();

const LOGIN_RE = /^[a-zA-Z0-9_.\-а-яА-ЯёЁ]{3,24}$/;
const PID_RE = /^[\w-]{1,80}$/;

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const secure = req => (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
function setSession(req, res, token, maxAge) {
  res.setHeader('Set-Cookie', `bt_s=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` + (secure(req) ? '; Secure' : ''));
}
async function startSession(req, res, uid) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  q.addSession.run(sha(token), uid, now, now + SESSION_DAYS * 864e5);
  setSession(req, res, token, SESSION_DAYS * 86400);
  return token;
}
function currentUser(req) {
  const t = cookies(req).bt_s;
  if (!t) return null;
  const s = q.session.get(sha(t));
  if (!s || s.expires < Date.now()) return null;
  return { id: s.uid, login: s.login, token: sha(t) };
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
const err = (res, code, msg) => send(res, code, { error: msg });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('too big'), { code: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (e) { reject(Object.assign(new Error('bad json'), { code: 400 })); }
    });
    req.on('error', reject);
  });
}

async function api(req, res, path) {
  const m = req.method;
  if (m !== 'GET' && !(req.headers['content-type'] || '').startsWith('application/json')) return err(res, 415, 'Нужен JSON');
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  if (path === '/api/me' && m === 'GET') {
    const u = currentUser(req);
    return send(res, 200, { user: u ? { login: u.login } : null });
  }

  if ((path === '/api/register' || path === '/api/login') && m === 'POST') {
    const b = await readBody(req);
    const login = String(b.login || '').trim();
    const pass = String(b.password || '');
    if (limited('ip:' + ip) || limited('login:' + login.toLowerCase())) return err(res, 429, 'Слишком много попыток. Подожди 10 минут.');
    if (path === '/api/register') {
      if (!LOGIN_RE.test(login)) return err(res, 400, 'Логин: от 3 до 24 символов, буквы, цифры, точка, _ и -');
      if (pass.length < 6 || pass.length > 200) return err(res, 400, 'Пароль: минимум 6 символов');
      if (q.userByLogin.get(login)) { failed('ip:' + ip); return err(res, 409, 'Такой логин уже занят'); }
      const id = 'u_' + randomBytes(12).toString('base64url');
      q.addUser.run(id, login, await hashPass(pass), Date.now());
      await startSession(req, res, id);
      return send(res, 200, { user: { login } });
    }
    const u = q.userByLogin.get(login);
    const ok = await checkPass(pass, u ? u.pass : DUMMY);
    if (!u || !ok) { failed('ip:' + ip); failed('login:' + login.toLowerCase()); return err(res, 401, 'Неверный логин или пароль'); }
    await startSession(req, res, u.id);
    return send(res, 200, { user: { login: u.login } });
  }

  if (path === '/api/logout' && m === 'POST') {
    const u = currentUser(req);
    if (u) q.delSession.run(u.token);
    setSession(req, res, '', 0);
    return send(res, 200, { ok: true });
  }

  const u = currentUser(req);
  if (!u) return err(res, 401, 'Нужно войти в аккаунт');

  if (path === '/api/password' && m === 'POST') {
    const b = await readBody(req);
    const pass = String(b.password || '');
    if (limited('pw:' + u.id)) return err(res, 429, 'Слишком много попыток. Подожди 10 минут.');
    const row = q.userById.get(u.id);
    if (!(await checkPass(String(b.old || ''), row.pass))) { failed('pw:' + u.id); return err(res, 401, 'Старый пароль неверный'); }
    if (pass.length < 6 || pass.length > 200) return err(res, 400, 'Пароль: минимум 6 символов');
    q.setPass.run(await hashPass(pass), u.id);
    q.delOtherSessions.run(u.id, u.token);
    return send(res, 200, { ok: true });
  }

  if (path === '/api/projects' && m === 'GET') return send(res, 200, { projects: q.list.all(u.id) });

  const pm = path.match(/^\/api\/projects\/([^/]+)$/);
  if (pm) {
    const pid = decodeURIComponent(pm[1]);
    if (!PID_RE.test(pid)) return err(res, 400, 'Плохой id проекта');
    if (m === 'GET') {
      const r = q.get.get(u.id, pid);
      if (!r) return err(res, 404, 'Проект не найден');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(r.data);
    }
    if (m === 'PUT') {
      const b = await readBody(req);
      if (!b || typeof b.data !== 'object' || !b.data || !b.data.proj) return err(res, 400, 'Нет данных проекта');
      const data = JSON.stringify(b.data);
      if (data.length > MAX_PROJECT) return err(res, 413, 'Проект слишком большой (больше 10 МБ). Сохрани его файлом.');
      if (!q.has.get(u.id, pid) && q.count.get(u.id).n >= MAX_PROJECTS) return err(res, 409, 'Слишком много проектов. Удали ненужные.');
      const name = String(b.data.proj.name || 'Без названия').slice(0, 80);
      const bpm = Number(b.data.proj.bpm) || null;
      const updated = Date.now();
      q.put.run(u.id, pid, name, bpm, updated, data);
      return send(res, 200, { pid, name, bpm, updated });
    }
    if (m === 'DELETE') {
      q.del.run(u.id, pid);
      return send(res, 200, { ok: true });
    }
  }
  return err(res, 404, 'Нет такого запроса');
}

let page = null;
function loadPage() {
  if (!existsSync(HTML_PATH)) return null;
  const raw = readFileSync(HTML_PATH);
  return { raw, gz: gzipSync(raw) };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;
  try {
    if (path.startsWith('/api/')) return db ? await api(req, res, path) : err(res, 503, 'Аккаунты временно недоступны');
    if (req.method !== 'GET' && req.method !== 'HEAD') return err(res, 405, 'Метод не поддерживается');
    if (path === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
    if (!page || process.env.BT_DEV) page = loadPage();
    if (!page) { res.writeHead(500, { 'Content-Type': 'text/plain' }); return res.end('dist/index.html not built'); }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const body = gz ? page.gz : page.raw;
    res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff' }, gz ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}));
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    if (e && e.code === 413) return err(res, 413, 'Слишком большой запрос');
    if (e && e.code === 400) return err(res, 400, 'Плохой запрос');
    console.error(e);
    if (!res.headersSent) err(res, 500, 'Ошибка сервера');
  }
});
server.requestTimeout = 60e3;
server.listen(PORT, '0.0.0.0', () => console.log('Bt server on :' + PORT + ', db ' + DB_PATH));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(); try { db && db.close(); } catch (e) {} process.exit(0); });
