import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const CHROME = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => { try { localStorage.setItem('bt:learn', '{"seen":1}'); } catch (e) {} });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text())) errors.push('console: ' + m.text()); });
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
await page.goto('file://' + join(root, 'dist', 'index.html'));
await page.waitForTimeout(600);
let fail = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? ' ' + info : '')); if (!cond) fail++; };
const ev = (f, a) => page.evaluate(f, a);

const setup = async () => ev(() => {
  const ch = Bt.P.channels.find(c => c.type === 'synth');
  Bt.UI.openRoll(ch.id);
  const ns = Bt.UI.rollNotes();
  ns.length = 0;
  for (let i = 0; i < 8; i++) ns.push({ t: i * 2, d: 2, n: 60 + (i % 3) * 2, v: 0.8 });
  Bt.UI.rollSel.clear();
  Bt.History.commit('setup');
  Bt.UI.drawRoll();
  return ch.params.velS;
});
const notes = () => ev(() => Bt.UI.rollNotes().slice().sort((a, b) => a.t - b.t).map(n => ({ ...n })));
const tool = async (fn, preset) => {
  await ev(f => Bt.UI[f](), fn);
  await page.waitForSelector('.modal.tool');
  if (preset) await page.click(`.tooldlg .tpre button:has-text("${preset}")`);
};
const apply = () => page.click('.modal.tool .dlgf .acc');
const cancel = () => page.click('.modal.tool .dlgf button:has-text("Отмена")');

const velS0 = await setup();
await tool('toolLevels', 'Затухание');
let ns = await notes();
ok('levels preview live', ns[0].v > 0.75 && ns[7].v < 0.12, JSON.stringify([ns[0].v, ns[7].v]));
await cancel();
ns = await notes();
ok('levels cancel restores', ns.every(n => n.v === 0.8));
ok('cancel keeps velS', (await ev(() => Bt.P.channels.find(c => c.type === 'synth').params.velS)) === velS0);
await tool('toolLevels', 'До тишины');
await apply();
ns = await notes();
ok('levels to silence', ns[0].v === 1 && ns[7].v <= 0.011, JSON.stringify(ns.map(n => n.v)));
ok('velS raised to 100%', (await ev(() => Bt.P.channels.find(c => c.type === 'synth').params.velS)) === 1);
await ev(() => Bt.History.undo());
ok('undo levels', (await notes()).every(n => n.v === 0.8));

await tool('toolLevels', 'Слева направо');
await apply();
ns = await notes();
ok('pan ramp', ns[0].pan === -1 && ns[7].pan === 1, JSON.stringify([ns[0].pan, ns[7].pan]));
await page.selectOption('.rbar select[data-learn="lane"]', 'pan');
ok('pan lane selectable', (await ev(() => Bt.UI.lane)) === 'pan');
await page.selectOption('.rbar select[data-learn="lane"]', 'v');

await setup();
await tool('toolLfo', 'Панорама туда-сюда');
await apply();
ns = await notes();
ok('lfo pan', ns.some(n => (n.pan || 0) > 0.3) && ns.some(n => (n.pan || 0) < -0.3), JSON.stringify(ns.map(n => n.pan || 0)));

await setup();
await tool('toolRandom', 'Живо');
await apply();
ns = await notes();
ok('randomize', ns.some(n => n.v !== 0.8) && ns.some(n => n.t % 2 !== 0));

await setup();
await tool('toolChop', 'Ролл ×4');
await apply();
ok('chop x4', (await notes()).length === 32);

await setup();
await tool('toolFlam');
await apply();
ok('flam', (await notes()).length === 15);

await setup();
await ev(() => { const ns = Bt.UI.rollNotes(); ns.length = 0; for (const n of [60, 63, 67]) ns.push({ t: 0, d: 8, n, v: 0.8 }); Bt.UI.drawRoll(); });
await tool('toolArp', 'Вверх 1/16');
await apply();
ns = await notes();
ok('arp', ns.length === 8 && ns[0].n === 60 && ns[1].n === 63 && ns[2].n === 67 && ns[3].n === 60, JSON.stringify(ns.map(n => n.n)));

await setup();
await ev(() => { const ns = Bt.UI.rollNotes(); ns.length = 0; for (const n of [60, 64, 67]) ns.push({ t: 0, d: 8, n, v: 0.8 }); Bt.UI.drawRoll(); });
await tool('toolStrum');
await apply();
ns = await notes();
ok('strum', ns[0].t === 0 && ns[2].t > ns[1].t && ns[1].t > 0);

await setup();
await ev(() => { for (const n of Bt.UI.rollNotes()) n.t += 0.3; });
await tool('toolQuantize');
await apply();
ok('quantize', (await notes()).every(n => Math.abs(n.t - Math.round(n.t)) < 1e-6));

await setup();
await ev(() => { Bt.P.key = 0; Bt.P.scale = 'minor'; const ns = Bt.UI.rollNotes(); ns[0].n = 61; ns[1].n = 64; });
await tool('toolLimit');
await apply();
ns = await notes();
ok('limit to scale', ns.every(n => [0, 2, 3, 5, 7, 8, 10].includes(n.n % 12)), JSON.stringify(ns.map(n => n.n)));

await setup();
await page.click('.rbar button:has-text("Инструменты")');
await page.click('.menu button:has-text("Отразить по высоте")');
ok('flip menu item', (await notes())[0].n !== 60);

await setup();
await page.focus('#vRoll canvas, .rcv canvas');
await page.keyboard.press('Alt+KeyS');
ok('Alt+S opens levels', await page.isVisible('.modal.tool'));
await page.keyboard.press('Escape');

