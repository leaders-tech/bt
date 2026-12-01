const LX = {
  ch: (p, r) => p.channels.find(c => c.role === r) || null,
  pat: (p, r) => p.patterns.find(x => x.role === r) || null,
  notes: (pat, ch) => (pat && ch && pat.notes[ch.id]) || [],
  set: (pat, ch, arr) => { if (pat && ch) pat.notes[ch.id] = arr; },
  minorish: s => ['minor', 'harm', 'phryg', 'penmin', 'dorian', 'blues'].includes(s),
  r808: p => { let r = 24 + p.key; if (r < 28) r += 12; return r; },
  rLow: p => 24 + p.key + (p.key < 2 ? 12 : 0),
  rMel: p => { let r = 60 + p.key; if (r < 64) r += 12; return r; },
  rKeys: p => { let r = 48 + p.key; if (r < 52) r += 12; return r; },
  inScale: (p, n) => { const sc = (SCALES[p.scale] || SCALES.minor)[1]; return !sc.length || sc.includes(((n - p.key) % 12 + 12) % 12); },
  glide: arr => {
    const s = [...arr].sort((a, b) => a.t - b.t);
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j].t < s[i].t + s[i].d - 1e-6; j++) if (s[j].t > s[i].t + 1e-6 && s[j].n !== s[i].n) return true;
    return false;
  },
  chords: arr => {
    const gs = [];
    for (const n of [...arr].sort((a, b) => a.t - b.t)) {
      const g = gs[gs.length - 1];
      if (g && n.t - g[0].t <= 0.5) g.push(n); else gs.push([n]);
    }
    return gs.filter(g => new Set(g.map(n => n.n)).size >= 3);
  },
  others: (p, role) => p.patterns.filter(x => x.role !== role),
  mkPat: (p, role, name, len) => {
    let x = LX.pat(p, role);
    if (!x) { x = makePattern(p, name); x.role = role; p.patterns.push(x); }
    x.len = len || x.len;
    return x;
  },
  fx: (p, ins, type, over) => { if (ins != null && p.mixer[ins] && !p.mixer[ins].fx.some(f => f.type === type)) addFx(p, ins, type, over); },
  hasFx: (p, ins, types) => ins != null && p.mixer[ins] && p.mixer[ins].fx.some(f => types.includes(f.type)),
  steps: (role, idx) => () => {
    const ch = LX.ch(P, role);
    const els = ch && UI.stepEls && UI.stepEls[ch.id];
    if (!els) return [];
    return idx.map(i => els[i]).filter(Boolean);
  },
  sel: s => () => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null),
  strip: role => () => { const ch = LX.ch(P, role); return ch ? LX.sel('.strip[data-ins="' + ch.mixer + '"]')() : []; },
};

function learnChannel(p, type, preset, role, extra) {
  const c = makeChannel(p, type, preset, extra);
  c.role = role;
  p.channels.push(c);
  return c;
}

function jerkStart() {
  const p = emptyProject('Мой джерк');
  p.learn = 'jerk';
  p.bpm = 140; p.key = 0; p.scale = 'major';
  learnChannel(p, 'bass808', '808 Jerk', '808', { name: '808', vol: 0.58 });
  learnChannel(p, 'drum', 'Clap Jerk', 'clap', { name: 'Clap', vol: 0.9 });
  learnChannel(p, 'drum', 'Hat Jerk', 'hat', { name: 'Hat', vol: 0.85, pan: 0.12 });
  learnChannel(p, 'drum', 'Open Hat', 'ohat', { name: 'Open Hat', vol: 0.6, pan: -0.12 });
  const bell = learnChannel(p, 'synth', 'Jerk Keys', 'bell', { name: 'Keys', vol: 1 });
  p.mixer[bell.mixer].vol = 1.1;
  const beat = p.patterns[0];
  beat.name = 'Бит'; beat.role = 'beat';
  return p;
}

function pluggStart() {
  const p = emptyProject('Мой плаг');
  p.learn = 'plugg';
  p.bpm = 140; p.key = 0; p.scale = 'major';
  learnChannel(p, 'bass808', '808 Dark Slide', '808', { name: '808', vol: 0.6 });
  learnChannel(p, 'drum', 'Clap Plugg', 'clap', { name: 'Clap', vol: 1 });
  learnChannel(p, 'drum', 'Rimshot', 'rim', { name: 'Rim', vol: 1, pan: 0.2 });
  learnChannel(p, 'drum', 'Hat Plugg', 'hat', { name: 'Hat', vol: 1, pan: -0.1 });
  const keys = learnChannel(p, 'synth', 'Plugg Keys', 'keys', { name: 'Keys', vol: 1.1 });
  p.mixer[keys.mixer].vol = 1;
  const beat = p.patterns[0];
  beat.name = 'Бит'; beat.role = 'beat'; beat.len = 32;
  const b8 = makePattern(p, '808'); b8.role = 'b808'; b8.len = 64; p.patterns.push(b8);
  const ch = makePattern(p, 'Аккорды'); ch.role = 'chords'; ch.len = 64; p.patterns.push(ch);
  p.curPat = ch.id;
  return p;
}

const LEARN_REFS = [
  { who: 'dabbackwood', what: '12 треков после августа 2024', rows: [['Темп', '125–148 BPM: «не попался» 126, «speed» 129, «заново» 135, «назад в кресты» 139, «гуль» 143, «заебало» 148; «кошмары» и «марафеты» быстрее — 169–174'], ['Тональность', 'минор: ми, соль, до, си, ре; часто ноты на полтона выше лада'], ['Бочка', 'на каждую долю («не попался», «заново», «speed») или на 1 и 3 с хлопком на 2 и 4 («назад в кресты», «заебало»)'], ['808', 'на каждую долю длиной ~3 шестнадцатых, рифф G–D–G–A# или E–A–E–A#; либо восьмыми на одной ноте весь такт; сайдчейн от бочки'], ['Хэты', 'на каждое «и», открытый — на «и» второй доли; дроби нет'], ['Мелодия', 'короткие ноты в октаву на синкопах, спуски по полутонам; или аккорды-стабы'], ['Громкость', '−5…−6.5 LUFS, 1:25–1:40']] },
  { who: 'madk1d, VILLIAN', what: '8 миля, Династия', rows: [['Темп', '150 и 155 BPM'], ['Тональность', 'ре-диез минор и ре минор'], ['808', 'главный звук; нота держится 12 шагов и больше и прыгает на октаву со скольжением'], ['Ударные', 'хлопок на третью долю, бочка редкая и неровная'], ['Мелодия', 'грязный тянущийся пэд'], ['Громкость', '−4.8…−5.5 LUFS, самые громкие']] },
  { who: 'madk1d', what: 'Толпы', rows: [['Темп', '163 BPM'], ['808', 'короткий и рваный, бьёт как бочка'], ['Громкость', '−5.7 LUFS, 1:30']] },
  { who: 'tewiq', what: 'попал', rows: [['Темп', '122 BPM'], ['Тональность', 'ля минор'], ['808', 'бьёт на каждую долю, нота меняется раз в полтакта'], ['Ударные', 'бочки нет, её делает 808; хлопки редкие; есть «стопы»'], ['Мелодия', 'яркие клавиши и колокольчик'], ['Громкость', '−4…−9 LUFS (в разных версиях), 1:46']] },
  { who: 'greyrock, tewiq, madk1d', what: 'распять', rows: [['Темп', '116 BPM'], ['Тональность', 'соль-диез минор'], ['808', 'главный звук, на 10–16 дБ громче всего; длинные ноты съезжают глайдом'], ['Ударные', 'тихие, почти фон'], ['Мелодия', 'почти нет'], ['Громкость', '−5…−9 LUFS, 2:00']] },
  { who: 'shvdowkilla, soulrin', what: 'mode: stussy', rows: [['Темп', '92 BPM (или 184 вдвое)'], ['Тональность', 'фа минор'], ['808', 'короткие и неровные, глайды — пятая часть времени'], ['Ударные', 'редкие, хэты кучками по 3'], ['Мелодия', 'тёмная и мягкая'], ['Громкость', '−9…−12 LUFS, тише остальных, 2:16']] },
  { who: 'Кащенко, whyfall, Крайп, ФОРТИ', what: '', rows: [['Темп', '106 BPM'], ['Тональность', 'до-диез минор'], ['808', 'с ударом на каждую долю'], ['Ударные', 'хлопки и хэты по восьмым'], ['Мелодия', 'почти нет'], ['Громкость', '−10.4 LUFS, 1:37']] },
];

const LEARN_SUMMARY = [
  'Четыре стиля: джерк (116–124 BPM), плаг (~92), качающий бит dabbackwood (125–148) и тяжёлый 808 madk1d (150–163).',
  'Всегда минор.',
  '808 — главный инструмент, громче всего в миксе и грязный: у него ровная полка верхних гармоник. В джерке он же бочка, в качающем бите бьёт вместе с бочкой и проваливается от сайдчейна.',
  'Ударных мало, никакой трэп-дроби хэтов. Пустота — часть стиля, в неё ложится читка.',
  'Мелодия — простой луп из 4–6 нот, тянущийся синт или её нет вообще. Она тихая.',
  'Треки короткие: 1:25–2:00, начинаются сразу, без долгих вступлений. Сведены очень громко: −5…−9 LUFS.',
  'Звуки ударных, 808 и лидов в Bt сняты с этих треков: спектр удара и гармоники ноты измерены и повторены синтезом.',
];

