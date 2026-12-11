/* Plano B: cópia de public/cabine.js (endereços ajustados pelo scripts/plano-b/montar.js) */
/* ===== Créditos dentro do DeLorean =====
 * O último passo do roteiro (créditos e feedback) acontece dentro do carro: a porta se abre, a câmera entra na cabine
 * (public/img/delorean-cabine.jpg), o painel liga (circuitos do tempo, Flux Capacitor), a tela multimídia sobe do console e,
 * quando o velocímetro bate 88 MPH, o vídeo "Wrapped" começa a tocar nela. Os créditos rolam num holograma à direita, o
 * para-brisa mostra a viagem no tempo e as frases finais passam no canto de baixo.
 *
 * Tudo é posicionado em % da imagem da cabine (2000×1116), que cobre a tela inteira. Sem bibliotecas.
 *
 *   Cabine.html(state)              → o HTML da cena (state = o estado público do servidor)
 *   Cabine.mount(scene, state, { people, onLines, duck, offset, hold })   → liga a cena · Cabine.unmount()
 */
window.Cabine = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sfx = (...a) => { if (window.Trilha) Trilha.sfx(...a); };
  let root = null, timers = [], raf = 0, hooks = {}, speed = 0, arrived = false;
  const later = (ms, fn) => { const t = setTimeout(fn, Math.max(0, ms)); timers.push(t); return t; };
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.push(t); return t; };
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], pad = n => String(n).padStart(2, '0');
  const led = d => `${MONTHS[d.getMonth()]} ${pad(d.getDate())} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  // luzes do painel que piscam por cima da imagem (posição em % da imagem; cor)
  const LEDS = [[20.3, 36.3, '#39ff6a'], [20.3, 37.9, '#39ff6a'], [20.3, 39.6, '#ffb000'], [20.3, 41.3, '#ffd21f'], [23, 27.6, '#ff3b30'], [24.1, 27.6, '#ff3b30'], [25.2, 27.6, '#39ff6a'],
    [33.6, 28.4, '#ff3b30'], [34.9, 28.4, '#39ff6a'], [36.2, 28.4, '#ffd21f'], [46, 32.7, '#ffb000'], [91, 38, '#39ff6a'], [91, 40.8, '#ffd21f'], [91, 43.6, '#ff3b30'],
    [82, 45.4, '#ffb000'], [84.2, 45.4, '#ff3b30'], [86.4, 45.4, '#39ff6a'], [88.5, 45.4, '#ffb000']];

  // Os créditos: os blocos do deck (produtores, frentes, agradecimentos) e, em seguida, o elenco: todos os nomes do check-in
  function roll(c, names) {
    const blocos = c.blocos || [], dur = Math.max(50, (names.length + blocos.reduce((n, x) => n + 1 + x.l.length, 0)) * 2.1);
    return `<div class="cab-roll" style="--dur:${dur}s">${c.titulo ? `<div class="t">${esc(c.titulo)}</div><div class="s">${esc(c.sub || '')}</div>` : ''}
      ${blocos.map(x => `<div class="h">${esc(x.h)}</div>${x.l.map(n => `<div>${esc(n)}</div>`).join('')}`).join('')}
      ${names.length ? `<div class="h">CAST · TIME TRAVELERS</div>${names.map(n => `<div>${esc(n)}</div>`).join('')}` : ''}
      <div class="h">DIRECTED BY · DOC BROWN</div><div>Hill Valley, 1985</div>
      ${c.fim ? `<div class="end">${esc(c.fim)}</div><div class="s">${esc(c.fimSub || '')}</div>` : ''}</div>`;
  }

  function html(st) {
    const c = st.creditos || {}, ev = st.event || {}, fb = (st.feedback || {}).count || 0;
    return `<div class="cab" id="cab">
      <div class="cab-view"><div class="cab-shake"><div class="cab-img">
        <img src="../public/img/delorean-cabine.jpg" alt="" draggable="false">
        <canvas class="cab-warp" id="cabWarp"></canvas><div class="cab-zap" id="cabZap"></div>
        ${LEDS.map(([x, y, col], i) => `<i class="cab-led" style="left:${x}%;top:${y}%;--c:${col};--d:${(i * 0.37) % 2.3}s;--t:${1.1 + (i * 0.53) % 1.7}s"></i>`).join('')}
        <div class="cab-tc r"><b>JAN 01 2027 00:00</b></div><div class="cab-tc g"><b id="cabNow"></b></div><div class="cab-tc a"><b>JAN 01 2026 00:00</b></div>
        <div class="cab-flux"></div><div class="cab-spill"></div>
        <div class="cab-speed" id="cabSpeed"><small>TIME CIRCUITS ON</small><div><b id="cabMph">00</b><span>MPH</span></div><i><u id="cabBar"></u></i></div>
        <div class="cab-beam"></div>
        <div class="cab-holo" id="cabHolo"><div class="cab-holo-h"><span>◈ END CREDITS</span><em>FLUX PROJECTION</em></div><div class="cab-holo-b" id="cabCredits">${roll(c, [])}</div></div>
        <div class="cab-neck"></div>
        <div class="cab-unit" id="cabUnit">
          <div class="cab-unit-top"><span class="dot"></span><b>FLUX·OS</b><em>DEST <i>2027</i></em><em>PRES <i>2026</i></em><span class="sig"><i></i><i></i><i></i><i></i></span></div>
          <div class="cab-screen">
            ${c.video ? `<video id="cabVideo" src="${esc(c.video)}" playsinline loop preload="auto"></video>` : ''}
            <div class="cab-boot" id="cabBoot"><div class="logo"><span class="bttf">${esc(c.videoTitulo || 'Wrapped 2026')}</span></div><small id="cabBootTx">FLUX·OS v20.27 · BOOTING</small><i><u></u></i><em>CDIO HC + BPC · LATAM</em></div>
            <div class="cab-glare"></div>
          </div>
          <div class="cab-unit-foot"><span class="eq"><i></i><i></i><i></i><i></i><i></i></span><b>NOW PLAYING</b><em>${esc(c.videoTitulo || 'Wrapped 2026')}</em></div>
        </div>
        <div class="cab-end">
          <div class="fin" id="fin"><div class="a"><span class="bttf" id="finA">END OF THE JOURNEY</span></div><div class="b" id="finB"></div></div>
          ${ev.closingText ? `<p class="cab-tx">${esc(ev.closingText)}</p>` : ''}
          <div class="fbcall"><span>📱</span><b>ONE LAST THING: HOW WAS THE TOWNHALL?</b><i>Answer on your phone · <em id="fbCount">${fb}</em> answers so far</i></div>
        </div>
      </div></div></div>
      <div class="cab-vig"></div>
      <div class="cab-door" id="cabDoor"><div class="win"></div><div class="seam"></div><div class="handle"></div><div class="plate">CDIO TIME MACHINE · HOP IN</div></div>
    </div>`;
  }

  /* ---------- o para-brisa: estrelas que viram riscos conforme a velocidade sobe ---------- */
  function warp(cv) {
    const g = cv.getContext('2d'); let W = 0, H = 0, last = performance.now();
    const size = () => { const r = cv.getBoundingClientRect(); W = cv.width = Math.max(2, Math.round(r.width)); H = cv.height = Math.max(2, Math.round(r.height)); };
    size(); window.addEventListener('resize', size); timers.push({ off: () => window.removeEventListener('resize', size) });
    const COL = ['210,235,255', '210,235,255', '210,235,255', '46,230,214', '255,170,60'];
    const P = Array.from({ length: 150 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random(), v: .25 + Math.random() * .9, c: COL[Math.floor(Math.random() * COL.length)], w: .6 + Math.random() * 1.6 }));
    const frame = now => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      if (document.hidden || !W) return;
      const s = speed / 88, vx = W * .52, vy = H * .64;
      g.clearRect(0, 0, W, H); g.lineCap = 'round';
      for (const p of P) {
        p.r += p.v * (.006 + s * s * 1.5) * dt;
        if (p.r > 1) { p.r = .02 + Math.random() * .1; p.a = Math.random() * Math.PI * 2; }
        const len = (.002 + s * s * .2) * (.3 + p.r), cx = Math.cos(p.a) * W * .8, cy = Math.sin(p.a) * H * 1.5;
        const x1 = vx + cx * p.r, y1 = vy + cy * p.r, x0 = vx + cx * Math.max(0, p.r - len), y0 = vy + cy * Math.max(0, p.r - len);
        g.strokeStyle = `rgba(${p.c},${Math.min(1, .25 + p.r * 1.4) * (s > .05 ? 1 : .5 + .5 * Math.sin(now / 400 + p.a * 9))})`;
        g.lineWidth = p.w * (1 + s * 1.4);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 + .01, y1 + .01); g.stroke();
      }
      if (arrived) { // depois dos 88 MPH: o túnel do tempo pulsa no ponto de fuga
        const k = .5 + .5 * Math.sin(now / 260), gr = g.createRadialGradient(vx, vy, 0, vx, vy, W * .34);
        gr.addColorStop(0, `rgba(190,235,255,${.34 + k * .18})`); gr.addColorStop(.4, `rgba(46,230,214,${.1 + k * .06})`); gr.addColorStop(1, 'rgba(46,230,214,0)');
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
    };
    raf = requestAnimationFrame(frame);
  }
  // um raio lá fora: o para-brisa acende e a cabine inteira clareia por um instante
  function zap(strong) {
    if (!root) return;
    const z = $('#cabZap', root); if (!z) return;
    z.classList.remove('on'); root.classList.remove('zap'); void z.offsetWidth; z.classList.add('on'); root.classList.add('zap');
    later(strong ? 900 : 500, () => { if (root) root.classList.remove('zap'); });
  }

  function mount(scene, st, h = {}) {
    unmount();
    root = $('#cab', scene); if (!root) return;
    hooks = h; speed = 0; arrived = false;
    document.body.classList.add('cab-on');
    const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const video = $('#cabVideo', root), mph = $('#cabMph', root), bar = $('#cabBar', root), nowEl = $('#cabNow', root);
    const clock = () => { if (nowEl) nowEl.textContent = led(new Date(Date.now() + (hooks.offset ? hooks.offset() : 0))); };
    clock(); every(15000, clock);
    warp($('#cabWarp', root));
    if (hooks.people) hooks.people().then(names => { const el = root && $('#cabCredits', root); if (el && names && names.length) el.innerHTML = roll(st.creditos || {}, names); });

    // o vídeo: começa com som (o telão já foi clicado); se o navegador recusar, toca mudo e o próximo clique liga o som
    const play = () => {
      if (!video) return;
      root.classList.add('playing');
      video.play().catch(() => { video.muted = true; root.classList.add('muted'); video.play().catch(() => {}); });
    };
    if (video) {
      video.addEventListener('play', () => { root.classList.add('playing'); if (hooks.duck) hooks.duck(true); });
      video.addEventListener('pause', () => { root.classList.remove('playing'); if (hooks.duck) hooks.duck(false); });
      video.addEventListener('error', () => { root.classList.add('novideo'); });
      const unmute = () => { if (video.muted) { video.muted = false; root.classList.remove('muted'); } };
      document.addEventListener('pointerdown', unmute); document.addEventListener('keydown', unmute);
      timers.push({ off: () => { document.removeEventListener('pointerdown', unmute); document.removeEventListener('keydown', unmute); } });
      $('#cabUnit', root).addEventListener('click', () => { if (!arrived) return; if (video.paused) play(); else video.pause(); }); // clique na tela multimídia: pausa / continua
    }
    // a chegada aos 88 MPH: o raio, o salto no tempo e o vídeo começa
    const arrive = quiet => {
      if (arrived || !root) return; arrived = true; speed = 88;
      mph.textContent = '88'; bar.style.width = '100%'; root.classList.add('s88');
      if (!quiet) { zap(true); sfx('thunder'); sfx('warp', 1.2); }
      later(quiet ? 0 : 500, play);
      every(9000, () => { if (root && !document.hidden && Math.random() < .55) zap(false); });   // raios de vez em quando (sem som: o vídeo está tocando)
    };
    // linha do tempo da entrada (ms): porta · câmera · painel liga · a tela sobe · 88 MPH
    const T = reduced ? { door: 0, power: 100, unit: 200, holo: 300, lines: 300, climb: 400, arrive: 600 } : { door: 350, power: 2500, unit: 4300, holo: 5300, lines: 5600, climb: 3900, arrive: 7300 };
    if (reduced) root.classList.add('still');
    // (se o bloco entrou com a transição do filme, a porta só abre quando ela sai da frente)
    const start = () => {
      if (!root) return;
      if (hooks.hold && hooks.hold()) return later(150, start);
      later(T.door, () => { root.classList.add('open'); sfx('whoosh'); });
      later(T.power, () => { root.classList.add('power'); sfx('key'); later(180, () => sfx('key')); later(360, () => sfx('key')); later(700, () => sfx('hum')); });
      later(T.unit, () => { root.classList.add('unit'); sfx('whoosh'); later(900, () => sfx('blip')); });
      later(T.holo, () => { root.classList.add('holo'); sfx('reveal'); });
      later(T.lines, () => { root.classList.add('lines'); if (hooks.onLines) hooks.onLines(); });
      later(T.climb, () => {
        const t0 = performance.now(), dur = T.arrive - T.climb;
        const iv = every(60, () => {
          const p = Math.min(1, (performance.now() - t0) / dur); speed = 88 * p * p;
          mph.textContent = pad(Math.floor(speed)); bar.style.width = Math.round(p * p * 100) + '%';
          if (p >= 1) { clearInterval(iv); arrive(false); }
        });
      });
    };
    start();
  }
  function unmount() {
    cancelAnimationFrame(raf); raf = 0;
    for (const t of timers) { if (t && t.off) t.off(); else { clearTimeout(t); clearInterval(t); } }
    timers = [];
    if (root) { const v = $('#cabVideo', root); if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* segue */ } } if (hooks.duck) hooks.duck(false); }
    root = null; hooks = {}; speed = 0; arrived = false;
    document.body.classList.remove('cab-on');
  }
  return { html, mount, unmount };
})();
