const LANES = {
  v: { label: 'Громкость', min: 0, max: 1, def: 0.78, unit: 100, fmt: v => Math.round(v * 100) + '%' },
  pan: { label: 'Панорама', min: -1, max: 1, def: 0, bi: true, unit: 100, fmt: v => Math.abs(v) < 0.005 ? 'центр' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100) },
  fine: { label: 'Подстройка', min: -100, max: 100, def: 0, bi: true, unit: 1, fmt: v => (v > 0 ? '+' : '') + Math.round(v) + ' ct' },
};
const laneGet = (n, k) => k === 'v' ? n.v : (n[k] || 0);
function laneSet(n, k, x) {
  const L = LANES[k];
  x = clamp(x, L.min, L.max);
  if (k === 'v') n.v = +Math.max(0.01, x).toFixed(3);
  else if (Math.abs(x) < (L.max - L.min) * 0.002) delete n[k];
  else n[k] = +x.toFixed(k === 'fine' ? 1 : 3);
}
function seededRng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const bend = (k, c) => Math.pow(clamp(k, 0, 1), Math.pow(4, c / 100));
const LFO_WAVES = {
  sine: x => Math.sin(x * Math.PI * 2),
  tri: x => 1 - 4 * Math.abs(((x + 0.25) % 1 + 1) % 1 - 0.5),
  up: x => 2 * (((x % 1) + 1) % 1) - 1,
  down: x => 1 - 2 * (((x % 1) + 1) % 1),
  square: x => (((x % 1) + 1) % 1) < 0.5 ? 1 : -1,
};
const PROP_OPTS = Object.entries(LANES).map(([k, L]) => [k, L.label]);
const MODE_OPTS = [['set', 'Задать'], ['mul', 'Умножить'], ['add', 'Прибавить']];
const pctOf = (prop, x) => x / LANES[prop].unit;
const fmtLane = prop => x => LANES[prop].fmt(pctOf(prop, x));
const rangeOf = prop => prop === 'v' ? [0, 100] : [-100, 100];

function inScale(n, dir) {
  const sc = SCALES[P.scale] ? SCALES[P.scale][1] : [];
  if (!sc.length) return n;
  const ok = m => sc.includes(((m - P.key) % 12 + 12) % 12);
  if (ok(n)) return n;
  for (let d = 1; d < 12; d++) {
    if (dir >= 0 && ok(n + d)) return n + d;
    if (dir <= 0 && ok(n - d)) return n - d;
  }
  return n;
}
function scaleStep(n, steps) {
  const sc = SCALES[P.scale] ? SCALES[P.scale][1] : [];
  if (!sc.length) return n + steps;
  let m = inScale(n, 0);
  const dir = Math.sign(steps);
  for (let i = 0; i < Math.abs(steps); i++) { m += dir; while (!sc.includes(((m - P.key) % 12 + 12) % 12)) m += dir; }
  return m;
}