function bounceStart() {
  const p = emptyProject('Мой качающий бит');
  p.learn = 'bounce';
  p.bpm = 120; p.key = 0; p.scale = 'major';
  learnChannel(p, 'drum', 'Kick Bounce', 'kick', { name: 'Kick', vol: 1 });
  learnChannel(p, 'drum', 'Clap Bounce', 'clap', { name: 'Clap', vol: 0.9 });
  learnChannel(p, 'drum', 'Hat Bounce', 'hat', { name: 'Hat', vol: 0.85, pan: 0.1 });
  learnChannel(p, 'drum', 'Open Hat Bounce', 'ohat', { name: 'Open Hat', vol: 0.7, pan: -0.1 });
  learnChannel(p, 'bass808', '808 Bounce', '808', { name: '808', vol: 0.8 });
  const lead = learnChannel(p, 'synth', 'Dark Lead', 'lead', { name: 'Lead', vol: 1.05 });
  p.mixer[lead.mixer].vol = 1;
  const beat = p.patterns[0];
  beat.name = 'Бит'; beat.role = 'beat'; beat.len = 32;
  return p;
}

function heavyStart() {
  const p = emptyProject('Мой тяжёлый 808');
  p.learn = 'heavy';
  p.bpm = 120; p.key = 0; p.scale = 'major';
  learnChannel(p, 'bass808', '808 Heavy', '808', { name: '808', vol: 0.8 });
  learnChannel(p, 'drum', 'Clap Heavy', 'clap', { name: 'Clap', vol: 0.8 });
  learnChannel(p, 'drum', 'Hat Heavy', 'hat', { name: 'Hat', vol: 0.35, pan: -0.1 });
  learnChannel(p, 'drum', 'Kick Heavy', 'kick', { name: 'Kick', vol: 0.75 });
  const pad = learnChannel(p, 'synth', 'Heavy Pad', 'pad', { name: 'Pad', vol: 0.12 });
  p.mixer[pad.mixer].vol = 0.25;
  const beat = p.patterns[0];
  beat.name = 'Бит'; beat.role = 'beat'; beat.len = 32;
  const b8 = makePattern(p, '808'); b8.role = 'b808'; b8.len = 64; p.patterns.push(b8);
  p.curPat = b8.id;
  return p;
}

const ON_BEAT = t => Math.abs(t % 4) < 0.01;