const r = await ev(async () => {
  const p = Bt.TEMPLATES.trap();
  const ch = p.channels.find(c => c.type === 'synth');
  const pat = p.patterns[0];
  pat.notes = { [ch.id]: [{ t: 0, d: 4, n: 60, v: 1 }, { t: 8, d: 4, n: 60, v: 0.1, pan: -1 }] };
  for (const c of p.channels) if (c !== ch) c.params.gain = 0;
  ch.params.velS = 1;
  p.mixer.forEach(m => { m.fx = []; });
  await window.__load(p);
  const buf = await Bt.Engine.render({ mode: 'pattern', loops: 1, tail: 0.3, normalize: false });
  const sd = 60 / p.bpm / 4, sr = buf.sampleRate;
  const rms = (c, a, b) => { const d = buf.getChannelData(c); let s = 0; for (let i = Math.floor(a * sr); i < Math.floor(b * sr); i++) s += d[i] * d[i]; return Math.sqrt(s / ((b - a) * sr)); };
  return { loud: rms(0, 0.02, 2 * sd), quietL: rms(0, 8 * sd + 0.02, 10 * sd), quietR: rms(1, 8 * sd + 0.02, 10 * sd) };
});
ok('quiet note really quiet', r.quietL < r.loud * 0.2, JSON.stringify(r));
ok('per-note pan left', r.quietR < r.quietL * 0.2, JSON.stringify(r));


await ev(async () => { await window.__load(Bt.TEMPLATES.zanovo()); Bt.UI.showTab('bot', 'playlist'); });
await page.waitForTimeout(300);
const box = await page.locator('#vPlaylist canvas').boundingBox();
const geo = await ev(() => { const G = Bt.UI.plGeo(); return { x0: G.x(0), x8: G.x(8 * 16), x30: G.x(30 * 16), y0: G.y(0), y3: G.y(3), TRH: 44, n: Bt.P.playlist.clips.length }; });
await page.keyboard.down('Control');
await page.mouse.move(box.x + geo.x8 + 20, box.y + geo.y0 + 5);
await page.mouse.down();
await page.mouse.move(box.x + geo.x30 + 20, box.y + geo.y3 - 5, { steps: 6 });
await page.mouse.up();
await page.keyboard.up('Control');
let selN = await ev(() => Bt.UI.plSelected().length);
ok('playlist band select', selN === 5, String(selN));
const before = await ev(() => Bt.UI.plSelected().map(c => c.s));
await page.mouse.move(box.x + geo.x8 + 30, box.y + geo.y0 + 22);
await page.mouse.down();
await page.mouse.move(box.x + geo.x8 + 30 + 16 * 6 * 2, box.y + geo.y0 + 22, { steps: 6 });
await page.mouse.up();
const after = await ev(() => Bt.UI.plSelected().map(c => c.s));
ok('playlist group move', after.every((s, i) => s === before[i] + 32), JSON.stringify([before, after]));
await page.keyboard.press('Control+d');
ok('playlist duplicate', (await ev(() => Bt.P.playlist.clips.length)) === geo.n + 5);
await page.keyboard.press('Delete');
ok('playlist delete selection', (await ev(() => Bt.P.playlist.clips.length)) === geo.n);
await page.keyboard.press('Control+a');
ok('playlist select all', (await ev(() => Bt.UI.plSelected().length)) === geo.n);
await page.keyboard.press('Escape');
ok('playlist esc', (await ev(() => Bt.UI.plSelected().length)) === 0);
await page.keyboard.down('Control');
await page.mouse.move(box.x + geo.x0 + 2, box.y + 10);
await page.mouse.down();
await page.mouse.move(box.x + geo.x8 + 2, box.y + 10, { steps: 4 });
await page.mouse.up();
await page.keyboard.up('Control');
ok('playlist ruler range', (await ev(() => Bt.UI.plSelected().length)) === 1, String(await ev(() => Bt.UI.plSelected().length)));
await page.keyboard.press('Control+c');
await ev(() => Bt.Engine.seek(64 * 16));
await page.keyboard.press('Control+v');
ok('playlist paste at cursor', (await ev(() => Bt.P.playlist.clips.some(c => c.s === 64 * 16))));
await ev(() => Bt.History.undo());
ok('undo paste', (await ev(() => Bt.P.playlist.clips.length)) === geo.n);


const sp = await ev(async () => {
  await window.__load(Bt.TEMPLATES.zanovo());
  const P = Bt.P;
  const lead = P.channels.find(c => c.role === 'lead');
  const mel = P.patterns.find(x => x.role === 'mel');
  P.curPat = mel.id;
  const n0 = mel.notes[lead.id].length;
  Bt.UI.splitForPattern(lead);
  const c = Bt.P.channels[Bt.P.channels.indexOf(Bt.P.channels.find(x => x.role === 'lead')) + 1];
  const m2 = Bt.P.patterns.find(x => x.role === 'mel');
  const used = Bt.P.channels.filter(x => x.mixer === c.mixer).length;
  const buf = await Bt.Engine.render({ mode: 'pattern', loops: 1, tail: 0.2, normalize: false });
  let pk = 0; const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
  return { moved: (m2.notes[c.id] || []).length === n0 && !m2.notes[Bt.P.channels.find(x => x.role === 'lead').id], ownIns: used === 1 && c.mixer > 0, fx: Bt.P.mixer[c.mixer].fx.length, pk };
});
ok('split for pattern', sp.moved && sp.ownIns && sp.pk > 0.01, JSON.stringify(sp));

console.log('errors', JSON.stringify(errors));
await browser.close();
if (fail || errors.length) { console.log('FAILED ' + fail); process.exit(1); }
console.log('ALL PASSED');
