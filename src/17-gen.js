function seeded(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const GEN = {
  rnd: Math.random,
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; },
  chance(x) { return this.rnd() < x; },
  range(a, b) { return a + Math.floor(this.rnd() * (b - a + 1)); },
};

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const KEY_RU = ['до', 'до-диез', 'ре', 'ре-диез', 'ми', 'фа', 'фа-диез', 'соль', 'соль-диез', 'ля', 'ля-диез', 'си'];

const PROGS = [
  [0, 8, 3, 10], [0, 8, 5, 7], [0, 10, 8, 10], [0, 3, 8, 7], [0, 5, 8, 7],
  [0, 0, 8, 10], [0, 8, 10, 7], [0, 5, 3, 8], [0, 10, 5, 8], [0, 0, 5, 3],
];

function chordTones(deg, last) {
  const i = MINOR.indexOf(((deg % 12) + 12) % 12);
  const at = k => MINOR[(i + k) % 7] + 12 * Math.floor((i + k) / 7);
  const t = [at(0), at(2), at(4), at(6)];
  if (deg === 7 && last) t[1] = 11;
  return t;
}

function toneLadder(deg, last, lo, hi) {
  const t = chordTones(deg, last).slice(0, 3);
  const out = [];
  for (let o = -24; o <= 36; o += 12) for (const x of t) { const n = deg + (x - MINOR[MINOR.indexOf(((deg % 12) + 12) % 12)]) + o; if (n >= lo && n <= hi) out.push(n); }
  return [...new Set(out)].sort((a, b) => a - b);
}

function chordNotes(base, deg, last, size) {
  const t = chordTones(deg, last);
  const d0 = MINOR.indexOf(((deg % 12) + 12) % 12);
  return t.slice(0, size || 3).map(x => base + deg + (x - MINOR[d0]));
}

function motif(rhythm, len) {
  let idx = GEN.range(1, 3);
  return rhythm.map(([t, d], i) => {
    if (i) idx = Math.max(0, Math.min(6, idx + GEN.pick([-2, -1, -1, 0, 1, 1, 2])));
    return { t, d: Math.min(d, len - t), idx };
  });
}

function placeMotif(mot, prog, base, lo, hi, bars, vel) {
  const out = [];
  for (let b = 0; b < bars; b++) {
    const deg = prog[b % prog.length], last = b % prog.length === prog.length - 1;
    const lad = toneLadder(deg, last, lo, hi);
    const mm = b % 2 === 1 && GEN.chance(0.5) ? mot.map((n, i) => i === mot.length - 1 ? Object.assign({}, n, { idx: n.idx + GEN.pick([-1, 1, 2]) }) : n) : mot;
    for (const n of mm) {
      const k = Math.max(0, Math.min(lad.length - 1, n.idx));
      out.push(N(b * 16 + n.t, base + lad[k], n.d, +(vel * (n.t === 0 ? 1 : 0.85 + GEN.rnd() * 0.1)).toFixed(2)));
    }
  }
  return out;
}

const MASTER_FX = {
  jerk: [['eq', { lowcut: 35, lowG: -5, lowF: 55, midG: -3.5, midF: 420, highG: 1, highF: 5000 }], ['dist', { mode: 'hard', drive: 0.1, tone: 20000, out: -2, mix: 1 }], ['limiter', { gain: 3, ceil: -1, rel: 0.06 }]],
  plugg: [['eq', { lowcut: 22, lowG: 2, lowF: 50, midG: -2, midF: 220, highG: -1, highF: 4500 }], ['dist', { mode: 'hard', drive: 0.03, tone: 20000, out: -1, mix: 1 }], ['limiter', { gain: 2.5, ceil: -1 }]],
  bounce: [['eq', { lowcut: 28, lowG: 0.5, lowF: 70, midG: 1.5, midF: 1100, highG: 0.5, highF: 7000 }], ['dist', { mode: 'hard', drive: 0.13, tone: 20000, out: -2, mix: 1 }], ['limiter', { gain: 2.5, ceil: -1, rel: 0.05 }]],
  heavy: [['eq', { lowcut: 20, lowG: 2, lowF: 45, midG: -1, midF: 900, highG: -3, highF: 5000 }], ['dist', { mode: 'hard', drive: 0.18, tone: 20000, out: -2.5, mix: 1 }], ['limiter', { gain: 2.5, ceil: -1, rel: 0.05 }]],
};