const COURSES = {
  intro: {
    title: 'Как устроен Bt',
    sub: '5 минут: где что нажимать',
    steps: [
      { title: 'Запусти звук', text: 'Нажми <kbd>Пробел</kbd> или зелёную кнопку ▶ наверху. Ещё раз — пауза.',
        target: LX.sel('#top .btn.play'), check: () => UI._learnPlayed || Engine.playing },
      { title: 'Поставь удар', text: 'Это <b>Channel Rack</b>. Каждая строка — инструмент, каждый квадрат — шестнадцатая доля. Кликни по серому квадрату — появится удар. Правой кнопкой — стереть.',
        prepare: () => { UI.showTab('top', 'rack'); UI._learnNotes = noteCount(); },
        target: LX.sel('#vRack .crow .steps'), check: () => noteCount() !== UI._learnNotes },
      { title: 'Открой Piano Roll', text: 'Мелодии и 808 пишутся в <b>Piano Roll</b>: слева клавиши, справа ноты. Открой его вкладкой сверху или клавишей <kbd>F7</kbd>.',
        target: LX.sel('#tabsTop .tab[data-tab="roll"]'), check: () => UI.topTab === 'roll' },
      { title: 'Режим «Трек»', text: 'Кнопка «Паттерн» играет то, что ты сейчас пишешь. «Трек» играет весь трек из <b>Playlist</b> внизу: там паттерны расставлены по времени.',
        target: LX.sel('[data-learn="mode"]'), check: () => Engine.mode === 'song' },
      { title: 'Микшер', text: 'У каждого инструмента своя дорожка микшера с громкостью и эффектами. Открой <b>Микшер</b> (<kbd>F9</kbd>).',
        target: LX.sel('#tabsBot .tab[data-tab="mixer"]'), check: () => UI.botTab === 'mixer' },
      { title: 'Готово', text: 'Это всё, что нужно для начала. <kbd>Ctrl+Z</kbd> отменяет любое действие, <kbd>Ctrl+S</kbd> сохраняет проект. Теперь бери урок «Джерк-бит».' },
    ],
  },

  jerk: {
    title: 'Джерк-бит',
    sub: 'как у tewiq: 808 на каждую долю, минимум звуков',
    start: jerkStart,
    steps: [
      { title: 'Темп', text: 'Поставь темп около <b>120</b>. Тяни число BPM наверху вверх-вниз или кликни по нему дважды и впиши.',
        why: 'В присланных треках 106, 116 и 122 BPM.',
        target: LX.sel('.lcd.bpm'), check: p => p.bpm >= 110 && p.bpm <= 128 || 'Нужно от 110 до 128',
        demo: p => { p.bpm = 120; } },
      { title: 'Тональность', text: 'Над Piano Roll выбери тональность <b>A</b> и лад <b>Минор</b>. Ноты лада подсветятся, и мимо будет сложно промахнуться.',
        why: 'Все четыре трека в миноре: ля, соль-диез, фа и до-диез.',
        prepare: () => UI.openRoll(chId('808')),
        target: LX.sel('[data-learn="key"],[data-learn="scale"]'), check: p => LX.minorish(p.scale) || 'Выбери минорный лад',
        demo: p => { p.key = 9; p.scale = 'minor'; } },
      { title: '808 на каждую долю', text: 'В Channel Rack в строке <b>808</b> поставь удары на 1, 5, 9 и 13 шаг — на каждую долю. Это главный приём джерка: 808 работает и бочкой, и басом.',
        why: 'У tewiq и в треке Кащенко/whyfall 808 бьёт ровно на каждую долю.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: LX.steps('808', [0, 4, 8, 12]),
        check: p => { const t = LX.notes(LX.pat(p, 'beat'), LX.ch(p, '808')).map(n => n.t); return [0, 4, 8, 12].every(x => t.some(y => Math.abs(y - x) < 0.01)) || 'Нужны удары 808 на шагах 1, 5, 9 и 13'; },
        demo: p => { const r = LX.r808(p); LX.set(LX.pat(p, 'beat'), LX.ch(p, '808'), [0, 4, 8, 12].map(t => N(t, r, 4, t ? 0.85 : 0.95))); } },
      { title: 'Басовая линия', text: 'Сделай паттерн длиной <b>2 такта</b> (справа над Piano Roll). Потом двигай ноты 808 вверх-вниз, чтобы нота менялась раз в полтакта. Например A, A, F, F, C, C, G, G.',
        why: 'В треке tewiq нота 808 держится полтакта и идёт по аккордам.',
        prepare: () => { selRole('beat'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rlen"],[data-learn="rollcv"]'),
        check: p => {
          const pat = LX.pat(p, 'beat'), ns = LX.notes(pat, LX.ch(p, '808'));
          if (!pat || pat.len < 32) return 'Сначала поставь длину 2 такта';
          if (ns.length < 8) return 'Нужно 8 ударов 808 — по одному на каждую долю двух тактов';
          return new Set(ns.map(n => n.n % 12)).size >= 3 || 'Используй хотя бы 3 разные ноты';
        },
        demo: p => {
          const pat = LX.pat(p, 'beat'), r = LX.r808(p);
          pat.len = Math.max(pat.len, 32);
          LX.set(pat, LX.ch(p, '808'), [0, 0, -4, -4, 3, 3, -2, -2].map((o, i) => N(i * 4, r + o, 4, i % 2 ? 0.85 : 0.95)));
        } },
      { title: 'Глайд', text: 'Поставь короткую ноту на октаву выше так, чтобы она <b>заходила</b> на соседнюю. Когда ноты 808 перекрываются, звук плавно съезжает с одной на другую. Попробуй на 15-м шаге.',
        why: 'В трёх треках из четырёх 808 скользит 10–20% времени.',
        prepare: () => { selRole('beat'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => LX.glide(LX.notes(LX.pat(p, 'beat'), LX.ch(p, '808'))) || 'Нужно, чтобы одна нота 808 заходила на другую',
        demo: p => {
          const pat = LX.pat(p, 'beat'), ch = LX.ch(p, '808'), r = LX.r808(p);
          const ns = LX.notes(pat, ch).filter(n => Math.abs(n.t - 14) > 0.01 && Math.abs(n.t - 30) > 0.01);
          ns.push(N(14, r + 12, 3, 0.8), N(30, r + 12, 3, 0.75));
          LX.set(pat, ch, ns.sort((a, b) => a.t - b.t));
        } },
      { title: 'Хлопок', text: 'В строке <b>Clap</b> поставь хлопки на 5 и 13 шаг первого такта и на 21 и 28 второго. Последний сдвинут на шестнадцатую раньше — от этого ритм подпрыгивает.',
        why: 'Хлопки в этих треках редкие и не всегда ровно на 2 и 4.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: LX.steps('clap', [4, 12, 20, 27]),
        check: p => { const ns = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'clap')); if (ns.length < 2) return 'Поставь хотя бы два хлопка'; if (ns.length > 10) return 'Слишком много — тут хлопков мало'; return true; },
        demo: p => { LX.set(LX.pat(p, 'beat'), LX.ch(p, 'clap'), hits([4, 12, 20, 27], 0.9)); } },
      { title: 'Хэты 3+3+2', text: 'Хэтов мало, и стоят они группами: 1, 4, 7 шаг, потом 9, 12, 15 и так далее. Получается «раз-два-три, раз-два-три, раз-два» вместо ровной трэп-дроби.',
        why: 'У soulrin хэты идут кучками по три шага.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: LX.steps('hat', [0, 3, 6, 8, 11, 14]),
        check: p => { const ns = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'hat')); if (ns.length < 3) return 'Поставь хотя бы три хэта'; if (ns.length > 20) return 'Слишком густо — оставь половину'; return true; },
        demo: p => {
          const pat = LX.pat(p, 'beat');
          LX.set(pat, LX.ch(p, 'hat'), [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27].map(t => N(t, 60, 0.5, t % 8 === 0 ? 0.9 : 0.7)));
          LX.set(pat, LX.ch(p, 'ohat'), hits([30], 0.6));
        } },
      { title: 'Новый паттерн', text: 'Мелодию пишут в отдельном паттерне, чтобы потом включать её отдельно от бита. Нажми <b>+</b> рядом с названием паттерна наверху.',
        target: LX.sel('[data-learn="patsel"]'),
        check: p => p.patterns.length >= 2 || 'Создай второй паттерн',
        demo: p => { const m = LX.mkPat(p, 'mel', 'Мелодия', 32); p.curPat = m.id; } },
      { title: 'Мелодия', text: 'Открой Piano Roll на канале <b>Bell</b> и напиши 4–6 нот в подсвеченном ладу, высоко, на два такта. Простой луп, который хочется повторять. Сложное тут не нужно.',
        why: 'У tewiq мелодия — короткий яркий луп. В двух треках мелодии почти нет.',
        prepare: () => { const m = melPat(P); if (m) UI.selectPattern(m.id); UI.openRoll(chId('bell')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => { const m = melPat(p); const ns = LX.notes(m, LX.ch(p, 'bell')); if (ns.length < 4) return 'Нужно хотя бы 4 ноты Bell в новом паттерне'; return ns.filter(n => LX.inScale(p, n.n)).length >= ns.length * 0.75 || 'Почти все ноты должны быть в ладу (подсвеченные строки)'; },
        demo: p => {
          const m = LX.mkPat(p, 'mel', 'Мелодия', 32), r = LX.rMel(p);
          p.curPat = m.id;
          const mot = [[0, 7, 2.5, 0.9], [3, 10, 2.5, 0.7], [6, 7, 2, 0.75], [8, 3, 3, 0.85], [11, 5, 2.5, 0.7], [16, 7, 2.5, 0.9], [19, 10, 2.5, 0.7], [22, 12, 2, 0.8], [24, 10, 3, 0.85], [27, 7, 2.5, 0.7], [30, 5, 2, 0.6]];
          LX.set(m, LX.ch(p, 'bell'), mot.map(([t, o, d, v]) => N(t, r + o, d, v)));
        } },
      { title: 'Эхо на колокольчик', text: 'Открой <b>Микшер</b>, кликни по дорожке <b>Bell</b> и добавь <b>Дилей</b> и <b>Реверб</b>. Колокольчик отойдёт назад и не будет мешать голосу.',
        prepare: () => { const c = LX.ch(P, 'bell'); if (c) UI.selIns = c.mixer; UI.fxOpen = true; UI.showTab('bot', 'mixer'); UI.renderMixer(); },
        target: () => [...LX.strip('bell')(), ...LX.sel('[data-learn="addfx"]')()],
        check: p => { const c = LX.ch(p, 'bell'); return (c && LX.hasFx(p, c.mixer, ['reverb', 'delay'])) || 'Добавь на дорожку Bell реверб или дилей'; },
        demo: p => { const c = LX.ch(p, 'bell'); LX.fx(p, c.mixer, 'delay', { time: '0.75', fb: 0.3, mix: 0.2 }); LX.fx(p, c.mixer, 'reverb', { size: 2.4, mix: 0.25 }); } },
      { title: 'Стоп', text: 'Через меню паттерна (☰ наверху) <b>клонируй</b> «Бит». В копии сотри всё на последней доле, шаги 29–32. В треке перед новой фразой всё замолкает, и следующий удар бьёт сильнее.',
        why: 'В треке tewiq бит на пару долей пропадает целиком.',
        prepare: () => { UI.showTab('top', 'rack'); },
        target: LX.sel('[data-learn="patsel"]'),
        check: p => !!stopPat(p) || 'Нужен паттерн с битом, где последняя доля пустая',
        demo: p => {
          const b = LX.pat(p, 'beat');
          const s = LX.mkPat(p, 'stop', 'Бит стоп', b.len);
          s.notes = {};
          for (const id in b.notes) s.notes[id] = deep(b.notes[id]).filter(n => n.t < b.len - 4).map(n => { if (n.t + n.d > b.len - 4) n.d = b.len - 4 - n.t; return n; });
        } },
      { title: 'Собери трек', text: 'Внизу <b>Playlist</b>. Выбери паттерн слева и кликай по дорожкам, чтобы ставить его. Простая схема: 4 такта одна мелодия, потом бит с мелодией, раз в 8 тактов — «стоп». В середине 4 такта без бита. Всего тактов 40.',
        why: 'Треки короткие: 1:37–2:16, без долгих вступлений.',
        prepare: () => { UI.showTab('bot', 'playlist'); },
        target: LX.sel('[data-learn="picker"],[data-learn="plcv"]'),
        check: p => { const used = new Set(p.playlist.clips.map(c => c.p)); if (used.size < 2) return 'Поставь в Playlist хотя бы бит и мелодию'; return songLength(p) >= 16 * 16 || 'Сделай трек хотя бы на 16 тактов'; },
        demo: p => {
          const b = LX.pat(p, 'beat'), m = melPat(p) || LX.mkPat(p, 'mel', 'Мелодия', 32), s = stopPat(p);
          const tr = p.playlist.tracks;
          tr[0].name = 'Мелодия'; tr[1].name = 'Бит';
          const k = (pid, t, st, l) => ({ id: uid('k'), p: pid, tr: t, s: st * 16, l: l * 16 });
          p.playlist.clips = [k(m.id, 0, 0, 44)];
          for (const v0 of [4, 24]) {
            for (const a of [0, 8]) {
              p.playlist.clips.push(k(b.id, 1, v0 + a, 6));
              p.playlist.clips.push(k((s || b).id, 1, v0 + a + 6, 2));
            }
          }
        } },
      { title: 'Громко и с перегрузом', text: 'В микшере на дорожку <b>808</b> добавь <b>Дисторшн</b>: без него 808 не слышно в телефоне. На <b>Master</b> поставь <b>Эквалайзер</b> («Верх» +5…6 дБ — больше воздуха) и после него <b>Лимитер</b>. «Вход» лимитера подними на 1–2 дБ: громче станет, а перегруза не будет.',
        why: 'Треки сведены громко, −4…−9 LUFS. 808 с перегрузом. Верх у них ярче, чем кажется: хэты и колокольчик хорошо слышно.',
        prepare: () => { const c = LX.ch(P, '808'); if (c) UI.selIns = c.mixer; UI.fxOpen = true; UI.showTab('bot', 'mixer'); UI.renderMixer(); },
        target: () => [...LX.strip('808')(), ...LX.sel('.strip[data-ins="0"]')()],
        check: p => { const c = LX.ch(p, '808'); if (!c || !LX.hasFx(p, c.mixer, ['dist'])) return 'Добавь Дисторшн на дорожку 808'; return LX.hasFx(p, 0, ['limiter']) || 'Теперь Лимитер на Master'; },
        demo: p => { const c = LX.ch(p, '808'); LX.fx(p, c.mixer, 'dist', { mode: 'soft', drive: 0.35, tone: 7000, out: -5 }); LX.fx(p, 0, 'eq', { lowcut: 32, lowG: -1.5, lowF: 60, highG: 6, highF: 5000 }); LX.fx(p, 0, 'limiter', { gain: 2, ceil: -0.8 }); } },
      { title: 'Готово', text: 'Включи «Трек» и послушай целиком. Если нравится — <b>Экспорт</b> → WAV. Дальше пробуй своё: другая тональность, другой рисунок 808, свой колокольчик.',
        target: LX.sel('[data-learn="mode"],[data-learn="export"]') },
    ],
  },

  plugg: {
    title: 'Плаг и тёмный 808',
    sub: 'как у soulrin и greyrock: неровный 808, длинные глайды, триоли',
    start: pluggStart,
    steps: [
      { title: 'Темп', text: 'Поставь темп около <b>92</b>. Плаг медленнее джерка, но хэты и 808 играют мельче, поэтому трек всё равно звучит быстро.',
        why: 'Трек shvdowkilla и soulrin около 92 BPM.',
        target: LX.sel('.lcd.bpm'), check: p => p.bpm >= 85 && p.bpm <= 100 || 'Нужно от 85 до 100',
        demo: p => { p.bpm = 92; } },
      { title: 'Тональность', text: 'Выбери <b>F</b> и <b>Минор</b> над Piano Roll.',
        why: 'soulrin — фа минор, greyrock/tewiq/madk1d — соль-диез минор.',
        prepare: () => { selRole('chords'); UI.openRoll(chId('keys')); },
        target: LX.sel('[data-learn="key"],[data-learn="scale"]'), check: p => LX.minorish(p.scale) || 'Выбери минорный лад',
        demo: p => { p.key = 5; p.scale = 'minor'; } },
      { title: 'Аккорды штампом', text: 'Паттерн «Аккорды», канал <b>Keys</b>. В списке штампов выбери <b>Min7</b> и кликни в начало каждого такта: один клик ставит весь аккорд. Растяни аккорды на такт. Четыре такта — четыре разных аккорда.',
        why: 'Мягкие аккорды под тёмным 808 — основа плага.',
        prepare: () => { selRole('chords'); UI.openRoll(chId('keys')); },
        target: LX.sel('[data-learn="chord"],[data-learn="rollcv"]'),
        check: p => { const g = LX.chords(LX.notes(LX.pat(p, 'chords'), LX.ch(p, 'keys'))); if (g.length < 2) return 'Поставь хотя бы 2 аккорда (по 3+ ноты)'; return new Set(g.map(x => Math.min(...x.map(n => n.n)) % 12)).size >= 2 || 'Аккорды должны отличаться'; },
        demo: p => {
          const r = LX.rKeys(p) + 12, pat = LX.pat(p, 'chords');
          const prog = [[0, 3, 7, 10, 14], [-4, 0, 3, 7], [5, 8, 12, 15], [7, 11, 14, 17]];
          const ns = [];
          prog.forEach((c, b) => c.forEach((o, i) => ns.push(N(b * 16 + i * 0.08, r + o, 15.5, 0.7 - i * 0.03))));
          LX.set(pat, LX.ch(p, 'keys'), ns);
        } },
      { title: 'Неровный 808', text: 'Паттерн «808». Ставь удары <b>не на доли</b>: 1, 4, 7, 11 и 15 шаг каждого такта. Нота — та, с которой начинается аккорд этого такта.',
        why: 'У soulrin 808 короткие и неровные, как будто спотыкаются.',
        prepare: () => { selRole('b808'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => { const ns = LX.notes(LX.pat(p, 'b808'), LX.ch(p, '808')); if (ns.length < 6) return 'Нужно хотя бы 6 нот 808'; return ns.filter(n => Math.abs(n.t % 4) > 0.01).length >= 2 || 'Сдвинь пару ударов с долей'; },
        demo: p => {
          const r = LX.r808(p), roots = [0, -4, 5, 7];
          const ns = [];
          roots.forEach((o, b) => [[0, 3], [3, 3], [6, 4], [10, 2], [14, 2]].forEach(([t, d], i) => ns.push(N(b * 16 + t, r + o, d, i ? 0.8 : 0.95))));
          LX.set(LX.pat(p, 'b808'), LX.ch(p, '808'), ns);
        } },
      { title: 'Длинный глайд', text: 'В последнем такте сделай одну <b>длинную</b> ноту 808 (полтакта и больше). Поверх её конца поставь ноту ниже: 808 медленно съедет вниз. Это тёмный приём.',
        why: 'В треке greyrock/tewiq/madk1d 808 держится по два такта и сползает через несколько нот.',
        prepare: () => { selRole('b808'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => { const ns = LX.notes(LX.pat(p, 'b808'), LX.ch(p, '808')); if (!ns.some(n => n.d >= 6)) return 'Нужна нота 808 длиной от 6 шагов'; return LX.glide(ns) || 'Поставь ноту так, чтобы она заходила на длинную'; },
        demo: p => {
          const pat = LX.pat(p, 'b808'), ch = LX.ch(p, '808'), r = LX.r808(p) + 7;
          const ns = LX.notes(pat, ch).filter(n => n.t < 48);
          ns.push(N(48, r, 10, 0.95), N(56, r - 5, 6, 0.85), N(62, r + 5, 2, 0.7));
          LX.set(pat, ch, ns);
        } },
      { title: 'Хлопок и римшот', text: 'Паттерн «Бит». <b>Clap</b> — на 9 и 25 шаг: при 92 BPM это ощущается как медленный трэп. <b>Rim</b> — пару раз между ними, неровно.',
        why: 'У soulrin хлопки редкие и сдвинутые.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: () => [...LX.steps('clap', [8, 24])(), ...LX.steps('rim', [3, 6, 19, 22])()],
        check: p => { const ns = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'clap')); if (ns.length < 2) return 'Поставь хотя бы два хлопка'; return ns.length <= 8 || 'Хлопков слишком много'; },
        demo: p => { const b = LX.pat(p, 'beat'); LX.set(b, LX.ch(p, 'clap'), hits([8, 24], 0.9)); LX.set(b, LX.ch(p, 'rim'), hits([[3, 0.6], [6, 0.45], [19, 0.6], [22, 0.45], [30, 0.5]])); } },
      { title: 'Триоли на хэтах', text: 'Открой Piano Roll на канале <b>Hat</b> и поставь сетку <b>1/8 T</b>. Это триоли: три удара там, где обычно два. Сделай одну-две доли триолями, остальное — обычными восьмыми.',
        why: 'Триоли дают плагу «покачивание».',
        prepare: () => { selRole('beat'); UI.openRoll(chId('hat')); },
        target: LX.sel('[data-learn="snap"],[data-learn="rollcv"]'),
        check: p => LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'hat')).filter(n => Math.abs(n.t - Math.round(n.t)) > 0.1).length >= 2 || 'Нужно хотя бы 2 хэта не на сетке шестнадцатых (триоли)',
        demo: p => {
          const t3 = 2 / 3, ts = [0, 2, 4, 6, 8, 8 + t3, 8 + 2 * t3, 10, 10 + t3, 10 + 2 * t3, 12, 14, 16, 18, 20, 22, 24, 26, 28, 28 + t3 / 2, 28 + t3, 28 + 1.5 * t3, 29 + t3, 29 + 1.5 * t3, 30];
          LX.set(LX.pat(p, 'beat'), LX.ch(p, 'hat'), ts.map(t => N(t, 60, 0.4, Math.abs(t % 4) < 0.01 ? 0.75 : 0.5)));
        } },
      { title: 'Собери трек', text: 'В <b>Playlist</b> расставь: аккорды с самого начала, через 4 такта — 808 и бит. В середине уберите бит на 4 такта. Всего 20–24 такта.',
        why: 'Трек soulrin — 2:16, у плага медленный темп, тактов меньше.',
        prepare: () => { UI.showTab('bot', 'playlist'); },
        target: LX.sel('[data-learn="picker"],[data-learn="plcv"]'),
        check: p => { const used = new Set(p.playlist.clips.map(c => c.p)); if (used.size < 3) return 'Поставь аккорды, 808 и бит'; return songLength(p) >= 12 * 16 || 'Сделай трек хотя бы на 12 тактов'; },
        demo: p => {
          const b = LX.pat(p, 'beat'), c = LX.pat(p, 'chords'), e = LX.pat(p, 'b808');
          const tr = p.playlist.tracks;
          tr[0].name = 'Аккорды'; tr[1].name = '808'; tr[2].name = 'Бит';
          const k = (pid, t, st, l) => ({ id: uid('k'), p: pid, tr: t, s: st * 16, l: l * 16 });
          p.playlist.clips = [k(c.id, 0, 0, 24), k(e.id, 1, 4, 8), k(b.id, 2, 4, 8), k(e.id, 1, 16, 8), k(b.id, 2, 16, 8)];
        } },
      { title: 'Тёмный звук', text: 'На дорожку <b>Keys</b> добавь <b>Lo-Fi</b> (немного винила) и <b>Реверб</b>. На <b>808</b> — <b>Дисторшн</b>. На <b>Master</b> — <b>Лимитер</b>, «Вход» почти не трогай: 0–1 дБ.',
        why: 'Трек soulrin тише остальных, −12 LUFS: в плаге больше воздуха.',
        prepare: () => { const c = LX.ch(P, 'keys'); if (c) UI.selIns = c.mixer; UI.fxOpen = true; UI.showTab('bot', 'mixer'); UI.renderMixer(); },
        target: () => [...LX.strip('keys')(), ...LX.strip('808')(), ...LX.sel('.strip[data-ins="0"]')()],
        check: p => { const k = LX.ch(p, 'keys'), b = LX.ch(p, '808'); if (!k || !LX.hasFx(p, k.mixer, ['reverb', 'lofi'])) return 'Добавь на Keys Lo-Fi или Реверб'; if (!b || !LX.hasFx(p, b.mixer, ['dist'])) return 'Добавь Дисторшн на 808'; return LX.hasFx(p, 0, ['limiter']) || 'Теперь Лимитер на Master'; },
        demo: p => {
          const k = LX.ch(p, 'keys'), b = LX.ch(p, '808');
          LX.fx(p, k.mixer, 'lofi', { bits: 12, tone: 12000, wow: 0.3, crackle: 0.45, mix: 1 });
          LX.fx(p, k.mixer, 'reverb', { size: 3.2, mix: 0.35 });
          LX.fx(p, k.mixer, 'eq', { lowcut: 120, highG: 6, highF: 3000 });
          LX.fx(p, b.mixer, 'dist', { mode: 'soft', drive: 0.3, tone: 5000, out: -4 });
          LX.fx(p, 0, 'eq', { lowcut: 30, highG: 6, highF: 4500 });
          LX.fx(p, 0, 'limiter', { gain: 1.5, ceil: -0.8 });
        } },
      { title: 'Готово', text: 'Включи «Трек» и послушай. Дальше меняй аккорды (попробуй Min9 в штампе), двигай удары 808, ищи свой глайд.',
        target: LX.sel('[data-learn="mode"],[data-learn="export"]') },
    ],
  },
  bounce: {
    title: 'Качающий бит',
    sub: 'как у dabbackwood: бочка и 808 на каждую долю, сайдчейн качает',
    start: bounceStart,
    steps: [
      { title: 'Темп', text: 'Поставь темп около <b>135</b>.',
        why: '«не попался» — 126 BPM, «speed» — 129, «заново» — 135, «назад в кресты» — 139, «гуль» — 143, «заебало» — 148.',
        target: LX.sel('.lcd.bpm'), check: p => p.bpm >= 124 && p.bpm <= 150 || 'Нужно от 124 до 150',
        demo: p => { p.bpm = 135; } },
      { title: 'Тональность', text: 'Над Piano Roll выбери <b>G</b> и <b>Минор</b>.',
        why: 'Все треки в миноре: соль, ми, до, си, ре. Часто с нотами на полтона выше или ниже лада — отсюда мрачность.',
        prepare: () => UI.openRoll(chId('808')),
        target: LX.sel('[data-learn="key"],[data-learn="scale"]'), check: p => LX.minorish(p.scale) || 'Выбери минорный лад',
        demo: p => { p.key = 7; p.scale = 'minor'; } },
      { title: 'Бочка на каждую долю', text: 'В строке <b>Kick</b> поставь удары на 1, 5, 9 и 13 шаг обоих тактов.',
        why: 'В «не попался», «заново», «speed» и «гуле» бочка бьёт на каждую долю. Звук бочки снят с этих треков: падает с 350 до 55 Гц за 70 мс и держится 200 мс.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: LX.steps('kick', [0, 4, 8, 12, 16, 20, 24, 28]),
        check: p => { const t = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'kick')).map(n => n.t); return [0, 4, 8, 12].every(x => t.some(y => Math.abs(y - x) < 0.01)) || 'Нужна бочка на шагах 1, 5, 9 и 13'; },
        demo: p => { LX.set(LX.pat(p, 'beat'), LX.ch(p, 'kick'), [0, 4, 8, 12, 16, 20, 24, 28].map(t => N(t, 60, 1, t % 16 ? 0.9 : 1))); } },
      { title: 'Хэты на «и»', text: '<b>Hat</b> — между бочками: шаги 3, 7, 11, 15. А <b>Open Hat</b> — один раз на 8-й шаг. Получается «туц-тс-туц-тсс».',
        why: 'Во всех трёх треках хэт стоит на каждом «и», а в «заново» и «speed» открытый хэт звучит на «и» второй доли.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: () => [...LX.steps('hat', [2, 6, 10, 14])(), ...LX.steps('ohat', [7])()],
        check: p => { const t = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'hat')).map(n => n.t); if (t.length < 3) return 'Поставь хотя бы три хэта'; return t.filter(x => !ON_BEAT(x)).length >= t.length * 0.7 || 'Хэты должны стоять между бочками'; },
        demo: p => { const b = LX.pat(p, 'beat'); LX.set(b, LX.ch(p, 'hat'), [2, 10, 14, 18, 22, 26, 30].map(t => N(t, 60, 0.5, 0.8))); LX.set(b, LX.ch(p, 'ohat'), [N(7, 60, 1, 0.7), N(23, 60, 1, 0.7)]); } },
      { title: '808 вместе с бочкой', text: 'Открой Piano Roll на канале <b>808</b>. Ставь ноты на <b>каждую долю</b> — туда же, где бочка: шаги 1, 5, 9, 13. Длина — 3 шага, чтобы перед следующей бочкой была маленькая пауза.',
        why: 'В «не попался» и «гуле» 808 бьёт на каждую долю и длится около трёх шестнадцатых. Бочка перекрывает его начало, поэтому кажется, что 808 звучит между ударами.',
        prepare: () => { selRole('beat'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => { const ns = LX.notes(LX.pat(p, 'beat'), LX.ch(p, '808')); if (ns.length < 4) return 'Нужно хотя бы 4 ноты 808'; return ns.filter(n => ON_BEAT(n.t)).length >= ns.length * 0.7 || 'Ставь 808 на доли, вместе с бочкой'; },
        demo: p => { const r = LX.r808(p); LX.set(LX.pat(p, 'beat'), LX.ch(p, '808'), [0, 4, 8, 12, 16, 20, 24, 28].map(t => N(t, r, 3, t % 16 ? 0.9 : 1))); } },
      { title: 'Рифф 808', text: 'Меняй высоту на каждой доле: основная, на 7 полутонов выше, снова основная, на 10 выше. Например G, D, G, F. Во втором такте последнюю ноту сделай на 8 выше (D#) — так рифф не стоит на месте.',
        why: 'В «гуле» 808 ходит G, D, G, A#; в «не попался» — E, A, E, A# (на полтона выше лада); в «заново» — C, C, D#, F.',
        prepare: () => { selRole('beat'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => { const ns = LX.notes(LX.pat(p, 'beat'), LX.ch(p, '808')); return new Set(ns.map(n => n.n % 12)).size >= 3 || 'Используй хотя бы 3 разные ноты'; },
        demo: p => { const r = LX.r808(p); const o = [0, 7, 0, 10, 0, 7, 0, 8]; LX.set(LX.pat(p, 'beat'), LX.ch(p, '808'), o.map((x, i) => N(i * 4, r + x - (x > 7 ? 12 : 0), 3, i % 4 ? 0.9 : 1))); } },
      { title: 'Сайдчейн', text: 'В <b>Микшере</b> на дорожку <b>808</b> добавь <b>Сайдчейн</b> на 1/4. Он приглушает 808 на каждой доле, ровно под бочку, и 808 вырастает после удара. Это и есть качание.',
        why: 'В треках 808 после каждой бочки набирает громкость примерно за одну шестнадцатую. Дисторшн не нужен: 808 в Bt уже снят грязным — у него ровная полка верхних гармоник, как в треках.',
        prepare: () => { const c = LX.ch(P, '808'); if (c) UI.selIns = c.mixer; UI.fxOpen = true; UI.showTab('bot', 'mixer'); UI.renderMixer(); },
        target: () => [...LX.strip('808')(), ...LX.sel('[data-learn="addfx"]')()],
        check: p => { const c = LX.ch(p, '808'); return c && LX.hasFx(p, c.mixer, ['pump']) || 'Добавь Сайдчейн на дорожку 808'; },
        demo: p => { const c = LX.ch(p, '808'); LX.fx(p, c.mixer, 'pump', { depth: 0.85, rel: 0.5, rate: '4' }); } },
      { title: 'Клэп на 2 и 4', text: 'В строке <b>Clap</b> поставь хлопки на 5 и 13 шаг — вместе с бочкой.',
        why: 'В «назад в кресты» и «speed 2» хлопок на 2 и 4 долю, в «гуле» — через раз. Без него бит тоже работает, но с ним плотнее.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: LX.steps('clap', [4, 12, 20, 28]),
        check: p => { const t = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'clap')).map(n => n.t); if (t.length < 2) return 'Поставь хотя бы два хлопка'; return t.filter(ON_BEAT).length >= t.length * 0.75 || 'Хлопки — на доли'; },
        demo: p => { LX.set(LX.pat(p, 'beat'), LX.ch(p, 'clap'), hits([4, 12, 20, 28], 0.9)); } },
      { title: 'Мелодия', text: 'Создай паттерн (<b>+</b> наверху) и открой Piano Roll на <b>Lead</b>. Ставь короткие ноты (1–3 шага) не на доли, а вокруг них: шаги 1, 4, 6, 9, 11, 13, 15. Веди мелодию вниз по одной ноте лада, иногда на полтона. Лид уже звучит в две октавы.',
        why: 'В «назад в кресты» ноты стоят на 1, 4, 6, 9, 11, 13, 15 шагах и звучат октавой. В «не попался» мелодия спускается G → F# → F → E.',
        prepare: () => { const m = LX.pat(P, 'mel'); if (m) UI.selectPattern(m.id); UI.openRoll(chId('lead')); },
        target: LX.sel('[data-learn="patsel"],[data-learn="rollcv"]'),
        check: p => { const m = p.patterns.find(x => x.role !== 'beat' && LX.notes(x, LX.ch(p, 'lead')).length); const ns = LX.notes(m, LX.ch(p, 'lead')); if (ns.length < 5) return 'Нужно хотя бы 5 нот Lead в отдельном паттерне'; if (ns.filter(n => n.d <= 4).length < ns.length * 0.7) return 'Сделай ноты короче — до 4 шагов'; return ns.filter(n => !ON_BEAT(n.t)).length >= 2 || 'Сдвинь пару нот с долей'; },
        demo: p => {
          const m = LX.mkPat(p, 'mel', 'Мелодия', 64), r = LX.rMel(p);
          if (!m.role) m.role = 'mel';
          p.curPat = m.id;
          const one = [[0, 10, 2.5], [3, 8, 1.75], [5, 7, 2.75], [8, 7, 1.75], [10, 6, 1.75], [12, 5, 1.75], [14, 3, 1.75]];
          const two = [[0, 3, 2.5], [3, 2, 1.75], [5, 3, 2.75], [8, 7, 1.75], [10, 8, 1.75], [12, 7, 1.75], [14, 11, 1.75]];
          const ns = [];
          [one, two, one, two].forEach((ph, b) => ph.forEach(([t, o, d]) => ns.push(N(b * 16 + t, r + o, d, t ? 0.8 : 0.9))));
          LX.set(m, LX.ch(p, 'lead'), ns);
        } },
      { title: 'Брейк', text: 'Клонируй «Бит» через меню паттерна (☰). В копии сотри 808. Это кусок на 2 такта, где остаются одни ударные, — его ставят в начало или посреди трека.',
        why: '«заново» начинается с 8 тактов одних ударных; в «speed» и «speed 2» 808 и мелодия пропадают на 1–4 такта посреди трека.',
        prepare: () => { UI.showTab('top', 'rack'); },
        target: LX.sel('[data-learn="patsel"]'),
        check: p => !!drumsOnlyPat(p) || 'Нужен паттерн с бочкой, но без 808',
        demo: p => {
          const b = LX.pat(p, 'beat'), c8 = LX.ch(p, '808');
          const x = LX.mkPat(p, 'brk', 'Брейк', 32);
          x.notes = {};
          for (const id in b.notes) if (id !== c8.id) x.notes[id] = deep(b.notes[id]);
        } },
      { title: 'Собери трек', text: 'В <b>Playlist</b>: 2 такта брейка, потом бит и мелодия 16 тактов, ещё 2 такта брейка и снова 16. Всего около 36 тактов.',
        why: 'Треки dabbackwood по 1:25–1:40: заходят сразу или после короткого куска одних ударных.',
        prepare: () => { UI.showTab('bot', 'playlist'); },
        target: LX.sel('[data-learn="picker"],[data-learn="plcv"]'),
        check: p => { const used = new Set(p.playlist.clips.map(c => c.p)); if (used.size < 2) return 'Поставь в Playlist бит и мелодию'; return songLength(p) >= 24 * 16 || 'Сделай трек хотя бы на 24 такта'; },
        demo: p => {
          const b = LX.pat(p, 'beat'), m = LX.pat(p, 'mel') || p.patterns.find(x => x.role !== 'beat' && LX.notes(x, LX.ch(p, 'lead')).length), x = drumsOnlyPat(p);
          const tr = p.playlist.tracks;
          tr[0].name = 'Мелодия'; tr[1].name = 'Бит'; tr[2].name = 'Брейк';
          const k = (pid, t, st, l) => ({ id: uid('k'), p: pid, tr: t, s: st * 16, l: l * 16 });
          p.playlist.clips = [k(b.id, 1, 2, 16), k(b.id, 1, 20, 16)];
          if (m) p.playlist.clips.push(k(m.id, 0, 2, 16), k(m.id, 0, 20, 16));
          if (x) p.playlist.clips.push(k(x.id, 2, 0, 2), k(x.id, 2, 18, 2));
        } },
      { title: 'Очень громко', text: 'На <b>Master</b> поставь <b>Дисторшн</b> («Жёсткий», драйв 10–15%, «Выход» −2 дБ), а после него <b>Лимитер</b>. Дисторшн срезает острые пики, и лимитер поднимает громкость.',
        why: 'dabbackwood сводит на −5…−6.5 LUFS — громче почти всей музыки на стримингах.',
        prepare: () => { UI.selIns = 0; UI.fxOpen = true; UI.showTab('bot', 'mixer'); UI.renderMixer(); },
        target: LX.sel('.strip[data-ins="0"],[data-learn="addfx"]'),
        check: p => { if (!LX.hasFx(p, 0, ['dist'])) return 'Добавь Дисторшн на Master'; return LX.hasFx(p, 0, ['limiter']) || 'Теперь Лимитер после него'; },
        demo: p => { for (const [type, over] of MASTER_FX.bounce) LX.fx(p, 0, type, deep(over)); } },
      { title: 'Готово', text: 'Включи «Трек» и послушай. Дальше меняй рифф 808 и мелодию. Кнопка «Свой бит → Качающий» соберёт новый вариант по этим же правилам: бит на каждую долю или «бочка на 1 и 3», 808 по долям или восьмыми, лид или аккорды.',
        target: LX.sel('[data-learn="mode"],[data-learn="export"]') },
    ],
  },

  heavy: {
    title: 'Тяжёлый 808',
    sub: 'как у madk1d: 150 BPM, 808 тянется по такту и съезжает',
    start: heavyStart,
    steps: [
      { title: 'Темп', text: 'Поставь темп около <b>150</b>.',
        why: '«8 миля» — 150 BPM, «Династия» — 155, «Толпы» — 163.',
        target: LX.sel('.lcd.bpm'), check: p => p.bpm >= 145 && p.bpm <= 165 || 'Нужно от 145 до 165',
        demo: p => { p.bpm = 150; } },
      { title: 'Тональность', text: 'Над Piano Roll выбери <b>D#</b> и <b>Минор</b>.',
        why: '«8 миля» — ре-диез минор, «Династия» — ре минор.',
        prepare: () => { selRole('b808'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="key"],[data-learn="scale"]'), check: p => LX.minorish(p.scale) || 'Выбери минорный лад',
        demo: p => { p.key = 3; p.scale = 'minor'; } },
      { title: 'Длинный 808', text: 'Паттерн «808», 4 такта. Поставь 4 ноты 808, каждая длиной в такт (16 шагов). Основная нота, потом ниже, потом снова основная. 808 должен гудеть почти без пауз.',
        why: 'В «8 миле» нота 808 держится в среднем 17 шестнадцатых — дольше такта. 808 громче ударных на 16 дБ.',
        prepare: () => { selRole('b808'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => { const ns = LX.notes(LX.pat(p, 'b808'), LX.ch(p, '808')); if (ns.length < 3) return 'Нужно хотя бы 3 ноты 808'; return ns.filter(n => n.d >= 10).length >= 2 || 'Сделай хотя бы две ноты длиной от 10 шагов'; },
        demo: p => { const r = LX.rLow(p); LX.set(LX.pat(p, 'b808'), LX.ch(p, '808'), [[0, 0, 16], [16, -4, 16], [32, 0, 16], [48, -2, 16]].map(([t, o, d]) => N(t, r + o, d, 0.95))); } },
      { title: 'Скольжение', text: 'Поставь короткую ноту так, чтобы она <b>заходила</b> на конец длинной. 808 съедет на неё плавно, без нового удара. Попробуй на 13-м шаге каждого такта, на октаву выше.',
        why: 'В «Династии» и «распять» 808 почти всё время съезжает с ноты на ноту.',
        prepare: () => { selRole('b808'); UI.openRoll(chId('808')); },
        target: LX.sel('[data-learn="rollcv"]'),
        check: p => LX.glide(LX.notes(LX.pat(p, 'b808'), LX.ch(p, '808'))) || 'Нужно, чтобы одна нота 808 заходила на другую',
        demo: p => {
          const pat = LX.pat(p, 'b808'), ch = LX.ch(p, '808'), r = LX.rLow(p);
          const ns = LX.notes(pat, ch).filter(n => n.d >= 8);
          ns.push(N(12, r + 12, 3, 0.85), N(44, r + 7, 3, 0.85), N(60, r + 12, 4, 0.8));
          LX.set(pat, ch, ns.sort((a, b) => a.t - b.t));
        } },
      { title: 'Хлопок на третью долю', text: 'Паттерн «Бит». <b>Clap</b> — на 9 и 25 шаг. При 150 BPM это половинный ритм: бит кажется медленным и тяжёлым, хотя темп высокий.',
        why: 'Ударных в этих треках мало, они на 7–16 дБ тише 808.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: LX.steps('clap', [8, 24]),
        check: p => { const ns = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'clap')); if (ns.length < 2) return 'Поставь хотя бы два хлопка'; return ns.length <= 6 || 'Хлопков слишком много'; },
        demo: p => { LX.set(LX.pat(p, 'beat'), LX.ch(p, 'clap'), hits([8, 24], 0.95)); } },
      { title: 'Хэты и редкая бочка', text: '<b>Hat</b> — восьмыми, но с дырками: пропусти пару ударов перед хлопком. <b>Kick</b> — всего 1–2 раза за два такта, например на 1 и 23 шаге.',
        why: 'Бочки почти нет: низ держит 808.',
        prepare: () => { UI.showTab('top', 'rack'); selRole('beat'); },
        target: () => [...LX.steps('hat', [0, 2, 4, 10, 12, 14])(), ...LX.steps('kick', [0, 22])()],
        check: p => { const h = LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'hat')); if (h.length < 4) return 'Поставь хотя бы 4 хэта'; if (h.length > 16) return 'Хэтов слишком много — оставь дырки'; return LX.notes(LX.pat(p, 'beat'), LX.ch(p, 'kick')).length <= 4 || 'Бочек слишком много — оставь 1–2'; },
        demo: p => { const b = LX.pat(p, 'beat'); LX.set(b, LX.ch(p, 'hat'), [0, 2, 4, 10, 12, 14, 16, 18, 20, 26, 28, 30].map(t => N(t, 60, 0.5, t % 4 ? 0.6 : 0.8))); LX.set(b, LX.ch(p, 'kick'), hits([0, 22], 0.9)); } },
      { title: 'Грязный фон', text: 'Создай паттерн (<b>+</b>) и на канале <b>Pad</b> поставь аккорды на весь такт (штамп <b>Минор</b>). Четыре такта, аккорды по нотам 808.',
        why: 'В «8 миле» фон — плотный перегруженный пэд, без яркой мелодии.',
        prepare: () => { const x = LX.pat(P, 'pad'); if (x) UI.selectPattern(x.id); UI.openRoll(chId('pad')); },
        target: LX.sel('[data-learn="patsel"],[data-learn="chord"],[data-learn="rollcv"]'),
        check: p => { const x = p.patterns.find(q => LX.notes(q, LX.ch(p, 'pad')).length); return LX.chords(LX.notes(x, LX.ch(p, 'pad'))).length >= 2 || 'Поставь хотя бы 2 аккорда по 3 ноты на канале Pad'; },
        demo: p => {
          const x = LX.mkPat(p, 'pad', 'Фон', 64), r = LX.rKeys(p) + 12;
          x.role = 'pad';
          const prog = [[0, 3, 7], [-4, 0, 3], [0, 3, 7], [-2, 2, 5]];
          const ns = [];
          prog.forEach((c, b) => c.forEach(o => ns.push(N(b * 16, r + o, 16, 0.7))));
          LX.set(x, LX.ch(p, 'pad'), ns);
          p.curPat = x.id;
        } },
      { title: 'Перегрузи всё', text: 'На <b>808</b> — <b>Дисторшн</b> («Жёсткий»). На <b>Pad</b> — <b>Дисторшн</b> («Тёплый») и <b>Реверб</b>. На <b>Master</b> — <b>Дисторшн</b> («Жёсткий», драйв 15–20%) и <b>Лимитер</b>.',
        why: 'Это самые громкие треки из присланных: −4.8…−5.7 LUFS.',
        prepare: () => { const c = LX.ch(P, '808'); if (c) UI.selIns = c.mixer; UI.fxOpen = true; UI.showTab('bot', 'mixer'); UI.renderMixer(); },
        target: () => [...LX.strip('808')(), ...LX.strip('pad')(), ...LX.sel('.strip[data-ins="0"]')()],
        check: p => { const c = LX.ch(p, '808'); if (!c || !LX.hasFx(p, c.mixer, ['dist'])) return 'Добавь Дисторшн на 808'; if (!LX.hasFx(p, 0, ['dist'])) return 'Добавь Дисторшн на Master'; return LX.hasFx(p, 0, ['limiter']) || 'Добавь Лимитер на Master'; },
        demo: p => {
          const c = LX.ch(p, '808'), d = LX.ch(p, 'pad');
          LX.fx(p, c.mixer, 'dist', { mode: 'hard', drive: 0.3, tone: 5000, out: -6 });
          LX.fx(p, d.mixer, 'dist', { mode: 'soft', drive: 0.55, tone: 4500, out: -6 });
          LX.fx(p, d.mixer, 'reverb', { size: 3, mix: 0.3 });
          for (const [type, over] of MASTER_FX.heavy) LX.fx(p, 0, type, deep(over));
        } },
      { title: 'Собери трек', text: 'В <b>Playlist</b>: 4 такта фон и 808 без ударных, потом всё вместе 16 тактов, 4 такта снова без ударных и ещё 16. Всего 40 тактов — около минуты при 150 BPM.',
        why: '«8 миля» — 1:55, «Толпы» — 1:30.',
        prepare: () => { UI.showTab('bot', 'playlist'); },
        target: LX.sel('[data-learn="picker"],[data-learn="plcv"]'),
        check: p => { const used = new Set(p.playlist.clips.map(c => c.p)); if (used.size < 3) return 'Поставь фон, 808 и бит'; return songLength(p) >= 24 * 16 || 'Сделай трек хотя бы на 24 такта'; },
        demo: p => {
          const b = LX.pat(p, 'beat'), e = LX.pat(p, 'b808'), x = p.patterns.find(q => LX.notes(q, LX.ch(p, 'pad')).length);
          const tr = p.playlist.tracks;
          tr[0].name = 'Фон'; tr[1].name = '808'; tr[2].name = 'Бит';
          const k = (pid, t, st, l) => ({ id: uid('k'), p: pid, tr: t, s: st * 16, l: l * 16 });
          p.playlist.clips = [k(e.id, 1, 0, 40), k(b.id, 2, 4, 16), k(b.id, 2, 24, 16)];
          if (x) p.playlist.clips.push(k(x.id, 0, 0, 40));
        } },
      { title: 'Готово', text: 'Включи «Трек» и послушай. Пробуй другие ноты 808 и другие места для скольжения: в этом стиле почти вся музыка — в том, как двигается 808.',
        target: LX.sel('[data-learn="mode"],[data-learn="export"]') },
    ],
  },
};

