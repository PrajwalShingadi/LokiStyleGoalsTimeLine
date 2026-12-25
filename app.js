/* T.G.A. — Temporal Goals Authority
 * A retro, bureaucratic goal tracker that renders goals as branching timelines.
 * Vanilla JS, no dependencies. Data is stored in localStorage (safely: failures never break the app).
 */
(() => {
  'use strict';

  const STORE_KEY = 'tga.archive.v1';
  const PREF_KEY = 'tga.prefs.v1';
  const DAY = 86400000;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // ---------- Utilities ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const uid = () => Math.random().toString(36).slice(2, 10);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const parseDate = (s) => {
    if (!s) return null;
    const [y, m, d] = s.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
  };
  const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const daysBetween = (a, b) => Math.round((b - a) / DAY);
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const fmt = (s) => { const d = typeof s === 'string' ? parseDate(s) : s; return d ? `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : '—'; };

  // ---------- State ----------
  // Storage can be missing or throw (private mode, sandboxed frames): never let that break the app.
  let storageOk = true;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { storageOk = false; return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { storageOk = false; } },
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
  };
  let archive = load();
  let prefs = { sound: true };
  try { Object.assign(prefs, JSON.parse(store.get(PREF_KEY) || '{}')); } catch { /* bad prefs: use defaults */ }
  let selectedId = null;
  let filter = 'all';
  // Visible time span in days (null = fit everything). Remembered between visits.
  let viewSpan = prefs.span === undefined ? 180 : prefs.span;
  const MAX_PPD = 90; // max zoom: pixels per day
  let editingId = null;

  function load() {
    const raw = store.get(STORE_KEY);
    if (raw) {
      try {
        const data = JSON.parse(raw);
        if (Array.isArray(data.goals)) return { seq: data.seq || data.goals.length, goals: data.goals };
      } catch { /* fall through to seed */ }
    }
    return seed();
  }
  function save() { store.set(STORE_KEY, JSON.stringify(archive)); }
  function savePrefs() { store.set(PREF_KEY, JSON.stringify(prefs)); }

  function seed() {
    const t = today();
    const iso = (n) => toISO(addDays(t, n));
    const ms = (title, due, done) => ({ id: uid(), title, due: due ?? null, done: !!done, doneAt: done ? iso(-5) : null });
    const log = (text, n = 0) => ({ at: new Date(addDays(t, n)).toISOString(), text });
    return {
      seq: 4,
      goals: [
        {
          demo: true, id: uid(), code: 'TG-0001', title: 'Run a half marathon', category: 'HEALTH',
          description: 'Build endurance from couch to 21.1 km.',
          start: iso(-60), target: iso(120), completedAt: null, createdAt: iso(-60),
          milestones: [ms('Run 5K without stopping', iso(-30), true), ms('Run 10K', iso(10)), ms('Run 15K', iso(60)), ms('Register for race', iso(80))],
          logs: [log('Check-in: 7K long run done.', -2), log('Milestone complete: Run 5K without stopping', -30), log('Timeline opened.', -60)],
        },
        {
          demo: true, id: uid(), code: 'TG-0002', title: 'Ship a portfolio website', category: 'CAREER',
          description: 'A personal site to showcase projects.',
          start: iso(-90), target: iso(-7), completedAt: null, createdAt: iso(-90),
          milestones: [ms('Pick a design', iso(-70), true), ms('Write project case studies', iso(-20)), ms('Deploy', iso(-7))],
          logs: [log('Timeline opened.', -90)],
        },
        {
          demo: true, id: uid(), code: 'TG-0003', title: 'Read 12 books', category: 'LEARNING',
          description: 'One book a month.',
          start: iso(-150), target: iso(40), completedAt: iso(-10), createdAt: iso(-150),
          milestones: [ms('Books 1–4', iso(-110), true), ms('Books 5–8', iso(-60), true), ms('Books 9–12', iso(-10), true)],
          logs: [log('Timeline opened.', -150), log('Timeline SEALED. Objective achieved.', -10)],
        },
        {
          demo: true, id: uid(), code: 'TG-0004', title: 'Learn conversational Spanish', category: 'LEARNING',
          description: 'Hold a 15-minute conversation with a native speaker.',
          start: iso(-20), target: iso(200), completedAt: null, createdAt: iso(-20),
          milestones: [ms('Finish A1 course', iso(30)), ms('First tutor session'), ms('A2 certificate', iso(150))],
          logs: [log('Timeline opened.', -20)],
        },
      ],
    };
  }

  // ---------- Domain ----------
  function progress(g) {
    if (g.completedAt) return 1;
    if (!g.milestones.length) return 0;
    return g.milestones.filter((m) => m.done).length / g.milestones.length;
  }
  function status(g) {
    if (g.completedAt) return 'sealed';
    const t = today();
    const target = parseDate(g.target);
    if (target && t > target) return 'nexus';
    if (g.milestones.some((m) => !m.done && m.due && parseDate(m.due) < t)) return 'risk';
    const start = parseDate(g.start);
    const span = Math.max(1, target - start);
    const elapsed = clamp((t - start) / span, 0, 1);
    if (g.milestones.length && elapsed > 0.15 && elapsed - progress(g) > 0.3) return 'risk';
    return 'stable';
  }
  // ---------- Decay (inactivity) ----------
  // Any logged action (ticking a milestone, adding one, a log note, a check-in, an edit)
  // counts as activity. The longer a live goal goes without one, the more its branch decays.
  const DECAY = [
    { min: 0, level: 0, name: 'ACTIVE' },
    { min: 7, level: 1, name: 'FADING' },
    { min: 14, level: 2, name: 'UNSTABLE' },
    { min: 30, level: 3, name: 'DECAYING' },
  ];
  function lastActivity(g) {
    let last = parseDate(g.createdAt) || parseDate(g.start) || today();
    g.logs.forEach((l) => { const d = new Date(l.at); if (d > last) last = d; });
    const start = parseDate(g.start);
    return start && start > last ? start : last; // a goal can't decay before it begins
  }
  function decay(g) {
    if (g.completedAt) return { level: 0, name: 'ACTIVE', idle: 0 };
    const idle = Math.max(0, Math.floor((Date.now() - lastActivity(g)) / DAY));
    const d = [...DECAY].reverse().find((x) => idle >= x.min);
    return { ...d, idle };
  }

  const STATUS_TEXT = { stable: 'STABLE', risk: 'BRANCHING', nexus: 'NEXUS EVENT', sealed: 'SEALED' };
  const STATUS_ORDER = { nexus: 0, risk: 1, stable: 2, sealed: 3 };
  // Older saves marked demo goals only in their description.
  const isDemo = (g) => g.demo || /\(Demo record/.test(g.description || '');
  const getGoal = (id) => archive.goals.find((g) => g.id === id);
  const addLog = (g, text) => g.logs.unshift({ at: new Date().toISOString(), text });

  // ---------- Sound ----------
  let actx = null;
  function beep(freq = 660, dur = 0.06, type = 'square', vol = 0.04) {
    if (!prefs.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(); const g = actx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      o.connect(g); g.connect(actx.destination);
      const now = actx.currentTime;
      g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.start(now); o.stop(now + dur + 0.02);
    } catch { /* audio unavailable */ }
  }
  const sfx = {
    click: () => beep(880, 0.04),
    stamp: () => { beep(120, 0.18, 'sawtooth', 0.08); setTimeout(() => beep(80, 0.2, 'square', 0.06), 60); },
    good: () => { beep(660, 0.08); setTimeout(() => beep(990, 0.12), 90); },
    bad: () => { beep(200, 0.15, 'sawtooth', 0.06); setTimeout(() => beep(140, 0.25, 'sawtooth', 0.06), 140); },
  };

  function showStamp(text, cls = '') {
    const el = $('#stamp');
    el.textContent = text;
    el.className = `stamp ${cls}`;
    void el.offsetWidth; // restart animation
    el.classList.add('show');
    sfx.stamp();
  }

  // ---------- In-app dialogs (browser confirm/alert are blocked in some embeds) ----------
  const dlg = $('#dialog');
  let dlgResolve = null;
  function ask({ title, body = '', ok = 'CONFIRM', cancel = 'CANCEL', tone = '' }) {
    if (dlgResolve) dlgResolve(false);
    $('#dlgTitle').textContent = title;
    $('#dlgBody').textContent = body;
    const okBtn = $('#dlgOk'), cancelBtn = $('#dlgCancel');
    okBtn.textContent = ok;
    okBtn.className = `btn ${tone === 'danger' ? 'btn-danger' : tone === 'ok' ? 'btn-ok' : 'btn-primary'}`;
    cancelBtn.textContent = cancel || '';
    cancelBtn.classList.toggle('hidden', !cancel);
    $('#dlgExtra').innerHTML = '';
    dlg.classList.remove('hidden');
    setTimeout(() => okBtn.focus(), 20);
    return new Promise((res) => { dlgResolve = res; });
  }
  const tell = (title, body) => ask({ title, body, ok: 'UNDERSTOOD', cancel: null });
  function closeDialog(result) {
    dlg.classList.add('hidden');
    const r = dlgResolve; dlgResolve = null;
    if (r) r(result);
  }
  $('#dlgOk').addEventListener('click', () => closeDialog(true));
  $('#dlgCancel').addEventListener('click', () => closeDialog(false));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(false); });

  // ---------- Boot sequence ----------
  function boot() {
    const el = $('#boot');
    if (session.get('tga.booted')) { el.classList.add('done'); return; }
    const lines = [
      'T.G.A. TEMPORAL TERMINAL  //  MODEL 1973-B',
      '',
      '> INITIALIZING CHRONO-MONITOR ............ OK',
      '> LOADING CASE FILES ...................... OK',
      `> TIMELINES ON RECORD ..................... ${String(archive.goals.length).padStart(3, '0')}`,
      '> CALIBRATING LIFE LINE .................. OK',
      '',
      'WELCOME BACK, AGENT. YOUR GOALS AWAIT.',
    ];
    const pre = $('#bootText');
    let i = 0, j = 0, timer;
    const finish = () => { clearTimeout(timer); el.classList.add('done'); session.set('tga.booted', '1'); };
    const tick = () => {
      if (i >= lines.length) { timer = setTimeout(finish, 700); return; }
      if (j <= lines[i].length) { pre.textContent = lines.slice(0, i).join('\n') + (i ? '\n' : '') + lines[i].slice(0, j) + '█'; j += 2; timer = setTimeout(tick, 12); }
      else { i++; j = 0; timer = setTimeout(tick, 110); }
    };
    tick();
    $('#bootSkip').addEventListener('click', finish);
    document.addEventListener('keydown', function onKey() { finish(); document.removeEventListener('keydown', onKey); });
  }

  // ---------- Clock ----------
  function tickClock() {
    const n = new Date();
    $('#clock').textContent = n.toLocaleTimeString([], { hour12: false });
    $('#dateNow').textContent = fmt(n);
  }

  // ---------- Stats ----------
  function renderStats() {
    const counts = { stable: 0, risk: 0, nexus: 0, sealed: 0 };
    archive.goals.forEach((g) => counts[status(g)]++);
    $('#statActive').textContent = counts.stable + counts.risk + counts.nexus;
    $('#statSealed').textContent = counts.sealed;
    $('#statRisk').textContent = counts.risk;
    $('#statNexus').textContent = counts.nexus;
    const avg = archive.goals.length ? archive.goals.reduce((s, g) => s + progress(g), 0) / archive.goals.length : 0;
    const pct = Math.round(avg * 100);
    $('#statIntegrity').textContent = `${pct}%`;
    $('#integrityBar').style.width = `${pct}%`;
  }

  // ---------- Timeline SVG ----------
  const svg = $('#timeline');
  const wrap = $('#timelineWrap');
  const tooltip = $('#tooltip');
  const LANE = 66;
  const MARGIN_L = 40, MARGIN_R = 140;
  let geom = null; // last render geometry for zoom/scroll helpers

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  }

  function renderTimeline() {
    svg.innerHTML = '';
    const goals = [...archive.goals].sort((a, b) => parseDate(a.start) - parseDate(b.start));
    $('#emptyState').classList.toggle('hidden', goals.length > 0);

    const t = today();
    let min = addDays(t, -30), max = addDays(t, 60);
    goals.forEach((g) => {
      const s = parseDate(g.start), e = parseDate(g.target);
      if (s < min) min = s;
      if (e > max) max = e;
      if (g.completedAt && parseDate(g.completedAt) > max) max = parseDate(g.completedAt);
    });
    min = addDays(min, -20); max = addDays(max, 30);
    const totalDays = Math.max(30, daysBetween(min, max));
    const viewW = wrap.clientWidth || 900;
    const fitPpd = (viewW - MARGIN_L - MARGIN_R) / totalDays;
    const ppd = clamp(viewSpan ? viewW / viewSpan : fitPpd, fitPpd, Math.max(fitPpd, MAX_PPD));
    const width = Math.max(viewW, MARGIN_L + MARGIN_R + totalDays * ppd);
    const x = (d) => MARGIN_L + ((typeof d === 'string' ? parseDate(d) : d) - min) / DAY * ppd;

    // Lanes alternate above/below the Life Line, which sits in the exact vertical center.
    const above = Math.ceil(goals.length / 2), below = Math.floor(goals.length / 2);
    const half = Math.max(1, above, below) * LANE + 40;
    const mainY = half;
    const height = half * 2 + 24; // extra room at the bottom for the month axis
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    geom = { x, width, ppd, fitPpd, min, max, totalDays, viewW, labels: [] };

    // defs
    const defs = el('defs', {}, svg);
    const f = el('filter', { id: 'glow', x: '-20%', y: '-200%', width: '140%', height: '500%' }, defs);
    el('feGaussianBlur', { stdDeviation: '2.2', result: 'b' }, f);
    const merge = el('feMerge', {}, f);
    el('feMergeNode', { in: 'b' }, merge); el('feMergeNode', { in: 'SourceGraphic' }, merge);

    // Axis (month ticks)
    const axis = el('g', {}, svg);
    const monthPx = ppd * 30.4;
    const step = monthPx >= 46 ? 1 : monthPx >= 18 ? 3 : 12;
    let m = new Date(min.getFullYear(), min.getMonth() + 1, 1);
    while (m <= max) {
      if (m.getMonth() % step === 0 || step === 1) {
        const mx = x(m);
        el('line', { x1: mx, x2: mx, y1: 10, y2: height - 30, class: 'axis-tick' }, axis);
        const lbl = el('text', { x: mx + 4, y: height - 12, class: 'axis-label' }, axis);
        lbl.textContent = step === 12 ? m.getFullYear() : `${MONTHS[m.getMonth()]} '${String(m.getFullYear()).slice(2)}`;
      }
      m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    }

    // Week ticks (Mondays) when zoomed in close
    if (ppd * 7 >= 56) {
      let w = addDays(min, (8 - min.getDay()) % 7);
      while (w <= max) {
        const sinceMonth = (w.getDate() - 1) * ppd;
        const toNextMonth = (new Date(w.getFullYear(), w.getMonth() + 1, 0).getDate() - w.getDate() + 1) * ppd;
        if (sinceMonth > 68 && toNextMonth > 24) { // keep clear of the month labels
          const wx = x(w);
          el('line', { x1: wx, x2: wx, y1: height - 40, y2: height - 30, class: 'axis-tick week' }, axis);
          const wl = el('text', { x: wx + 3, y: height - 12, class: 'axis-label week' }, axis);
          wl.textContent = String(w.getDate()).padStart(2, '0');
        }
        w = addDays(w, 7);
      }
    }

    // Life Line: the central spine every goal branches from.
    const nowX = x(t);
    el('line', { x1: 0, x2: width, y1: mainY, y2: mainY, class: 'life-aura' }, svg);
    // (no SVG filter here: filters drop zero-height elements like a straight line)
    el('line', { x1: 0, x2: nowX, y1: mainY, y2: mainY, class: 'life-glow lived' }, svg);
    el('line', { x1: nowX, x2: width, y1: mainY, y2: mainY, class: 'life-glow ahead' }, svg);
    el('line', { x1: 0, x2: nowX, y1: mainY, y2: mainY, class: 'life-line lived' }, svg);
    el('line', { x1: nowX, x2: width, y1: mainY, y2: mainY, class: 'life-line ahead' }, svg);
    el('line', { x1: 0, x2: width, y1: mainY, y2: mainY, class: 'life-flow' }, svg);
    const pl = el('text', { x: 10, y: mainY - 12, class: 'life-label' }, svg);
    pl.textContent = '◆ LIFE LINE ◆';
    const lv = el('text', { x: nowX - 22, y: mainY + 30, 'text-anchor': 'end', class: 'life-sub' }, svg);
    lv.textContent = '◀ LIVED';
    const ah = el('text', { x: nowX + 22, y: mainY + 30, class: 'life-sub' }, svg);
    ah.textContent = 'AHEAD ▶';

    // Present marker
    const nx = nowX;
    el('line', { x1: nx, x2: nx, y1: 6, y2: height - 30, class: 'now-line' }, svg);
    const nl = el('text', { x: nx + 5, y: 16, class: 'now-label' }, svg);
    nl.textContent = '▼ PRESENT';

    // Branches
    goals.forEach((g, i) => {
      const st = status(g);
      const up = i % 2 === 0;
      const k = Math.floor(i / 2) + 1;
      const laneY = up ? mainY - k * LANE : mainY + k * LANE;
      const sx = x(g.start);
      const bend = 46;
      const tx = x(g.target);
      const endX = Math.max(sx + bend + 30, g.completedAt ? x(g.completedAt) : tx);
      const p = progress(g);
      const headX = sx + bend + (endX - sx - bend) * p;
      const cls = `st-${st}`;

      const dc = decay(g);
      const grp = el('g', { class: `branch-g decay-${dc.level}${g.id === selectedId ? ' selected' : ''}`, 'data-id': g.id }, svg);
      const curve = `M${sx},${mainY} C${sx + 26},${mainY} ${sx + 18},${laneY} ${sx + bend},${laneY}`;

      // Remaining (future) path
      let future = `M${headX},${laneY} L${endX},${laneY}`;
      if (g.completedAt) future = '';
      if (future) el('path', { d: future, class: `branch future ${cls}` }, grp);

      // Travelled path
      let solid = `${curve} L${headX},${laneY}`;
      if (g.completedAt) solid += ` C${endX + 18},${laneY} ${endX + 26},${mainY} ${endX + bend},${mainY}`;
      el('path', { d: solid, class: `branch ${cls}` }, grp);

      // Fat invisible hit area
      el('path', { d: `${curve} L${endX},${laneY}`, stroke: 'transparent', 'stroke-width': 18, fill: 'none', style: 'cursor:pointer' }, grp);

      // Branch point
      el('circle', { cx: sx, cy: mainY, r: 4, fill: '#120a03', stroke: 'currentColor', class: `node ${cls}` }, grp);

      // Nexus: the timeline has drifted past its convergence point.
      if (st === 'nexus') {
        const drift = Math.max(tx, x(t));
        let pts = `${tx},${laneY}`;
        for (let xx = tx + 8, n = 0; xx < drift; xx += 8, n++) pts += ` ${xx},${laneY + (n % 2 ? -6 : 6)}`;
        pts += ` ${drift},${laneY}`;
        el('polyline', { points: pts, fill: 'none', class: `branch ${cls}`, 'stroke-width': 1.5 }, grp);
        for (let s = 0; s < 3; s++) el('circle', { cx: drift + 6 + s * 7, cy: laneY - 4 + s * 4, r: 1.8, class: 'spark', style: `animation-delay:${s * 0.15}s` }, grp);
        const nt = el('text', { x: drift + 30, y: laneY + 6, class: 'nexus-tag' }, grp);
        nt.textContent = '⚠ NEXUS';
      }

      // Convergence (target) marker
      if (!g.completedAt) {
        const tm = el('rect', { x: tx - 5, y: laneY - 5, width: 10, height: 10, transform: `rotate(45 ${tx} ${laneY})`, fill: '#120a03', 'stroke-width': 2, class: `node ${cls}` }, grp);
        tm.style.fill = '#120a03';
        tm.dataset.tip = `<b>CONVERGENCE POINT</b><br>${fmt(g.target)}`;
      } else {
        const sl = el('text', { x: endX + bend + 6, y: mainY + (up ? -8 : 18), class: 'sealed-tag' }, grp);
        sl.textContent = '✓ SEALED';
      }

      // Milestone nodes
      const ms = g.milestones;
      const undated = ms.filter((mm) => !mm.due);
      ms.forEach((mm) => {
        let mx;
        if (mm.due) mx = clamp(x(mm.due), sx + bend, endX);
        else { const idx = undated.indexOf(mm); mx = sx + bend + (endX - sx - bend) * (idx + 1) / (undated.length + 1); }
        const overdue = !mm.done && mm.due && parseDate(mm.due) < t;
        const c = el('circle', {
          cx: mx, cy: laneY, r: 6,
          class: `node ${overdue ? 'st-nexus' : cls}`,
          fill: mm.done ? 'currentColor' : '#120a03',
        }, grp);
        c.style.fill = mm.done ? `var(--${overdue ? 'nexus' : st})` : '#120a03';
        c.dataset.tip = `<b>${esc(mm.title)}</b><br>${mm.done ? '✓ COMPLETE' : overdue ? '⚠ OVERDUE' : 'PENDING'}${mm.due ? ` — ${fmt(mm.due)}` : ''}`;
        if (g.id === selectedId) {
          const lt = el('text', { x: mx, y: laneY + 20, 'text-anchor': 'middle', class: 'node-label goal-code' }, grp);
          lt.textContent = mm.title.length > 22 ? mm.title.slice(0, 21) + '…' : mm.title;
        }
      });

      // Labels
      const lx = sx + bend + 6;
      const title = el('text', { x: lx, y: laneY + (up ? -10 : -10), class: `goal-label` }, grp);
      title.style.fill = `var(--${st})`;
      title.textContent = g.title;
      const code = el('text', { x: lx, y: laneY + 18, class: 'goal-code' }, grp);
      if (g.id === selectedId) code.setAttribute('visibility', 'hidden');
      code.textContent = `${g.code} // ${g.category} // ${Math.round(p * 100)}%`;
      // Labels slide along their branch so they stay readable while scrolling.
      geom.labels.push({ els: [title, code], lx, maxX: Math.max(lx, endX - 120) });
      if (dc.level) {
        const tag = el('tspan', { class: `decay-tag d${dc.level}` }, code);
        tag.textContent = ` // ${dc.level === 3 ? '☠' : '◌'} ${dc.name} · ${dc.idle}D IDLE`;
      }

      // Level 3: the branch sheds "temporal ash" that drifts away.
      if (dc.level === 3) {
        const from = sx + bend, to = Math.max(from + 40, Math.min(endX, x(t)));
        for (let a = 0; a < 7; a++) {
          const ax = from + ((to - from) * ((a * 37) % 100)) / 100;
          el('circle', { cx: ax, cy: laneY, r: 1.6 + (a % 3) * 0.5, class: `ash ash-${up ? 'up' : 'down'}`, style: `animation-delay:${(a * 0.43) % 3}s` }, grp);
        }
      }

      grp.dataset.tip = `<b>${esc(g.code)} — ${esc(g.title)}</b><br>STATUS: ${STATUS_TEXT[st]}<br>PROGRESS: ${Math.round(p * 100)}%<br>${fmt(g.start)} → ${fmt(g.target)}${dc.level ? `<br>DECAY: ${dc.name} — no activity for ${dc.idle} days` : ''}`;
    });

    // "You are here" beacon on the Life Line
    el('circle', { cx: nowX, cy: mainY, r: 14, class: 'life-pulse' }, svg);
    const you = el('circle', { cx: nowX, cy: mainY, r: 7, class: 'life-now' }, svg);
    you.dataset.tip = `<b>YOU ARE HERE</b><br>${fmt(t)}`;
    requestAnimationFrame(renderScrub);
  }

  // Tooltip + selection on timeline
  svg.addEventListener('mousemove', (e) => {
    const target = e.target.closest('[data-tip]');
    if (!target) { tooltip.classList.add('hidden'); return; }
    tooltip.innerHTML = target.dataset.tip;
    tooltip.classList.remove('hidden');
    const box = wrap.parentElement.getBoundingClientRect();
    let left = e.clientX - box.left + 14, top = e.clientY - box.top + 14;
    if (left + 290 > box.width) left = e.clientX - box.left - 290;
    tooltip.style.left = `${left}px`; tooltip.style.top = `${top}px`;
  });
  svg.addEventListener('mouseleave', () => tooltip.classList.add('hidden'));

  // ---------- Scroll & zoom ----------
  // Mouse: drag to pan, wheel to move through time, Ctrl/⌘ + wheel (or trackpad pinch) to zoom.
  // Touch: swipe to pan, two-finger pinch to zoom. Keyboard: ← → pan, + − zoom, 0 fit, T present.
  const scrub = $('#scrub'), scrubWin = $('#scrubWin'), zoomSlider = $('#zoomSlider');
  const pts = new Map();
  let drag = null, pinch = null;

  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) drag = { x: e.clientX, left: wrap.scrollLeft, moved: false };
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, ppd: geom.ppd };
      if (drag) drag.moved = true; // a pinch is never a click
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(pinch.ppd * dist / pinch.dist, (a.x + b.x) / 2);
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 4) { drag.moved = true; wrap.classList.add('dragging'); }
    if (drag.moved) wrap.scrollLeft = drag.left - dx;
  });
  const endPointer = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) pinch = null; if (!pts.size) drag = null; return; }
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null; wrap.classList.remove('dragging');
    if (wasDrag || e.type === 'pointercancel') return;
    const g = e.target.closest && e.target.closest('.branch-g');
    if (g && svg.contains(g)) openDrawer(g.dataset.id);
  };
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  // Zoom to a pixels-per-day value, keeping the date under clientX fixed on screen.
  function zoomAt(newPpd, clientX) {
    if (!geom) return;
    const r = wrap.getBoundingClientRect();
    const offset = clamp((clientX ?? r.left + r.width / 2) - r.left, 0, r.width);
    const dayAt = (wrap.scrollLeft + offset - MARGIN_L) / geom.ppd;
    const ppd = clamp(newPpd, geom.fitPpd, Math.max(geom.fitPpd, MAX_PPD));
    viewSpan = ppd <= geom.fitPpd * 1.001 ? null : geom.viewW / ppd;
    prefs.span = viewSpan; savePrefs();
    renderTimeline();
    wrap.scrollLeft = MARGIN_L + dayAt * geom.ppd - offset;
    updateScrub();
  }
  const zoomBy = (f, clientX) => zoomAt(geom.ppd * f, clientX);
  function setSpan(days) { // preset spans, centred on the middle of the current view
    if (!geom) return;
    zoomAt(days ? geom.viewW / days : geom.fitPpd);
  }
  // Scroll to a position. Long trips snap most of the way first, then glide the last
  // stretch, so jumps across a very wide (zoomed-in) timeline stay quick and reliable.
  function glideTo(left) {
    const target = clamp(left, 0, wrap.scrollWidth - wrap.clientWidth);
    const delta = target - wrap.scrollLeft;
    const near = wrap.clientWidth * 0.75;
    if (Math.abs(delta) > near * 2) wrap.scrollLeft = target - Math.sign(delta) * near;
    wrap.scrollTo({ left: target, behavior: 'smooth' });
  }
  function panBy(fraction) { glideTo(wrap.scrollLeft + wrap.clientWidth * fraction); }
  function flashNow() {
    const n = svg.querySelector('.life-now'); if (!n) return;
    n.classList.remove('flash'); void n.getBoundingClientRect(); n.classList.add('flash');
  }
  function scrollToNow(smooth = true) {
    if (!geom) return;
    // If everything already fits on screen there is nothing to scroll, so zoom in on today.
    if (smooth && wrap.scrollWidth <= wrap.clientWidth + 1 && geom.totalDays > 200) {
      viewSpan = 182; prefs.span = viewSpan; savePrefs();
      renderTimeline();
    }
    const left = geom.x(today()) - wrap.clientWidth / 2;
    if (smooth) glideTo(left); else wrap.scrollLeft = left;
    updateScrub();
    flashNow();
  }

  wrap.addEventListener('wheel', (e) => {
    if (!geom) return;
    if (e.ctrlKey || e.metaKey) { // Ctrl/⌘ + wheel, and trackpad pinch
      e.preventDefault();
      zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * 0.01), e.clientX);
      return;
    }
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const maxLeft = wrap.scrollWidth - wrap.clientWidth;
    if ((d < 0 && wrap.scrollLeft <= 0) || (d > 0 && wrap.scrollLeft >= maxLeft - 1)) return; // at an edge: let the page scroll
    e.preventDefault();
    wrap.scrollLeft += d;
  }, { passive: false });

  wrap.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft') panBy(e.shiftKey ? -0.6 : -0.2);
    else if (k === 'ArrowRight') panBy(e.shiftKey ? 0.6 : 0.2);
    else if (k === '+' || k === '=') zoomBy(1.4);
    else if (k === '-' || k === '_') zoomBy(1 / 1.4);
    else if (k === '0') setSpan(null);
    else if (k === 't' || k === 'T') scrollToNow();
    else if (k === 'Home') glideTo(0);
    else if (k === 'End') glideTo(wrap.scrollWidth);
    else return;
    e.preventDefault();
  });

  // Control buttons
  $('#tlControls').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    sfx.click();
    const a = b.dataset.tl;
    if (a === 'in') zoomBy(1.5);
    else if (a === 'out') zoomBy(1 / 1.5);
    else if (a === 'now') scrollToNow();
    else if (a === 'start') glideTo(0);
    else if (a === 'end') glideTo(wrap.scrollWidth);
    else if (a === 'back') panBy(-0.6);
    else if (a === 'fwd') panBy(0.6);
    else if (b.dataset.span !== undefined) setSpan(Number(b.dataset.span) || null);
  });

  // Log-scale zoom slider: 0 = fit all, 1000 = max zoom
  zoomSlider.addEventListener('input', () => {
    const maxP = Math.max(geom.fitPpd, MAX_PPD);
    zoomAt(geom.fitPpd * Math.pow(maxP / geom.fitPpd, zoomSlider.value / 1000));
  });

  function spanText(days) {
    if (days < 45) return `${Math.round(days)} DAYS`;
    if (days < 600) return `≈ ${Math.round(days / 30.4)} MONTHS`;
    return `≈ ${(days / 365).toFixed(1)} YEARS`;
  }

  // Scrubber: an overview of the whole range with a draggable window for the visible part.
  function renderScrub() {
    if (!geom) return;
    const { min, totalDays } = geom;
    const pct = (d) => ((typeof d === 'string' ? parseDate(d) : d) - min) / DAY / totalDays * 100;
    const goals = [...archive.goals].sort((a, b) => parseDate(a.start) - parseDate(b.start));
    let html = '';
    for (let y = min.getFullYear() + 1; y <= geom.max.getFullYear(); y++) {
      html += `<span class="scrub-year" style="left:${pct(new Date(y, 0, 1))}%">${y}</span>`;
    }
    html += goals.map((g, i) => {
      const end = g.completedAt || g.target;
      return `<i class="scrub-goal sg-${status(g)}" style="left:${pct(g.start)}%;width:${Math.max(0.5, pct(end) - pct(g.start))}%;top:${6 + (i % 5) * 5}px"></i>`;
    }).join('');
    html += `<b class="scrub-now" style="left:${pct(today())}%"></b>`;
    $('#scrubMarks').innerHTML = html;
    updateScrub();
  }
  function updateStickyLabels() {
    if (!geom) return;
    const left = wrap.scrollLeft + 14;
    geom.labels.forEach(({ els, lx, maxX }) => {
      const nx = clamp(left, lx, maxX);
      els.forEach((n) => n.setAttribute('x', nx));
    });
  }
  function updateScrub() {
    if (!geom) return;
    updateStickyLabels();
    const W = geom.width;
    scrubWin.style.left = `${wrap.scrollLeft / W * 100}%`;
    scrubWin.style.width = `${Math.min(100, wrap.clientWidth / W * 100)}%`;
    const span = wrap.clientWidth / geom.ppd;
    $('#zoomReadout').textContent = viewSpan === null || geom.ppd <= geom.fitPpd * 1.001 ? `ALL TIME · ${spanText(span)}` : spanText(span);
    const maxP = Math.max(geom.fitPpd, MAX_PPD);
    zoomSlider.value = maxP > geom.fitPpd ? Math.round(Math.log(geom.ppd / geom.fitPpd) / Math.log(maxP / geom.fitPpd) * 1000) : 0;
    $$('[data-span]').forEach((b) => {
      const d = Number(b.dataset.span);
      b.classList.toggle('active', d ? Math.abs(span - d) / d < 0.08 : geom.ppd <= geom.fitPpd * 1.001);
    });
  }
  let scrubRaf = 0;
  wrap.addEventListener('scroll', () => { cancelAnimationFrame(scrubRaf); scrubRaf = requestAnimationFrame(updateScrub); });

  let scrubDrag = null;
  scrub.addEventListener('pointerdown', (e) => {
    const r = scrub.getBoundingClientRect();
    const winR = scrubWin.getBoundingClientRect();
    const onWin = e.clientX >= winR.left && e.clientX <= winR.right;
    // Clicking outside the window centres it there; then drag either way.
    const grab = onWin ? e.clientX - winR.left : winR.width / 2;
    scrubDrag = { r, grab };
    scrub.setPointerCapture(e.pointerId);
    moveScrub(e.clientX);
  });
  scrub.addEventListener('pointermove', (e) => { if (scrubDrag) moveScrub(e.clientX); });
  scrub.addEventListener('pointerup', () => { scrubDrag = null; });
  scrub.addEventListener('pointercancel', () => { scrubDrag = null; });
  function moveScrub(clientX) {
    const { r, grab } = scrubDrag;
    wrap.scrollLeft = (clientX - grab - r.left) / r.width * geom.width;
  }

  // ---------- Case file cards ----------
  function renderCards() {
    const box = $('#cards');
    const list = archive.goals
      .map((g) => ({ g, st: status(g) }))
      .filter(({ st }) => filter === 'all' || st === filter)
      .sort((a, b) => STATUS_ORDER[a.st] - STATUS_ORDER[b.st] || parseDate(a.g.target) - parseDate(b.g.target));
    if (!list.length) { box.innerHTML = '<p class="empty-msg">NO CASE FILES MATCH THIS FILTER.</p>'; return; }
    const t = today();
    box.innerHTML = list.map(({ g, st }) => {
      const p = Math.round(progress(g) * 100);
      const left = daysBetween(t, parseDate(g.target));
      const when = st === 'sealed' ? `SEALED ${fmt(g.completedAt)}` : left >= 0 ? `T-MINUS ${left} DAYS` : `${-left} DAYS PAST CONVERGENCE`;
      const done = g.milestones.filter((m) => m.done).length;
      const dc = decay(g);
      return `<article class="card decay-${dc.level}" data-id="${g.id}" tabindex="0">
        ${dc.level ? `<span class="card-decay">${dc.level === 3 ? '☠' : '◌'} ${dc.name} · IDLE ${dc.idle} DAYS</span>` : ''}
        <span class="status ${st}">${STATUS_TEXT[st]}</span>
        <div class="code">${esc(g.code)} // ${esc(g.category)}${isDemo(g) ? ' // DEMO' : ''}</div>
        <h3>${esc(g.title)}</h3>
        <div class="bar"><div style="width:${p}%"></div></div>
        <div class="meta"><span>${p}% · ${done}/${g.milestones.length} MILESTONES</span><span>${when}</span></div>
      </article>`;
    }).join('');
  }
  $('#cards').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) openDrawer(c.dataset.id); });
  $('#cards').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const c = e.target.closest('.card'); if (c) openDrawer(c.dataset.id); } });
  $('#filters').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    sfx.click();
    filter = b.dataset.filter;
    $$('#filters .chip').forEach((c) => c.classList.toggle('active', c === b));
    renderCards();
  });

  // ---------- Drawer ----------
  const drawer = $('#drawer');
  function openDrawer(id) {
    selectedId = id;
    sfx.click();
    renderDrawer();
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    renderTimeline();
  }
  function closeDrawer() {
    selectedId = null;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    renderTimeline();
  }

  function renderDrawer() {
    const g = getGoal(selectedId);
    if (!g) { closeDrawer(); return; }
    const st = status(g);
    const dc = decay(g);
    const t = today();
    const p = Math.round(progress(g) * 100);
    const left = daysBetween(t, parseDate(g.target));
    const ms = [...g.milestones].sort((a, b) => (a.due ? parseDate(a.due) : Infinity) - (b.due ? parseDate(b.due) : Infinity));
    $('#drawerBody').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="code">CASE FILE ${esc(g.code)} // ${esc(g.category)}</span>
        <button class="btn btn-ghost" data-act="close" title="Close">✕</button>
      </div>
      <h2>${esc(g.title)}</h2>
      <span class="badge ${st}">${STATUS_TEXT[st]}</span>
      ${g.description ? `<p class="brief">${esc(g.description)}</p>` : ''}
      <dl class="kv">
        <dt>LAST ACTIVITY</dt><dd class="decay-txt d${dc.level}">${dc.idle === 0 ? 'TODAY' : `${dc.idle} DAYS AGO`}${dc.level ? ` — ${dc.name}` : ''}</dd>
        <dt>BRANCH POINT</dt><dd>${fmt(g.start)}</dd>
        <dt>CONVERGENCE</dt><dd>${fmt(g.target)}</dd>
        <dt>${g.completedAt ? 'SEALED ON' : left >= 0 ? 'TIME REMAINING' : 'DRIFT'}</dt>
        <dd style="color:var(--${st})">${g.completedAt ? fmt(g.completedAt) : left >= 0 ? `${left} DAYS` : `${-left} DAYS OVERDUE`}</dd>
      </dl>
      <div class="progress-big"><div class="meter"><div class="meter-fill" style="width:${p}%"></div></div><b>${p}%</b></div>

      <div class="section-title">MILESTONES</div>
      <ul class="ms-list">
        ${ms.length ? ms.map((m) => {
          const overdue = !m.done && m.due && parseDate(m.due) < t;
          return `<li class="${m.done ? 'done' : ''} ${overdue ? 'overdue' : ''}">
            <input type="checkbox" class="check" data-ms="${m.id}" ${m.done ? 'checked' : ''} aria-label="Toggle milestone" />
            <span class="ms-title">${esc(m.title)}</span>
            <span class="ms-due">${m.due ? (overdue ? '⚠ ' : '') + fmt(m.due) : 'UNDATED'}</span>
            <button class="x" data-del-ms="${m.id}" title="Remove milestone">✕</button>
          </li>`;
        }).join('') : '<li class="small">No milestones yet. Add checkpoints to track progress.</li>'}
      </ul>
      <form class="inline-form" id="msForm">
        <input name="title" placeholder="New milestone…" required maxlength="80" />
        <input name="due" type="date" style="flex:0 0 150px" />
        <button class="btn">ADD</button>
      </form>

      <div class="section-title">TEMPORAL LOG</div>
      <form class="inline-form" id="logForm">
        <input name="text" placeholder="Record an observation…" required maxlength="200" />
        <button class="btn">LOG</button>
      </form>
      <ul class="log">
        ${g.logs.map((l) => `<li><time>${fmt(new Date(l.at))} ${new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}</time>${esc(l.text)}</li>`).join('')}
      </ul>

      <div class="drawer-actions">
        ${g.completedAt ? '' : '<button class="btn" data-act="checkin" title="Log that you worked on this goal today">REPORT IN ✎</button>'}
        <button class="btn" data-act="edit">EDIT FILE</button>
        ${g.completedAt ? '<button class="btn" data-act="reopen">REOPEN TIMELINE</button>' : '<button class="btn btn-ok" data-act="seal">SEAL TIMELINE ✓</button>'}
        <button class="btn btn-danger" data-act="prune">PRUNE TIMELINE</button>
      </div>`;
  }

  drawer.addEventListener('change', (e) => {
    const id = e.target.dataset.ms; if (!id) return;
    const g = getGoal(selectedId); const m = g.milestones.find((x) => x.id === id);
    m.done = e.target.checked;
    m.doneAt = m.done ? toISO(today()) : null;
    addLog(g, `${m.done ? 'Milestone complete' : 'Milestone reopened'}: ${m.title}`);
    m.done ? sfx.good() : sfx.click();
    const allDone = g.milestones.length && g.milestones.every((x) => x.done);
    commit();
    if (allDone && !g.completedAt) {
      ask({ title: 'ALL MILESTONES COMPLETE', body: `Seal "${g.title}" as ACHIEVED? Its branch will merge back into your Life Line.`, ok: 'SEAL TIMELINE ✓', cancel: 'NOT YET', tone: 'ok' })
        .then((yes) => { if (yes && !g.completedAt) seal(g); });
    }
  });

  drawer.addEventListener('click', (e) => {
    const g = getGoal(selectedId); if (!g) return;
    const delMs = e.target.dataset.delMs;
    if (delMs) {
      const m = g.milestones.find((x) => x.id === delMs);
      g.milestones = g.milestones.filter((x) => x.id !== delMs);
      addLog(g, `Milestone removed: ${m.title}`);
      sfx.click(); commit(); return;
    }
    const act = e.target.dataset.act; if (!act) return;
    if (act === 'close') { sfx.click(); closeDrawer(); }
    if (act === 'edit') openModal(g);
    if (act === 'checkin') {
      const was = decay(g).level;
      addLog(g, 'Check-in: worked on this goal.');
      if (was) showStamp('RESTORED', 'green'); else sfx.good();
      commit();
    }
    if (act === 'seal') seal(g);
    if (act === 'reopen') { g.completedAt = null; addLog(g, 'Timeline reopened.'); showStamp('REOPENED'); commit(); }
    if (act === 'prune') {
      ask({ title: `PRUNE ${g.code}?`, body: `"${g.title}" will be deleted permanently, with its milestones and log. This cannot be undone.`, ok: 'PRUNE TIMELINE', tone: 'danger' })
        .then((yes) => {
          if (!yes) return;
          archive.goals = archive.goals.filter((x) => x.id !== g.id);
          sfx.bad(); showStamp('PRUNED', 'red');
          closeDrawer(); commit();
        });
    }
  });

  drawer.addEventListener('submit', (e) => {
    e.preventDefault();
    const g = getGoal(selectedId); if (!g) return;
    const fd = new FormData(e.target);
    if (e.target.id === 'msForm') {
      const title = fd.get('title').trim(); if (!title) return;
      g.milestones.push({ id: uid(), title, due: fd.get('due') || null, done: false, doneAt: null });
      addLog(g, `Milestone added: ${title}`);
    } else if (e.target.id === 'logForm') {
      const text = fd.get('text').trim(); if (!text) return;
      addLog(g, text);
    }
    sfx.click(); commit();
    $(`#${e.target.id} input`)?.focus();
  });

  function seal(g) {
    g.completedAt = toISO(today());
    g.milestones.forEach((m) => { if (!m.done) { m.done = true; m.doneAt = g.completedAt; } });
    addLog(g, 'Timeline SEALED. Objective achieved.');
    showStamp('SEALED', 'green');
    commit();
  }

  // ---------- Modal (new / edit) ----------
  const modal = $('#modal');
  const form = $('#goalForm');
  const F = form.elements; // avoid form.title / form.target, which shadow inputs
  function openModal(g = null) {
    editingId = g ? g.id : null;
    sfx.click();
    form.reset();
    $('#formError').classList.add('hidden');
    $('#formTitle').textContent = g ? `FORM TG-77C // AMEND ${g.code}` : 'FORM TG-77B // TIMELINE REGISTRATION';
    const t = today();
    F.title.value = g?.title || '';
    F.description.value = g?.description || '';
    F.category.value = g?.category || 'PERSONAL';
    F.start.value = g?.start || toISO(t);
    F.target.value = g?.target || toISO(addDays(t, 90));
    F.milestones.value = g ? g.milestones.map((m) => m.due ? `${m.title} | ${m.due}` : m.title).join('\n') : '';
    modal.classList.remove('hidden');
    setTimeout(() => F.title.focus(), 30);
  }
  function closeModal() { modal.classList.add('hidden'); editingId = null; }
  $('#btnNew').addEventListener('click', () => openModal());
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!dlg.classList.contains('hidden')) closeDialog(false);
    else if (!modal.classList.contains('hidden')) closeModal();
    else if (drawer.classList.contains('open')) closeDrawer();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('#formError');
    const start = parseDate(F.start.value), target = parseDate(F.target.value);
    if (!start || !target || target <= start) {
      err.textContent = '⚠ CONVERGENCE MUST OCCUR AFTER THE BRANCH POINT.';
      err.classList.remove('hidden'); sfx.bad(); return;
    }
    const existing = editingId ? getGoal(editingId) : null;
    const lines = F.milestones.value.split('\n').map((l) => l.trim()).filter(Boolean);
    const milestones = lines.map((line) => {
      const [rawTitle, rawDue] = line.split('|').map((s) => s.trim());
      const due = rawDue && parseDate(rawDue) ? toISO(parseDate(rawDue)) : null;
      const prev = existing?.milestones.find((m) => m.title === rawTitle);
      return prev ? { ...prev, due } : { id: uid(), title: rawTitle, due, done: false, doneAt: null };
    });
    const fields = {
      title: F.title.value.trim(),
      description: F.description.value.trim(),
      category: F.category.value,
      start: F.start.value,
      target: F.target.value,
      milestones,
    };
    if (existing) {
      Object.assign(existing, fields);
      addLog(existing, 'Case file amended.');
      showStamp('AMENDED');
      selectedId = existing.id;
    } else {
      archive.seq = (archive.seq || 0) + 1;
      const g = {
        id: uid(), code: `TG-${String(archive.seq).padStart(4, '0')}`,
        ...fields, completedAt: null, createdAt: toISO(today()), logs: [],
      };
      addLog(g, 'Timeline opened.');
      archive.goals.push(g);
      showStamp('FILED');
      selectedId = g.id;
    }
    closeModal();
    commit();
    renderDrawer();
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
  });

  // ---------- Import / export / prefs ----------
  $('#btnExport').addEventListener('click', () => {
    sfx.click();
    const json = JSON.stringify(archive, null, 2);
    ask({
      title: 'EXPORT ARCHIVE',
      body: `Back up all ${archive.goals.length} timelines. Download the file, or copy the text and save it somewhere safe. Restore it later with IMPORT ARCHIVE.`,
      ok: 'DOWNLOAD FILE', cancel: 'CLOSE',
    }).then((yes) => {
      if (!yes) return;
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        a.download = `tga-archive-${toISO(today())}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } catch { tell('DOWNLOAD BLOCKED', 'This page cannot start downloads here. Use COPY instead.'); }
    });
    const box = $('#dlgExtra');
    box.innerHTML = '<textarea id="dlgJson" rows="6" readonly></textarea><button type="button" class="btn" id="dlgCopy">COPY TO CLIPBOARD</button>';
    const ta = $('#dlgJson'); ta.value = json;
    $('#dlgCopy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(json); $('#dlgCopy').textContent = 'COPIED ✓'; sfx.good(); }
      catch { ta.focus(); ta.select(); $('#dlgCopy').textContent = 'SELECTED — PRESS CTRL/⌘+C'; }
    });
  });
  $('#fileImport').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.goals)) throw new Error('missing goals');
      data.goals.forEach((g) => { g.milestones = g.milestones || []; g.logs = g.logs || []; g.id = g.id || uid(); });
      const yes = await ask({ title: 'IMPORT ARCHIVE', body: `Import ${data.goals.length} timelines? This replaces your current ${archive.goals.length}. Export first if you want to keep them.`, ok: 'IMPORT', tone: 'danger' });
      if (!yes) return;
      archive = { seq: data.seq || data.goals.length, goals: data.goals };
      selectedId = null; drawer.classList.remove('open');
      showStamp('RESTORED'); commit();
    } catch {
      sfx.bad(); tell('ARCHIVE REJECTED', 'That file is not a valid T.G.A. export.');
    } finally { e.target.value = ''; }
  });
  const soundBtn = $('#btnSound');
  const syncSound = () => { soundBtn.textContent = `SOUND: ${prefs.sound ? 'ON' : 'OFF'}`; };
  soundBtn.addEventListener('click', () => { prefs.sound = !prefs.sound; savePrefs(); syncSound(); sfx.click(); });

  // ---------- Render loop ----------
  function commit() { save(); renderAll(); if (selectedId) renderDrawer(); }
  function renderAll() { renderStats(); renderTimeline(); renderCards(); renderNotice(); }
  function renderNotice() {
    const n = archive.goals.filter(isDemo).length;
    const el = $('#notice');
    if (!storageOk) {
      el.innerHTML = '<span>⚠ STORAGE UNAVAILABLE: this browser is not saving your timelines. Use EXPORT ARCHIVE to keep a copy.</span>';
    } else if (n) {
      el.innerHTML = `<span>◆ YOU ARE VIEWING ${n} DEMO TIMELINE${n > 1 ? 'S' : ''}. Explore them, then clear them to start your own.</span><button class="btn" id="btnClearDemo">CLEAR DEMO &amp; START FRESH</button>`;
    } else { el.innerHTML = ''; }
    el.classList.toggle('hidden', !el.innerHTML);
  }
  document.addEventListener('click', (e) => {
    if (e.target.id !== 'btnClearDemo') return;
    sfx.click();
    ask({ title: 'CLEAR DEMO TIMELINES?', body: 'The demo goals will be removed. Any goals you created yourself stay.', ok: 'CLEAR DEMO', tone: 'danger' })
      .then((yes) => {
        if (!yes) return;
        archive.goals = archive.goals.filter((g) => !isDemo(g));
        if (selectedId && !getGoal(selectedId)) closeDrawer();
        showStamp('CLEARED'); commit();
      });
  });

  let resizeT;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => zoomAt(geom.ppd), 120); });

  syncSound();
  tickClock(); setInterval(tickClock, 1000);
  save();
  renderAll();
  requestAnimationFrame(() => scrollToNow(false));
  boot();
})();
