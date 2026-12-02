const PLK = { TW: 118, RH: 24, TRH: 44 };

Object.assign(UI, {
  pv: { pps: 6, sx: 0, sy: 0 },
  plSnap: '16',
  plTool: 'draw',
  plSel: new Set(),
  plBand: null,
  plRange: null,
  plClip: null,

  plSelected() {
    for (const c of [...this.plSel]) if (!P.playlist.clips.includes(c)) this.plSel.delete(c);
    return [...this.plSel];
  },

  plSelInfo() {
    const n = this.plSelected().length;
    this.showValue(n ? 'Выделено клипов: ' + n : 'Выделение снято');
  },

  renderPlaylist() {
    const v = $('#vPlaylist');
    v.replaceChildren();
    const wrap = h('div', { class: 'pl' });
    const pick = h('div', { class: 'picker', 'aria-label': 'Паттерны', 'data-learn': 'picker' });
    const add = h('button', { class: 'btn small ghost', style: { width: '100%', marginBottom: '4px', justifyContent: 'flex-start' }, hint: 'Новый паттерн', onclick: () => this.newPattern() }, ico('plus'), 'Новый паттерн');
    pick.append(add);
    for (const p of P.patterns) {
      const el = h('div', { class: 'pick' + (p.id === P.curPat ? ' on' : ''), 'data-pat': p.id, hint: 'Клик — выбрать и рисовать им в Playlist, двойной клик — открыть, правый клик — меню' }, h('i', { style: { background: p.color } }), h('span', { text: p.name }));
      el.addEventListener('click', () => this.selectPattern(p.id));
      el.addEventListener('dblclick', () => { this.selectPattern(p.id); this.showTab('top', 'rack'); });
      el.addEventListener('contextmenu', e => { e.preventDefault(); this.patternMenu(p, e.clientX, e.clientY); });
      pick.append(el);
    }
    const right = h('div', { class: 'plr' });
    const bar = h('div', { class: 'rbar' });
    const snap = optSelect([['16', 'Такт'], ['4', 'Доля'], ['1', '1/16']], this.plSnap, x => { this.plSnap = x; });
    const tools = h('div', { class: 'tools', 'data-learn': 'pltools' });
    for (const [k, ic, hint] of [['draw', 'pen', 'Карандаш: клик — поставить паттерн, тяни — двигать. Ctrl + тянуть — выделить рамкой'], ['select', 'sel', 'Выделение: тяни рамкой по клипам, тяни выделенные — двигать все сразу']]) {
      const b = h('button', { class: this.plTool === k ? 'on' : '', 'aria-label': hint, hint }, ico(ic));
      b.addEventListener('click', () => { this.plTool = k; this.renderPlaylist(); });
      tools.append(b);
    }
    const selAll = h('button', { class: 'btn small', hint: 'Выделить все клипы (Ctrl+A). Esc — снять выделение', text: 'Выделить всё', onclick: () => { this.plSel = new Set(P.playlist.clips); this.plSelInfo(); this.drawPlaylist(); } });
    bar.append(tools, h('span', { class: 'lbl', text: 'Сетка' }), snap, selAll,
      h('button', { class: 'btn small', hint: 'Добавить дорожку', onclick: () => { P.playlist.tracks.push({ name: 'Дорожка ' + (P.playlist.tracks.length + 1), mute: false }); History.commit('Дорожка'); this.drawPlaylist(); } }, ico('plus'), 'Дорожка'),
      h('button', { class: 'btn small', 'aria-label': 'Отдалить', hint: 'Отдалить (Ctrl + колесо)', onclick: () => { this.pv.pps = clamp(this.pv.pps / 1.3, 1.5, 40); this.drawPlaylist(); } }, '−'),
      h('button', { class: 'btn small', 'aria-label': 'Приблизить', hint: 'Приблизить (Ctrl + колесо)', onclick: () => { this.pv.pps = clamp(this.pv.pps * 1.3, 1.5, 40); this.drawPlaylist(); } }, '+'),
    );
    bar.dataset.hint = 'Клик — поставить паттерн, тяни — двигать, за правый край — длина, правая кнопка — удалить, Shift+тянуть — копия. Ctrl+тянуть — выделить рамкой, Ctrl+клик — добавить клип к выделению, Ctrl+тянуть по линейке тактов — выделить отрезок на всех дорожках';
    const area = h('div', { class: 'rcv', 'data-learn': 'plcv' });
    const cv = h('canvas', { class: 'cv', 'aria-label': 'Playlist' });
    area.append(cv);
    right.append(bar, area);
    wrap.append(pick, right);
    v.append(wrap);
    this.plCv = cv;
    this.bindPlaylist(cv);
    if (!this._plFocus) {
      this._plFocus = true;
      document.addEventListener('pointerdown', e => { this.lastArea = e.target && e.target.closest && e.target.closest('#vPlaylist') ? 'playlist' : 'other'; }, true);
    }
    if (!this._plRO) {
      this._plRO = new ResizeObserver(() => this.drawPlaylist());
      this._plRO.observe(v);
    }
    requestAnimationFrame(() => this.drawPlaylist());
  },

  plGeo() {
    const cv = this.plCv;
    const { pps, sx, sy } = this.pv;
    return {
      W: cv.clientWidth, H: cv.clientHeight, pps,
      x: s => PLK.TW + (s - sx) * pps,
      s: x => sx + (x - PLK.TW) / pps,
      y: tr => PLK.RH + (tr - sy) * PLK.TRH,
      tr: y => Math.floor((y - PLK.RH) / PLK.TRH + sy),
    };
  },

  patPreview(pat) {
    const key = (UI.ver || 0) + ':' + pat.len;
    if (pat._pv && pat._pvKey === key) return pat._pv;
    let lo = 127, hi = 0;
    const list = [];
    for (const id in pat.notes) {
      const ch = chById(id);
      for (const n of pat.notes[id]) {
        const isDrum = ch && ch.type === 'drum';
        list.push({ t: n.t, d: n.d, n: n.n, drum: isDrum, row: isDrum ? P.channels.indexOf(ch) : 0, c: ch ? ch.color : '#888' });
        if (!isDrum) { lo = Math.min(lo, n.n); hi = Math.max(hi, n.n); }
      }
    }
    if (hi < lo) { lo = 48; hi = 72; }
    if (hi - lo < 8) { lo -= 4; hi += 4; }
    const pv = { list, lo, hi };
    Object.defineProperty(pat, '_pv', { value: pv, writable: true, enumerable: false, configurable: true });
    Object.defineProperty(pat, '_pvKey', { value: key, writable: true, enumerable: false, configurable: true });
    return pv;
  },

  drawPlaylist() {
    const cv = this.plCv;
    if (!cv || !cv.isConnected || !cv.clientWidth || this.botTab !== 'playlist') return;
    const { c, w: W, h: H } = setupCanvas(cv);
    const G = this.plGeo();
    const pps = G.pps;
    const tracks = P.playlist.tracks;
    c.fillStyle = '#16171b';
    c.fillRect(0, 0, W, H);
    const songEnd = songLength(P);
    c.save();
    c.beginPath(); c.rect(PLK.TW, PLK.RH, W - PLK.TW, H - PLK.RH); c.clip();
    for (let i = Math.floor(this.pv.sy); i < tracks.length; i++) {
      const y = G.y(i);
      if (y > H) break;
      c.fillStyle = i % 2 ? '#17181c' : '#1a1b20';
      c.fillRect(PLK.TW, y, W, PLK.TRH);
      c.fillStyle = '#121317';
      c.fillRect(PLK.TW, y + PLK.TRH - 1, W, 1);
    }
    const s0 = Math.floor(this.pv.sx / 4) * 4, s1 = G.s(W) + 4;
    for (let s = s0; s <= s1; s += 4) {
      if (s % 16 && pps * 4 < 10) continue;
      c.fillStyle = s % 64 === 0 ? '#3d3f49' : s % 16 === 0 ? '#2b2c34' : '#1f2026';
      c.fillRect(Math.round(G.x(s)), PLK.RH, 1, H);
    }
    const xe = G.x(songEnd);
    if (xe < W) { c.fillStyle = 'rgba(8,9,11,.35)'; c.fillRect(xe, PLK.RH, W, H); }
    c.font = '600 11px Inter, sans-serif';
    c.textBaseline = 'middle';
    for (const cl of P.playlist.clips) {
      const pat = patById(P, cl.p);
      if (!pat) continue;
      const x = G.x(cl.s), y = G.y(cl.tr) + 2, w = Math.max(3, cl.l * pps - 1), hh = PLK.TRH - 4;
      if (x > W || x + w < PLK.TW || y > H || y + hh < PLK.RH) continue;
      const muted = tracks[cl.tr] && tracks[cl.tr].mute;
      const sel = this.plSel.has(cl);
      const hot = this.plHot === cl || sel;
      c.globalAlpha = muted ? 0.35 : 1;
      c.save();
      c.beginPath(); c.roundRect(x, y, w, hh, 4); c.clip();
      c.fillStyle = hexA(pat.color, hot ? 0.3 : 0.2);
      c.fillRect(x, y, w, hh);
      c.fillStyle = hexA(pat.color, hot ? 1 : 0.85);
      c.fillRect(x, y, w, 15);
      c.fillStyle = '#0e0f12';
      if (w > 24) c.fillText(pat.name, x + 5, y + 8, w - 10);
      c.restore();
      const pv = this.patPreview(pat);
      const bodyY = y + 17, bodyH = hh - 19;
      c.save();
      c.beginPath(); c.rect(x, bodyY, w, bodyH); c.clip();
      for (let r = 0; r * pat.len < cl.l; r++) {
        const rx = x + r * pat.len * pps;
        if (r) { c.fillStyle = hexA(pat.color, 0.35); c.fillRect(rx, bodyY, 1, bodyH); }
        for (const n of pv.list) {
          if (r * pat.len + n.t >= cl.l || n.t >= pat.len) continue;
          const nx = rx + n.t * pps;
          let ny;
          if (n.drum) ny = bodyY + bodyH - 3 - (n.row % 6) * 2;
          else ny = bodyY + (1 - (n.n - pv.lo) / (pv.hi - pv.lo)) * (bodyH - 4);
          c.fillStyle = hexA(n.c, 0.85);
          c.fillRect(nx, ny, Math.max(1, Math.min(n.d, 8) * pps - 0.5), 2);
        }
      }
      c.restore();
      c.strokeStyle = sel ? '#ffffff' : hexA(pat.color, hot ? 0.9 : 0.45);
      c.lineWidth = sel ? 2 : 1;
      c.beginPath(); c.roundRect(x + (sel ? 1 : 0.5), y + (sel ? 1 : 0.5), w - (sel ? 2 : 1), hh - (sel ? 2 : 1), 4); c.stroke();
      c.lineWidth = 1;
      c.globalAlpha = 1;
    }
    if (this.plBand) {
      const b = this.plBand;
      const x0 = Math.min(b.x0, b.x1), y0 = Math.min(b.y0, b.y1);
      c.fillStyle = 'rgba(255,107,61,.12)';
      c.fillRect(x0, y0, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      c.strokeStyle = 'rgba(255,107,61,.8)';
      c.strokeRect(x0 + 0.5, y0 + 0.5, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
    }
    if (this.plRange) {
      const a = G.x(Math.min(this.plRange[0], this.plRange[1])), b = G.x(Math.max(this.plRange[0], this.plRange[1]));
      c.fillStyle = 'rgba(255,107,61,.08)';
      c.fillRect(a, PLK.RH, b - a, H);
    }
    const pos = Engine.playing && Engine.mode === 'song' ? Engine.displayPos() : Engine.songStart;
    const px = G.x(pos);
    c.fillStyle = Engine.playing && Engine.mode === 'song' ? '#ff6b3d' : 'rgba(255,107,61,.55)';
    c.fillRect(px, PLK.RH, 1.5, H);
    c.restore();
    c.fillStyle = '#131418';
    c.fillRect(0, 0, W, PLK.RH);
    c.fillStyle = '#22232a';
    c.fillRect(0, PLK.RH - 1, W, 1);
    c.font = '500 11px "JetBrains Mono", monospace';
    for (let s = Math.floor(this.pv.sx / 16) * 16; s <= s1; s += 16) {
      const x = G.x(s);
      if (x < PLK.TW) continue;
      const step = pps * 16 < 28 ? 4 : 1;
      if ((s / 16) % step) continue;
      c.fillStyle = '#3d3f49';
      c.fillRect(x, 8, 1, PLK.RH - 8);
      c.fillStyle = '#8e909a';
      c.fillText(String(s / 16 + 1), x + 5, PLK.RH / 2 + 1);
    }
    if (this.plRange) {
      const a = Math.max(PLK.TW, G.x(Math.min(this.plRange[0], this.plRange[1]))), b = G.x(Math.max(this.plRange[0], this.plRange[1]));
      c.fillStyle = 'rgba(255,107,61,.35)';
      c.fillRect(a, 0, Math.max(0, b - a), PLK.RH - 1);
    }
    if (xe > PLK.TW && xe < W) { c.fillStyle = '#5d5f69'; c.beginPath(); c.moveTo(xe, PLK.RH); c.lineTo(xe - 6, PLK.RH - 8); c.lineTo(xe + 6, PLK.RH - 8); c.fill(); }
    if (px >= PLK.TW && px < W) { c.fillStyle = '#ff6b3d'; c.beginPath(); c.moveTo(px - 6, 2); c.lineTo(px + 6, 2); c.lineTo(px, PLK.RH - 2); c.fill(); }
    c.fillStyle = '#131418';
    c.fillRect(0, PLK.RH, PLK.TW, H);
    c.save();
    c.beginPath(); c.rect(0, PLK.RH, PLK.TW, H); c.clip();
    for (let i = Math.floor(this.pv.sy); i < tracks.length; i++) {
      const y = G.y(i);
      if (y > H) break;
      const t = tracks[i];
      c.fillStyle = '#121317';
      c.fillRect(0, y + PLK.TRH - 1, PLK.TW, 1);
      c.beginPath(); c.arc(15, y + PLK.TRH / 2, 4.5, 0, Math.PI * 2);
      c.fillStyle = t.mute ? '#2f3039' : '#4ade80'; c.fill();
      c.fillStyle = t.mute ? '#5d5f69' : '#d4d5da';
      c.font = '500 12px Inter, sans-serif';
      c.fillText(t.name, 26, y + PLK.TRH / 2 + 1, PLK.TW - 32);
    }
    c.restore();
    c.fillStyle = '#22232a';
    c.fillRect(PLK.TW - 1, 0, 1, H);
  },

  hitClip(G, x, y) {
    const tr = G.tr(y);
    const cl = P.playlist.clips;
    for (let i = cl.length - 1; i >= 0; i--) {
      const c = cl[i];
      if (c.tr !== tr) continue;
      const cx = G.x(c.s), w = c.l * G.pps;
      if (x >= cx && x <= cx + w) return { clip: c, edge: x > cx + w - Math.min(8, w * 0.3) };
    }
    return null;
  },

  bindPlaylist(cv) {
    let op = null;
    const loc = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const snapS = s => { const q = +this.plSnap; return Math.max(0, Math.round(s / q) * q); };
    const floorS = s => { const q = +this.plSnap; return Math.max(0, Math.floor(s / q) * q); };
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      const G = this.plGeo();
      const { x, y } = loc(e);
      cv.setPointerCapture(e.pointerId);
      if (y < PLK.RH && x > PLK.TW && (e.ctrlKey || e.metaKey || this.plTool === 'select')) {
        const st = snapS(G.s(x));
        op = { kind: 'range', s0: st, base: e.shiftKey || e.ctrlKey || e.metaKey ? new Set(this.plSelected()) : new Set() };
        this.plRange = [st, st];
        this.drawPlaylist();
        return;
      }
      if (y < PLK.RH && x > PLK.TW) {
        op = { kind: 'seek' };
        Engine.seek(Math.max(0, floorS(G.s(x))));
        this.drawPlaylist();
        return;
      }
      if (x < PLK.TW) {
        const i = G.tr(y), t = P.playlist.tracks[i];
        op = null;
        if (!t) return;
        if (e.button === 2) { this.trackMenu(i, e.clientX, e.clientY); return; }
        if (x < 28) { t.mute = !t.mute; History.commit('Дорожка'); this.drawPlaylist(); }
        return;
      }
      const hit = this.hitClip(G, x, y);
      if (e.button === 2) {
        op = { kind: 'erase', changed: false };
        if (hit) { P.playlist.clips = P.playlist.clips.filter(c => c !== hit.clip); this.plSel.delete(hit.clip); op.changed = true; this.drawPlaylist(); }
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey;
      let selNow = this.plSelected();
      if (ctrl || (this.plTool === 'select' && !(hit && this.plSel.has(hit.clip)))) {
        if (this.plTool === 'select' && hit && !ctrl) {
          this.plSel = new Set([hit.clip]);
          selNow = [hit.clip];
        } else {
          op = { kind: 'band', x0: x, y0: y, base: ctrl || e.shiftKey ? new Set(selNow) : new Set(), hit: hit && hit.clip, moved: false };
          this.plBand = { x0: x, y0: y, x1: x, y1: y };
          this.drawPlaylist();
          return;
        }
      }
      if (hit && this.plSel.has(hit.clip) && (selNow.length > 1 || this.plTool === 'select')) {
        let group = selNow;
        let copied = false;
        if ((e.shiftKey || e.altKey) && !hit.edge) {
          group = selNow.map(c => ({ ...c, id: uid('k') }));
          P.playlist.clips.push(...group);
          this.plSel = new Set(group);
          copied = true;
        }
        const anchor = group[selNow.indexOf(hit.clip)];
        op = { kind: hit.edge ? 'gresize' : 'gmove', items: group.map(c => ({ c, s: c.s, tr: c.tr, l: c.l })), anchor, as: anchor.s, al: anchor.l, s0: G.s(x), tr0: G.tr(y), changed: copied };
        this.plHot = anchor;
        this.drawPlaylist();
        return;
      }
      if (this.plSel.size && !(hit && this.plSel.has(hit.clip))) this.plSel.clear();
      if (hit) {
        let clip = hit.clip;
        if ((e.shiftKey || e.altKey) && !hit.edge) { clip = { ...clip, id: uid('k') }; P.playlist.clips.push(clip); }
        op = { kind: hit.edge ? 'resize' : 'move', clip, s0: G.s(x), os: clip.s, ol: clip.l, otr: clip.tr, changed: clip !== hit.clip };
        if (clip.p !== P.curPat && !hit.edge) { P.curPat = clip.p; this.fillPatSel(); this.renderRack(); this.renderRoll(); for (const el of $$('#vPlaylist .pick')) el.classList.remove('on'); }
        this.plHot = clip;
        this.drawPlaylist();
        return;
      }
      const pat = curPat();
      const tr = G.tr(y);
      if (!pat || tr < 0) return;
      while (tr >= P.playlist.tracks.length) P.playlist.tracks.push({ name: 'Дорожка ' + (P.playlist.tracks.length + 1), mute: false });
      const clip = { id: uid('k'), p: pat.id, tr, s: floorS(G.s(x)), l: pat.len };
      P.playlist.clips.push(clip);
      op = { kind: 'move', clip, s0: G.s(x), os: clip.s, ol: clip.l, otr: clip.tr, changed: true };
      this.plHot = clip;
      this.drawPlaylist();
    });
    cv.addEventListener('pointermove', e => {
      const G = this.plGeo();
      const { x, y } = loc(e);
      if (!op) {
        const hit = y > PLK.RH && x > PLK.TW ? this.hitClip(G, x, y) : null;
        cv.style.cursor = y < PLK.RH ? 'pointer' : x < PLK.TW ? 'default' : hit ? (hit.edge ? 'ew-resize' : 'grab') : 'copy';
        if ((hit && hit.clip) !== this.plHot) { this.plHot = hit && hit.clip; this.drawPlaylist(); }
        return;
      }
      if (op.kind === 'seek') {
        Engine.seek(Math.max(0, floorS(G.s(x))));
        this.drawPlaylist();
      } else if (op.kind === 'range') {
        const st = snapS(G.s(x));
        this.plRange = [op.s0, st];
        const a = Math.min(op.s0, st), b = Math.max(op.s0, st);
        this.plSel = new Set(op.base);
        if (b > a) for (const c of P.playlist.clips) if (c.s < b && c.s + c.l > a) this.plSel.add(c);
        this.showValue('Такты ' + (a / 16 + 1).toFixed(a % 16 ? 2 : 0) + '–' + (b / 16 + 1).toFixed(b % 16 ? 2 : 0) + ' · клипов: ' + this.plSel.size);
        this.drawPlaylist();
      } else if (op.kind === 'band') {
        this.plBand.x1 = x; this.plBand.y1 = y;
        if (Math.abs(x - op.x0) + Math.abs(y - op.y0) > 4) op.moved = true;
        const sa = G.s(Math.min(op.x0, x)), sb = G.s(Math.max(op.x0, x));
        const ta = G.tr(Math.min(op.y0, y)), tb = G.tr(Math.max(op.y0, y));
        this.plSel = new Set(op.base);
        if (op.moved) for (const c of P.playlist.clips) if (c.tr >= ta && c.tr <= tb && c.s < sb && c.s + c.l > sa) this.plSel.add(c);
        this.showValue('Выделено клипов: ' + this.plSel.size);
        this.drawPlaylist();
      } else if (op.kind === 'gmove') {
        let d = snapS(op.as + G.s(x) - op.s0) - op.as;
        let dt = G.tr(y) - op.tr0;
        d = Math.max(d, -Math.min(...op.items.map(i => i.s)));
        dt = clamp(dt, -Math.min(...op.items.map(i => i.tr)), P.playlist.tracks.length - 1 - Math.max(...op.items.map(i => i.tr)));
        if (op.items.some(i => i.c.s !== i.s + d || i.c.tr !== i.tr + dt)) {
          for (const i of op.items) { i.c.s = i.s + d; i.c.tr = i.tr + dt; }
          op.changed = true;
          this.drawPlaylist();
        }
        this.showValue('Сдвиг: ' + (d / 16 >= 0 ? '+' : '') + +(d / 16).toFixed(2) + ' такта' + (dt ? ', дорожек ' + (dt > 0 ? '+' : '') + dt : ''));
      } else if (op.kind === 'gresize') {
        const q = +this.plSnap;
        const d = Math.round((op.al + G.s(x) - op.s0) / q) * q - op.al;
        for (const i of op.items) { const nl = Math.max(q, i.l + d); if (nl !== i.c.l) { i.c.l = nl; op.changed = true; } }
        this.drawPlaylist();
        this.showValue('Длина: ' + (d >= 0 ? '+' : '') + +(d / 16).toFixed(2) + ' такта у всех выделенных');
      } else if (op.kind === 'erase') {
        const hit = this.hitClip(G, x, y);
        if (hit) { P.playlist.clips = P.playlist.clips.filter(c => c !== hit.clip); op.changed = true; this.drawPlaylist(); }
      } else if (op.kind === 'move') {
        const ns = snapS(op.os + G.s(x) - op.s0);
        const ntr = clamp(G.tr(y), 0, P.playlist.tracks.length - 1);
        if (ns !== op.clip.s || ntr !== op.clip.tr) { op.clip.s = ns; op.clip.tr = ntr; op.changed = true; this.drawPlaylist(); }
        this.showValue('Такт ' + (Math.floor(op.clip.s / 16) + 1));
      } else if (op.kind === 'resize') {
        const q = +this.plSnap;
        const nl = Math.max(q, Math.round((op.ol + G.s(x) - op.s0) / q) * q);
        if (nl !== op.clip.l) { op.clip.l = nl; op.changed = true; this.drawPlaylist(); }
        this.showValue('Длина: ' + (op.clip.l / 16).toFixed(2) + ' такта');
      }
    });
    const end = () => {
      if (op && op.kind === 'band') {
        if (!op.moved && op.hit) { this.plSel = new Set(op.base); if (this.plSel.has(op.hit)) this.plSel.delete(op.hit); else this.plSel.add(op.hit); }
        this.plBand = null;
        this.plSelInfo();
        this.drawPlaylist();
      }
      if (op && op.kind === 'range') { this.plRange = null; this.plSelInfo(); this.drawPlaylist(); }
      if (op && op.changed) History.commit('Playlist');
      op = null;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('dblclick', e => {
      const G = this.plGeo();
      const { x, y } = loc(e);
      if (x < PLK.TW && y > PLK.RH) {
        const i = G.tr(y);
        if (P.playlist.tracks[i]) this.renameTrack(i);
        return;
      }
      const hit = this.hitClip(G, x, y);
      if (hit) { this.selectPattern(hit.clip.p); this.showTab('top', 'rack'); }
    });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const { x } = loc(e);
      const G = this.plGeo();
      if (e.ctrlKey || e.metaKey) {
        const s = G.s(x);
        this.pv.pps = clamp(this.pv.pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 1.5, 40);
        this.pv.sx = Math.max(0, s - (x - PLK.TW) / this.pv.pps);
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        this.pv.sx = Math.max(0, this.pv.sx + (e.deltaX || e.deltaY) / this.pv.pps);
      } else {
        this.pv.sy = clamp(this.pv.sy + (e.deltaY > 0 ? 1 : -1), 0, Math.max(0, P.playlist.tracks.length - 2));
      }
      this.drawPlaylist();
    }, { passive: false });
  },

  plKeys(e) {
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    const clips = P.playlist.clips;
    const sel = this.plSelected();
    const redraw = label => { if (label) History.commit(label); this.drawPlaylist(); };
    const span = list => { const a = Math.min(...list.map(c => c.s)), b = Math.max(...list.map(c => c.s + c.l)); return [a, b]; };
    if (ctrl && k.toLowerCase() === 'a') { this.plSel = new Set(clips); this.plSelInfo(); redraw(); return true; }
    if (k === 'Escape' && sel.length) { this.plSel.clear(); this.plSelInfo(); redraw(); return true; }
    if (!sel.length) {
      if (ctrl && k.toLowerCase() === 'v' && this.plClip) return this.plPaste();
      return false;
    }
    if (k === 'Delete' || k === 'Backspace') { P.playlist.clips = clips.filter(c => !this.plSel.has(c)); this.plSel.clear(); this.toast('Удалено клипов: ' + sel.length); redraw('Удалить клипы'); return true; }
    if (ctrl && (k.toLowerCase() === 'c' || k.toLowerCase() === 'x')) {
      const [a] = span(sel);
      this.plClip = sel.map(c => ({ ...c, s: c.s - a }));
      if (k.toLowerCase() === 'x') { P.playlist.clips = clips.filter(c => !this.plSel.has(c)); this.plSel.clear(); redraw('Вырезать клипы'); }
      this.toast((k.toLowerCase() === 'x' ? 'Вырезано' : 'Скопировано') + ' клипов: ' + sel.length + '. Ctrl+V вставит их от курсора');
      return true;
    }
    if (ctrl && k.toLowerCase() === 'v' && this.plClip) return this.plPaste();
    if (ctrl && (k.toLowerCase() === 'd' || k.toLowerCase() === 'b')) {
      const [a, b] = span(sel);
      const off = Math.ceil((b - a) / 16) * 16 || 16;
      const made = sel.map(c => ({ ...c, id: uid('k'), s: c.s + off }));
      clips.push(...made);
      this.plSel = new Set(made);
      this.toast('Продублировано клипов: ' + made.length);
      redraw('Дублировать клипы');
      return true;
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const q = +this.plSnap * (k === 'ArrowLeft' ? -1 : 1);
      if (q < 0 && Math.min(...sel.map(c => c.s)) + q < 0) return true;
      for (const c of sel) c.s += q;
      redraw('Сдвиг клипов');
      return true;
    }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      const d = k === 'ArrowUp' ? -1 : 1;
      const lo = Math.min(...sel.map(c => c.tr)), hi = Math.max(...sel.map(c => c.tr));
      if (lo + d < 0) return true;
      while (hi + d >= P.playlist.tracks.length) P.playlist.tracks.push({ name: 'Дорожка ' + (P.playlist.tracks.length + 1), mute: false });
      for (const c of sel) c.tr += d;
      redraw('Сдвиг клипов');
      return true;
    }
    return false;
  },

  plPaste() {
    const at = Math.max(0, Math.floor(Engine.songStart / +this.plSnap) * +this.plSnap);
    const made = this.plClip.map(c => ({ ...c, id: uid('k'), s: c.s + at }));
    const maxTr = Math.max(...made.map(c => c.tr));
    while (maxTr >= P.playlist.tracks.length) P.playlist.tracks.push({ name: 'Дорожка ' + (P.playlist.tracks.length + 1), mute: false });
    P.playlist.clips.push(...made.filter(c => patById(P, c.p)));
    this.plSel = new Set(made);
    this.toast('Вставлено клипов: ' + made.length + ' с такта ' + (at / 16 + 1));
    History.commit('Вставить клипы');
    this.drawPlaylist();
    return true;
  },

  async renameTrack(i) {
    const t = P.playlist.tracks[i];
    const n = await this.prompt('Имя дорожки', 'Название', t.name);
    if (n) { t.name = n; History.commit('Дорожка'); this.drawPlaylist(); }
  },

  trackMenu(i, x, y) {
    const t = P.playlist.tracks[i];
    this.menu(x, y, [
      { head: t.name },
      { label: 'Выделить все клипы дорожки', action: () => { for (const c of P.playlist.clips) if (c.tr === i) this.plSel.add(c); this.plSelInfo(); this.drawPlaylist(); } },
      { label: 'Переименовать…', action: () => this.renameTrack(i) },
      { label: t.mute ? 'Включить' : 'Заглушить', action: () => { t.mute = !t.mute; History.commit('Дорожка'); this.drawPlaylist(); } },
      { label: 'Очистить дорожку', action: () => { P.playlist.clips = P.playlist.clips.filter(c => c.tr !== i); History.commit('Очистить'); this.drawPlaylist(); } },
      { label: 'Удалить дорожку', disabled: P.playlist.tracks.length < 2, action: () => {
        P.playlist.clips = P.playlist.clips.filter(c => c.tr !== i).map(c => (c.tr > i ? { ...c, tr: c.tr - 1 } : c));
        P.playlist.tracks.splice(i, 1);
        History.commit('Удалить дорожку');
        this.drawPlaylist();
      } },
    ]);
  },
});
