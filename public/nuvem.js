/* ===== Nuvem de palavras 3D ("ciberespaço") =====
 * Extraída do painel "De Volta para o Sucesso" (sucesso/public/painel.html, feito pelo Lucas) para o
 * telão do townhall mostrar a mesma nuvem: respostas curtas entram inteiras, as longas são quebradas
 * em palavras (sem artigos e preposições); quanto mais repetida, maior. Desenha até 100 termos, a
 * até 30 quadros/s, para em abas ocultas e respeita a preferência de movimento reduzido.
 *
 *   const nuvem = new NuvemDePalavras(canvas); nuvem.add('texto da resposta'); nuvem.reset(); nuvem.dim = true
 *   nuvem.sync([['palavra', 3], ['outra', 1]])  → deixa a nuvem igual à lista (palavra, quantas vezes); usado pela
 *   nuvem de palavras do townhall (duas perguntas), que chega pronta do servidor. Opções: { scale, wide, radius, cy, empty: 'texto sem palavras' }
 */
(function () {
  'use strict';
  const STOP = new Set('o a os as de da do das dos que para por com em no na nos nas um uma uns umas e é ser foi meu minha nosso nossa mais se ao à como eu me mas ou já ter tem'.split(' '));
  const COLS = ['#22d3ee', '#ff2e88', '#ffd23f', '#ff6b1a', '#a78bfa', '#7df9ff'];
  const motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const gestures = [
    { pose: 'right', x: .98, y: .74 },
    { pose: 'up', x: .23, y: .16 },
    { pose: 'left', x: .02, y: .64 },
  ];
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  function docBounds(doc, canvas, dp) {
    const rect = doc.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const area = canvas.getBoundingClientRect();
    const left = (rect.left - area.left) * dp, top = (rect.top - area.top) * dp;
    const width = rect.width * dp, height = rect.height * dp;
    return { left, top, width, height, right: left + width, bottom: top + height, element: doc };
  }

  // A projeção 3D continua girando. Na faixa do Doc, a palavra contorna a moldura
  // por cima ou por baixo, de acordo com a sua posição original na esfera.
  function avoidDoc(p, word, width, size, doc, W, H, dp) {
    const gap = 14 * dp, halfWidth = width / 2, halfHeight = size * .65;
    const x = clamp(p.x, halfWidth + gap, W - halfWidth - gap);
    const y = clamp(p.y, halfHeight + gap, H - halfHeight - gap);
    const distance = Math.max(0, doc.left - x - halfWidth - gap, x - halfWidth - doc.right - gap);
    const guard = clamp(1 - distance / (72 * dp), 0, 1);
    const room = word.y < 0 ? doc.top : H - doc.bottom;
    const lift = Math.max(0, room - 2 * (halfHeight + gap)) * (1 - Math.abs(word.y)) * .8;
    const detour = word.y < 0
      ? Math.min(y, Math.max(halfHeight + gap, doc.top - halfHeight - gap - lift))
      : Math.max(y, Math.min(H - halfHeight - gap, doc.bottom + halfHeight + gap + lift));
    return { x, y: y + (detour - y) * guard * guard * (3 - 2 * guard) };
  }

  function pointAt(item, gesture, doc, dp) {
    const { x, y, width, size } = item;
    const fromX = doc.left + doc.width * gesture.x, fromY = doc.top + doc.height * gesture.y;
    const gap = 6 * dp;
    if (gesture.pose === 'up' && y + size * .65 < doc.top - gap)
      return { fromX, fromY, endX: x, endY: y + size * .65, score: Math.abs(x - fromX) * 2 + Math.abs(y - fromY) * .45 };
    if (gesture.pose === 'left' && x + width / 2 < doc.left - gap)
      return { fromX, fromY, endX: x + width / 2, endY: y, score: Math.abs(y - fromY) * 2 + Math.abs(x - fromX) * .45 };
    if (gesture.pose === 'right' && x - width / 2 > doc.right + gap)
      return { fromX, fromY, endX: x - width / 2, endY: y, score: Math.abs(y - fromY) * 2 + Math.abs(x - fromX) * .45 };
    return null;
  }

  function drawGesture(ctx, line, pulse, dp) {
    const { fromX, fromY, endX, endY } = line;
    const trail = ctx.createLinearGradient(fromX, fromY, endX, endY);
    trail.addColorStop(0, '#2ee6d6');
    trail.addColorStop(1, '#ffd23f');
    ctx.globalAlpha = .65 * pulse;
    ctx.strokeStyle = trail;
    ctx.lineWidth = 1.5 * dp;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.fillStyle = '#fff2c1';
    ctx.beginPath();
    ctx.arc(fromX + (endX - fromX) * pulse, fromY + (endY - fromY) * pulse, 2.4 * dp, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function Nuvem(canvas, opts) {
    this.cv = canvas; this.o = opts || {};
    this.words = []; this.byKey = new Map(); this.ranked = []; this.rankDirty = true; this.dirty = true; this.rot = 0; this.dim = false;
    this.parts = Array.from({ length: 140 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 2 - 1 }));
    this.at = performance.now();
    const loop = now => { if (!this.cv.isConnected && this.started) return; this.started = this.started || this.cv.isConnected; requestAnimationFrame(loop); this.frame(now); };
    requestAnimationFrame(loop);
  }
  Nuvem.prototype.reset = function () { this.words = []; this.byKey.clear(); this.ranked = []; this.rankDirty = true; this.dirty = true; this.synced = null; };
  Nuvem.prototype.add = function (txt) {
    txt = String(txt || '').trim(); if (!txt) return;
    const phrase = txt.length <= 28;
    const tokens = phrase ? [txt] : txt.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
    for (const t of tokens) {
      const key = t.toLowerCase(); let w = this.byKey.get(key);
      if (w) { w.c++; w.pulse = 1; }
      else {
        const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        w = { key, t, c: 1, x: r * Math.cos(th), y: u, z: r * Math.sin(th), col: COLS[this.words.length % COLS.length], pulse: 1, born: 0 };
        this.words.push(w); this.byKey.set(key, w);
      }
    }
    this.rankDirty = true; this.dirty = true;
  };
  // Deixa a nuvem igual à lista [[palavra, quantas vezes], …]. Palavra nova ou repetida: entra com o brilho de sempre.
  // Se alguma saiu ou diminuiu (o Doc tirou uma resposta), a nuvem é montada de novo.
  Nuvem.prototype.sync = function (list) {
    const want = new Map((list || []).map(([w, n]) => [String(w).toLowerCase(), Math.max(1, Number(n) || 1)]));
    const had = this.synced || new Map();
    if ([...had].some(([w, n]) => (want.get(w) || 0) < n)) { this.reset(); had.clear(); }
    for (const [w, n] of want) for (let k = had.get(w) || 0; k < n; k++) this.add(w);
    this.synced = want;
  };
  Nuvem.prototype.size = function () {
    const r = this.cv.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const dp = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(r.width * dp), h = Math.round(r.height * dp);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; this.dirty = true; }
    this.dpr = dp; return true;
  };
  Nuvem.prototype.docTarget = function (words, doc, now, dp) {
    const prev = this.docGesture;
    if (prev && now < prev.until) {
      const item = words.find(entry => entry.w.key === prev.key);
      const line = item && pointAt(item, gestures[prev.index], doc, dp);
      if (line) return { item, line, pulse: clamp((now - prev.from) / 550, 0, 1) };
      if (now - prev.from < 950) return null;
    }
    for (let offset = 1; offset <= gestures.length; offset++) {
      const index = ((prev?.index ?? -1) + offset) % gestures.length, gesture = gestures[index];
      let best = null;
      for (const item of words) {
        const line = pointAt(item, gesture, doc, dp);
        if (!line) continue;
        const score = line.score + (item.w.key === prev?.key ? 100 * dp : 0);
        if (!best || score < best.score) best = { item, line, score };
      }
      if (!best) continue;
      doc.element.dataset.pose = gesture.pose;
      this.docGesture = { index, key: best.item.w.key, from: now, until: now + 2800 };
      return { ...best, pulse: 0 };
    }
    return null;
  };
  Nuvem.prototype.frame = function (now) {
    if (document.hidden || this.suspended) { this.at = now; return; }
    if (now - this.at < 1000 / 30) return;
    const dt = Math.min(.1, (now - this.at) / 1000); this.at = now;
    if (!this.size()) return;
    const still = motion.matches;
    if (still && !this.dirty && still === this.still) return;
    this.still = still;
    const cv = this.cv, c = cv.getContext('2d'), W = cv.width, H = cv.height, dp = this.dpr || 1;
    if (this.rankDirty) { this.ranked = this.words.slice().sort((a, b) => b.c - a.c).slice(0, 100); this.rankDirty = false; }
    this.dirty = false;
    c.clearRect(0, 0, W, H);
    if (!still) this.rot += .24 * dt;
    const R = Math.min(W, H) * (this.o.radius || .32), cx = W / 2, cy = H * (this.o.cy || .44), f = Math.min(W, H) * .9, cs = Math.cos(this.rot), sn = Math.sin(this.rot);
    const ax = 1.25 * (this.o.wide ? Math.max(1, Math.min(2.2, W / H * .8)) : 1); // caixas largas: a nuvem se espalha na horizontal
    const proj = p => { const x = p.x * cs - p.z * sn, z = p.x * sn + p.z * cs, y = p.y * .8, s = f / (f + z * R * 1.2); return { x: cx + x * R * ax * s, y: cy + y * R * 1.15 * s, s, z }; };
    const pp = this.parts.map(proj); c.fillStyle = '#7df9ff';
    pp.forEach(p => { c.globalAlpha = .25 + .5 * (1 - p.z) / 2; c.fillRect(p.x, p.y, 1.6 * dp * p.s, 1.6 * dp * p.s); });
    c.globalAlpha = 1; c.lineWidth = dp; c.strokeStyle = 'rgba(34,211,238,.12)';
    for (let i = 0; i < pp.length; i += 3) for (let j = i + 1; j < pp.length; j += 7) { const dx = pp[i].x - pp[j].x, dy = pp[i].y - pp[j].y; if (dx * dx + dy * dy < (60 * dp) ** 2) { c.beginPath(); c.moveTo(pp[i].x, pp[i].y); c.lineTo(pp[j].x, pp[j].y); c.stroke(); } }
    const mx = Math.max(1, this.ranked[0] ? this.ranked[0].c : 1);
    const doc = this.o.doc && !this.dim ? docBounds(this.o.doc, cv, dp) : null;
    const words = this.ranked.map(w => {
      const p = proj(w);
      w.born = still ? 1 : Math.min(1, w.born + 3 * dt); w.pulse = still ? 0 : Math.max(0, w.pulse - 1.2 * dt);
      const fontSize = (11 + 15 * (w.c / mx) + w.pulse * 8) * dp * p.s * Math.min(1.4, Math.max(.75, W / (1000 * dp))) * (w.t.length > 16 ? .8 : 1) * (this.o.scale || 1);
      const size = doc ? Math.min(fontSize, H * .09) : fontSize;
      const font = `800 ${size}px Inter,"Segoe UI",Arial`;
      c.font = font;
      // Sem o Doc: a palavra da frente pode crescer bastante com a perspectiva. Limita o tamanho e mantém o texto
      // inteiro dentro da caixa (antes, com poucas respostas, a palavra de cima saía cortada na borda).
      if (!doc) {
        const sz = Math.min(fontSize, H * .17), f2 = sz < fontSize ? `800 ${sz}px Inter,"Segoe UI",Arial` : font;
        if (f2 !== font) c.font = f2;
        const wd = Math.min(c.measureText(w.t).width, W * .9), gap = 8 * dp;
        return { w, p, font: f2, width: wd, x: clamp(p.x, wd / 2 + gap, W - wd / 2 - gap), y: clamp(p.y, sz * .6 + gap, H - sz * .6 - gap) };
      }
      const width = Math.min(c.measureText(w.t).width, W * .42);
      return { w, p, font, width, size, ...avoidDoc(p, w, width, size, doc, W, H, dp) };
    });
    const active = doc && !still ? this.docTarget(words, doc, now, dp) : null;
    if (active) drawGesture(c, active.line, active.pulse, dp);
    if (doc && still) doc.element.dataset.pose = 'right';
    if (!doc || still) this.docGesture = null;
    words.sort((a, b) => b.p.z - a.p.z).forEach(item => {
      const { w, p, font, x, y, width } = item;
      const highlight = item === active?.item ? active.pulse : 0;
      c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
      const alpha = w.born * (.45 + .55 * (1 - p.z) / 2) * (this.dim ? .35 : 1);
      c.globalAlpha = alpha + (1 - alpha) * highlight;
      c.shadowColor = w.col; c.shadowBlur = (18 + 10 * highlight) * dp;
      c.fillStyle = highlight > .45 ? '#fff2c1' : w.col;
      c.fillText(w.t, x, y, width);
      c.shadowBlur = 0;
    });
    c.globalAlpha = 1;
    if (!this.words.length) { c.fillStyle = '#a9a3d9'; c.font = `700 ${18 * dp}px "Share Tech Mono",Consolas,monospace`; c.textAlign = 'center'; c.fillText(this.o.empty || 'WAITING FOR TRANSMISSIONS FROM CYBERSPACE...', W / 2, H * (doc ? .88 : .44)); }
    if (!still && this.words.some(w => w.pulse > 0 || w.born < 1)) this.dirty = true;
  };
  window.NuvemDePalavras = Nuvem;
})();
