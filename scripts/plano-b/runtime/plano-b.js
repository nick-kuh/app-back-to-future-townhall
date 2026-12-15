/* Plano B · o "servidor" de mentira do telão offline.
 *
 * Entra no lugar de /socket.io/socket.io.js. O telão (os mesmos arquivos do public/, só com os endereços ajustados) acha que
 * está conectado: recebe os estados gravados do evento (dados/gravacao.js), um de cada vez, e manda as teclas do passador,
 * o fim dos vídeos e os comandos das cenas para cá, como mandaria para o servidor.
 *
 *   → / PageDown / espaço / ↓   próximo (o mesmo passo que o Painel do Doc daria)
 *   ← / PageUp / ↑ / Backspace  voltar
 *   End                          pula para o próximo bloco do roteiro
 *   Home                         volta para o começo do bloco que está no ar
 *   M                            lista dos blocos (clique para ir)
 *   B ou .   tela preta · F ou F5   tela cheia · Esc   pula a transição  (essas o próprio telão já faz)
 *
 * Os horários gravados (início de vídeo, fim de cronômetro…) são trazidos para o relógio de agora: cada horário ganha, na
 * primeira vez que aparece, a diferença entre a hora em que a tela foi mostrada e a hora em que foi gravada. Cronômetros e
 * vídeos continuam de onde estavam quando a tela muda e recomeçam quando se volta. */