function masterChain(p, style) {
  p.mixer[0].fx = [];
  for (const [type, over] of MASTER_FX[style]) addFx(p, 0, type, deep(over));
}

const STYLE_GEN = {
  jerk: {
    name: 'Джерк',
    keys: [9, 8, 1, 5, 4], bpm: [116, 124],
    build(p, key, prog) {
      const C = (t, pr, role, ex) => learnChannel(p, t, pr, role, ex);
      const b8 = C('bass808', '808 Jerk', '808', { name: '808', vol: 0.5 });
      const clap = C('drum', 'Clap Jerk', 'clap', { name: 'Clap', vol: 0.9 });
      const hat = C('drum', 'Hat Jerk', 'hat', { name: 'Hat', vol: 0.85, pan: 0.12 });
      const oh = C('drum', 'Open Hat', 'ohat', { name: 'Open Hat', vol: 0.55, pan: -0.12 });
      const bell = C('synth', GEN.pick(['Jerk Keys', 'Jerk Keys', 'Glass Bell']), 'bell', { name: 'Keys', vol: 1.2 });
      p.mixer[bell.mixer].vol = 1.05;
      const beat = p.patterns[0]; beat.name = 'Бит'; beat.role = 'beat'; beat.len = 64;
      const r = LX.r808(p), ns = [];
      const root = d => r + d % 12 - (d % 12 > 6 ? 12 : 0);
      const half = GEN.chance(0.6);
      for (let b = 0; b < 4; b++) {
        const deg = prog[b], nxt = prog[(b + 1) % 4];
        for (const s of [0, 4, 8, 12]) ns.push(N(b * 16 + s, root(half && s >= 8 && b % 2 === 1 ? nxt : deg), 4, s ? 0.85 : 0.95));
        if (GEN.chance(0.5)) ns.push(N(b * 16 + 14, root(deg) + 12, 3, 0.78));
      }
      beat.notes[b8.id] = ns;
      const clp = GEN.pick([[4, 12, 20, 27], [4, 12, 20, 28], [12, 28], [4, 12, 20, 26, 28], [4, 12, 19, 28]]);
      beat.notes[clap.id] = [0, 32].flatMap(o => clp.map(t => N(o + t, 60, 1, 0.9)));
      const hp = GEN.pick([[0, 3, 6, 8, 11, 14], [0, 3, 6, 10, 13], [2, 6, 10, 14], [0, 3, 6, 8, 10, 12, 14]]);
      beat.notes[hat.id] = [0, 16, 32, 48].flatMap(o => hp.map(t => N(o + t, 60, 0.5, t % 8 === 0 ? 0.9 : 0.7)));
      beat.notes[oh.id] = [N(30, 60, 1, 0.6), N(62, 60, 1, 0.6)];
      const mel = makePattern(p, 'Мелодия'); mel.role = 'mel'; mel.len = 64; p.patterns.push(mel);
      const rh = GEN.pick([[[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 2], [3, 2], [6, 2], [10, 4], [14, 2]], [[0, 4], [4, 2], [6, 2], [8, 6], [14, 2]], [[0, 3], [3, 3], [6, 4], [12, 4]]]);
      mel.notes[bell.id] = placeMotif(motif(rh, 16), prog, LX.rMel(p), 0, 19, 4, 0.85);
      const stop = makePattern(p, 'Бит стоп'); stop.role = 'stop'; stop.len = 64; p.patterns.push(stop);
      for (const id in beat.notes) stop.notes[id] = deep(beat.notes[id]).filter(n => n.t < 60).map(n => { if (n.t + n.d > 60) n.d = 60 - n.t; return n; });
      LX.fx(p, b8.mixer, 'eq', { lowcut: 35 });
      LX.fx(p, bell.mixer, 'delay', { time: GEN.pick(['0.75', '0.5', '0.3333']), fb: 0.3, mix: 0.2 });
      LX.fx(p, bell.mixer, 'reverb', { size: 2.4, mix: 0.25 });
      masterChain(p, 'jerk');
      return { form: [['mel', 0, 48], ['beat', 4, 12], ['stop', 16, 4], ['beat', 24, 12], ['stop', 36, 4], ['beat', 40, 8]], names: ['Мелодия', 'Бит'], tracks: { mel: 0, beat: 1, stop: 1 } };
    },
  },

  plugg: {
    name: 'Плаг',
    keys: [5, 8, 0, 10, 3], bpm: [88, 96],
    build(p, key, prog) {
      const C = (t, pr, role, ex) => learnChannel(p, t, pr, role, ex);
      const b8 = C('bass808', '808 Dark Slide', '808', { name: '808', vol: 0.6 });
      const clap = C('drum', 'Clap Plugg', 'clap', { name: 'Clap', vol: 1 });
      const rim = C('drum', 'Rimshot', 'rim', { name: 'Rim', vol: 1, pan: 0.2 });
      const hat = C('drum', 'Hat Plugg', 'hat', { name: 'Hat', vol: 1, pan: -0.1 });
      
      const keys = C('synth', GEN.pick(['Plugg Keys', 'Plugg Keys', 'Lo-fi Keys', 'E-Piano']), 'keys', { name: 'Keys', vol: 1.1 });
      keys.vol = 1.25; p.mixer[keys.mixer].vol = 1.25; b8.vol = 0.5; keys.params.gain *= 1.1;
      keys.params.cutoff = Math.max(keys.params.cutoff, 6000);
      for (const c of [clap, rim, hat]) p.mixer[c.mixer].vol = 0.75;
      const beat = p.patterns[0]; beat.name = 'Бит'; beat.role = 'beat'; beat.len = 32;
      const t3 = 2 / 3;
      beat.notes[clap.id] = hits([8, 24], 0.9);
      beat.notes[rim.id] = hits(GEN.pick([[[3, 0.6], [6, 0.45], [19, 0.6], [22, 0.45], [30, 0.5]], [[2, 0.5], [7, 0.55], [18, 0.5], [27, 0.5]], [[5, 0.55], [14, 0.45], [21, 0.55], [29, 0.5]]]));
      const hs = [];
      for (let t = 0; t < 32; t += 2) {
        if (GEN.chance(0.22) && t % 8 !== 0) { for (let k = 0; k < 3; k++) hs.push(N(t + k * t3, 60, 0.4, 0.5)); t += 0; }
        else hs.push(N(t, 60, 0.4, t % 4 === 0 ? 0.75 : 0.5));
      }
      beat.notes[hat.id] = hs;
      const ch = makePattern(p, 'Аккорды'); ch.role = 'chords'; ch.len = 64; p.patterns.push(ch);
      const kb = LX.rKeys(p) + 12 - p.key;
      ch.notes[keys.id] = prog.flatMap((deg, b) => chordNotes(kb, deg % 12 > 7 ? deg - 12 : deg, b === 3, GEN.pick([3, 4, 4])).map((n, i) => N(b * 16 + i * 0.08, n + p.key, 15.5, +(0.7 - i * 0.03).toFixed(2))));
      const e = makePattern(p, '808'); e.role = 'b808'; e.len = 64; p.patterns.push(e);
      const r = LX.rLow(p), rh = GEN.pick([[[0, 3], [3, 3], [6, 4], [10, 2], [14, 2]], [[0, 6], [6, 4], [10, 6]], [[0, 3], [3, 5], [10, 3], [13, 3]], [[0, 4], [7, 3], [10, 6]]]);
      const ns = [];
      prog.forEach((deg, b) => {
        const root = r + (deg % 12) - (deg % 12 > 7 ? 12 : 0);
        if (b === 3 && GEN.chance(0.7)) { ns.push(N(48, root, 10, 0.95), N(56, root - 5, 6, 0.85), N(62, root + 5, 2, 0.7)); return; }
        rh.forEach(([t, d], i) => ns.push(N(b * 16 + t, root + (i === rh.length - 1 && GEN.chance(0.3) ? 12 : 0), d, i ? 0.8 : 0.95)));
      });
      e.notes[b8.id] = ns;
      LX.fx(p, keys.mixer, 'lofi', { bits: 12, tone: 12000, wow: 0.3, crackle: 0.45, mix: 1 });
      LX.fx(p, keys.mixer, 'reverb', { size: 3.2, mix: 0.35 });
      LX.fx(p, keys.mixer, 'eq', { lowcut: 120, highG: 9, highF: 2500 });

      masterChain(p, 'plugg');
      return { form: [['chords', 0, 28], ['b808', 4, 8], ['beat', 4, 8], ['b808', 16, 12], ['beat', 16, 8]], names: ['Аккорды', '808', 'Бит'], tracks: { chords: 0, b808: 1, beat: 2 } };
    },
  },

  bounce: {
    name: 'Качающий',
    keys: [7, 4, 0, 2, 9, 11], bpm: [125, 148],
    allowed: [0, 1, 2, 3, 5, 6, 7, 8, 10, 11],
    build(p, key) {
      const C = (t, pr, role, ex) => learnChannel(p, t, pr, role, ex);
      const kick = C('drum', 'Kick Bounce', 'kick', { name: 'Kick', vol: 1 });
      const clap = C('drum', 'Clap Bounce', 'clap', { name: 'Clap', vol: 0.9 });
      const hat = C('drum', 'Hat Bounce', 'hat', { name: 'Hat', vol: 0.85, pan: 0.1 });
      const oh = C('drum', 'Open Hat Bounce', 'ohat', { name: 'Open Hat', vol: 0.7, pan: -0.1 });
      const b8 = C('bass808', '808 Bounce', '808', { name: '808', vol: 0.8 });
      const lead = C('synth', 'Dark Lead', 'lead', { name: 'Lead', vol: 1.05 });
      const drums = GEN.pick(['four', 'four', 'half']);
      const bassMode = drums === 'half' ? GEN.pick(['eighths', 'beat']) : GEN.pick(['beat', 'beat', 'eighths']);
      const melMode = GEN.pick(['lead', 'lead', 'stabs']);
      const beat = p.patterns[0]; beat.name = 'Бит'; beat.role = 'beat'; beat.len = 64;
      const ks = [], cs = [], hs = [], os = [];
      const ohPos = GEN.pick([7, 6, null]);
      const clapOn = drums === 'half' || GEN.chance(0.35);
      for (let b = 0; b < 4; b++) {
        const o = b * 16;
        if (drums === 'four') [0, 4, 8, 12].forEach(s => ks.push(N(o + s, 60, 1, s ? 0.9 : 1)));
        else { ks.push(N(o, 60, 1, 1), N(o + 8, 60, 1, 0.95)); if (b % 2 === 1 && GEN.chance(0.6)) ks.push(N(o + 14, 60, 1, 0.8)); }
        if (clapOn) [4, 12].forEach(s => cs.push(N(o + s, 60, 1, 0.9)));
        [2, 6, 10, 14].forEach(s => { if (ohPos === 6 && s === 6) return; hs.push(N(o + s, 60, 0.5, s % 8 === 2 ? 0.85 : 0.75)); });
        if (ohPos !== null && (b % 2 === 0 || GEN.chance(0.5))) os.push(N(o + ohPos, 60, 1, 0.7));
      }
      beat.notes[kick.id] = ks; beat.notes[clap.id] = cs; beat.notes[hat.id] = hs; beat.notes[oh.id] = os;
      const r = LX.r808(p);
      const RIFFS = [[[0, 7, 0, 10], [0, 7, 0, 8]], [[0, 5, 0, 6], [7, 5, 6, 5]], [[0, 0, 3, 3], [5, 5, 3, 3]], [[0, 0, 1, 1], [0, 0, 1, 1]], [[0, 0, 10, 10], [8, 8, 7, 7]], [[0, 3, 0, 1], [0, 3, 5, 1]]];
      const PROGS8 = [[8, 7, 0, 0], [0, 0, 8, 7], [0, 10, 8, 7], [0, 1, 0, 1], [0, 8, 5, 7]];
      const ns = [];
      const at = o => r + o - (o > 7 ? 12 : 0);
      if (bassMode === 'beat') {
        const [ra, rb] = GEN.pick(RIFFS);
        const seq = [ra, rb, ra, GEN.chance(0.5) ? rb : ra];
        const slide = GEN.chance(0.5);
        seq.forEach((riff, b) => riff.forEach((o, i) => {
          const nxt = i < 3 ? riff[i + 1] : seq[(b + 1) % 4][0];
          ns.push(N(b * 16 + i * 4, at(o), slide && nxt !== o && i === 3 ? 4.25 : 3, i ? 0.9 : 1));
        }));
      } else {
        const pr = GEN.pick(PROGS8);
        pr.forEach((o, b) => { for (let k = 0; k < 8; k++) ns.push(N(b * 16 + k * 2, at(o), 1.75, k % 2 ? 0.85 : 1)); });
      }
      beat.notes[b8.id] = ns;
      const mel = makePattern(p, 'Мелодия'); mel.role = 'mel'; mel.len = 64; p.patterns.push(mel);
      const hi = LX.rMel(p);
      const scale = [0, 2, 3, 5, 7, 8, 10, 11];
      const roots = bassMode === 'beat' ? ns.filter(n => n.t % 16 === 0).map(n => (n.n - r + 24) % 12) : ns.filter(n => n.t % 16 === 0).map(n => (n.n - r + 24) % 12);
      const mns = [];
      if (melMode === 'lead') {
        const RH = [[0, 3, 5, 8, 10, 12, 14], [0, 3, 6, 8, 11, 14], [0, 2, 5, 8, 12], [2, 5, 8, 10, 13]];
        const rh = GEN.pick(RH);
        const start = GEN.pick([7, 3, 12, 10]);
        let deg = scale.indexOf(start % 12) >= 0 ? scale.indexOf(start % 12) : 4;
        const motif = rh.map((t, i) => {
          if (i) deg = Math.max(0, Math.min(scale.length - 1, deg + GEN.pick([-1, -1, -1, 0, 1, -2])));
          const d = (i < rh.length - 1 ? rh[i + 1] : 16) - t;
          return { t, d: Math.max(1, Math.min(3, d - 0.25)), o: scale[deg] };
        });
        for (let b = 0; b < 4; b++) {
          const shift = b === 1 || b === 3 ? GEN.pick([0, 0, -1]) : 0;
          motif.forEach((m, i) => {
            let o = m.o + (i === motif.length - 1 && b % 2 ? GEN.pick([-1, 1, 0]) : 0);
            const sc = ((o % 12) + 12) % 12;
            if (scale.indexOf(sc) < 0) o -= 1;
            mns.push(N(b * 16 + m.t, hi + o + shift * 0, m.d, i === 0 ? 0.9 : 0.8));
          });
        }
      } else {
        const RH = [[1, 6, 10, 13], [0, 3, 6, 10, 13], [0, 6, 10]];
        const rh = GEN.pick(RH);
        for (let b = 0; b < 4; b++) {
          const ro = roots[b] != null ? roots[b] : 0;
          const third = [3, 8, 10, 0].includes(ro) ? 4 : 3;
          const ch = [0, third, 7].map(x => hi - 12 + ro + x);
          rh.forEach(t => ch.forEach(n => mns.push(N(b * 16 + t, n, 1.5, 0.75))));
        }
      }
      mel.notes[lead.id] = mns;
      const brk = makePattern(p, 'Брейк'); brk.role = 'brk'; brk.len = 32; p.patterns.push(brk);
      brk.notes[kick.id] = ks.filter(n => n.t < 32);
      brk.notes[hat.id] = hs.filter(n => n.t < 32);
      brk.notes[clap.id] = cs.filter(n => n.t < 32);
      LX.fx(p, b8.mixer, 'pump', { depth: 0.85, rel: 0.5, rate: '4' });
      LX.fx(p, b8.mixer, 'eq', { lowcut: 28 });
      LX.fx(p, lead.mixer, 'reverb', { size: 1.8, mix: 0.18 });
      LX.fx(p, lead.mixer, 'pump', { depth: 0.35, rel: 0.6, rate: '4' });
      LX.fx(p, hat.mixer, 'eq', { lowcut: 300 });
      masterChain(p, 'bounce');
      const intro = GEN.pick([0, 2, 4]);
      const form = [];
      if (intro) form.push(['brk', 0, intro]);
      form.push(['beat', intro, 16], ['mel', intro, 16], ['brk', intro + 16, 2], ['mel', intro + 16, 2], ['beat', intro + 18, 16], ['mel', intro + 18, 18]);
      return { form, names: ['Мелодия', 'Бит', 'Брейк'], tracks: { mel: 0, beat: 1, brk: 2 } };
    },
  },

  heavy: {
    name: 'Тяжёлый 808',
    keys: [3, 2, 10, 8, 1], bpm: [148, 162],
    build(p, key, prog) {
      const C = (t, pr, role, ex) => learnChannel(p, t, pr, role, ex);
      const b8 = C('bass808', '808 Heavy', '808', { name: '808', vol: 0.8 });
      const clap = C('drum', 'Clap Heavy', 'clap', { name: 'Clap', vol: 0.8 });
      const hat = C('drum', 'Hat Heavy', 'hat', { name: 'Hat', vol: 0.35, pan: -0.1 });
      const kick = C('drum', 'Kick Heavy', 'kick', { name: 'Kick', vol: 0.75 });
      const pad = C('synth', 'Heavy Pad', 'pad', { name: 'Pad', vol: 0.12 });
      p.mixer[pad.mixer].vol = 0.25;
      const beat = p.patterns[0]; beat.name = 'Бит'; beat.role = 'beat'; beat.len = 32;
      beat.notes[clap.id] = hits([8, 24], 0.95);
      const hs = [0, 2, 4, 6, 10, 12, 14, 16, 18, 20, 22, 26, 28, 30].filter(() => GEN.chance(0.8));
      beat.notes[hat.id] = hs.map(t => N(t, 60, 0.5, t % 4 ? 0.6 : 0.8));
      beat.notes[kick.id] = hits(GEN.pick([[0, 22], [0], [0, 19], [0, 10, 22]]), 0.9);
      const e = makePattern(p, '808'); e.role = 'b808'; e.len = 64; p.patterns.push(e);
      const r = LX.rLow(p), ns = [];
      prog.forEach((deg, b) => {
        const root = r + (deg % 12) - (deg % 12 > 6 ? 12 : 0) + (r + (deg % 12) - (deg % 12 > 6 ? 12 : 0) < 23 ? 12 : 0);
        const slideAt = GEN.pick([12, 13, 14, null]);
        ns.push(N(b * 16, root, slideAt ? slideAt + 2 : 16, 0.95));
        if (slideAt) ns.push(N(b * 16 + slideAt, root + GEN.pick([12, 7, 5, -2]), 16 - slideAt, 0.85));
      });
      e.notes[b8.id] = ns;
      const x = makePattern(p, 'Фон'); x.role = 'pad'; x.len = 64; p.patterns.push(x);
      const kb = LX.rKeys(p) + 12 - p.key;
      x.notes[pad.id] = prog.flatMap((deg, b) => chordNotes(kb, deg % 12 > 7 ? deg - 12 : deg, b === 3, 3).map(n => N(b * 16, n + p.key, 16, 0.7)));

      LX.fx(p, pad.mixer, 'dist', { mode: 'soft', drive: 0.55, tone: 4500, out: -6 });
      LX.fx(p, pad.mixer, 'reverb', { size: 3, mix: 0.3 });
      masterChain(p, 'heavy');
      return { form: [['pad', 0, 40], ['b808', 0, 40], ['beat', 4, 16], ['beat', 24, 16]], names: ['Фон', '808', 'Бит'], tracks: { pad: 0, b808: 1, beat: 2 } };
    },
  },
};

