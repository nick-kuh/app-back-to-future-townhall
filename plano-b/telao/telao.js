/* Plano B: cópia de public/telao.js (endereços ajustados pelo scripts/plano-b/montar.js) */
/* ===== Telão · segue o estado do evento (sem identidade) =====
 * O telão é em INGLÊS (as cenas do deck, o check-in, as transições e os créditos). As dinâmicas (Conexões e
 * Sucesso) continuam em português, com um aviso de que acontecem no celular. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const fmt = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const ERA_KEYS = ['presente', 'passado', 'futuro'];
  const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

  const S = { state: null, offset: 0, socket: null, key: '', people: null,
    car: null, energy: 0, checked: null, pollT: null, pollId: 0,
    // De Volta para o Sucesso em exibição
    responses: null, auth: false, drawAnswer: null, seen: new Set(), roundId: null, liveCount: null, prevPhase: null, endStage: null, endTok: 0,
    cloud: null, drawAt: null, reelT: null, revealed: false, talkDone: null,
    blk: null, trT: [], trI: null, // transição entre blocos
    master: false, sockMaster: false }; // senha mestra (modo confidencial)
  // De Volta para o Sucesso: as quatro dinâmicas (mesmas cores do painel do Lucas)
  const DYN = { d1: { n: '01', c: 'var(--cyan)' }, d2: { n: '02', c: 'var(--yellow)' }, d3: { n: '03', c: 'var(--magenta)' }, d4: { n: '04', c: 'var(--orange)' } };
  const TARGET = 20; // respostas para energia máxima (igual ao painel)
  const PHASES = { idle: 'WAITING TO START', run: 'RECEIVING ANSWERS', paused: 'ANSWERS PAUSED', done: 'ANSWERS CLOSED' };
  // o telão fala inglês: título, pergunta e roteiro de cada dinâmica do Sucesso (os celulares seguem em português ou espanhol)
  const SUC_EN = {
    d1: ['Antes de Partir', 'Before Departure', 'O que você considera um sucesso?', 'What do you consider a success?'],
    d2: ['Look Back', 'Look Back', 'Olhando para 2026, o que fez você pensar: “isso foi um sucesso”?', 'Looking at 2026, what made you think: “that was a success”?'],
    d3: ['Uso de IA', 'AI Use', 'O que você fez (projeto, agente ou aprendizado) em 2026 com a ajuda da IA?', 'What did you do (a project, an agent or something you learned) in 2026 with the help of AI?'],
    d4: ['Look Ahead', 'Look Ahead', 'O que aconteceu para você dizer: “2027 foi um sucesso”?', 'What happened for you to say: “2027 was a success”?'],
  };
  const sucTitle = p => { const e = SUC_EN[p.activityId]; return e && e[0] === p.title ? e[1] : p.title; };   // vale enquanto o texto for o original
  const sucQuestion = p => { const e = SUC_EN[p.activityId]; return e && e[2] === p.question ? e[3] : p.question; };
  const GUIDE_EN = { DESAFIO: 'CHALLENGE', 'COMO USOU IA': 'HOW YOU USED AI', IMPACTO: 'IMPACT' };
  const serverNow = () => Date.now() + S.offset;
  const ledNow = (sec = false) => { const d = new Date(serverNow()); return `${MONTHS[d.getMonth()]} ${pad(d.getDate())} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}${sec ? ':' + pad(d.getSeconds()) : ''}`; };
  const ERA_EN = { presente: 'PRESENT', passado: 'PAST', futuro: 'FUTURE' };
  const roundEra = r => { const e = (S.state && S.state.conn.eras[ERA_KEYS[(Math.max(1, r) - 1) % 3]]) || { key: '', label: '', year: '', led: '' }; return { ...e, label: ERA_EN[e.key] || e.label }; };
  // Algo em tela cheia por cima do cenário (a Estratégia 2027, um vídeo, a cabine dos créditos): sem raios, faíscas nem os sons deles
  const covered = () => { const c = document.body.classList; return c.contains('vs-open') || c.contains('video-running') || c.contains('cab-on'); };
  const flash = () => { if (covered()) return; const f = $('#skyFlash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); };

  // Spotify neste telão (ver "Spotify: este telão vira um aparelho" mais abaixo)
  const SPT = { tok: null, exp: 0, waiters: [], player: null, loading: false, id: null, err: '', vol: null, ducked: null, retry: null };
  /* ---------- rede ---------- */
  function connect() {
    S.socket = io({ transports: ['websocket', 'polling'], tryAllTransports: true });
    S.socket.on('connect', () => S.socket.emit('hello', {}, res => { if (res && res.state) { S.sockMaster = !!res.master; S.state = res.state; S.offset = res.now - Date.now(); render(); } checkAuth(); report(); spNeed(); }));
    S.socket.on('spotify:token', spToken);                                                    // Spotify: a chave temporária que o Painel do Doc empresta
    S.socket.on('state', st => { S.state = st; S.offset = st.now - Date.now(); render(); });
    S.socket.on('sucesso:pulse', () => pollScreen());
    S.socket.on('cena:pulse', p => { if (window.Cenas) Cenas.pulse(p); }); // Reconhecimento: a carga do Flux Capacitor subindo com os toques dos celulares
    S.socket.on('doc:test', () => { if (window.DocCena) { DocCena.testVoice(S.state); setTimeout(report, 300); } }); // Painel do Doc: "Testar a voz no telão"
    S.socket.on('connect', () => pollScreen());
    S.socket.on('remote:ack', a => { if (a && a.msg) kbHud(esc(a.msg), a.err); });              // o que o passador fez (o Painel do Doc respondeu)
    S.socket.on('telao:blank', p => { setBlank(p ? p.on : null); kbHud(S.blank ? '⬛ Telão apagado · B para acender' : '▶ Telão aceso'); }); // "B" no painel
  }
  // Avisa o Painel do Doc como este telão está: logado (pode mostrar respostas) e com o som liberado.
  function report() { if (S.socket && S.socket.connected) S.socket.emit('telao:status', { locked: !!(window.Trilha && Trilha.locked), auth: S.auth, blank: !!S.blank, videos: window.Cenas ? Cenas.videos() : null, doc: window.DocCena ? DocCena.progress() : null, sp: SPT.tok || SPT.id || SPT.err ? { id: SPT.id, err: SPT.err } : null }); }
  // O telão sabe se este navegador está logado no Painel do Doc e com qual senha. No modo confidencial, as cenas do townhall
  // só chegam ao telão logado com a senha mestra: se o login foi feito depois de o telão abrir, a conexão é refeita para valer.
  async function checkAuth() {
    try {
      const d = await (await fetch('/api/sucesso/screen', { cache: 'no-store', credentials: 'same-origin' })).json(); S.auth = !!d.authenticated; S.master = !!d.master;
      if (S.master !== S.sockMaster && S.socket && S.socket.connected && Date.now() - (S.reAt || 0) > 8000) { S.reAt = Date.now(); S.socket.disconnect(); S.socket.connect(); }
    } catch { /* segue */ }
    report();
  }
  setInterval(checkAuth, 20000); // confere de tempos em tempos (e mantém o servidor acordado enquanto o telão está aberto)
  // Textos das respostas (nuvem, feed, resposta do sorteado): só chegam se este navegador estiver
  // logado no Painel do Doc. Fase, contagem, cronômetro e nome do sorteado vêm no estado público.
  async function pollScreen() {
    clearTimeout(S.pollT);
    if (!$('#pStage') || !S.state?.presentation) return;
    const id = ++S.pollId;
    try {
      const d = await (await fetch('/api/sucesso/screen', { cache: 'no-store', credentials: 'same-origin' })).json();
      if (id !== S.pollId) return;
      const p = S.state && S.state.presentation;
      if (p && d.presentation && d.presentation.roomId === p.roomId && d.presentation.activityId === p.activityId &&
        d.presentation.live?.roundId === p.live?.roundId) {
        if (S.auth !== !!d.authenticated) { S.auth = !!d.authenticated; report(); }
        S.responses = Array.isArray(d.responses) ? d.responses : null; S.drawAnswer = d.drawAnswer || null; S.respOf = p.roomId + p.activityId + p.live?.roundId;
        patchProjection();
      }
    } catch { /* tenta de novo */ }
    if (id === S.pollId) S.pollT = setTimeout(pollScreen, document.hidden ? 6000 : 2500);
  }
  async function loadPeople() { try { S.people = await (await fetch('/api/people')).json(); } catch { S.people = []; } }

  /* ---------- peças ---------- */
  // o nome do evento vem do conteúdo das cenas (Preparar → Agenda e cenas): "CDIO HC + BPC · TOWNHALL 2026"
  const eventLine = () => { const ev = (S.state && S.state.evento) || {}; return [ev.titulo, ev.sub].filter(Boolean).join(' · ').toUpperCase() || 'TOWNHALL · HILL VALLEY'; };
  const logo = () => `<div class="logo"><div class="l1">BACK TO THE</div><div class="l2">FUTURE</div><div class="bar"></div><div class="l3">${esc(eventLine())}</div></div>`;
  const flux = () => `<div class="flux"><i></i><i></i><i></i><b></b></div>`;
  // Quem conduz o bloco que está no ar (Preparar → Agenda e cenas → Quem conduz): placas com a foto de perfil e o nome
  const hostIni = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const hosts = (cls = '', label = 'WITH') => { const h = (S.state && S.state.hosts) || []; return h.length ? `<div class="hosts ${cls}">${label ? `<small>${label}</small>` : ''}${h.map(x => `<div class="host"><div class="av ${x.foto ? 'foto' : ''}">${esc(hostIni(x.nome))}${x.foto ? `<img src="${esc(x.foto)}" alt="">` : ''}</div><b>${esc(x.nome)}</b></div>`).join('')}</div>` : ''; };
  const huge = (kind, cls = '') => `<div class="cdwrap" id="cdwrap" data-kind="${kind}"><div class="huge ${cls}" id="cd">--:--</div><div class="ptag">❚❚ PAUSED</div></div>`;
  function gauge() {
    const cx = 125, cy = 112, R = 96;
    const ang = v => (-90 + (v / 88) * 180) * Math.PI / 180;
    const pt = (v, r) => ({ x: +(cx + r * Math.sin(ang(v))).toFixed(1), y: +(cy - r * Math.cos(ang(v))).toFixed(1) });
    const a0 = pt(0, R), a1 = pt(88, R);
    let ticks = '';
    for (let v = 0; v <= 88; v += 8) {
      const major = v % 16 === 0 || v === 88, p1 = pt(v, R), p2 = pt(v, R - (major ? 12 : 7));
      ticks += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${v === 88 ? '#ffd21f' : '#bcaee0'}" stroke-width="${v === 88 ? 3 : 2}" stroke-linecap="round"/>`;
      if (v % 32 === 0 || v === 88) { const pl = pt(v, R - 26); ticks += `<text x="${pl.x}" y="${pl.y + 4}" text-anchor="middle" font-family="Orbitron" font-size="${v === 88 ? 13 : 10}" font-weight="900" fill="${v === 88 ? '#ffd21f' : '#bcaee0'}">${v}</text>`; }
    }
    const arc = `M ${a0.x} ${a0.y} A ${R} ${R} 0 0 1 ${a1.x} ${a1.y}`;
    return `<div class="gauge"><svg viewBox="0 0 250 130"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#2ee6d6"/><stop offset=".55" stop-color="#ffd21f"/><stop offset="1" stop-color="#ff2a00"/></linearGradient></defs>
      <path d="${arc}" fill="none" stroke="#2a1d55" stroke-width="10" stroke-linecap="round"/><path id="gaugeArc" d="${arc}" fill="none" stroke="url(#gg)" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/>${ticks}
      <text x="125" y="96" text-anchor="middle" font-family="Orbitron" font-size="8" font-weight="700" fill="#bcaee0" letter-spacing="3">MPH</text>
      <g id="needle" class="needle"><line x1="125" y1="112" x2="125" y2="32" stroke="#ff3b30" stroke-width="4" stroke-linecap="round"/><circle cx="125" cy="112" r="8" fill="#1d1142" stroke="#bcaee0" stroke-width="2"/></g></svg></div>`;
  }
  function qrBox(cta = '') {
    const url = (window.PLANO_B_ORIGEM || location.origin) + '/';
    let svg = '';
    try { const q = qrcode(0, 'M'); q.addData(url); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch { svg = ''; }
    return `<div class="qrbox">${svg ? `<div class="qr">${svg}</div>` : ''}<div class="url">${esc(url.replace(/^https?:\/\//, ''))}</div>${cta ? `<div class="cta">${esc(cta)}</div>` : ''}</div>`;
  }

  // Carro 3D + flux capacitor (do painel "De Volta para o Sucesso")
  const carBox = (cls = '', extra = '') => `<div class="carbox ${cls}"><canvas class="car3d" data-car></canvas>${extra}
      <div class="energy"><div class="lbl"><span><svg class="fluxi" viewBox="0 0 24 24"><line x1="4" y1="4" x2="12" y2="12"/><line x1="20" y1="4" x2="12" y2="12"/><line x1="12" y1="12" x2="12" y2="21"/></svg>FLUX CAPACITOR</span><span id="gw">0.00 / 1.21 GIGAWATTS</span></div><div class="ebar" id="ebarW"><i id="ebar"></i></div></div></div>`;
  function setEnergy(e, animate) {
    e = Math.max(0, Math.min(1, e || 0));
    const gain = e - S.energy; S.energy = e;
    const bar = $('#ebar'), gw = $('#gw');
    if (bar) bar.style.width = (e * 100).toFixed(1) + '%';
    if (gw) gw.textContent = e >= 1 ? '⚡ 1.21 GIGAWATTS · READY FOR THE TRIP' : `${(e * 1.21).toFixed(2)} / 1.21 GIGAWATTS`;
    if (!S.car) return;
    if (animate && gain > 0) {
      S.car.charge(e);
      const box = $('.carbox'), w = $('#ebarW');
      if (box) { const g = document.createElement('div'); g.className = 'gwplus'; g.textContent = `+${(gain * 1.21).toFixed(2)} GW ⚡`; box.appendChild(g); setTimeout(() => g.remove(), 1300); }
      if (w) { w.classList.remove('hit'); void w.offsetWidth; w.classList.add('hit'); }
    } else S.car.setEnergy(e);
  }
  function mountCar(key) {
    const cv = $('[data-car]');
    S.car = cv && window.Delorean3D ? Delorean3D.car(cv) : null;
    S.energy = 0;
    if (!S.car) return;
    { // cada raio no carro tem som: a carga (alguém fez o check-in, chegou uma resposta), as faíscas e a arrancada
      const car = S.car, fx = (n, a) => { if (window.Trilha) Trilha.sfx(n, a); };
      const charge = car.charge.bind(car), spark = car.spark.bind(car), warp = car.doWarp.bind(car);
      car.charge = e => { charge(e); if (!covered()) fx('zap', e); };
      car.spark = () => { if (covered()) return; spark(); fx('crackle'); };
      car.doWarp = () => { const go = car.warp < 0; warp(); if (go) fx('warp', 1.3); };
    }
    if (key === 'welcome') setEnergy(S.state.counts.checkedIn / Math.max(1, S.state.counts.total), false);
    if (key === 'roundEnd') { setEnergy(1, false); setTimeout(() => S.car && S.car.doWarp(), 500); }
  }
  // O carro do check-in carrega até 100% (o número sobe até o total) em ~1,8 s; depois o telão segue para o passo que o Doc pôs no ar
  function fillToEnd() {
    S.filling = true;
    const el = $('#count'), total = S.state.counts.total, from = Math.min(total, Number(el && el.textContent) || S.state.counts.checkedIn), n = Math.max(1, total - from);
    const T = 1800, t0 = performance.now(); let last = from;
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / T), v = Math.round(from + (total - from) * (1 - Math.pow(1 - k, 2)));
      if (v !== last) { last = v; const c = $('#count'); if (c) c.textContent = v; setEnergy(v / Math.max(1, total), true); }
      if (k < 1) return requestAnimationFrame(tick);
      setTimeout(() => { S.filling = false; S.filled = blockInfo(S.state).id !== 'welcome'; render(); }, n > 0 ? 900 : 0); // um instante com o tanque cheio
    };
    requestAnimationFrame(tick);
  }
  // faíscas contínuas no carro (mais energia, mais faíscas)
  setInterval(() => { if (S.car && !document.hidden && S.energy > 0 && Math.random() < S.energy * .7) S.car.spark(); }, 700);

  // Participação especial (Conexões): quem ajudou a organizar e merece o crédito, mesmo sem estar na sala
  const guests = () => { const e = (S.state && S.state.especial) || {}, p = e.pessoas || []; return p.length ? `<div class="guest"><small>SPECIAL THANKS</small><div class="hosts">${p.map(x => `<div class="host star"><div class="av ${x.foto ? 'foto' : ''}">${esc(hostIni(x.nome))}${x.foto ? `<img src="${esc(x.foto)}" alt="">` : ''}</div><b>${esc(x.nome)}</b></div>`).join('')}</div>${e.nota ? `<p>${esc(e.nota)}</p>` : ''}</div>` : ''; };

  /* ---------- De Volta para o Sucesso ----------
   * As três primeiras perguntas mostram uma nuvem ao vivo. Na quarta, o carro carrega a cada resposta
   * e entra no portal ao encerrar. As dinâmicas 2 e 3 têm sorteio e tempo de fala. */
  function projectionScene(p) {
    const d = DYN[p.activityId] || DYN.d1;
    const guide = p.live && p.live.guide, hasCar = p.activityId === 'd4';
    return `<section class="live-projection" style="--c:${d.c}">
      <div class="lp-head"><div class="kicker">BACK TO SUCCESS · ACTIVITY ${d.n} · ${esc(String(sucTitle(p)).toUpperCase())}</div>${hosts('sm')}</div>
      <h1 class="pq">${esc(sucQuestion(p))}</h1>
      <div class="carbox wide" id="pStage" data-mode="${hasCar ? 'car' : 'cloud'}">
        ${hasCar ? `<div class="layer car-layer"><canvas class="car3d" data-car></canvas>
          <div class="energy"><div class="lbl"><span><svg class="fluxi" viewBox="0 0 24 24"><line x1="4" y1="4" x2="12" y2="12"/><line x1="20" y1="4" x2="12" y2="12"/><line x1="12" y1="12" x2="12" y2="21"/></svg>FLUX CAPACITOR</span><span id="gw">0.00 / 1.21 GIGAWATTS</span></div><div class="ebar" id="ebarW"><i id="ebar"></i></div></div>
        </div>` : '<div class="layer cloud-layer"><canvas id="pCloud"></canvas></div>'}
        <div class="tcbox count"><b id="pCount">000</b><span>ANSWERS</span></div>
        <div class="phase" id="pPhase">SYNCING…</div>
        <div class="tcbox timer" id="pTimerW" hidden><b id="pTimer">--:--</b><span>ANSWERS</span></div>
        ${hasCar ? '<div class="portal-msg">DESTINATION: 2027 ⚡</div>' : ''}
        <div class="draw" id="pDraw" hidden>
          <div class="dk" id="pDk">TRAVELER DRAWN</div>
          <div class="reel" id="pReel">???</div>
          <div class="ans" id="pAns" hidden></div>
          ${guide ? `<div class="guide">${guide.map(g => `<span>${esc(GUIDE_EN[g] || g)}</span>`).join('<i>→</i>')}</div>` : ''}
          <div class="tcbox big" id="pTalkW"><b id="pTalk">--:--</b><span>TALK TIME</span></div>
        </div>
      </div>
    </section>`;
  }
  const sucPhase = l => (l ? (l.phase === 'run' && l.endsAt && l.endsAt <= serverNow() ? 'done' : l.phase) : null);
  function resetProjection() {
    clearInterval(S.reelT);
    clearTimeout(S.pollT);
    S.pollId++;
    Object.assign(S, { seen: new Set(), roundId: null, liveCount: null, prevPhase: null, endStage: null, drawAt: null, revealed: false, talkDone: null, cloud: null });
    S.responses = null; S.drawAnswer = null; S.respOf = ''; // as respostas guardadas eram da dinâmica anterior: a nuvem nova começa vazia e só recebe as desta pergunta
    S.endTok++;
  }
  function patchProjection() {
    const box = $('#pStage'), p = S.state && S.state.presentation; if (!box || !p) return;
    const l = p.live, ph = sucPhase(l), n = l ? l.responseCount : null, hasCar = p.activityId === 'd4';
    const texts = !hasCar && Array.isArray(S.responses) && S.respOf === p.roomId + p.activityId + l?.roundId ? S.responses : null;
    if (!hasCar && !S.cloud && window.NuvemDePalavras) S.cloud = new NuvemDePalavras($('#pCloud'), { scale: 1.25, wide: true, empty: 'WAITING FOR THE FIRST ANSWERS…' });
    // rodada nova (o Doc limpou as respostas): zera nuvem e energia
    if (l && S.roundId !== l.roundId) { if (S.roundId !== null) { S.seen = new Set(); S.liveCount = null; if (S.cloud) S.cloud.reset(); } S.roundId = l.roundId; }
    if (!texts && S.seen.size) { S.seen.clear(); S.cloud?.reset(); }
    if (texts && S.cloud) for (const r of texts) if (!S.seen.has(r.id)) { S.seen.add(r.id); S.cloud.add(r.answer); }
    $('#pCount').textContent = n === null ? '---' : String(n).padStart(3, '0');
    const phEl = $('#pPhase'); phEl.textContent = ph ? PHASES[ph] || '' : 'SYNCING…'; phEl.dataset.phase = ph || '';
    if (n !== null) { const grew = S.liveCount !== null && n > S.liveCount; if (hasCar) setEnergy(n / TARGET, grew && ph !== 'done'); if (grew && window.Trilha) Trilha.sfx('blip'); S.liveCount = n; }
    // encerramento: o carro entra no portal e o telão confirma a chegada
    if (hasCar && ph === 'done' && S.endStage === null) {
      if (S.prevPhase && S.prevPhase !== 'done' && S.car) {
        S.endStage = 'warp'; S.car.doWarp(); const tok = ++S.endTok;
        setTimeout(() => { if (tok === S.endTok) flash(); }, 2300);
        setTimeout(() => { if (tok === S.endTok) { S.endStage = 'shown'; patchProjection(); } }, 2700);
      } else S.endStage = 'shown';
    } else if (ph && ph !== 'done' && S.endStage !== null) { S.endStage = null; S.endTok++; if (S.car) S.car.reset(S.energy); }
    if (ph) S.prevPhase = ph;
    const ended = S.endStage === 'shown';
    box.dataset.mode = hasCar ? (ended ? 'arrived' : 'car') : 'cloud';
    box.classList.toggle('final', ended);
    // sorteio
    const d = p.draw, ov = $('#pDraw');
    if (d && S.drawAt !== d.at) {
      S.drawAt = d.at; S.revealed = false; S.talkDone = null; clearInterval(S.reelT);
      const reel = $('#pReel'), ans = $('#pAns'); ov.hidden = false; ans.hidden = true;
      $('#pDk').textContent = d.of > 1 && d.n <= d.of ? `TRAVELER DRAWN · ROUND ${d.n} OF ${d.of}` : 'TRAVELER DRAWN'; // cada dinâmica com sorteio tem duas rodadas
      const reveal = () => { clearInterval(S.reelT); S.revealed = true; reel.classList.remove('spin'); reel.textContent = d.name; if (window.Trilha) Trilha.sfx('fanfare'); patchProjection(); };
      const wait = 2400 - (serverNow() - d.at);
      if (wait > 150) {
        const names = texts && texts.length ? texts.map(r => r.name) : ['• • •', '• •', '•'];
        reel.classList.add('spin'); S.reelT = setInterval(() => { reel.textContent = names[Math.floor(Math.random() * names.length)]; }, 90);
        const at = d.at; setTimeout(() => { if (S.drawAt === at) reveal(); }, wait);
      } else reveal();
    } else if (!d && S.drawAt !== null) { S.drawAt = null; clearInterval(S.reelT); ov.hidden = true; }
    if (d && S.revealed) { const ans = $('#pAns'); if (S.drawAnswer) { ans.textContent = `“${S.drawAnswer}”`; ans.hidden = false; } else ans.hidden = true; }
    tickProjection();
  }
  function tickProjection() {
    const w = $('#pTimerW'), p = S.state && S.state.presentation; if (!w || !p) return;
    const l = p.live, ph = sucPhase(l);
    if (l && ph !== S.prevPhase && S.prevPhase !== null) return patchProjection(); // o prazo acabou entre dois avisos do servidor
    const running = ph === 'run' && l.endsAt, paused = ph === 'paused';
    w.hidden = !running && !paused;
    if (!w.hidden) { const sec = running ? Math.max(0, Math.ceil((l.endsAt - serverNow()) / 1000)) : l.remainingSeconds; $('#pTimer').textContent = fmt(sec); w.classList.toggle('alert', !!running && sec <= 30); }
    const t = p.draw && p.draw.talk, tk = $('#pTalk');
    if (t && tk) {
      const left = t.endsAt ? Math.max(0, Math.ceil((t.endsAt - serverNow()) / 1000)) : t.remaining;
      tk.textContent = fmt(left); $('#pTalkW').classList.toggle('alert', !!t.endsAt && left > 0 && left <= 30);
    }
  }

  /* ---------- transições entre blocos (viagem no tempo) ----------
   * Ao trocar de bloco, o telão mostra por alguns segundos os circuitos de tempo (de onde saímos, para
   * onde vamos) e um elemento do filme: velocímetro até 88 MPH com rastros de fogo, o Flux Capacitor
   * chegando a 1,21 gigawatts, o relógio da torre às 10:04, ou o "CONTINUA…" do final. Termina no raio. */
  const TR = {
    checkin: { kind: 'circuits', ms: 2800, quote: ['Time circuits on.', 'Doc Brown · 1985'] },
    stage: { kind: 'clock', ms: 3200, quote: ['Save the clock tower!', 'Hill Valley · 1985'] },
    connections: { kind: 'speed', ms: 3800, quote: ['Roads? Where we\'re going, we don\'t need roads.', 'Doc Brown · 1985'] },
    sucesso: { kind: 'speed', ms: 3800, quote: ['When this baby hits 88 miles per hour, you\'re gonna see some serious stuff.', 'Doc Brown · 1985'] },
    message: { kind: 'circuits', ms: 2400, quote: ['Great Scott!', 'Doc Brown'] },
    standby: { kind: 'circuits', ms: 2400, quote: ['This is heavy.', 'Marty McFly · 1985'] },
    closing: { kind: 'end', ms: 4400, quote: ['Your future is whatever you make it. So make it a good one.', 'Doc Brown · 1990'] },
    doc: { kind: 'fuel', ms: 3800, quote: ['You\'re not thinking fourth-dimensionally!', 'Doc Brown · 1990'] },
    cena: { kind: 'speed', ms: 3600, quote: ['Roads? Where we\'re going, we don\'t need roads.', 'Doc Brown · 1985'] }, // cada cena do deck traz a sua frase (Cenas.info)
  };
  // o bloco que está no ar: identidade (para saber quando mudou) e nome (para os circuitos de tempo)
  function blockInfo(st) {
    const pr = st.presentation, i = st.step ? st.step.index : 0;
    if (pr) { const d = DYN[pr.activityId] || DYN.d1; return { id: 'sucesso:' + pr.activityId, type: 'sucesso', name: `SUCCESS ${d.n} · ${sucTitle(pr)}` }; }
    if (st.block === 'doc') return { id: 'doc', type: 'doc', name: '2027 VISION' };
    if (st.block === 'cena' && st.cena && window.Cenas) return Cenas.info(st);
    switch (st.block) {
      case 'stage': return { id: 'stage:' + i, type: 'stage', name: (st.stage && st.stage.title) || 'ON STAGE' };
      case 'connections': return { id: 'connections', type: 'connections', name: 'CONNECTIONS' };
      case 'message': return { id: 'message:' + st.message.title, type: 'message', name: st.message.title || 'NOTICE' };
      case 'standby': return { id: 'standby', type: 'standby', name: 'EYES ON THE SCREEN' };
      case 'closing': return { id: 'closing', type: 'closing', name: 'THE END' };
      default: return { id: 'welcome', type: 'checkin', name: 'CHECK-IN' };
    }
  }
  // o nome do bloco na chegada fica numa linha só ("CONNECTIONS" quebrava em duas): mede o texto com a fonte do logo e
  // diminui a letra até caber na largura da tela
  function setTrName(name) {
    const el = $('#trName'); el.textContent = name; el.classList.toggle('long', name.length > 18);
    const fit = () => {
      if (el.textContent !== name) return;
      el.style.fontSize = '';
      try {
        const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), cv = setTrName.cv || (setTrName.cv = document.createElement('canvas')), ctx = cv.getContext('2d');
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const txt = cs.textTransform === 'uppercase' ? name.toUpperCase() : name, ls = parseFloat(cs.letterSpacing) || 0;
        const w = ctx.measureText(txt).width + ls * txt.length + size * .45, max = window.innerWidth * .9; // + o respiro dos lados (padding e itálico)
        if (w > max) el.style.fontSize = Math.floor(size * max / w) + 'px';
      } catch { /* segue com o tamanho do CSS */ }
    };
    fit();
    if (document.fonts) document.fonts.load(`italic 400 100px "BTTF Logo"`).then(fit, () => {}); // a fonte do logo ainda carregando: mede de novo
  }
  function playTransition(from, to) {
    const el = $('#tr'), cfg = to.tr || TR[to.type] || TR.checkin, led = v => String(v).toUpperCase().slice(0, 26);
    const secs = Number(S.state.settings.transitionSeconds) || 1.5, quick = to.type === 'message' || to.type === 'standby';
    stopTransition();
    if (quick || secs < 3) { // salto relâmpago (padrão, ~1,5 s): rastro de luz, o nome do bloco em letras do logo, o fogo e o clarão
      const D = quick ? 1100 : Math.max(900, secs * 1000), later = (ms, fn) => S.trT.push(setTimeout(fn, ms));
      el.dataset.kind = 'jump'; el.classList.add('jump'); el.style.setProperty('--jd', D + 'ms');
      setTrName(to.name);
      $('#trJumpTo').textContent = to.type === 'closing' ? 'TO BE CONTINUED…' : 'DESTINATION';
      void el.offsetWidth; el.classList.add('on');
      if (window.Trilha) Trilha.sfx('warp', Math.max(.4, (D - 500) / 1000));
      later(D - 480, () => { el.classList.add('go'); if (window.Trilha) Trilha.sfx('thunder'); });
      later(D, () => el.classList.add('out')); later(D + 420, stopTransition);
      return;
    }
    $('#trLast').textContent = led(from.name); $('#trNow').textContent = ledNow(true);
    $('#trQuote').innerHTML = `“${esc(cfg.quote[0])}”<small>${esc(cfg.quote[1])}</small>`;
    const later = (ms, fn) => S.trT.push(setTimeout(fn, ms));
    const finish = ms => { later(ms, () => el.classList.add('out')); later(ms + 650, stopTransition); };      // a tela nova surge do clarão
    el.classList.remove('on', 'go', 'out', 'long'); delete el.dataset.phase;
    if (secs < 7) { // versão curta (avisos, "olhos no telão" ou duração curta nos Ajustes): circuitos, mostrador e raio
      const ms = Math.max(2400, secs * 1000);
      el.dataset.kind = cfg.kind; $('#trDest').textContent = led(to.name);
      void el.offsetWidth; el.classList.add('on');
      const num = $('#trNum'), ramp = ms - 1100, t0 = performance.now();
      const show = { speed: k => String(Math.round(88 * k)).padStart(2, '0'), fuel: k => (1.21 * k).toFixed(2), clock: k => `10:0${Math.min(4, Math.floor(k * 4.999))}` }[cfg.kind];
      $('#trUnit').textContent = { speed: 'MPH', fuel: 'GIGAWATTS', clock: 'PM · CLOCK TOWER' }[cfg.kind] || '';
      if (show) { num.textContent = show(0); S.trI = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ramp); num.textContent = show(k * k * (3 - 2 * k)); if (k >= 1) clearInterval(S.trI); }, 40); }
      if (window.Trilha) Trilha.sfx('warp', (ms - 900) / 1000);
      later(ms - 900, () => el.classList.add('go'));
      return finish(ms);
    }
    // Versão longa, em quatro atos, para todo mundo olhar para o telão:
    //  1) PROGRAMAR o destino nos circuitos de tempo (o nome do bloco é digitado letra a letra)
    //  2) CARREGAR o Flux Capacitor até 1,21 gigawatts
    //  3) ACELERAR até 88 milhas por hora (as linhas correm cada vez mais rápido, a tela treme)
    //  4) CHEGADA: três raios, rastros de fogo e o nome do bloco em letras do logo
    const D = secs * 1000, T = { type: .03 * D, fuel: .27 * D, speed: .46 * D, arrive: .83 * D, end: D };
    const dest = led(to.name), num = $('#trNum'), unit = $('#trUnit'), step = $('#trStep'), bar = $('#trBar');
    const phase = (name, text) => { el.dataset.phase = name; step.textContent = text; };
    el.dataset.kind = 'trip'; $('#trDest').textContent = '';
    setTrName(to.name);
    $('#trArrive').textContent = to.type === 'closing' ? 'TO BE CONTINUED…' : '88 MPH!';
    void el.offsetWidth; el.classList.add('on', 'long'); phase('type', 'SETTING THE DESTINATION TIME…');
    bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = `width ${T.arrive}ms linear`; bar.style.width = '100%';
    // 1) digita o destino
    const per = (T.fuel - T.type - 500) / Math.max(1, dest.length);
    [...dest].forEach((ch, i) => later(T.type + i * per, () => { $('#trDest').textContent = dest.slice(0, i + 1); if (ch !== ' ' && window.Trilha) Trilha.sfx('key', i); }));
    // 2) Flux Capacitor
    later(T.fuel, () => {
      phase('fuel', 'CHARGING THE FLUX CAPACITOR…'); unit.textContent = 'GIGAWATTS'; if (window.Trilha) Trilha.sfx('hum', (T.speed - T.fuel) / 1000);
      const t0 = performance.now(), ramp = T.speed - T.fuel - 350; clearInterval(S.trI);
      S.trI = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ramp); num.textContent = (1.21 * k * k * (3 - 2 * k)).toFixed(2); if (k >= 1) clearInterval(S.trI); }, 40);
    });
    // 3) 88 milhas por hora
    later(T.speed, () => {
      phase('speed', 'ACCELERATING TO 88 MILES PER HOUR…'); unit.textContent = 'MPH'; if (window.Trilha) Trilha.sfx('warp', (T.arrive - T.speed) / 1000);
      const t0 = performance.now(), ramp = T.arrive - T.speed - 150, lines = $('.tr-lines'); clearInterval(S.trI);
      S.trI = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / ramp), v = Math.round(88 * Math.pow(k, 1.35));
        num.textContent = String(v).padStart(2, '0'); lines.style.animationDuration = (.5 - .42 * k).toFixed(2) + 's'; el.classList.toggle('shake', v >= 70);
        if (k >= 1) clearInterval(S.trI);
      }, 40);
    });
    // 4) chegada
    el.style.setProperty('--arrive', (T.end - T.arrive) + 'ms');
    later(T.arrive, () => { clearInterval(S.trI); el.classList.remove('shake'); $('.tr-lines').style.animationDuration = ''; phase('arrive', ''); el.classList.add('go'); });
    [0, .035, .075].forEach(k => later(T.arrive + k * D, () => { if (window.Trilha) Trilha.sfx('thunder'); }));
    finish(T.end);
  }
  function stopTransition() {
    const el = $('#tr');
    S.trT.forEach(clearTimeout); S.trT = []; clearInterval(S.trI);
    el.classList.remove('on', 'go', 'out', 'long', 'shake', 'jump'); delete el.dataset.phase; $('.tr-lines').style.animationDuration = '';
  }
  // Esc pula a transição (se o apresentador quiser ir direto para a tela)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#tr').classList.contains('on')) stopTransition(); });

  /* ---------- passador de slides e teclado ----------
   * Qualquer passador (ele manda PageDown/PageUp, setas, B ou F5) é reconhecido na primeira tecla. O telão não decide nada:
   * manda "próximo"/"voltar" ao servidor, o Painel do Doc aberto faz o mesmo que o botão principal do bloco e a resposta
   * aparece aqui num aviso discreto. B (ou .) apaga/acende a tela, F ou F5 põe em tela cheia, ? mostra as teclas. */
  const KEYS = { PageDown: 'next', ArrowRight: 'next', ArrowDown: 'next', ' ': 'next', n: 'next', N: 'next', PageUp: 'prev', ArrowLeft: 'prev', ArrowUp: 'prev', Backspace: 'prev', p: 'prev', P: 'prev' };
  function kbHud(html, err, ms = 2800) {
    let h = $('#kbHud'); if (!h) { h = document.createElement('div'); h.id = 'kbHud'; h.className = 'kb-hud'; document.body.appendChild(h); }
    h.innerHTML = `<i>🎮</i><span>${html}</span>`; h.classList.toggle('err', !!err); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on');
    clearTimeout(kbHud.t); kbHud.t = setTimeout(() => h.classList.remove('on'), ms);
  }
  function setBlank(on) {
    let b = $('#tvBlank'); if (!b) { b = document.createElement('div'); b.id = 'tvBlank'; b.className = 'tv-blank'; document.body.appendChild(b); }
    S.blank = on === null || on === undefined ? !S.blank : !!on; b.classList.toggle('on', S.blank); report();
  }
  function kbHelp() {
    let h = $('#kbHelp'); if (!h) { h = document.createElement('div'); h.id = 'kbHelp'; h.className = 'kb-help'; document.body.appendChild(h); }
    const row = (k, t) => `<div><span>${k.map(x => `<kbd>${x}</kbd>`).join('')}</span><b>${t}</b></div>`;
    h.innerHTML = `<h3>🎮 CLICKER · KEYS</h3>${row(['▶', 'PgDn', '→'], 'NEXT')}${row(['◀', 'PgUp', '←'], 'BACK')}${row(['B', '.'], 'BLACK SCREEN')}${row(['F', 'F5'], 'FULL SCREEN')}${row(['Esc'], 'SKIP TRANSITION')}`;
    h.classList.add('on'); clearTimeout(kbHelp.t); kbHelp.t = setTimeout(() => h.classList.remove('on'), 6000);
  }
  function fullscreen() { try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch { /* o navegador não deixou */ } }
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'F5' || e.key === 'f' || e.key === 'F') { e.preventDefault(); if (!e.repeat) fullscreen(); return; } // o botão "apresentar" do passador não recarrega o telão
    if (e.key === 'b' || e.key === 'B' || e.key === '.') { e.preventDefault(); if (e.repeat) return; setBlank(); kbHud(S.blank ? '⬛ Black screen · press B again' : '▶ Back on screen'); return; }
    if (e.key === '?' || e.key === 'h' || e.key === 'H') { kbHelp(); return; }
    const k = KEYS[e.key]; if (!k) return;
    e.preventDefault(); if (e.repeat) return;
    const now = Date.now(); if (now - (S.kbAt || 0) < 300) return; S.kbAt = now;            // passador com "repique" não pula dois passos
    if (S.blank) { setBlank(false); return kbHud('▶ Back on screen'); }                     // como no PowerPoint: com a tela apagada, a primeira tecla só acende
    if (!S.clicker) { S.clicker = true; kbHud('Clicker connected · ▶ next · ◀ back · B black screen', false, 3200); }
    if (k === 'next' && rcPular()) return;
    if (S.socket && S.socket.connected) S.socket.emit('telao:key', { k }); else kbHud('No connection to the server', true);
  });
  // Reconhecimento (como no HTML do bloco): o ▶ do passador durante o sorteio faz o raio cair já; com o vídeo do vencedor tocando,
  // vai do vídeo para a carta virada e dela para o cartaz. Só depois o ▶ segue para o próximo passo do Painel do Doc.
  function rcPular() {
    const st = S.state, c = st && st.block === 'cena' && st.cena; if (!c || c.kind !== 'reconhecimento' || !S.socket || !S.socket.connected) return false;
    const l = c.live || {}, p = l.fase === 'cerimonia' && c.premios && c.premios[l.premio]; if (!p) return false;
    const w = p.vencedor !== undefined ? p.indicados[p.vencedor] : null, win = $('#rcWin');
    if (l.passo !== 'sorteio' && !(l.passo === 'vencedor' && w && w.video && win && !win.classList.contains('on'))) return false;
    S.socket.emit('cena:cmd', { kind: 'reconhecimento', action: 'pular' }); return true;
  }

  /* ---------- dinâmicas no celular ----------
   * Conexões e Sucesso acontecem no app. Enquanto o celular é necessário, um selo animado (o celular vibrando) fica
   * no canto do telão: entra grande, assenta no canto e de tempos em tempos dá uma chamada (nada em tela cheia). A nuvem de palavras tem o próprio chamado dentro da cena. */
  function phoneNeeded(st) {
    if (!st || ((st.screen && st.screen.scene) || 'auto') !== 'auto') return false;
    if (st.presentation) return sucPhase(st.presentation.live) !== 'done';               // depois de encerrar: nuvem e sorteio são no telão
    return st.block === 'connections' || st.block === 'closing' || ['sucessocapa', 'capasucesso'].includes(st.cena?.kind);   // nos créditos: o feedback
  }
  // (o selo só entra depois que a transição do bloco termina, para a animação de entrada dele ser vista)
  function phoneTag() { const el = $('#phoneTag'), on = !!S.state && phoneNeeded(S.state) && !$('#tr').classList.contains('on'); if (el.hidden === on) el.hidden = !on; }

  /* ---------- cenas ---------- */
  function sceneFor() {
    const st = S.state, c = st.conn, sc = (st.screen && st.screen.scene) || 'auto';
    if (st.presentation) return ['projection', projectionScene(st.presentation)];
    if (sc === 'logo') return ['logo', `${logo()}${flux()}`];
    if (st.block === 'doc' && window.DocCena) return ['doc', DocCena.html(st)]; // Visão 2027: o Doc chega de 2027
    if (st.block === 'cena' && st.cena && window.Cenas) return ['cena', null]; // cenas do deck do townhall (plano de voo, almanaque, prêmios, estratégia…)

    const b = st.block;
    if (b === 'welcome') { // chegada: QR do app, o carro carregando a cada check-in e os circuitos de tempo do evento
      // cada pessoa escolhe o idioma, faz o login e já responde as duas perguntas da nuvem de palavras (as palavras só aparecem no passo da nuvem)
      const w = st.words || {}, nums = !st.settings || st.settings.checkinCounts !== false; // os números (quantos entraram e responderam) podem ficar escondidos: Painel do Doc → Check-in
      return ['welcome', `${logo()}<div class="rowx welcome-row">${qrBox(w.open ? 'SCAN · CHECK IN · ANSWER THE QUESTION' : '')}<div class="checkin-car">${carBox()}<div class="count"${nums ? '' : ' hidden'}><span id="count">${st.counts.checkedIn}</span><small> / ${st.counts.total} aboard</small></div>
        ${w.open && nums ? `<div class="wcount">☁️ <b id="wAns">${w.count || 0}</b> answers for the word cloud · it comes right after the welcome</div>` : ''}</div></div>`];
    }
    if (b === 'standby') return ['logo', `${logo()}${flux()}`]; // olhos no telão: só o logo
    if (b === 'stage') { // bloco de fala: tela calma, com o título no estilo do logo do filme
      const g = st.stage || {}, theme = (g.theme || '').trim(), title = (g.title || 'On stage').trim();
      // "BLOCO 1 ⟶" com a seta, como o "BACK TO THE" do logo; embaixo, em letras grandes, o tema (ou o próprio nome do bloco)
      return ['stage', `<div class="stage-film">
          <div class="sf-top"><span class="sf-kick bttf">${esc(theme ? title : 'On stage now')}</span><i class="sf-arrow"></i></div>
          <div class="sf-title ${(theme || title).length > 26 ? 'long' : ''}"><span class="bttf">${esc(theme || title)}</span></div>
          <div class="sf-fire"><i></i><i></i></div>
          ${g.speaker ? `<div class="sf-plate"><small>HILL VALLEY · ON STAGE</small><b>${esc(g.speaker)}</b></div>` : ''}
          <div class="sf-circ"><span class="r"><small>DESTINATION TIME</small><b>OCT 21 2026 04:29</b></span><span class="g"><small>PRESENT TIME</small><b>OCT 26 1985 01:21</b></span><span class="a"><small>LAST TIME DEPARTED</small><b>NOV 05 1955 06:00</b></span></div>
        </div>`];
    }
    if (b === 'message') { const m = st.message; return ['message', `<div class="msg"><div class="e">${esc(m.emoji || '📣')}</div></div><div class="title">${esc(m.title)}</div><div class="msg"><p>${linkify(m.body)}</p></div>`]; }
    if (b === 'closing') return ['closing', window.Cabine ? Cabine.html(st) : ''];   // créditos e feedback: dentro do DeLorean (public/cabine.js)
    // conexões
    const r = c.round, era = roundEra(r), t = c.timer;
    if (c.phase === 'idle' || c.phase === 'ready') return ['prep', `<div class="kicker">CONNECTIONS</div><div class="title">TIME ROUTES</div>${flux()}${hosts()}${guests()}`];
    if (c.phase === 'matching') return ['matching', `<div class="kicker">TRIP ${r}/3 · ${esc(era.label)} · ${esc(era.year)}</div><div class="title">FIND YOUR MATCH</div>${t && t.kind === 'matching' ? huge('matching', 'amber') : ''}<div class="sub">Find the people with the same name tag on their phone.</div>`];
    if (c.phase === 'talk') return ['talk', `<div class="kicker">TRIP ${r}/3 · ${esc(era.label)} · ${esc(era.year)}</div><div class="rowx">${gauge()}${huge('talk')}</div>`];
    if (c.phase === 'roundEnd') return ['roundEnd', `<div class="title">88 MPH!</div>${carBox('warp')}${t && t.kind === 'break' ? huge('break', 'amber') : ''}`];
    if (c.phase === 'howto') return ['howto', `<div class="kicker">CONNECTIONS · THE MATCH</div><div class="title cy" style="font-size:clamp(28px,4.4vw,72px)">HOW THE MATCH WORKS</div>${window.MatchDemo ? MatchDemo.html({ lang: 'en', big: true }) : ''}`];
    if (c.phase === 'ranking' && c.locked) return ['rankLocked', `<div class="kicker">THE MATCH</div><div class="title cy">VOTING CLOSED</div><div class="count"><span id="rankDone">${c.rankingDone}</span><small> / ${c.rankingTotal} voted</small></div><div class="sub">The match is coming up…</div>`];
    if (c.phase === 'ranking') return ['ranking', `<div class="kicker">THE MATCH</div><div class="title cy">VOTE ON YOUR PHONE</div><div class="count"><span id="rankDone">${c.rankingDone}</span><small> / ${c.rankingTotal} voted</small></div><div class="bar"><i id="rankBar" style="width:${Math.round(100 * c.rankingDone / Math.max(1, c.rankingTotal))}%"></i></div>${t && t.kind === 'ranking' ? huge('ranking', 'green') : ''}`];
    if (c.phase === 'results') return ['results', `<div class="kicker">THE MATCH</div><div class="title">CHECK YOUR PHONE</div><div class="sub"><b>${c.mutualCount}</b> mutual ${c.mutualCount === 1 ? 'connection' : 'connections'}</div>${c.mutualPairs && c.mutualPairs.length ? `<div class="mutual">${c.mutualPairs.map(p => `<span>${esc(p[0].split(' ')[0])} ⚡ ${esc(p[1].split(' ')[0])}</span>`).join('')}</div>` : ''}`];
    return ['logo', `${logo()}${flux()}`];
  }
  // O final do deck: as frases passam uma a uma no canto da cabine (os créditos rolam no holograma) e param no agradecimento
  function startFinale() {
    clearInterval(S.finT);
    const c = (S.state && S.state.creditos) || {}, lines = [...(c.final || []), [c.fim || 'THE END', c.fimSub || '']];
    let i = 0; const show = () => { const f = $('#fin'); if (!f) return clearInterval(S.finT); $('#finA').textContent = lines[i][0]; $('#finB').textContent = lines[i][1]; f.classList.remove('sw'); void f.offsetWidth; f.classList.add('sw'); };
    show(); if (lines.length > 1) S.finT = setInterval(() => { if (++i >= lines.length - 1) clearInterval(S.finT); show(); }, 5000);
  }

  /* ---------- render / tick ---------- */
  function render() {
    const qr = $('#screenQr');
    qr.hidden = !S.state?.screen?.qrVisible;
    if (!qr.hidden && !qr.firstElementChild) qr.innerHTML = qrBox('SCAN TO JOIN');
    if (!S.state) return;
    applyAudio();
    const phase = S.state.cena?.kind === 'sucfim' ? S.state.cena.live?.fase : null;
    const beforeOpening = !phase || phase === 'slide7' || phase === 'slide8';
    window.Cenas?.prepareOpening(S.state.sucessoOpening || '', beforeOpening, () => {
      if (S.state?.cena?.kind === 'sucfim') Cenas.update(S.state);
      report();
    });
    // mudou o bloco no ar: transição do filme (não na primeira tela, nem com o telão preso em "relógio"/"logo")
    const info = blockInfo(S.state), auto = ((S.state.screen && S.state.screen.scene) || 'auto') === 'auto';
    const stepTr = !S.state.step || S.state.step.transition !== false || info.type === 'message' || info.type === 'standby'; // Preparar → Roteiro: cada passo diz se entra com a transição
    const changed = !!S.blk && S.blk.id !== info.id, plays = changed && auto && stepTr && !!S.state.settings && S.state.settings.transitions !== false;
    // Saindo do check-in sem todo mundo a bordo: o carro carrega até o fim (como se todos tivessem entrado) e só então o próximo passo entra
    if (changed && S.blk.type === 'checkin' && !S.filled && $('#count') && S.state.counts.checkedIn < S.state.counts.total) { if (!S.filling) fillToEnd(); return; }
    if (plays) playTransition(S.blk, info);
    else if (changed) stopTransition(); // entrou direto: uma transição que ainda estivesse passando sai da frente
    S.blk = info;
    const [key, html] = sceneFor();
    const pr = S.state.presentation;
    const dk = key === 'doc' && S.state.doc ? `${S.state.doc.rev}:${S.state.doc.message ? 1 : 0}:${S.state.settings.docImageUrl || ''}:${S.state.settings.docIdleVideoUrl || ''}:${S.state.settings.docTalkVideoUrl || ''}` : ''; // nova mensagem (ou a cena começou): monta de novo
    const ck = key === 'cena' ? S.state.cena.kind : key === 'closing' ? JSON.stringify(S.state.creditos || '').length : key === 'welcome' || key === 'logo' ? JSON.stringify(S.state.evento || '') + (key === 'welcome' && S.state.words && S.state.words.open ? '|perguntas' : '') + (key === 'welcome' && S.state.settings && S.state.settings.checkinCounts === false ? '|semnumeros' : '') : ''; // cena do deck no ar / conteúdo do evento
    const k = key === 'cena' ? `cena|${ck}` : `${key}|${dk}|${ck}|${pr ? pr.roomId + pr.activityId : ''}|${key === 'stage' ? JSON.stringify(S.state.stage) : ''}|${S.state.conn.round}|${S.state.conn.timer ? S.state.conn.timer.kind : ''}|${JSON.stringify(S.state.message)}|${S.state.conn.mutualCount}|${(S.state.conn.mutualPairs || []).length}|${key === 'closing' ? '' : S.people ? S.people.length : -1}|${(S.state.hosts || []).map(h => h.nome + (h.foto || '')).join() + JSON.stringify(S.state.especial || '')}`;
    if (k !== S.key) {
      if (key === 'projection' || $('#pStage')) resetProjection();
      if (window.DocCena) DocCena.unmount();
      if (window.Cenas) Cenas.unmount();
      if (window.Cabine) Cabine.unmount();
      clearInterval(S.finT);
      S.key = k; $('#scene').innerHTML = key === 'cena' ? Cenas.html(S.state) : html;
      $('#scene').classList.toggle('projection-scene', key === 'projection' || key === 'cena');
      $('#scene').dataset.key = key;
      mountCar(key);
      if (key === 'welcome') S.filled = false; // de volta ao check-in: na próxima saída, o carro carrega de novo
      if (key === 'doc') DocCena.mount($('#scene'), S.state);
      if (key === 'howto' && window.MatchDemo) MatchDemo.mount($('#scene'));
      if (key === 'cena') Cenas.mount($('#scene'), S.state, { car: () => S.car, remount: () => mountCar('cena'), flash, duck: on => { S.duck = !!on; applyAudio(); }, emit: (ev, data) => { if (S.socket) S.socket.emit(ev, data); }, report: () => setTimeout(report, 300) });
      if (key === 'closing' && window.Cabine) Cabine.mount($('#scene'), S.state, { people: () => loadPeople().then(() => (S.people || []).map(p => p.name)), onLines: startFinale, duck: on => { S.duck = !!on; applyAudio(); }, offset: () => S.offset || 0, hold: () => $('#tr').classList.contains('on') });
      if (key === 'roundEnd' || key === 'results') flash();
      if (window.Trilha && key !== S.fxKey) { // Conexões, créditos e avisos: cada etapa com o seu som (uma vez por etapa)
        const fx = { matching: ['whoosh', 'reveal'], talk: ['blip'], roundEnd: ['reveal'], results: ['fanfare'], ranking: ['whoosh', 'blip'], message: ['blip'], stage: ['whoosh'] }[key];
        if (fx) fx.forEach((n, i) => Trilha.sfx(n, 0, i * .35));
      }
      S.fxKey = key;
      if (key === 'projection') { patchProjection(); pollScreen(); }
      // O céu e a estrada rodam em loop em TODOS os blocos (parado, parecia que o telão tinha travado).
      // Telas calmas (bloco de fala, estratégia): fundo bem mais escuro e sem raios. Nas outras cenas do deck, só um pouco
      // mais escuro, para o texto ficar fácil de ler.
      S.calm = key === 'stage' || (key === 'cena' && Cenas.calm(S.state)); document.body.classList.toggle('calm', S.calm);
      document.body.classList.toggle('dim', key === 'cena' && !S.calm && Cenas.dim(S.state));
      if (key !== 'cena') S.duck = false; syncVideoGraphics();
    } else {
      const c = $('#count'); if (c) { c.textContent = S.state.counts.checkedIn; setEnergy(S.state.counts.checkedIn / Math.max(1, S.state.counts.total), S.checked !== null && S.state.counts.checkedIn > S.checked); }
      const fc = $('#fbCount'); if (fc && S.state.feedback) fc.textContent = S.state.feedback.count;
      const wa = $('#wAns'); if (wa && S.state.words) wa.textContent = S.state.words.count;
      if (key === 'projection') patchProjection();
      if (key === 'doc') DocCena.update(S.state);
      if (key === 'cena') { Cenas.update(S.state); syncVideoGraphics(); }
      const rd = $('#rankDone'); if (rd) { rd.textContent = S.state.conn.rankingDone; const b = $('#rankBar'); if (b) b.style.width = Math.round(100 * S.state.conn.rankingDone / Math.max(1, S.state.conn.rankingTotal)) + '%'; }
    }
    S.checked = S.state.counts.checkedIn;
    phoneTag();
    tick();
  }
  function tick() {
    $('#osdNow').textContent = ledNow();
    const led = $('#ledNow'); if (led) led.textContent = ledNow(true);
    if (!S.state) return;
    phoneTag();
    tickProjection();
    if (window.Cenas) Cenas.tick();
    const t = S.state.conn.timer, wrap = $('#cdwrap');
    if (!t || !wrap || wrap.dataset.kind !== t.kind) return;
    const left = t.paused ? t.remaining : Math.max(0, Math.round((t.endsAt - serverNow()) / 1000));
    $('#cd').textContent = fmt(left);
    wrap.classList.toggle('hurry', !t.paused && left <= 10);
    wrap.classList.toggle('paused', !!t.paused);
    if (t.kind === 'talk') {
      const frac = Math.min(1, Math.max(0, 1 - left / Math.max(1, t.duration)));
      const n = $('#needle'); if (n) n.style.transform = `rotate(${-90 + frac * 180}deg)`;
      const a = $('#gaugeArc'); if (a) a.setAttribute('stroke-dasharray', `${(frac * 100).toFixed(1)} 100`);
    }
  }
  setInterval(tick, 500);
  // Bipes dos cronômetros (Conexões, recebimento do Sucesso, tempo de fala):
  // um "pi" aos 30 s e um por segundo nos últimos 10 s. Saem do telão, a não ser que o som esteja no painel.
  setInterval(() => {
    if (!window.Trilha || !S.state) return;
    const st = S.state, sec = at => at - serverNow(); // milissegundos que faltam
    const t = st.conn.timer, pr = st.presentation, l = pr && pr.live, talk = pr && pr.draw && pr.draw.talk;
    Trilha.countdown('conn', t && !t.paused && t.kind !== 'break' && !pr && st.block === 'connections' ? sec(t.endsAt) : null);
    Trilha.countdown('suc', l && l.phase === 'run' && l.endsAt ? sec(l.endsAt) : null);
    Trilha.countdown('talk', talk && talk.endsAt ? sec(talk.endsAt) : null);
    const iv = st.cena && st.cena.kind === 'intervalo' ? st.cena.live : null;                            // cronômetro do intervalo
    Trilha.countdown('brk', iv && iv.phase === 'run' && iv.endsAt ? sec(iv.endsAt) : null);
  }, 100);
  setInterval(() => { if (!S.calm && Math.random() < .2) flash(); }, 9000);
  // efeitos sonoros do telão (a música vem do Spotify, no Painel do Doc): volume próprio, escolhido no painel
  function applyAudio() {
    if (!window.Trilha || !S.state || !S.state.audio) return;
    const a = S.state.audio, here = a.out !== 'painel';
    Trilha.apply({ sfx: here ? (a.sfx === undefined ? 100 : a.sfx) : 0, beeps: here && a.beeps !== false });
    spVolume();
  }

  /* ---------- Spotify: este telão vira um aparelho do Spotify ("Townhall · Telão") ----------
   * A conta do Spotify fica no Painel do Doc. O painel empresta ao telão (logado com a senha mestra) uma chave de acesso
   * temporária, que passa pelo servidor só na memória e se renova sozinha. Com ela, o Web Playback SDK do Spotify transforma
   * esta página num aparelho: no painel, "📺 Tocar no telão" (ou "Onde toca") manda a música para cá.
   * Enquanto passa um vídeo de cena ou o Doc fala, a música abaixa sozinha e depois volta. Exige Premium e Chrome/Edge. */
  function spNeed() { if (S.socket && S.socket.connected && S.sockMaster) S.socket.emit('spotify:need'); }
  function spToken(t) {
    const ok = t && typeof t.access === 'string' && t.access;
    if (!ok) { // o painel desconectou o Spotify: este telão deixa de ser um aparelho
      SPT.tok = null; SPT.exp = 0;
      if (SPT.player) { try { SPT.player.disconnect(); } catch { /* segue */ } SPT.player = null; }
      SPT.id = null; SPT.err = ''; SPT.loading = false; report(); return;
    }
    SPT.tok = t.access; SPT.exp = Date.now() + (Number(t.ttl) || 0);
    SPT.waiters.splice(0).forEach(cb => { try { cb(SPT.tok); } catch { /* segue */ } });
    clearTimeout(SPT.retry); SPT.retry = setTimeout(spNeed, Math.max(60000, SPT.exp - Date.now() - 5 * 60000)); // pede outra antes de vencer
    spBoot();
  }
  function spFail(msg) { SPT.err = msg; report(); }
  function spBoot() {
    if (SPT.player || SPT.loading || !SPT.tok) return;
    SPT.loading = true;
    const boot = () => {
      try {
        const p = SPT.player = new window.Spotify.Player({ name: 'Townhall · Telão', volume: .6,
          getOAuthToken: cb => { if (SPT.tok && SPT.exp - Date.now() > 90000) cb(SPT.tok); else { SPT.waiters.push(cb); spNeed(); } } });
        p.addListener('ready', ({ device_id }) => { SPT.id = device_id; SPT.err = ''; SPT.loading = false; SPT.vol = null; SPT.ducked = null; spVolume(); report(); });
        p.addListener('not_ready', () => { SPT.id = null; report(); });
        p.addListener('initialization_error', () => { SPT.loading = false; spFail('Este navegador não toca o Spotify. Abra o telão no Chrome ou no Edge.'); });
        p.addListener('authentication_error', () => { spFail('O Spotify recusou a chave. Abra o Spotify no Painel do Doc para renovar.'); SPT.exp = 0; spNeed(); });
        p.addListener('account_error', () => spFail('O Spotify só toca no telão com conta Premium.'));
        p.addListener('playback_error', e => spFail((e && e.message) || 'O Spotify não conseguiu tocar esta música no telão.'));
        p.addListener('autoplay_failed', () => spFail('Clique uma vez na tela do telão para liberar o som do Spotify.'));
        p.connect().then(ok => { if (!ok) { SPT.loading = false; spFail('O player do Spotify não conectou no telão.'); } });
      } catch (e) { SPT.loading = false; spFail('O player do Spotify falhou no telão.'); }
    };
    if (window.Spotify && window.Spotify.Player) return boot();
    window.onSpotifyWebPlaybackSDKReady = boot;
    if (document.querySelector('script[data-spotify]')) return;
    const sc = document.createElement('script'); sc.src = 'https://sdk.scdn.co/spotify-player.js'; sc.async = true; sc.dataset.spotify = '1';
    sc.onerror = () => { SPT.loading = false; sc.remove(); spFail('Não deu para carregar o player do Spotify no telão (sem internet ou rede bloqueada).'); };
    document.head.appendChild(sc);
  }
  // volume da música no telão: o 🎧 do painel; abaixa para 20% durante os vídeos das cenas e enquanto o Doc fala
  function spVolume() {
    const p = SPT.player; if (!p || !SPT.id || !S.state) return;
    const a = S.state.audio || {}, v = Number.isFinite(a.volume) ? a.volume : 60, duck = !!(S.duck || (window.DocCena && DocCena.speaking));
    if (v === SPT.vol && duck === SPT.ducked) return;
    SPT.vol = v; SPT.ducked = duck;
    p.setVolume(Math.max(0, Math.min(1, (v / 100) * (duck ? .2 : 1)))).catch(() => {});
  }
  // a cena do Doc avisa quando começa/para de falar e em que parte está: abaixa a música e conta para o Painel do Doc
  if (window.DocCena) { let rt = null; DocCena.onChange(() => { applyAudio(); clearTimeout(rt); rt = setTimeout(report, 150); }); }
  if (window.Trilha) {
    const chip = $('#soundChip');
    Trilha.onChange(locked => { chip.hidden = !locked; report(); });
    const unlock = () => { Trilha.unlock(); if (SPT.player && SPT.player.activateElement) { try { Promise.resolve(SPT.player.activateElement()).catch(() => {}); } catch { /* segue */ } } if (SPT.err && /Clique/.test(SPT.err)) { SPT.err = ''; report(); } };
    document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock);
  }
  // Nenhum quadro do cenário 3D precisa ser pintado atrás do filme ou da estratégia em tela cheia.
  function syncVideoGraphics() {
    const active = document.body.classList.contains('vs-open') ||
      [...document.querySelectorAll('#scene video')].some(v => !v.paused && !v.ended && !v.hidden);
    document.body.classList.toggle('video-running', active);
    window.Delorean3D?.pause(active);
  }
  for (const event of ['play', 'playing', 'pause', 'ended', 'emptied']) {
    document.addEventListener(event, e => { if (e.target.tagName === 'VIDEO') syncVideoGraphics(); }, true);
  }
  // fundo 3D: o mesmo céu e a mesma estrada do painel do Sucesso
  if (window.Delorean3D) Delorean3D.background($('#bg3d'), { dprMax: 1 });
  connect();
})();
