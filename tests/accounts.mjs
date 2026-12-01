import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const dir = mkdtempSync(join(tmpdir(), 'bt-acc-'));
const PORT = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'server', 'server.mjs')], { env: { ...process.env, PORT: String(PORT), DB_PATH: join(dir, 'bt.sqlite3') }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((res, rej) => { srv.stdout.on('data', d => { if (String(d).includes('Bt server')) res(); }); srv.on('exit', c => rej(new Error('server exited ' + c))); });

let fail = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? ' ' + info : '')); if (!cond) fail++; };
const base = 'http://127.0.0.1:' + PORT;

const r1 = await fetch(base + '/api/login', { method: 'POST', body: 'x' });
ok('api needs json', r1.status === 415);
const r2 = await fetch(base + '/api/projects');
ok('projects need login', r2.status === 401);

const browser = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { if (!localStorage.getItem('bt:learn')) localStorage.setItem('bt:learn', '{"seen":1}'); } catch (e) {} });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
const ev = (f, a) => page.evaluate(f, a);

await page.goto(base + '/');
await page.waitForFunction(() => window.Bt && Bt.Store.ready);
await ev(() => Bt.Store.ready);
ok('server backend found', (await ev(() => Bt.Store.backend)) === 'server');
ok('account button shown', await page.isVisible('#btnAcc'));
ok('logged out = local', (await ev(() => Bt.Store.mode)) === 'local');

await ev(async () => { await Bt.Store.save(Bt.P); });
ok('local save works', (await ev(() => Bt.Store.localList().length)) === 1);

await page.click('#btnAcc');
await page.click('.dlg .seg button:has-text("Регистрация")');
await page.fill('#accLogin', 'danis');
await page.fill('#accPass', 'secret12');
await page.fill('#accPass2', 'secret99');
await page.click('.dlgf .acc');
ok('password mismatch shown', (await page.textContent('.dlg')).includes('не совпадают'));
await page.fill('#accPass2', 'secret12');
await page.click('.dlgf .acc');
await page.waitForFunction(() => Bt.Store.user === 'danis');
ok('registered', (await ev(() => Bt.Store.mode)) === 'cloud');
ok('button shows login', (await page.textContent('#btnAcc')).includes('danis'));
await page.waitForSelector('.dlg h2:has-text("Перенести проекты?")');
await page.click('.dlgf .acc');
await page.waitForFunction(async () => (await Bt.Store.list()).length === 1);
ok('local project imported', true);

const pid = await ev(() => { Bt.P.name = 'Облачный бит'; return Bt.P.id; });
await ev(async () => { await Bt.Store.save(Bt.P); });
const list = await ev(() => Bt.Store.list());
ok('saved to account', list.some(m => m.pid === pid && m.name === 'Облачный бит'), JSON.stringify(list.map(m => m.name)));

const page2 = await (await browser.newContext()).newPage();
await page2.goto(base + '/');
await page2.waitForFunction(() => window.Bt && Bt.Store.ready);
await page2.evaluate(() => Bt.Store.ready);
ok('other browser logged out', (await page2.evaluate(() => Bt.Store.user)) === null);
await page2.evaluate(() => Bt.Store.auth('login', 'DANIS', 'secret12'));
const data = await page2.evaluate(id => Bt.Store.load(id), pid);
ok('opens on other device', data.proj.name === 'Облачный бит');
const bad = await page2.evaluate(() => Bt.Store.auth('login', 'danis', 'nope').then(() => 'ok', e => e.message));
ok('wrong password rejected', bad.includes('Неверный'), bad);

await ev(() => Bt.History.commit('name'));
await page.waitForTimeout(900);
await page.reload();
await page.waitForFunction(() => window.Bt && Bt.Store.ready);
await ev(() => Bt.Store.ready);
ok('session survives reload', (await ev(() => Bt.Store.user)) === 'danis');

await ev(() => { Bt.P.bpm = 135; Bt.History.commit('bpm'); });
await page.waitForTimeout(6500);
const auto = await ev(id => Bt.Store.load(id), pid);
ok('cloud autosave', auto.proj.bpm === 135, String(auto.proj.bpm));

await page.click('#btnAcc');
await page.click('.dlgf button:has-text("Выйти")');
await page.waitForFunction(() => Bt.Store.user === null);
ok('logout', (await ev(() => Bt.Store.mode)) === 'local');

console.log('errors', JSON.stringify(errors));
await browser.close();
srv.kill();
rmSync(dir, { recursive: true, force: true });
if (fail || errors.length) { console.log('FAILED ' + fail); process.exit(1); }
console.log('ALL PASSED');