function genBeat(style, seed) {
  GEN.rnd = seed != null ? seeded(seed) : Math.random;
  const g = STYLE_GEN[style];
  const key = GEN.pick(g.keys);
  const prog = GEN.pick(PROGS);
  const p = emptyProject('');
  p.bpm = GEN.range(g.bpm[0], g.bpm[1]);
  p.key = key; p.scale = 'minor';
  const plan = g.build(p, key, prog);
  const ok = g.allowed || [0, 2, 3, 5, 7, 8, 10, 11];
  for (const c of p.channels) {
    if (c.type === 'drum') continue;
    for (const x of p.patterns) for (const n of (x.notes[c.id] || [])) if (!ok.includes(((n.n - key) % 12 + 12) % 12)) n.n -= 1;
  }
  plan.names.forEach((n, i) => { p.playlist.tracks[i].name = n; });
  p.playlist.clips = [];
  for (const [role, st, len] of plan.form) {
    const x = LX.pat(p, role);
    if (x) p.playlist.clips.push({ id: uid('k'), p: x.id, tr: plan.tracks[role], s: st * 16, l: len * 16 });
  }
  p.name = g.name + ' · ' + KEY_RU[key] + ' минор · ' + p.bpm;
  p.curPat = p.patterns[0].id;
  GEN.rnd = Math.random;
  return p;
}

const GEN_LIST = [['jerk', 'Джерк'], ['plugg', 'Плаг'], ['bounce', 'Качающий'], ['heavy', 'Тяжёлый 808']];

Object.assign(UI, {
  async genLoad(style) {
    const hasNotes = P.channels.length && P.patterns.some(p => Object.values(p.notes).some(a => a.length));
    const hasWork = hasNotes && (History.idx > 0 || !/·/.test(P.name || ''));
    if (hasWork) {
      if (!(await this.confirm('Сделать новый бит?', 'Текущий проект сохраню в «Мои проекты», чтобы он не потерялся.', 'Сделать'))) return;
      try { await Store.save(P); } catch (e) {}
    }
    const p = genBeat(style);
    await loadProjectData({ proj: p, samples: [] });
    this.selCh = null;
    Engine.setMode('song');
    this.showTab('top', 'rack');
    this.renderAll();
    this.toast('Новый бит: ' + p.name + '. Жми пробел');
  },
});
window.__gen = genBeat;
window.__masterFx = MASTER_FX;