Object.assign(UI, {
  toolPrefs: {},

  toolDialog(o) {
    const ch = this.rollChannel();
    const notes = this.rollNotes();
    const tgt = this.rollSel.size ? [...this.rollSel] : notes.slice();
    if (!tgt.length) return this.toast('Нет нот: поставь ноты или выдели нужные');
    const origArr = notes.slice();
    const origProps = new Map(notes.map(n => [n, { ...n }]));
    const origSel = new Set(this.rollSel);
    const origParams = ch ? { ...ch.params } : null;
    const restore = () => {
      notes.length = 0;
      notes.push(...origArr);
      for (const [n, p] of origProps) { for (const k of Object.keys(n)) if (!(k in p)) delete n[k]; Object.assign(n, p); }
      this.rollSel = new Set(origSel);
      if (ch) Object.assign(ch.params, origParams);
    };
    const vals = Object.assign({}, o.defaults, this.toolPrefs[o.id] || {});
    const ctx = { ch, notes, tgt, ui: this };
    const run = () => {
      restore();
      const made = o.apply(tgt, vals, ctx);
      if (made) this.rollSel = new Set(made);
      this.drawRoll();
    };
    const body = h('div', { class: 'tooldlg' });
    const build = () => {
      body.replaceChildren();
      if (o.presets) {
        const row = h('div', { class: 'tpre' });
        for (const [label, pv] of o.presets) row.append(h('button', { class: 'btn small', type: 'button', text: label, onclick: () => { Object.assign(vals, pv); build(); run(); } }));
        body.append(row);
      }
      for (const f of (typeof o.fields === 'function' ? o.fields(vals, ctx) : o.fields)) {
        if (!f) continue;
        if (f.note) { body.append(h('p', { class: 'tnote', text: f.note })); continue; }
        const id = 'tf_' + o.id + '_' + f.id;
        if (f.type === 'select') {
          const sel = optSelect(f.options, vals[f.id], x => { vals[f.id] = isNaN(+x) || f.str ? x : +x; if (f.rebuild) { if (f.onPick) f.onPick(vals); build(); } run(); });
          sel.id = id;
          body.append(h('div', { class: 'tfield' }, h('label', { for: id, text: f.label }), sel));
        } else if (f.type === 'check') {
          const cb = h('input', { type: 'checkbox', id, checked: !!vals[f.id] });
          cb.addEventListener('change', () => { vals[f.id] = cb.checked; run(); });
          body.append(h('label', { class: 'check tcheck' }, cb, f.label));
        } else if (f.type === 'button') {
          body.append(h('button', { class: 'btn small', type: 'button', text: f.label, onclick: () => { f.click(vals); run(); } }));
        } else {
          const fmt = f.fmt || (x => String(x));
          const out = h('span', { class: 'tval', text: fmt(vals[f.id]) });
          const r = h('input', { type: 'range', id, min: f.min, max: f.max, step: f.step || 1, value: vals[f.id] });
          r.addEventListener('input', () => { vals[f.id] = +r.value; out.textContent = fmt(vals[f.id]); run(); });
          r.addEventListener('dblclick', () => { if (f.def != null) { vals[f.id] = f.def; r.value = f.def; out.textContent = fmt(f.def); run(); } });
          body.append(h('div', { class: 'tfield' }, h('label', { for: id, text: f.label }), r, out));
        }
      }
      body.append(h('p', { class: 'tnote', text: (this.rollSel.size || origSel.size ? 'Для выделенных нот: ' + tgt.length : 'Для всех нот канала: ' + tgt.length) + '. Изменения видны сразу, нажми ▶, чтобы послушать.' }));
    };
    build();
    run();
    return this.modal({
      title: o.title, body, cls: 'tool', enter: true,
      buttons: [
        { label: '▶ / ■', action: () => { Engine.init(); if (Engine.mode !== 'pattern') Engine.setMode('pattern'); Engine.toggle(); return false; } },
        { label: 'Отмена', value: false },
        { label: 'Применить', acc: true, value: true },
      ],
    }).then(okd => {
      if (okd) {
        run();
        this.toolPrefs[o.id] = { ...vals };
        if (ch && JSON.stringify(ch.params) !== JSON.stringify(origParams)) { Engine.graph && Engine.graph.updateChannel && Engine.graph.updateChannel(ch); }
        this.notesChanged(o.title);
      } else restore();
      this.drawRoll();
    });
  },

  toolLevels() {
    this.toolDialog({
      id: 'levels', title: 'Уровни: затухание и нарастание',
      defaults: { prop: 'v', mode: 'mul', from: 100, to: 10, tension: 0, velFull: true },
      presets: [
        ['Затухание', { prop: 'v', mode: 'mul', from: 100, to: 10, tension: 0 }],
        ['До тишины', { prop: 'v', mode: 'set', from: 100, to: 0, tension: -40 }],
        ['Нарастание', { prop: 'v', mode: 'mul', from: 10, to: 100, tension: 0 }],
        ['Слева направо', { prop: 'pan', mode: 'set', from: -100, to: 100, tension: 0 }],
        ['Высота вниз', { prop: 'fine', mode: 'set', from: 0, to: -100, tension: 40 }],
      ],
      fields: (v, c) => {
        const [lo, hi] = v.mode === 'set' ? rangeOf(v.prop) : v.mode === 'mul' ? [0, 200] : [-100, 100];
        const fmt = v.mode === 'set' ? fmtLane(v.prop) : v.mode === 'mul' ? x => '×' + (x / 100).toFixed(2) : x => (x > 0 ? '+' : '') + (v.prop === 'fine' ? Math.round(x) + ' ct' : Math.round(x) + '%');
        const velS = c.ch && c.ch.params.velS;
        return [
          { id: 'prop', label: 'Что менять', type: 'select', options: PROP_OPTS, rebuild: true, str: true, onPick: x => { if (x.mode === 'set') { const [a, b] = rangeOf(x.prop); x.from = clamp(x.from, a, b); x.to = clamp(x.to, a, b); } } },
          { id: 'mode', label: 'Как', type: 'select', options: MODE_OPTS, rebuild: true, str: true, onPick: x => { if (x.mode === 'mul') { x.from = 100; x.to = 10; } else if (x.mode === 'add') { x.from = 0; x.to = -50; } else { const [a, b] = rangeOf(x.prop); x.from = b; x.to = x.prop === 'v' ? 10 : a; } } },
          { id: 'from', label: 'В начале', min: lo, max: hi, def: v.mode === 'mul' ? 100 : 0, fmt },
          { id: 'to', label: 'В конце', min: lo, max: hi, def: v.mode === 'mul' ? 100 : 0, fmt },
          { id: 'tension', label: 'Изгиб', min: -100, max: 100, def: 0, fmt: x => x === 0 ? 'прямо' : x < 0 ? 'быстро, потом плавно ' + -x : 'плавно, потом быстро ' + x },
          v.prop === 'v' && velS != null && velS < 0.99 ? { id: 'velFull', type: 'check', label: 'Инструмент слушается громкости нот на 100% (сейчас ' + Math.round(velS * 100) + '%, поэтому тихие ноты звучат громче, чем нарисовано)' } : null,
        ];
      },
      apply: (tgt, v, c) => {
        const a = Math.min(...tgt.map(n => n.t)), b = Math.max(...tgt.map(n => n.t));
        for (const n of tgt) {
          const k = b > a ? (n.t - a) / (b - a) : 0;
          const x = v.from + (v.to - v.from) * bend(k, v.tension);
          const cur = laneGet(n, v.prop);
          if (v.mode === 'set') laneSet(n, v.prop, pctOf(v.prop, x));
          else if (v.mode === 'mul') laneSet(n, v.prop, cur * x / 100);
          else laneSet(n, v.prop, cur + (v.prop === 'fine' ? x : x / 100));
        }
        if (v.prop === 'v' && v.velFull && c.ch && c.ch.params.velS != null) c.ch.params.velS = 1;
      },
    });
  },

  toolLfo() {
    this.toolDialog({
      id: 'lfo', title: 'LFO: волна по нотам',
      defaults: { prop: 'v', wave: 'sine', period: 8, phase: 0, center: 60, depth: 40, depthEnd: 40, mode: 'set' },
      presets: [
        ['Качание громкости', { prop: 'v', wave: 'sine', period: 8, center: 65, depth: 35, depthEnd: 35, phase: 90 }],
        ['Панорама туда-сюда', { prop: 'pan', wave: 'sine', period: 16, center: 0, depth: 70, depthEnd: 70, phase: 0 }],
        ['Тремоло 1/8', { prop: 'v', wave: 'square', period: 2, center: 60, depth: 40, depthEnd: 40, phase: 0 }],
        ['Затухающее качание', { prop: 'v', wave: 'sine', period: 4, center: 55, depth: 45, depthEnd: 0, phase: 90 }],
      ],
      fields: v => {
        const [lo, hi] = rangeOf(v.prop);
        return [
          { id: 'prop', label: 'Что менять', type: 'select', options: PROP_OPTS, rebuild: true, str: true, onPick: x => { x.center = x.prop === 'v' ? 60 : 0; } },
          { id: 'wave', label: 'Форма', type: 'select', str: true, options: [['sine', 'Синус'], ['tri', 'Треугольник'], ['up', 'Пила вверх'], ['down', 'Пила вниз'], ['square', 'Квадрат'], ['rand', 'Случайные ступени']] },
          { id: 'period', label: 'Период', type: 'select', options: [[1, '1/16'], [2, '1/8'], [3, '3/16'], [4, '1 доля'], [6, '3/8'], [8, '2 доли'], [12, '3 доли'], [16, '1 такт'], [32, '2 такта'], [64, '4 такта']] },
          { id: 'center', label: 'Середина', min: lo, max: hi, def: v.prop === 'v' ? 60 : 0, fmt: fmtLane(v.prop) },
          { id: 'depth', label: 'Размах в начале', min: 0, max: 100, def: 40, fmt: x => x + '%' },
          { id: 'depthEnd', label: 'Размах в конце', min: 0, max: 100, def: 40, fmt: x => x + '%' },
          { id: 'phase', label: 'Сдвиг фазы', min: 0, max: 360, step: 15, def: 0, fmt: x => x + '°' },
        ];
      },
      apply: (tgt, v) => {
        const a = Math.min(...tgt.map(n => n.t)), b = Math.max(...tgt.map(n => n.t));
        const [lo, hi] = rangeOf(v.prop);
        for (const n of tgt) {
          const k = b > a ? (n.t - a) / (b - a) : 0;
          const ph = (n.t - a) / v.period + v.phase / 360;
          const w = v.wave === 'rand' ? seededRng(Math.floor(ph) + 7)() * 2 - 1 : LFO_WAVES[v.wave](ph);
          const dep = (v.depth + (v.depthEnd - v.depth) * k) / 100 * (hi - lo) / 2;
          laneSet(n, v.prop, pctOf(v.prop, clamp(v.center + dep * w, lo, hi)));
        }
      },
    });
  },

  toolRandom() {
    this.toolDialog({
      id: 'rand', title: 'Случайно: живая игра',
      defaults: { vel: 15, pan: 0, fine: 0, time: 10, len: 0, pitch: 0, seed: 1 },
      presets: [
        ['Легко', { vel: 10, pan: 0, fine: 0, time: 6, len: 0, pitch: 0 }],
        ['Живо', { vel: 22, pan: 10, fine: 6, time: 14, len: 10, pitch: 0 }],
        ['Новая мелодия в ладу', { vel: 10, pan: 0, fine: 0, time: 0, len: 0, pitch: 3 }],
      ],
      fields: [
        { id: 'vel', label: 'Громкость ±', min: 0, max: 100, def: 0, fmt: x => x + '%' },
        { id: 'time', label: 'Время ±', min: 0, max: 100, def: 0, fmt: x => (x / 100).toFixed(2) + ' шага' },
        { id: 'len', label: 'Длина ±', min: 0, max: 100, def: 0, fmt: x => x + '%' },
        { id: 'pan', label: 'Панорама ±', min: 0, max: 100, def: 0, fmt: x => x + '%' },
        { id: 'fine', label: 'Подстройка ±', min: 0, max: 100, def: 0, fmt: x => x + ' ct' },
        { id: 'pitch', label: 'Высота ±', type: 'select', options: [[0, 'не менять'], [1, '1 ступень лада'], [2, '2 ступени'], [3, '3 ступени'], [5, '5 ступеней'], [7, 'октава']] },
        { id: 'seed', label: 'Другой вариант', type: 'button', click: v => { v.seed++; } },
      ],
      apply: (tgt, v) => {
        const r = seededRng(v.seed);
        const rr = () => r() * 2 - 1;
        for (const n of tgt) {
          const dv = rr(), dt = rr(), dl = rr(), dp = rr(), df = rr(), dn = rr();
          if (v.vel) n.v = +clamp(n.v * (1 + dv * v.vel / 100), 0.01, 1).toFixed(3);
          if (v.time) n.t = +Math.max(0, n.t + dt * v.time / 100).toFixed(4);
          if (v.len) n.d = +Math.max(0.05, n.d * (1 + dl * v.len / 100)).toFixed(4);
          if (v.pan) laneSet(n, 'pan', (n.pan || 0) + dp * v.pan / 100);
          if (v.fine) laneSet(n, 'fine', (n.fine || 0) + df * v.fine);
          if (v.pitch) n.n = clamp(scaleStep(n.n, Math.round(dn * v.pitch)), 0, 127);
        }
      },
    });
  },

  toolChop() {
    this.toolDialog({
      id: 'chop', title: 'Нарезать (ролл)',
      defaults: { mode: 'parts', parts: 4, grid: 1, gate: 90, velTo: 100, pitch: 0 },
      presets: [
        ['Ролл ×4', { mode: 'parts', parts: 4, gate: 90, velTo: 100, pitch: 0 }],
        ['Триоль', { mode: 'parts', parts: 3, gate: 90, velTo: 100, pitch: 0 }],
        ['Ролл ×8 нарастание', { mode: 'parts', parts: 8, gate: 80, velTo: 140, pitch: 0 }],
        ['Лесенка вверх', { mode: 'parts', parts: 4, gate: 90, velTo: 100, pitch: 1 }],
      ],
      fields: v => [
        { id: 'mode', label: 'Как резать', type: 'select', str: true, rebuild: true, options: [['parts', 'На равные части'], ['grid', 'По сетке']] },
        v.mode === 'parts' ? { id: 'parts', label: 'Частей', min: 2, max: 32, def: 4 } : { id: 'grid', label: 'Сетка', type: 'select', options: [[4, '1/4'], [2, '1/8'], [1, '1/16'], [0.5, '1/32'], [0.6667, '1/8 T'], [0.3333, '1/16 T']] },
        { id: 'gate', label: 'Длина кусочка', min: 10, max: 100, def: 90, fmt: x => x + '%' },
        { id: 'velTo', label: 'Громкость к концу', min: 10, max: 200, def: 100, fmt: x => '×' + (x / 100).toFixed(2) },
        { id: 'pitch', label: 'Высота на кусочек', min: -12, max: 12, def: 0, fmt: x => (x > 0 ? '+' : '') + x + ' ст. лада' },
      ],
      apply: (tgt, v, c) => {
        const made = [];
        for (const n of tgt) {
          c.notes.splice(c.notes.indexOf(n), 1);
          const k = v.mode === 'parts' ? v.parts : Math.max(1, Math.round(n.d / v.grid));
          const part = n.d / k;
          for (let i = 0; i < k; i++) {
            const f = k > 1 ? i / (k - 1) : 0;
            made.push(Object.assign({ ...n }, { t: +(n.t + i * part).toFixed(4), d: +Math.max(0.05, part * v.gate / 100).toFixed(4), n: clamp(scaleStep(n.n, v.pitch * i), 0, 127), v: +clamp(n.v * (1 + (v.velTo / 100 - 1) * f), 0.01, 1).toFixed(3) }));
          }
        }
        c.notes.push(...made);
        return made;
      },
    });
  },

  toolFlam() {
    this.toolDialog({
      id: 'flam', title: 'Флэм',
      defaults: { count: 1, off: 25, vel: 50, dir: 'before' },
      fields: [
        { id: 'count', label: 'Сколько добавить', min: 1, max: 4, def: 1 },
        { id: 'off', label: 'Расстояние', min: 5, max: 100, def: 25, fmt: x => (x / 100).toFixed(2) + ' шага' },
        { id: 'vel', label: 'Громкость добавленных', min: 5, max: 100, def: 50, fmt: x => x + '%' },
        { id: 'dir', label: 'Где', type: 'select', str: true, options: [['before', 'Перед нотой'], ['after', 'После ноты']] },
      ],
      apply: (tgt, v, c) => {
        const made = [];
        for (const n of tgt) for (let i = 1; i <= v.count; i++) {
          const t = v.dir === 'before' ? n.t - i * v.off / 100 : n.t + i * v.off / 100;
          if (t < 0) continue;
          made.push(Object.assign({ ...n }, { t: +t.toFixed(4), d: +Math.max(0.05, Math.min(n.d, v.off / 100)).toFixed(4), v: +clamp(n.v * v.vel / 100 * (1 - (i - 1) * 0.2), 0.01, 1).toFixed(3) }));
        }
        c.notes.push(...made);
        return [...tgt, ...made];
      },
    });
  },

  toolArp() {
    this.toolDialog({
      id: 'arp', title: 'Арпеджио',
      defaults: { pat: 'up', rate: 1, oct: 1, gate: 90, accent: 0 },
      presets: [
        ['Вверх 1/16', { pat: 'up', rate: 1, oct: 1, gate: 90 }],
        ['Вверх-вниз 2 октавы', { pat: 'updown', rate: 1, oct: 2, gate: 85 }],
        ['Триоли', { pat: 'up', rate: 0.6667, oct: 1, gate: 90 }],
        ['Медленно 1/8', { pat: 'downup', rate: 2, oct: 1, gate: 95 }],
      ],
      fields: [
        { id: 'pat', label: 'Порядок', type: 'select', str: true, options: [['up', 'Вверх'], ['down', 'Вниз'], ['updown', 'Вверх-вниз'], ['downup', 'Вниз-вверх'], ['rand', 'Случайно'], ['chord', 'Как аккорд, по очереди с басом']] },
        { id: 'rate', label: 'Скорость', type: 'select', options: [[0.5, '1/32'], [0.6667, '1/8 T'], [0.3333, '1/16 T'], [1, '1/16'], [2, '1/8'], [4, '1/4']] },
        { id: 'oct', label: 'Октав', min: 1, max: 4, def: 1 },
        { id: 'gate', label: 'Длина нот', min: 10, max: 100, def: 90, fmt: x => x + '%' },
        { id: 'accent', label: 'Акцент на первой', min: 0, max: 60, def: 0, fmt: x => '+' + x + '%' },
      ],
      apply: (tgt, v, c) => {
        const by = {};
        for (const n of tgt) (by[n.t.toFixed(3)] = by[n.t.toFixed(3)] || []).push(n);
        const made = [];
        let seed = 3;
        for (const k in by) {
          const chd = by[k].sort((a, b) => a.n - b.n);
          const t0 = chd[0].t, len = Math.max(...chd.map(n => n.d));
          for (const n of chd) c.notes.splice(c.notes.indexOf(n), 1);
          let seq = [];
          for (let o = 0; o < v.oct; o++) for (const n of chd) seq.push({ src: n, n: n.n + 12 * o });
          if (v.pat === 'down') seq.reverse();
          else if (v.pat === 'updown') seq = seq.concat(seq.slice(1, -1).reverse());
          else if (v.pat === 'downup') { seq.reverse(); seq = seq.concat(seq.slice(1, -1).reverse()); }
          else if (v.pat === 'chord') { const b = seq[0]; seq = seq.slice(1).flatMap(x => [b, x]); if (!seq.length) seq = [b]; }
          const r = seededRng(seed++);
          const steps = Math.max(1, Math.round(len / v.rate));
          for (let i = 0; i < steps; i++) {
            const it = v.pat === 'rand' ? seq[Math.floor(r() * seq.length)] : seq[i % seq.length];
            made.push(Object.assign({ ...it.src }, { t: +(t0 + i * v.rate).toFixed(4), d: +Math.max(0.05, v.rate * v.gate / 100).toFixed(4), n: clamp(it.n, 0, 127), v: +clamp(it.src.v * (i % seq.length === 0 ? 1 + v.accent / 100 : 1), 0.01, 1).toFixed(3) }));
          }
        }
        c.notes.push(...made);
        return made;
      },
    });
  },

  toolStrum() {
    this.toolDialog({
      id: 'strum', title: 'Страм (аккорды «гитарой»)',
      defaults: { time: 12, dir: 'up', velT: 0, keepEnd: true },
      fields: [
        { id: 'time', label: 'Задержка между нотами', min: 1, max: 100, def: 12, fmt: x => (x / 100).toFixed(2) + ' шага' },
        { id: 'dir', label: 'Направление', type: 'select', str: true, options: [['up', 'Снизу вверх'], ['down', 'Сверху вниз'], ['alt', 'Чередовать']] },
        { id: 'velT', label: 'Громкость по ходу', min: -60, max: 60, def: 0, fmt: x => (x > 0 ? '+' : '') + x + '%' },
        { id: 'keepEnd', label: 'Не сдвигать конец нот', type: 'check' },
      ],
      apply: (tgt, v) => {
        const by = {};
        for (const n of tgt) (by[n.t.toFixed(3)] = by[n.t.toFixed(3)] || []).push(n);
        let i = 0;
        for (const k of Object.keys(by).sort((a, b) => a - b)) {
          const chd = by[k].sort((a, b) => a.n - b.n);
          if (v.dir === 'down' || (v.dir === 'alt' && i % 2)) chd.reverse();
          chd.forEach((n, j) => {
            const dt = j * v.time / 100;
            n.t = +(n.t + dt).toFixed(4);
            if (v.keepEnd) n.d = +Math.max(0.05, n.d - dt).toFixed(4);
            if (chd.length > 1) n.v = +clamp(n.v * (1 + v.velT / 100 * j / (chd.length - 1)), 0.01, 1).toFixed(3);
          });
          i++;
        }
      },
    });
  },

  toolQuantize() {
    this.toolDialog({
      id: 'quant', title: 'Квантовать',
      defaults: { grid: 1, str: 100, what: 'start', swing: 0 },
      fields: [
        { id: 'grid', label: 'Сетка', type: 'select', options: [[4, '1/4'], [2, '1/8'], [1, '1/16'], [0.5, '1/32'], [0.6667, '1/8 T'], [0.3333, '1/16 T']] },
        { id: 'str', label: 'Сила', min: 0, max: 100, def: 100, fmt: x => x + '%' },
        { id: 'what', label: 'Что выравнивать', type: 'select', str: true, options: [['start', 'Начало'], ['both', 'Начало и длину'], ['len', 'Только длину']] },
        { id: 'swing', label: 'Свинг', min: 0, max: 100, def: 0, fmt: x => x + '%' },
      ],
      apply: (tgt, v) => {
        const s = v.grid, k = v.str / 100;
        for (const n of tgt) {
          if (v.what !== 'len') {
            const idx = Math.round(n.t / s);
            let q = idx * s;
            if (idx % 2) q += s * 0.5 * v.swing / 100;
            n.t = +Math.max(0, n.t + (q - n.t) * k).toFixed(4);
          }
          if (v.what !== 'start') { const q = Math.max(s, Math.round(n.d / s) * s); n.d = +Math.max(0.05, n.d + (q - n.d) * k).toFixed(4); }
        }
      },
    });
  },

  toolLimit() {
    const sc = SCALES[P.scale] ? SCALES[P.scale][0] : '';
    this.toolDialog({
      id: 'limit', title: 'Лад и диапазон',
      defaults: { snap: 'near', lo: 36, hi: 96 },
      fields: [
        { note: P.scale && P.scale !== 'none' ? 'Лад сейчас: ' + NOTE_NAMES[P.key] + ' ' + sc + ' (меняется над Piano Roll).' : 'Лад не выбран: выбери тональность и лад над Piano Roll, чтобы подгонять ноты.' },
        { id: 'snap', label: 'Ноты не из лада', type: 'select', str: true, options: [['near', 'К ближней ноте лада'], ['up', 'Вверх'], ['down', 'Вниз'], ['keep', 'Не трогать']] },
        { id: 'lo', label: 'Не ниже', min: 12, max: 108, def: 36, fmt: noteName },
        { id: 'hi', label: 'Не выше', min: 12, max: 120, def: 96, fmt: noteName },
      ],
      apply: (tgt, v) => {
        for (const n of tgt) {
          let m = n.n;
          if (v.snap !== 'keep') m = inScale(m, v.snap === 'up' ? 1 : v.snap === 'down' ? -1 : 0);
          while (m < v.lo && m + 12 <= 127) m += 12;
          while (m > v.hi && m - 12 >= 0 && m - 12 >= v.lo - 11) m -= 12;
          n.n = clamp(m, 0, 127);
        }
      },
    });
  },

  toolStretch() {
    this.toolDialog({
      id: 'stretch', title: 'Растянуть или сжать',
      defaults: { f: 200 },
      presets: [['×½', { f: 50 }], ['×2', { f: 200 }], ['×1.5', { f: 150 }], ['×⅔', { f: 67 }]],
      fields: [{ id: 'f', label: 'Во сколько раз', min: 25, max: 400, def: 100, fmt: x => '×' + (x / 100).toFixed(2) }],
      apply: (tgt, v) => {
        const t0 = Math.min(...tgt.map(n => n.t)), f = v.f / 100;
        for (const n of tgt) { n.t = +(t0 + (n.t - t0) * f).toFixed(4); n.d = +Math.max(0.05, n.d * f).toFixed(4); }
      },
    });
  },

  rollToolsMenu(x, y) {
    const notes = this.rollNotes();
    const target = () => (this.rollSel.size ? [...this.rollSel] : notes.slice());
    const done = (label, sel) => { if (sel) this.rollSel = new Set(sel); this.notesChanged(label); this.drawRoll(); };
    this.menu(x, y, [
      { head: this.rollSel.size ? 'Для выделенных нот (' + this.rollSel.size + ')' : 'Для всех нот канала' },
      { label: 'Уровни: затухание, нарастание…', kbd: 'Alt+S', action: () => this.toolLevels() },
      { label: 'LFO: волна по нотам…', kbd: 'Alt+O', action: () => this.toolLfo() },
      { label: 'Случайно (живая игра)…', kbd: 'Alt+R', action: () => this.toolRandom() },
      '-',
      { label: 'Нарезать (ролл)…', kbd: 'Alt+U', action: () => this.toolChop() },
      { label: 'Флэм…', action: () => this.toolFlam() },
      { label: 'Арпеджио…', kbd: 'Alt+A', action: () => this.toolArp() },
      { label: 'Страм (аккорды «гитарой»)…', action: () => this.toolStrum() },
      '-',
      { label: 'Квантовать…', kbd: 'Alt+Q', action: () => this.toolQuantize() },
      { label: 'Лад и диапазон…', kbd: 'Alt+L', action: () => this.toolLimit() },
      { label: 'Растянуть или сжать…', action: () => this.toolStretch() },
      { label: 'Легато (дотянуть до следующей)', action: () => {
        const src = target().sort((a, b) => a.t - b.t);
        const starts = [...new Set(src.map(n => n.t))].sort((a, b) => a - b);
        const pat = curPat();
        for (const n of src) { const nx = starts.find(s => s > n.t + 1e-6); n.d = +((nx != null ? nx : Math.max(pat.len, Math.ceil((n.t + n.d) / 16) * 16)) - n.t).toFixed(4); }
        done('Легато');
      } },
      { label: 'Склеить одинаковые подряд', action: () => {
        const src = target().sort((a, b) => a.t - b.t);
        const gone = new Set();
        for (const n of src) {
          if (gone.has(n)) continue;
          let nx;
          while ((nx = src.find(m => !gone.has(m) && m !== n && m.n === n.n && Math.abs(m.t - (n.t + n.d)) < 0.13))) { n.d = +(nx.t + nx.d - n.t).toFixed(4); gone.add(nx); }
        }
        for (const n of gone) notes.splice(notes.indexOf(n), 1);
        done('Склеить', src.filter(n => !gone.has(n)));
      } },
      { label: 'Убрать дубли', action: () => {
        const seen = new Set(), gone = [];
        for (const n of target()) { const k = n.n + ':' + n.t.toFixed(3); if (seen.has(k)) gone.push(n); else seen.add(k); }
        for (const n of gone) { notes.splice(notes.indexOf(n), 1); this.rollSel.delete(n); }
        done('Убрать дубли');
        this.toast('Убрано: ' + gone.length);
      } },
      '-',
      { label: 'Октава вверх', action: () => { for (const n of target()) n.n = clamp(n.n + 12, 0, 127); done('Октава'); } },
      { label: 'Октава вниз', action: () => { for (const n of target()) n.n = clamp(n.n - 12, 0, 127); done('Октава'); } },
      { label: 'Отразить по высоте', action: () => {
        const src = target();
        if (!src.length) return;
        const lo = Math.min(...src.map(n => n.n)), hi = Math.max(...src.map(n => n.n));
        for (const n of src) n.n = clamp(P.scale && P.scale !== 'none' ? inScale(lo + hi - n.n, 0) : lo + hi - n.n, 0, 127);
        done('Отразить');
      } },
      { label: 'Развернуть задом наперёд', action: () => {
        const src = target();
        if (!src.length) return;
        const a = Math.min(...src.map(n => n.t)), b = Math.max(...src.map(n => n.t + n.d));
        for (const n of src) n.t = +(a + b - n.t - n.d).toFixed(4);
        done('Реверс');
      } },
      { label: 'Сбросить панораму и подстройку', action: () => { for (const n of target()) { delete n.pan; delete n.fine; } done('Сброс'); } },
      { label: 'Выделить всё', kbd: 'Ctrl+A', action: () => { this.rollSel = new Set(notes); this.drawRoll(); } },
    ]);
  },
});

const ROLL_ALT_TOOLS = { KeyS: 'toolLevels', KeyO: 'toolLfo', KeyR: 'toolRandom', KeyU: 'toolChop', KeyA: 'toolArp', KeyQ: 'toolQuantize', KeyL: 'toolLimit' };