(function () {
  'use strict';
  const PB = window.PLANO_B;
  if (!PB || !PB.frames || !PB.frames.length) { document.title = 'Plano B: faltam os dados (dados/gravacao.js)'; return; }
  const F = PB.frames, N = F.length;
  const ORIGIN = PB.origem || 'https://townhall-de-volta-ao-futuro.onrender.com';
  const T_MIN = PB.gravacao.inicio - 2 * 86400e3, T_MAX = PB.gravacao.fim + 2 * 86400e3;
  const log = (...a) => { try { console.log('[plano B]', ...a); } catch { /* sem console */ } };

  /* ---------- fotos (abertas aqui, com a chave; nada sai deste computador: ver fotos.js) ---------- */
  const FOTO = new Map();      // id da pessoa → blob: URL
  let fotosProntas = false;

  /* ---------- relógio: horários gravados → agora ---------- */
  const MAP = new Map(); let D = 0;
  const ts = v => { let m = MAP.get(v); if (m === undefined) { m = v + D; MAP.set(v, m); } return m; };
  function conv(x) {
    if (typeof x === 'number') return x > T_MIN && x < T_MAX && Number.isInteger(x) ? ts(x) : x;
    if (typeof x === 'string') {
      if (x.startsWith('/api/photo/')) { const id = parseInt(x.slice(11), 10); return FOTO.get(id) || null; }
      return x;
    }
    if (Array.isArray(x)) return x.map(conv);
    if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = conv(x[k]); return o; }
    return x;
  }
  // o "pular" do Reconhecimento (→ durante o sorteio ou o vídeo do vencedor) é um contador no servidor: o telão age quando ele
  // muda. Aqui ele é contado ao vivo, por cima da tela gravada (zera quando a tela muda: o telão só age com o contador subindo)
  let pularN = 0;
  const stateOf = i => {
    const s = conv(F[i].s); s.now = Date.now();
    if (pularN && s.cena && s.cena.live) s.cena.live.pular = (s.cena.live.pular || 0) + pularN;
    return s;
  };

  /* ---------- o socket de mentira ---------- */
  const handlers = new Map(), anyH = [];
  const sock = {
    connected: false, id: 'plano-b', io: { opts: {} },
    on(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, []); handlers.get(ev).push(fn); return sock; },
    off(ev, fn) { const l = handlers.get(ev); if (l) handlers.set(ev, fn ? l.filter(f => f !== fn) : []); return sock; },
    once(ev, fn) { const w = (...a) => { sock.off(ev, w); fn(...a); }; return sock.on(ev, w); },
    onAny(fn) { anyH.push(fn); return sock; },
    offAny() { anyH.length = 0; return sock; },
    removeAllListeners() { handlers.clear(); return sock; },
    connect() { if (!sock.connected) setTimeout(() => { sock.connected = true; fire('connect'); }, 30); return sock; },
    disconnect() { if (sock.connected) { sock.connected = false; fire('disconnect', 'io client disconnect'); } return sock; },
    close() { return sock.disconnect(); },
    emit(ev, ...args) {
      const cb = typeof args[args.length - 1] === 'function' ? args.pop() : null, data = args[0];
      try { onEmit(ev, data, cb); } catch (e) { log('erro', ev, e); }
      return sock;
    },
    volatile: null, timeout() { return sock; },
  };
  sock.volatile = sock;
  function fire(ev, ...a) { for (const f of anyH) { try { f(ev, ...a); } catch (e) { log(e); } } for (const f of (handlers.get(ev) || []).slice()) { try { f(...a); } catch (e) { log(e); } } }
  window.io = function () { setTimeout(() => sock.connect(), 0); return sock; };
  window.io.connect = window.io;

  /* ---------- a reprodução ---------- */
  let pos = -1, timer = null, armed = null, started = false, holdFrames = false, rapido = false;
  const stepId = i => (F[i] && F[i].step) || '';
  // pontos de parada da navegação: cada tecla gravada e cada começo de passo do roteiro
  const anchor = i => i === 0 || F[i].tr.k === 'key' || stepId(i) !== stepId(i - 1);
  const anchorAt = i => { while (i > 0 && !anchor(i)) i--; return Math.max(0, i); };
  const stepStart = id => F.findIndex(f => f.step === id);
  const titleOf = id => { const st = (PB.passos || []).find(x => x.id === id); return st ? st.titulo : id; };
  const hud = (msg, err) => { if (msg) fire('remote:ack', { msg, err: !!err }); };

  function show(i, why) {
    if (i < 0 || i >= N) return;
    clearTimeout(timer); timer = null; armed = null; pularN = 0; rapido = false;
    pos = i; D = Date.now() - F[i].t;
    if (sock.connected) fire('state', stateOf(i));
    log(`${i + 1}/${N}`, F[i].step, F[i].tr.k, why || '');
    try { sessionStorage.setItem('planoB.pos', String(i)); } catch { /* sem armazenamento */ }
    schedule();
    menuSync();
  }
  function schedule() {
    clearTimeout(timer); timer = null;
    const j = pos + 1; if (j >= N || holdFrames) return;
    const tr = F[j].tr;
    if (tr.k === 'timer') timer = setTimeout(() => show(j, 'tempo'), Math.max(0, tr.dt));
    else if (tr.k === 'auto') timer = setTimeout(() => show(j, 'cronômetro'), Math.max(0, ts(tr.at) - Date.now()));
  }
  function next() {
    const j = pos + 1;
    if (j >= N) return hud('✔ Último passo do roteiro');
    const tr = F[j].tr, now = Date.now();
    // como no Painel do Doc: pular um vídeo/uma espera em andamento ou trocar de bloco por cima de uma espera pede dois toques
    const needArm = !!tr.arm || tr.k === 'emit';
    if (needArm && !(armed && armed.j === j && now - armed.at < 4000)) {
      armed = { j, at: now };
      const same = stepId(j) === stepId(pos);
      return hud(tr.arm || (same && tr.ev === 'cena:fim' ? 'Aperte ▶ de novo para pular o vídeo' : same ? 'Aperte ▶ de novo para seguir' : `Aperte ▶ de novo para ir para: ${titleOf(F[j].step)}`));
    }
    armed = null; if (MAP.size > 5000) MAP.clear();
    const msg = tr.hud || (stepId(j) !== stepId(j - 1) ? `▶ ${titleOf(F[j].step)}` : '');
    show(j, 'tecla'); hud(msg);
  }
  function prev() {
    const here = anchorAt(pos), target = anchorAt(Math.max(0, here - 1)), now = Date.now();
    if (pos <= 0) return hud('Este é o começo do roteiro');
    const crosses = stepId(target) !== stepId(pos);
    if (crosses && !(armed && armed.back === target && now - armed.at < 4000)) {
      armed = { back: target, at: now };
      return hud(`Aperte ◀ de novo para voltar para: ${titleOf(F[target].step)}`);
    }
    MAP.clear(); show(target, 'voltar');
    hud(`◀ ${crosses ? titleOf(F[target].step) : 'voltar'}`);
  }
  function jumpStep(dir) {
    const ids = (PB.passos || []).map(x => x.id).filter(id => stepStart(id) >= 0), cur = ids.indexOf(stepId(pos));
    const id = ids[dir > 0 ? cur + 1 : Math.max(0, cur)]; if (!id) return hud('✔ Último passo do roteiro');
    MAP.clear(); show(stepStart(id), dir > 0 ? 'próximo bloco' : 'começo do bloco'); hud(`${dir > 0 ? '⏭' : '⏮'} ${titleOf(id)}`);
  }
  // o que o telão manda para o "servidor"
  function onEmit(ev, data, cb) {
    if (ev === 'hello') {
      if (pos < 0) { const s = PB.inicio ? stepStart(PB.inicio) : -1; pos = s >= 0 ? s : 0; D = Date.now() - F[pos].t; }
      const st = stateOf(pos);
      if (cb) setTimeout(() => cb({ ok: true, state: st, now: Date.now(), master: true }), 0);
      if (started) setTimeout(schedule, 0);
      return;
    }
    if (ev === 'telao:key') { if (!started) return; return data && data.k === 'prev' ? prev() : next(); }
    if (ev === 'cena:fim' || ev === 'cena:cmd') {
      if (!started) return;
      // Reconhecimento, → do passador: o servidor conta o pedido (o telão faz o raio cair já / pula do vídeo para a carta e o
      // cartaz) e, no sorteio, revela o vencedor 1 s depois (uma vez só)
      if (ev === 'cena:cmd' && data && data.kind === 'reconhecimento' && data.action === 'pular') {
        pularN++; fire('state', stateOf(pos));
        const live = F[pos].s.cena && F[pos].s.cena.live;
        if (live && live.passo === 'sorteio' && !rapido && F[pos + 1] && F[pos + 1].tr.k === 'timer') {
          rapido = true; clearTimeout(timer); timer = setTimeout(() => show(pos + 1, 'pular'), 1000);
        }
        return;
      }
      const want = f => f.tr.k === 'emit' && f.tr.ev === ev && (f.tr.kind || '') === ((data && data.kind) || '') && (f.tr.action || '') === ((data && data.action) || '');
      for (let j = pos + 1; j < N && j <= pos + 60; j++) {
        if (want(F[j])) { show(j, `${ev} ${data && (data.action || data.kind) || ''}`); return; }
        if (F[j].tr.k === 'key' || stepId(j) !== stepId(pos)) break;
      }
      return;
    }
    // telao:status, spotify:need, admin:… : ninguém escuta no plano B
  }

  /* ---------- as APIs que o telão consulta ---------- */
  const realFetch = window.fetch ? window.fetch.bind(window) : null;
  const H = PB.http || {};
  function apiBody(p) {
    const u = new URL(p, 'http://x'), key = u.pathname, list = H[key + u.search] || H[key];
    if (key === '/api/sucesso/screen' || key.startsWith('/api/sucesso/screen')) {
      const rec = pick(list); const o = rec ? conv(rec) : { presentation: null };
      return Object.assign(o, { authenticated: true, master: true, now: Date.now() });
    }
    const rec = pick(list);
    if (rec !== undefined) return conv(rec);
    return { ok: true };
  }
  function pick(list) { // a resposta gravada mais recente até o momento da tela que está no ar
    if (!list || !list.length) return undefined;
    const t = pos >= 0 ? F[pos].t : 0; let best = list[0];
    for (const r of list) { if (r.t <= t + 1500) best = r; else break; }
    return best.b;
  }
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (/^\/api\//.test(url)) {
      const body = JSON.stringify(apiBody(url));
      return Promise.resolve(new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    if (/^(file:|\/[^/])/.test(url) || url.startsWith('/') ) return Promise.reject(new TypeError('offline'));
    return realFetch ? realFetch(input, init) : Promise.reject(new TypeError('offline'));
  };

  /* ---------- a Estratégia 2027 entra pelo srcdoc (assim o telão consegue mexer nela, como faz no servidor) ---------- */
  const ifrSrc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
  Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
    configurable: true, enumerable: true,
    get() { return ifrSrc.get.call(this); },
    set(v) {
      if (/estrategia-2027\.html/.test(String(v)) && typeof window.PLANO_B_ESTRATEGIA === 'string') { this.removeAttribute('src'); this.srcdoc = window.PLANO_B_ESTRATEGIA; return; }
      ifrSrc.set.call(this, v);
    },
  });

  /* ---------- tela de entrada: o primeiro toque libera som e vídeo (não avança) ---------- */
  function overlay() {
    const o = document.createElement('div'); o.id = 'pbStart';
    o.innerHTML = `<style>
      #pbStart{position:fixed;inset:0;z-index:2147483000;background:rgba(5,3,14,.93);display:grid;place-items:center;font:16px/1.45 Inter,system-ui,sans-serif;color:#e9e4ff;cursor:pointer}
      #pbStart .bx{max-width:760px;padding:34px 40px;border:1px solid #3a2f66;border-radius:18px;background:#0e0a22;box-shadow:0 30px 80px #000a;text-align:center}
      #pbStart h1{margin:0 0 6px;font:900 34px Orbitron,Inter,sans-serif;letter-spacing:.06em;color:#ffd21f}
      #pbStart .st{font:700 20px Inter,sans-serif;color:#7fe7ff;margin:4px 0 18px}
      #pbStart p{margin:8px 0;color:#c9c0ee}
      #pbStart kbd{display:inline-block;min-width:22px;padding:2px 7px;margin:0 2px;border:1px solid #5b4d97;border-bottom-width:3px;border-radius:6px;background:#1a1438;font:700 13px 'Share Tech Mono',monospace;color:#fff}
      #pbStart .go{margin-top:20px;display:inline-block;padding:12px 26px;border-radius:999px;background:#ffd21f;color:#160f00;font:800 17px Inter,sans-serif}
      #pbStart .ft{margin-top:14px;font-size:13px;color:#8d83b8}
    </style><div class="bx"><h1>${esc(PB.capa || 'PLANO B · OFFLINE')}</h1><div class="st">${esc(titleOf(stepId(pos >= 0 ? pos : Math.max(0, PB.inicio ? stepStart(PB.inicio) : 0))))}</div>
      <p><kbd>→</kbd><kbd>PgDn</kbd> próximo &nbsp; <kbd>←</kbd><kbd>PgUp</kbd> voltar &nbsp; <kbd>End</kbd> próximo bloco &nbsp; <kbd>Home</kbd> começo do bloco &nbsp; <kbd>M</kbd> blocos</p>
      <p><kbd>F</kbd> tela cheia &nbsp; <kbd>B</kbd> tela preta &nbsp; <kbd>Esc</kbd> pula a transição</p>
      <div class="go">Clique ou aperte qualquer tecla para começar</div>
      <div class="ft">${fotosMsg()} · gravado em ${esc(new Date(PB.gravacao.inicio).toLocaleString('pt-BR'))}</div></div>`;
    document.body.appendChild(o);
    const go = e => {
      if (started) return;
      e.preventDefault(); e.stopImmediatePropagation();
      started = true; o.remove();
      // destrava o áudio e os vídeos do telão (o toque de verdade acabou de acontecer)
      try { document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } catch { /* segue */ }
      if (e.type === 'keydown' && (e.key === 'f' || e.key === 'F' || e.key === 'F5')) { try { document.documentElement.requestFullscreen(); } catch { /* segue */ } }
      MAP.clear(); show(pos, 'início');
    };
    window.addEventListener('keydown', go, true);
    o.addEventListener('click', go, true);
    window.addEventListener('keydown', e => { if (started) window.removeEventListener('keydown', go, true); }, true);
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fotosMsg = () => PB.capa ? 'gravado do telão do evento' : (fotosProntas ? `fotos: ${FOTO.size} abertas` : ((() => { try { return localStorage.getItem('planoB.fotosKey'); } catch { return null; } })() ? 'abrindo as fotos…' : 'sem fotos (iniciais no lugar; a chave das fotos entra no ABRIR-AQUI.html)'));

  /* ---------- teclas extras do plano B ---------- */
  window.addEventListener('keydown', e => {
    if (!started || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'End') { e.preventDefault(); e.stopImmediatePropagation(); jumpStep(1); }
    else if (e.key === 'Home') { e.preventDefault(); e.stopImmediatePropagation(); jumpStep(0); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); e.stopImmediatePropagation(); menu(); }
  }, true);

  /* ---------- lista dos blocos ---------- */
  let menuEl = null;
  function menu(force) {
    if (menuEl && !force) { menuEl.remove(); menuEl = null; return; }
    if (!menuEl) { menuEl = document.createElement('div'); menuEl.id = 'pbMenu'; document.body.appendChild(menuEl); }
    const items = (PB.passos || []).filter(x => stepStart(x.id) >= 0);
    menuEl.innerHTML = `<style>#pbMenu{position:fixed;right:18px;top:18px;bottom:18px;width:380px;z-index:2147483001;background:#0e0a22f2;border:1px solid #3a2f66;border-radius:14px;padding:14px;overflow:auto;font:14px Inter,system-ui,sans-serif;color:#e9e4ff;box-shadow:0 20px 60px #000c}
      #pbMenu h3{margin:2px 4px 10px;font:800 15px Orbitron,Inter,sans-serif;color:#ffd21f}#pbMenu button{display:block;width:100%;text-align:left;margin:3px 0;padding:8px 10px;border:1px solid #2c2452;border-radius:9px;background:#161033;color:#e9e4ff;font:600 14px Inter,sans-serif;cursor:pointer}
      #pbMenu button.on{background:#ffd21f;color:#140d00;border-color:#ffd21f}#pbMenu small{color:#8d83b8}</style>
      <h3>BLOCOS · PLANO B</h3>${items.map((x, i) => `<button data-id="${esc(x.id)}" class="${x.id === stepId(pos) ? 'on' : ''}">${i + 1}. ${esc(x.titulo)}</button>`).join('')}<small>M fecha esta lista</small>`;
    menuEl.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { MAP.clear(); show(stepStart(b.dataset.id), 'lista'); hud(`▶ ${titleOf(b.dataset.id)}`); menu(); }));
  }
  function menuSync() { if (menuEl) menu(true); }

  window.PlanoB = { pos: () => pos, total: N, show: i => { MAP.clear(); show(i, 'teste'); }, frame: i => F[i], hold(on) { holdFrames = !!on; if (!on) schedule(); }, fotos: () => FOTO.size };
  (async () => {
    const key = (() => { try { return localStorage.getItem('planoB.fotosKey'); } catch { return null; } })();
    if (!key || !window.PLANO_B_FOTOS || !window.PlanoBFotos) return;
    try {
      const m = await PlanoBFotos.abrir(key, PB.pessoas, window.PLANO_B_FOTOS); for (const [id, u] of m) FOTO.set(id, u); fotosProntas = true;
      log('fotos abertas:', FOTO.size);
      if (started && pos >= 0 && sock.connected) fire('state', stateOf(pos)); // redesenha com as fotos
    } catch (e) { log('fotos:', e.message); }
  })();

  /* ---------- começo ---------- */
  try { const s = parseInt(sessionStorage.getItem('planoB.pos'), 10); if (!PB.inicio && s >= 0 && s < N && /[?&]continuar\b/.test(location.search)) pos = s; } catch { /* segue */ }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', overlay); else overlay();
})();