function noteCount() { const p = curPat(); return p ? Object.values(p.notes).reduce((a, x) => a + x.length, 0) : 0; }
function chId(role) { const c = LX.ch(P, role); return c ? c.id : null; }
function selRole(role) { const x = LX.pat(P, role); if (x && P.curPat !== x.id) UI.selectPattern(x.id); }
function melPat(p) {
  const bell = LX.ch(p, 'bell');
  return LX.pat(p, 'mel') || p.patterns.find(x => x.role !== 'beat' && x.role !== 'stop' && LX.notes(x, bell).length) || p.patterns.find(x => x.role !== 'beat' && x.role !== 'stop' && !Object.values(x.notes).some(a => a.length)) || null;
}
function stopPat(p) {
  const beat = LX.pat(p, 'beat');
  return p.patterns.find(x => {
    if (x === beat || x.role === 'mel') return false;
    const all = Object.values(x.notes).flat();
    const b808 = LX.notes(x, LX.ch(p, '808'));
    return b808.length >= 2 && all.every(n => n.t < x.len - 4 - 1e-6);
  }) || null;
}

function drumsOnlyPat(p) {
  const kick = LX.ch(p, 'kick'), b8 = LX.ch(p, '808');
  return p.patterns.find(x => x.role !== 'beat' && LX.notes(x, kick).length && !LX.notes(x, b8).length) || null;
}

