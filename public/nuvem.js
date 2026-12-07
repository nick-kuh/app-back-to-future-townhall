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
  const POSES = [{ id: 'right', angle: 0 }, { id: 'left', angle: Math.PI }, { id: 'up', angle: -Math.PI / 2 }];
  const motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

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
  // Projeta a órbita fora do quadro do Doc e mantém cada palavra inteira no telão.
  function orbitPosition(p, orbit, canvas, textWidth, fontSize, dp) {
    const { x, y, halfWidth, halfHeight } = orbit;
    const padding = 12 * dp, textX = textWidth / 2, textY = fontSize / 2;
    const dx = Math.cos(p.angle) * Math.max(1, Math.min(x, canvas.width - x) - textX - padding);
    const dy = Math.sin(p.angle) * Math.max(1, Math.min(y, canvas.height - y) - textY - padding);
    const clearX = (halfWidth + textX + padding) / Math.abs(dx);
    const clearY = (halfHeight + textY + padding) / Math.abs(dy);
    const inner = Math.min(1, clearX, clearY);
    const radius = inner + (1 - inner) * p.lane;
    return { x: x + dx * radius, y: y + dy * radius };
  }
  Nuvem.prototype.frame = function (now) {
    if (document.hidden) { this.at = now; return; }
    if (now - this.at < 1000 / 30) return;
    const dt = Math.min(.1, (now - this.at) / 1000); this.at = now;
    if (!this.size()) return;
    const still = motion.matches;
    if (still && !this.dirty && this.still === still) return;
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
    const portal = this.o.portal;
    let orbit = null;
    if (portal && !this.dim && portal.offsetWidth) {
      const rect = portal.getBoundingClientRect(), bounds = cv.getBoundingClientRect();
      this.poseTime = still ? 0 : (this.poseTime || 0) + dt;
      const pose = POSES[Math.floor(this.poseTime / 3.2) % POSES.length];
      if (portal.dataset.direction !== pose.id) portal.dataset.direction = pose.id;
      orbit = { x: (rect.left - bounds.left + rect.width / 2) * dp, y: (rect.top - bounds.top + rect.height / 2) * dp,
        halfWidth: rect.width * dp / 2, halfHeight: rect.height * dp / 2, angle: pose.angle };
    }
    const projectWord = (word, index) => {
      if (!orbit) return proj(word);
      const angle = index * 2.399963 + this.rot, depth = Math.sin(angle);
      return { angle, z: -depth, s: 1 + depth * .18, lane: .25 + .68 * ((index * .618034) % 1) };
    };
    const words = this.ranked.map((w, index) => ({ w, p: projectWord(w, index) }));
    const focus = orbit && words.reduce((best, word) =>
      !best || Math.cos(word.p.angle - orbit.angle) > Math.cos(best.p.angle - orbit.angle) ? word : best, null);
    const scale = (this.o.scale || 1) * (orbit ? .65 : 1);
    words.sort((a, b) => b.p.z - a.p.z).forEach(item => {
      const { w, p } = item;
      w.born = still ? 1 : Math.min(1, w.born + 3 * dt); w.pulse = still ? 0 : Math.max(0, w.pulse - 1.2 * dt);
      const size = (11 + 15 * (w.c / mx) + w.pulse * 8) * dp * p.s * Math.min(1.4, Math.max(.75, W / (1000 * dp))) * (w.t.length > 16 ? .8 : 1) * scale;
      c.font = `800 ${size}px Inter,"Segoe UI",Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const pointing = item === focus ? Math.max(0, Math.cos(p.angle - orbit.angle)) : 0;
      const alpha = w.born * (.45 + .55 * (1 - p.z) / 2) * (this.dim ? .35 : 1);
      c.globalAlpha = alpha + (1 - alpha) * pointing;
      c.shadowColor = w.col; c.shadowBlur = (18 + 10 * pointing) * dp;
      c.fillStyle = pointing > .8 ? '#fff5ca' : w.col;
      if (orbit) {
        const width = Math.min(c.measureText(w.t).width, W * .24);
        const pos = orbitPosition(p, orbit, cv, width, size, dp);
        c.fillText(w.t, pos.x, pos.y, width);
      } else c.fillText(w.t, p.x, p.y);
      c.shadowBlur = 0;
    });
    c.globalAlpha = 1;
    if (!this.words.length) {
      c.fillStyle = '#a9a3d9'; c.font = `700 ${18 * dp}px "Share Tech Mono",Consolas,monospace`; c.textAlign = 'center';
      c.fillText(this.o.empty || 'AGUARDANDO TRANSMISSÕES DO CIBERESPAÇO...', W / 2, H * (orbit ? .92 : .44), W * .92);
    }
    if (!still && this.words.some(w => w.pulse > 0 || w.born < 1)) this.dirty = true;
  };
  window.NuvemDePalavras = Nuvem;
})();