function learnTemplate(key) {
  const c = COURSES[key];
  const p = c.start();
  for (const s of c.steps) if (s.demo) s.demo(p);
  p.name = { jerk: 'Джерк', plugg: 'Плаг', bounce: 'Качающий бит', heavy: 'Тяжёлый 808' }[key] + ' · пример';
  delete p.learn;
  const first = LX.pat(p, 'beat');
  if (first) p.curPat = first.id;
  return p;
}
TEMPLATES.jerk = () => learnTemplate('jerk');
TEMPLATES.plugg = () => learnTemplate('plugg');
TEMPLATES.bounce = () => learnTemplate('bounce');
TEMPLATES.heavy = () => learnTemplate('heavy');
TEMPLATES.zanovo = () => {
  const p = learnTemplate('bounce');
  const shift = -p.key;
  p.name = 'Как «заново»';
  p.bpm = 135; p.key = 0; p.scale = 'minor';
  const beat = LX.pat(p, 'beat'), c8 = LX.ch(p, '808'), mel = LX.pat(p, 'mel'), lead = LX.ch(p, 'lead');
  LX.set(beat, LX.ch(p, 'clap'), []);
  LX.set(beat, LX.ch(p, 'hat'), [2, 6, 10, 14, 18, 22, 26, 30].map(t => N(t, 60, 0.5, 0.8)));
  LX.set(beat, LX.ch(p, 'ohat'), [N(7, 60, 1, 0.7), N(23, 60, 1, 0.7)]);
  const r = LX.r808(p);
  LX.set(beat, c8, [0, 0, 3, 5, 0, 0, 3, 5].map((x, i) => N(i * 4, r + x, 3, i % 4 ? 0.9 : 1)));
  if (mel && lead) { for (const n of LX.notes(mel, lead)) n.n += shift; mel.name = 'Мелодия (пример из урока)'; }
  const brk = drumsOnlyPat(p);
  if (brk) brk.name = 'Только ударные';
  const tr = p.playlist.tracks;
  tr[0].name = 'Мелодия'; tr[1].name = 'Бит + 808'; tr[2].name = 'Только ударные';
  const k = (pid, t, st, l) => ({ id: uid('k'), p: pid, tr: t, s: st * 16, l: l * 16 });
  p.playlist.clips = [k(brk.id, 2, 0, 8), k(beat.id, 1, 8, 20), k(brk.id, 2, 28, 2), k(beat.id, 1, 30, 20)];
  if (mel) p.playlist.clips.push(k(mel.id, 0, 8, 20), k(mel.id, 0, 30, 20));
  p.curPat = beat.id;
  return p;
};
TEMPLATE_LIST.splice(1, 0, ['jerk', 'Джерк', '120 BPM, 808 на каждую долю, глайды'], ['plugg', 'Плаг', '92 BPM, неровный 808, триоли'], ['bounce', 'Качающий бит', '135 BPM, бочка и 808 на каждую долю, сайдчейн'], ['zanovo', 'Как «заново»', '135 BPM, до минор, 808 C–C–D#–F на доли, 8 тактов ударных в начале'], ['heavy', 'Тяжёлый 808', '150 BPM, 808 тянется и съезжает']);

Object.assign(UI, {
  learnOpen: false,
  lc: null,
  ls: 0,
  lPass: false,
  lMsg: '',
  lSpots: [],
  lTick: 0,
  lVer: -1,

  learnProg() { try { return JSON.parse(Store.lsGet('bt:learn') || '{}'); } catch (e) { return {}; } },
  learnSave(o) { Store.lsSet('bt:learn', JSON.stringify(o)); },

  toggleLearn(on) {
    this.learnOpen = on == null ? !this.learnOpen : on;
    document.body.classList.toggle('learn', this.learnOpen);
    if (this.bLearn) this.bLearn.classList.toggle('on', this.learnOpen);
    const pr = this.learnProg();
    pr.seen = 1;
    this.learnSave(pr);
    if (this.learnOpen) this.renderLearn();
    else this.clearSpots();
    requestAnimationFrame(() => { this.drawRoll(); this.drawPlaylist(); });
  },

  renderLearn() {
    const A = $('#learn');
    if (!A) return;
    A.replaceChildren();
    if (this.lc) return this.renderStep(A);
    const head = h('div', { class: 'lhead' }, h('b', { text: 'Обучение' }), h('button', { class: 'btn icon small ghost', 'aria-label': 'Закрыть', onclick: () => this.toggleLearn(false) }, ico('x')));
    const body = h('div', { class: 'lbody' });
    body.append(h('p', { class: 'lintro', text: 'Уроки по музыке как у tewiq, madk1d, dabbackwood, greyrock и soulrin. Делаешь бит сам, по шагам, прямо здесь. Нужное место подсвечивается, а если не получается, жми «Сделай за меня».' }));
    const gen = h('div', { class: 'lcard lgen' });
    gen.append(h('div', { class: 'lct' }, h('b', { text: 'Свой бит' }), h('small', { text: 'каждый раз новый' })));
    gen.append(h('p', { text: 'Bt соберёт бит по правилам стиля: тональность, аккорды, рисунок 808 и мелодия каждый раз другие. Бери за основу и меняй под себя.' }));
    const gb = h('div', { class: 'lbtns' });
    for (const [k, n] of GEN_LIST) gb.append(h('button', { class: 'btn small', text: n, 'data-gen': k, onclick: () => this.genLoad(k) }));
    gen.append(gb);
    body.append(gen);
    const pr = this.learnProg();
    for (const key of ['intro', 'jerk', 'plugg', 'bounce', 'heavy']) {
      const c = COURSES[key];
      const st = pr[key] || {};
      const n = c.steps.length;
      const at = Math.min(st.step || 0, n);
      const card = h('div', { class: 'lcard' + (st.done ? ' done' : '') });
      const bar = h('div', { class: 'lprog' }, h('i', { style: { width: (st.done ? 100 : at / n * 100) + '%' } }));
      const btns = h('div', { class: 'lbtns' });
      const go = h('button', { class: 'btn small acc', text: st.done ? 'Пройти снова' : at > 0 ? 'Продолжить' : 'Начать' });
      go.addEventListener('click', () => this.startCourse(key, st.done ? 0 : at));
      btns.append(go);
      if (TEMPLATES[key]) btns.append(h('button', { class: 'btn small', text: 'Послушать пример', hint: 'Загрузить готовый результат урока', onclick: () => this.loadTemplate(key) }));
      card.append(h('div', { class: 'lct' }, h('b', { text: c.title }), h('small', { text: st.done ? 'пройден' : n + ' шагов' })), h('p', { text: c.sub }), bar, btns);
      body.append(card);
    }
    const refs = h('details', { class: 'lrefs' });
    refs.append(h('summary', { text: 'Разбор твоих треков' }));
    const ul = h('ul', { class: 'lsum' });
    for (const s of LEARN_SUMMARY) ul.append(h('li', { text: s }));
    refs.append(ul);
    for (const r of LEARN_REFS) {
      const box = h('div', { class: 'lref' }, h('b', { text: r.who + (r.what ? ' — ' + r.what : '') }));
      const dl = h('div', { class: 'lkv' });
      for (const [k, v] of r.rows) dl.append(h('span', { text: k }), h('span', { text: v }));
      box.append(dl);
      refs.append(box);
    }
    refs.append(h('p', { class: 'lnote', text: 'Как разбирали: голос, ударные, 808 и мелодию разделили нейросетью, потом в каждой части измерили темп, ноты, ритм и громкость. Мелодии из песен в уроки не копировали, все примеры свои.' }));
    body.append(refs);
    A.append(head, body);
  },

  async startCourse(key, from) {
    const c = COURSES[key];
    if (c.start && P.learn !== key) {
      const hasWork = P.channels.length && P.patterns.some(p => Object.values(p.notes).some(a => a.length)) && !P.learn;
      if (hasWork) {
        if (!(await this.confirm('Начать урок?', 'Откроется учебный проект. Текущий сохраню в «Мои проекты», чтобы он не потерялся.', 'Начать'))) return;
        try { await Store.save(P); } catch (e) {}
      }
      const p = c.start();
      for (let i = 0; i < from && i < c.steps.length; i++) if (c.steps[i].demo) c.steps[i].demo(p);
      await loadProjectData({ proj: p, samples: [] });
      if (from) this.toast('Шаги 1–' + from + ' сделаны автоматически');
    } else if (!c.start && !P.channels.length) {
      await loadProjectData({ proj: TEMPLATES.trap(), samples: [] });
    }
    this.lc = key;
    this.goStep(from || 0);
  },

  goStep(i) {
    const c = COURSES[this.lc];
    this.ls = clamp(i, 0, c.steps.length - 1);
    this.lPass = false;
    this.lMsg = '';
    this.lVer = UI.ver || 0;
    this._learnPlayed = false;
    const pr = this.learnProg();
    pr[this.lc] = Object.assign(pr[this.lc] || {}, { step: this.ls });
    this.learnSave(pr);
    const s = c.steps[this.ls];
    if (s.prepare) { try { s.prepare(P); } catch (e) { console.error(e); } }
    this.renderLearn();
    this.learnCheck(true);
  },

  renderStep(A) {
    const c = COURSES[this.lc], s = c.steps[this.ls], n = c.steps.length;
    const back = h('button', { class: 'btn small ghost', onclick: () => { this.lc = null; this.clearSpots(); this.renderLearn(); } }, '← Уроки');
    const head = h('div', { class: 'lhead' }, back, h('span', { class: 'lcnt', text: (this.ls + 1) + ' / ' + n }), h('button', { class: 'btn icon small ghost', 'aria-label': 'Закрыть', onclick: () => this.toggleLearn(false) }, ico('x')));
    const dots = h('div', { class: 'ldots' });
    for (let i = 0; i < n; i++) dots.append(h('i', { class: i < this.ls ? 'd' : i === this.ls ? 'c' : '' }));
    const body = h('div', { class: 'lbody' });
    const text = h('div', { class: 'ltext' });
    text.innerHTML = s.text;
    body.append(h('div', { class: 'lcname', text: c.title }), dots, h('h3', { text: s.title }), text);
    if (s.why) body.append(h('div', { class: 'lwhy' }, h('span', { text: 'В треках' }), h('p', { text: s.why })));
    this.lStat = h('div', { class: 'lstat' });
    body.append(this.lStat);
    const tools = h('div', { class: 'lbtns' });
    if (s.target) tools.append(h('button', { class: 'btn small', text: 'Где это?', onclick: () => { if (s.prepare) s.prepare(P); this.lFlash = performance.now(); } }));
    if (s.demo) tools.append(h('button', { class: 'btn small', text: 'Сделай за меня', hint: 'Bt сделает этот шаг сам. Отменить — Ctrl+Z', onclick: () => this.runDemo(s) }));
    tools.append(h('button', { class: 'btn small ghost', 'aria-label': 'Играть', hint: 'Играть / пауза', onclick: () => Engine.toggle() }, ico('play')));
    body.append(tools);
    const foot = h('div', { class: 'lfoot' });
    foot.append(h('button', { class: 'btn small ghost', text: '← Назад', disabled: this.ls === 0 ? '' : null, onclick: () => this.goStep(this.ls - 1) }));
    this.lNext = h('button', { class: 'btn small', onclick: () => this.nextStep() });
    foot.append(this.lNext);
    A.append(head, body, foot);
    this.paintStat();
  },

  paintStat() {
    const s = COURSES[this.lc] && COURSES[this.lc].steps[this.ls];
    if (!s || !this.lStat) return;
    const last = this.ls === COURSES[this.lc].steps.length - 1;
    const free = !s.check;
    this.lStat.className = 'lstat' + (this.lPass && !free ? ' ok' : '');
    this.lStat.textContent = free ? '' : this.lPass ? '✓ Получилось' : (this.lMsg && (UI.ver || 0) !== this.lVer ? this.lMsg : '');
    this.lNext.textContent = last ? 'Завершить' : (this.lPass || free) ? 'Дальше →' : 'Пропустить';
    this.lNext.className = 'btn small' + ((this.lPass || free) ? ' acc' : ' ghost');
  },

  nextStep() {
    const c = COURSES[this.lc];
    if (this.ls >= c.steps.length - 1) {
      const pr = this.learnProg();
      pr[this.lc] = { step: c.steps.length, done: 1 };
      this.learnSave(pr);
      this.toast('Урок «' + c.title + '» пройден');
      this.lc = null;
      this.clearSpots();
      this.renderLearn();
      return;
    }
    this.goStep(this.ls + 1);
  },

  runDemo(s) {
    try { s.demo(P); } catch (e) { console.error(e); this.toast('Не получилось: в проекте нет нужного канала. Начни урок заново'); return; }
    if (Engine.ctx) Engine.rebuild();
    Engine.setBpm(P.bpm);
    History.commit('Урок: ' + s.title);
    this.renderAll();
    if (s.prepare) { try { s.prepare(P); } catch (e) {} }
    this.learnCheck(true);
  },

  learnCheck(force) {
    if (!this.lc) return;
    const s = COURSES[this.lc].steps[this.ls];
    if (!s) return;
    if (Engine.playing) this._learnPlayed = true;
    let r = true;
    if (s.check) { try { r = s.check(P); } catch (e) { r = false; } }
    const pass = r === true;
    const msg = typeof r === 'string' ? r : '';
    if (force || pass !== this.lPass || msg !== this.lMsg || this._lv !== UI.ver) {
      const was = this.lPass;
      this.lPass = pass; this.lMsg = msg; this._lv = UI.ver;
      this.paintStat();
      if (pass && !was && !force && s.check) this.lStat.classList.add('pop');
    }
  },

  clearSpots() { for (const e of this.lSpots) e.remove(); this.lSpots = []; },

  learnFrame() {
    if (!this.learnOpen || !this.lc) { if (this.lSpots.length) this.clearSpots(); return; }
    const now = performance.now();
    if (now - this.lTick > 250) { this.lTick = now; this.learnCheck(false); }
    const s = COURSES[this.lc].steps[this.ls];
    const flash = this.lFlash && now - this.lFlash < 2500;
    let els = [];
    if (s && s.target && (!this.lPass || flash || !s.check) && !document.querySelector('.modal,.menu')) { try { els = s.target() || []; } catch (e) { els = []; } }
    const rects = els.map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
    while (this.lSpots.length < rects.length) { const d = h('div', { class: 'lspot' }); document.body.append(d); this.lSpots.push(d); }
    while (this.lSpots.length > rects.length) this.lSpots.pop().remove();
    rects.forEach((r, i) => {
      const d = this.lSpots[i];
      d.style.left = (r.left - 3) + 'px'; d.style.top = (r.top - 3) + 'px';
      d.style.width = (r.width + 6) + 'px'; d.style.height = (r.height + 6) + 'px';
    });
  },
});
