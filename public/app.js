/* ===== Back to the Future · app do participante =====
 * A primeira coisa que a pessoa faz é escolher o idioma (Português ou Español): o app inteiro passa para ele, inclusive
 * as dinâmicas (Conexões e Sucesso). O conteúdo do deck (agenda, títulos das cenas, prêmios) fica como foi
 * escrito, em inglês. O login fica guardado no aparelho: apagar a tela, fechar a aba ou perder a rede não tira
 * ninguém do evento, e a tela se atualiza sozinha quando o celular volta. */
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ini = n => String(n || '?').trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const pad = n => String(n).padStart(2, '0');
  const fmt = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const PALETTE = ['#ff6a00', '#ff2d95', '#2ee6d6', '#39ff6a', '#ffd21f', '#b980ff', '#ff5c5c', '#5cffd6', '#ffa94d', '#7fb2ff', '#f58cff', '#a8ff5c'];
  const hash = s => [...String(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const color = name => PALETTE[hash(name) % PALETTE.length];
  // avatar: a foto de perfil por cima das iniciais (se a foto não carregar, ficam as iniciais)
  const av = (p, cls = '') => `<div class="av ${cls} ${p.photo ? 'ph' : ''}" style="--c:${color(p.name)}">${esc(ini(p.name))}${p.photo ? `<img src="${esc(p.photo)}" alt="" decoding="async">` : ''}</div>`;
  const ERA_KEYS = ['presente', 'passado', 'futuro'];
  // escapa o texto e depois transforma URLs em links (o href nasce do texto já escapado)
  const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

  /* ---------------- o que fica guardado no aparelho ----------------
   * O login (token) fica no armazenamento do navegador e, de reserva, em um cookie de 30 dias: se um dos dois se
   * perder, o outro traz a pessoa de volta. Também ficam o nome, o idioma das dinâmicas e as respostas da nuvem de palavras. */
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } },
    del: k => { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
  };
  const cookie = {
    get: n => { try { const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; } catch { return null; } },
    set: (n, v) => { try { document.cookie = `${n}=${encodeURIComponent(v)}; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax`; } catch { /* segue */ } },
    del: n => { try { document.cookie = `${n}=; Path=/; Max-Age=0; SameSite=Lax`; } catch { /* segue */ } },
  };
  const savedToken = () => { const t = store.get('bttf.token') || cookie.get('bttf_token'); return t && /^[0-9a-f]{16,128}$/i.test(t) ? t : null; };
  const saveToken = t => { S.token = t; store.set('bttf.token', t); cookie.set('bttf_token', t); };
  const clearToken = () => { S.token = null; store.del('bttf.token'); cookie.del('bttf_token'); };

  /* ---------------- idioma ---------------- */
  const LANGS = { pt: 'Português', es: 'Español' };
  const startLang = () => { const l = store.get('bttf.lang'); return LANGS[l] ? l : (navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'pt'; };

  const S = {
    token: savedToken(),
    screen: savedToken() ? 'app' : 'splash',
    state: null, me: null, people: [], pick: null, q: '', offset: 0, socket: null,
    draft: [], editing: false, lastKey: '', audio: null, offline: false, lock: null, jump: true,
    lang: startLang(),                                                                  // idioma das dinâmicas: pt | es
    answerDraft: '', anon: false, sending: false, pendingAnswer: null, // resposta das dinâmicas do Sucesso
    wordsDraft: '', wordsSending: false, wordsEdit: false, checkingIn: false,
    fbDraft: { rating: 0, liked: '', improve: '' }, fbSending: false, fbEdit: false,                   // feedback do encerramento
    alertOn: 0,                                                                         // alerta de volta do intervalo que está na tela
    build: null, lastSync: 0, restoring: false, restored: false,
  };
  if (S.token && !store.get('bttf.token')) store.set('bttf.token', S.token); // voltou pelo cookie: guarda de novo no navegador
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)));
  // O nome do check-in fica guardado no celular: se o servidor esquecer todo mundo, o check-in é refeito sozinho.
  function rememberMe(me) {
    if (me && me.person) { store.set('bttf.name', me.person.name); store.set('bttf.pid', String(me.person.id)); }
    else { store.del('bttf.name'); store.del('bttf.pid'); store.del('bttf.epoch'); store.del('bttf.words'); }
  }

  /* ---------------- idioma do app ----------------
   * L(en, pt, es): o texto no idioma que a pessoa escolheu no login (português ou espanhol). O texto em inglês só aparece se o
   * Doc fixar "sempre em inglês" (Preparar → Ajustes): aí o app fica em inglês e a escolha vale só para as dinâmicas e para
   * as duas perguntas da nuvem de palavras. */
  const fixedEn = () => !!(S.state && S.state.settings && S.state.settings.appLang === 'en');
  const ui = () => (fixedEn() ? 'en' : S.lang);
  const L = (en, pt, es) => { const u = ui(); return u === 'pt' ? pt : u === 'es' ? es : en; };
  const dyn = () => (S.lang === 'es' ? 'es' : 'pt'); // idioma das dinâmicas
  const langOpts = () => ['pt', 'es'];

  /* ---------------- textos das dinâmicas: português e espanhol ---------------- */
  const D = {
    pt: {
      here: '📱 Esta dinâmica acontece aqui, no seu celular', langSet: 'Dinâmicas em português',
      coordTitle: 'Você está na coordenação', coord: w => `Você não participa ${{ sucesso: 'desta dinâmica', connections: 'das duplas deste bloco' }[w]}. Acompanhe pelo telão.`,
      look: 'Olhe para o telão.', eyes: 'Olhos no telão. 👀', and: 'e', with: 'com',
      // Sucesso
      sKick: n => `DE VOLTA PARA O SUCESSO · DINÂMICA ${n}`, myAnswers: n => (n > 1 ? 'Suas respostas' : 'Sua resposta'), noName: 'sem nome',
      drawn: 'Viajante sorteado', itsYou: n => `É você, ${n}! ⚡`, talkTime: 'tempo de fala', tellAll: 'Conte para todo mundo. O telão está com você.',
      answeringAs: 'Respondendo como', ansPh: 'Compartilhe sua ideia…', anon: 'Enviar sem meu nome', sending: 'Enviando…', retry: '↻ Tentar enviar de novo', send: '⚡ Enviar resposta',
      mayShow: 'Sua resposta pode aparecer no telão.', sent: 'Resposta enviada!', sPaused: '❚❚ RECEBIMENTO PAUSADO PELO DOC', sDone: 'Recebimento encerrado',
      syncing: 'Sincronizando com a linha do tempo…', sWait: 'Aguarde: o Doc vai abrir o recebimento.', received: 'respostas recebidas',
      tWrite: 'Escreva sua resposta antes de enviar.', tDup: 'Envio confirmado! Sua resposta já está no telão.', tSent: 'Resposta enviada! ⚡', tOffAns: 'Sem conexão. Sua resposta está guardada: toque para tentar de novo.',
      // Conexões
      prep: 'Preparando as viagens', trip: 'VIAGEM', eras: { presente: 'PRESENTE', passado: 'PASSADO', futuro: 'FUTURO' }, offRoute: 'Fora da rota', offRouteBody: 'Você entrou depois do sorteio. Fale com o apresentador.',
      talkIn: 'a conversa começa em', waiting: 'aguardando', find: names => `Encontre ${names} pela foto. Não se conhecem? Toque em <b style="color:var(--txt)">Nome gigante</b> e levante o celular.`, paused: '❚❚ PAUSADO', pausedDoc: '❚❚ PAUSADO PELO DOC', next: 'Próxima →',
      mph: '88 MPH atingidos!', rankIn: 'o match em', nextTripIn: 'próxima viagem em', route: 'OUTATIME · ROTA', noQ: 'SEM PERGUNTAS', noQBody: 'O banco de perguntas está vazio. Conversem livremente!',
      noTrips: 'Sem viagens registradas', noTripsBody: 'Você não participou das rodadas, então não há em quem votar.', rankSent: 'Voto enviado!', ranked: (a, b) => `${a} de ${b} já votaram`, rankedT: (a, b) => `${a} de ${b} viajantes já votaram`,
      resultIn: 'resultado em', change: 'Alterar ordem', rankTitle: 'Vote nas pessoas', rankHow: 'Toque na ordem: primeiro quem mais combinou com você. No trio, cada pessoa conta separado.', rankCloses: 'a votação fecha em', howT: 'Como funciona o match', howWait: 'Olhe para o telão. A votação já vai abrir aqui no celular.', howSteps: ['Coloque em ordem as pessoas com quem conversou.', 'Envie. Ninguém vê a sua ordem.', 'O match chega aqui no celular.'], howWho: 'Você vai votar em:', locked: 'Votação encerrada', lockedBody: 'O match já vai chegar. Fique de olho no celular.', lockedLate: 'A votação fechou antes do seu voto. O match já vai chegar.', tripN: n => `Viagem ${n}`, redo: 'Refazer', sendRank: 'Enviar ⚡',
      tRanked: 'Voto enviado! ⚡', noServer: 'Sem resposta do servidor', noConn: 'Sem conexão', talkHost: 'Fale com o apresentador.', yourConn: 'Sua conexão do futuro', mutual: '⚡ CONEXÃO MÚTUA', coffee: n => `Marque um café com ${n}. ☕`,
      wTrip: (n, y) => `VIAGEM ${n} · RUMO A ${y}`, wBack: 'VOLTANDO PARA O PRESENTE...', wCalc: 'CALCULANDO CONEXÕES...', wConn: 'RUMO ÀS CONEXÕES', wDest: x => `DESTINO: ${x}`, lookWarp: '👀 OLHE PARA O TELÃO',
      // Visão 2027 · o Doc (fecha o Sucesso)
      docMsg: 'MENSAGEM DO DOC · DIRETO DE 2027', gazette: 'GAZETA DO FUTURO · 1º DE JANEIRO DE 2027', lookBig: 'OLHE PARA O TELÃO', docComing: 'O DOC ESTÁ CHEGANDO', docArrived: 'O Doc acabou de chegar de 2027 com uma mensagem para vocês.', docSignal: 'Um sinal vindo de 2027 está chegando ao telão.',
    },
    es: {
      here: '📱 Esta dinámica ocurre aquí, en tu celular', langSet: 'Dinámicas en español',
      coordTitle: 'Estás en la coordinación', coord: w => `No participas ${{ sucesso: 'en esta dinámica', connections: 'en las parejas de este bloque' }[w]}. Síguelo en la pantalla.`,
      look: 'Mira la pantalla.', eyes: 'Ojos en la pantalla. 👀', and: 'y', with: 'con',
      sKick: n => `DE VUELTA AL ÉXITO · DINÁMICA ${n}`, myAnswers: n => (n > 1 ? 'Tus respuestas' : 'Tu respuesta'), noName: 'sin nombre',
      drawn: 'Viajero sorteado', itsYou: n => `¡Eres tú, ${n}! ⚡`, talkTime: 'tiempo para hablar', tellAll: 'Cuéntaselo a todos. La pantalla está contigo.',
      answeringAs: 'Respondiendo como', ansPh: 'Comparte tu idea…', anon: 'Enviar sin mi nombre', sending: 'Enviando…', retry: '↻ Intentar enviar de nuevo', send: '⚡ Enviar respuesta',
      mayShow: 'Tu respuesta puede aparecer en la pantalla.', sent: '¡Respuesta enviada!', sPaused: '❚❚ RECEPCIÓN PAUSADA POR EL DOC', sDone: 'Recepción cerrada',
      syncing: 'Sincronizando con la línea del tiempo…', sWait: 'Espera: el Doc va a abrir la recepción.', received: 'respuestas recibidas',
      tWrite: 'Escribe tu respuesta antes de enviar.', tDup: '¡Envío confirmado! Tu respuesta ya está en la pantalla.', tSent: '¡Respuesta enviada! ⚡', tOffAns: 'Sin conexión. Tu respuesta está guardada: toca para intentar de nuevo.',
      prep: 'Preparando los viajes', trip: 'VIAJE', eras: { presente: 'PRESENTE', passado: 'PASADO', futuro: 'FUTURO' }, offRoute: 'Fuera de ruta', offRouteBody: 'Entraste después del sorteo. Habla con el presentador.',
      talkIn: 'la conversación empieza en', waiting: 'esperando', find: names => `Encuentra a ${names} por la foto. ¿No se conocen? Toca <b style="color:var(--txt)">Nombre gigante</b> y levanta el celular.`, paused: '❚❚ PAUSADO', pausedDoc: '❚❚ PAUSADO POR EL DOC', next: 'Siguiente →',
      mph: '¡88 MPH alcanzadas!', rankIn: 'el match en', nextTripIn: 'próximo viaje en', route: 'OUTATIME · RUTA', noQ: 'SIN PREGUNTAS', noQBody: 'El banco de preguntas está vacío. ¡Conversen libremente!',
      noTrips: 'Sin viajes registrados', noTripsBody: 'No participaste en las rondas, así que no hay a quién votar.', rankSent: '¡Voto enviado!', ranked: (a, b) => `${a} de ${b} ya votaron`, rankedT: (a, b) => `${a} de ${b} viajeros ya votaron`,
      resultIn: 'resultado en', change: 'Cambiar el orden', rankTitle: 'Vota por las personas', rankHow: 'Toca en orden: primero quien más conectó contigo. En el trío, cada persona cuenta por separado.', rankCloses: 'la votación cierra en', howT: 'Cómo funciona el match', howWait: 'Mira la pantalla. La votación se abre aquí en el celular en un momento.', howSteps: ['Ordena a las personas con las que conversaste.', 'Envía. Nadie ve tu orden.', 'El match llega aquí al celular.'], howWho: 'Vas a votar por:', locked: 'Votación cerrada', lockedBody: 'El match ya viene. Atento al celular.', lockedLate: 'La votación cerró antes de tu voto. El match ya viene.', tripN: n => `Viaje ${n}`, redo: 'Rehacer', sendRank: 'Enviar ⚡',
      tRanked: '¡Voto enviado! ⚡', noServer: 'Sin respuesta del servidor', noConn: 'Sin conexión', talkHost: 'Habla con el presentador.', yourConn: 'Tu conexión del futuro', mutual: '⚡ CONEXIÓN MUTUA', coffee: n => `Agenda un café con ${n}. ☕`,
      wTrip: (n, y) => `VIAJE ${n} · RUMBO A ${y}`, wBack: 'VOLVIENDO AL PRESENTE...', wCalc: 'CALCULANDO CONEXIONES...', wConn: 'RUMBO A LAS CONEXIONES', wDest: x => `DESTINO: ${x}`, lookWarp: '👀 MIRA LA PANTALLA',
      docMsg: 'MENSAJE DEL DOC · DIRECTO DESDE 2027', gazette: 'GACETA DEL FUTURO · 1.º DE ENERO DE 2027', lookBig: 'MIRA LA PANTALLA', docComing: 'EL DOC ESTÁ LLEGANDO', docArrived: 'El Doc acaba de llegar de 2027 con un mensaje para ustedes.', docSignal: 'Una señal de 2027 está llegando a la pantalla.',
    },
  };
  const t = (key, ...a) => { const v = D[dyn()][key] ?? D.pt[key]; return typeof v === 'function' ? v(...a) : v; };
  const tx = (pt, es) => (S.lang === 'es' && es ? es : pt); // texto que vem do servidor com a versão em espanhol
  // Sucesso: as perguntas das quatro dinâmicas em espanhol (valem enquanto a pergunta for a original)
  const SUC_ES = {
    d1: ['O que você considera um sucesso?', '¿Qué consideras un éxito?'],
    d2: ['Olhando para 2026, o que fez você pensar: “isso foi um sucesso”?', 'Mirando hacia 2026, ¿qué te hizo pensar: “esto fue un éxito”?'],
    d3: ['O que você fez (projeto, agente ou aprendizado) em 2026 com a ajuda da IA?', '¿Qué hiciste (proyecto, agente o aprendizaje) en 2026 con la ayuda de la IA?'],
    d4: ['O que aconteceu para você dizer: “2027 foi um sucesso”?', '¿Qué pasó para que digas: “2027 fue un éxito”?'],
  };
  const sucQ = p => { const e = SUC_ES[p.activityId]; return S.lang === 'es' && e && e[0] === p.question ? e[1] : p.question; };
  const GUIDE_ES = { DESAFIO: 'DESAFÍO', 'COMO USOU IA': 'CÓMO USÓ IA', IMPACTO: 'IMPACTO' };
  const CAT_ES = { quebragelo: 'ROMPEHIELO', conexao: 'CONEXIÓN', alem: 'MÁS ALLÁ DE LO OBVIO' };
  const look = () => L('👀 Look at the big screen.', '👀 Olhe para o telão.', '👀 Mira la pantalla.');
  const here = () => `<div class="phonechip">${esc(t('here'))}</div>`; // nas dinâmicas: o aviso de que é no celular

  /* ---------------- util ---------------- */
  const serverNow = () => Date.now() + S.offset;
  // Sorteio do Sucesso: o telão gira os nomes por 2,4 s antes de revelar. O celular espera a mesma revelação (não entrega o nome antes do telão).
  const DRAW_SPIN = 2400, drawSpinning = d => !!d && serverNow() - d.at < DRAW_SPIN;
  const ledNow = () => { const d = new Date(serverNow()); return `${MONTHS[d.getMonth()]} ${pad(d.getDate())} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const roundEra = r => { const e = (S.state && S.state.conn.eras[ERA_KEYS[(Math.max(1, r) - 1) % 3]]) || { key: '', label: '', year: '', led: '' }; return { ...e, label: t('eras')[e.key] || e.label }; };
  function toast(msg, err) {
    const el = $('#toast'); el.textContent = msg; el.classList.toggle('err', !!err); el.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 3200);
  }
  function unlockAudio() {
    try { if (!S.audio) S.audio = new (window.AudioContext || window.webkitAudioContext)(); if (S.audio.state === 'suspended') S.audio.resume(); } catch { /* sem áudio */ }
  }
  function beep(kind = 'ok') {
    try {
      if (!S.audio) return;
      const c = S.audio, seq = kind === 'end' ? [880, 660, 440] : kind === 'result' ? [523, 659, 784, 1046] : [660, 880];
      seq.forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(.2, c.currentTime + i * .16); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + i * .16 + .15);
        o.connect(g).connect(c.destination); o.start(c.currentTime + i * .16); o.stop(c.currentTime + i * .16 + .16);
      });
    } catch { /* ignora */ }
  }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch { /* ignora */ } };
  // Vibração que chama a atenção. Android: o padrão de vibração. iPhone (o Safari não tem vibrate): o "toque" que o iOS 18+
  // dá ao virar um interruptor (<input switch>), repetido algumas vezes; em versões antigas do iOS, não vibra (fica o som e o flash).
  function haptic(pattern) {
    if (navigator.vibrate) return buzz(pattern);
    try {
      let lb = document.getElementById('hapticSw');
      if (!lb) {
        lb = document.createElement('label'); lb.id = 'hapticSw'; lb.setAttribute('aria-hidden', 'true');
        lb.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
        const sw = document.createElement('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
        lb.appendChild(sw); document.body.appendChild(lb);
      }
      const n = Math.max(1, Math.ceil(pattern.filter((_, i) => i % 2 === 0).length));
      for (let i = 0; i < n * 2; i++) setTimeout(() => lb.click(), i * 140);
    } catch { /* sem vibração */ }
  }
  /* ---- Alerta de volta do intervalo ----
   * Quando o cronômetro do intervalo zera (ou o Doc dispara na mão), o celular mostra um "alerta de emergência" como os da
   * defesa civil: cartão por cima de tudo, o toque de duas notas e vibração. Sai com OK, quando o Doc silencia ou quando o
   * evento segue. (Só aparece com o app aberto: uma página da web não consegue acordar um celular bloqueado.) */
  // a sirene sai por um volume só dela: o OK (ou o Doc silenciando) corta o toque na hora, mesmo no meio dos 4 toques
  function stopSiren() {
    const b = S.sirenBus; if (!b) return; S.sirenBus = null;
    try { b.gain.setTargetAtTime(0, S.audio.currentTime, .03); setTimeout(() => { try { b.disconnect(); } catch { /* já saiu */ } }, 400); } catch { /* sem áudio */ }
  }
  function siren() {
    try {
      if (!S.audio) return; const c = S.audio; if (c.state === 'suspended') c.resume();
      stopSiren(); const bus = S.sirenBus = c.createGain(); bus.connect(c.destination);
      const t0 = c.currentTime + .05;
      for (let i = 0; i < 4; i++) for (const f of [853, 960]) { // as duas notas dos alertas de emergência, em 4 toques
        const o = c.createOscillator(), g = c.createGain(), at = t0 + i * 1.15; o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.25, at + .02); g.gain.setValueAtTime(.25, at + .78); g.gain.linearRampToValueAtTime(0, at + .82);
        o.connect(g).connect(bus); o.start(at); o.stop(at + .85);
      }
    } catch { /* sem áudio */ }
  }
  const alertAt = () => { const c = currentCena(); return c && c.kind === 'intervalo' && c.live && c.live.alerta ? c.live.alerta : 0; };
  function checkAlert() {
    const at = alertAt(), el = $('#ealert'); if (!el) return;
    if (at && String(at) !== store.get('bttf.alert')) {
      if (S.alertOn === at) return;
      const c = currentCena(); S.alertOn = at;
      $('#eaTitle').textContent = own(c.alertaTitulo || 'Emergency alert'); $('#eaBody').textContent = own(c.alertaTexto || 'The break is over. The DeLorean leaves for 2027 in a moment: return to your seat now.'); $('#eaFrom').textContent = own(c.alertaOrigem || '');
      $('#eaOk').textContent = L('OK · I\'m on my way', 'OK · Estou voltando', 'OK · Ya voy');
      el.classList.add('on'); el.setAttribute('aria-hidden', 'false');
      siren(); haptic([700, 250, 700, 250, 700, 250, 1200]); flashSky(); // (haptic: no iPhone também vibra)
      clearInterval(checkAlert._t); let n = 0; checkAlert._t = setInterval(() => { if (!S.alertOn || ++n > 2) return clearInterval(checkAlert._t); siren(); haptic([700, 250, 700]); }, 9000); // insiste mais duas vezes
    } else if (S.alertOn) hideAlert();
  }
  function hideAlert() { S.alertOn = 0; clearInterval(checkAlert._t); buzz(0); stopSiren(); const el = $('#ealert'); if (el) { el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); } }
  function dismissAlert() { const at = alertAt() || S.alertOn; if (at) store.set('bttf.alert', String(at)); hideAlert(); }
  // A tela do celular fica acesa nos momentos em que a dinâmica é no celular: encontro e conversa das Conexões,
  // e recebimento aberto do Sucesso.
  function phoneBusy() {
    if (S.screen !== 'app' || !S.state || !S.me) return false;
    const pr = currentPresentation(); if (pr) return sucPhase(pr) === 'run';
    if (needWords()) return true;                                                                             // respondendo as duas perguntas
    if (S.state.block === 'closing') return !S.me.feedback || S.fbEdit;                                       // respondendo o feedback
    return S.state.block === 'connections' && ['matching', 'talk'].includes(S.state.conn.phase);
  }
  async function wakeLock() {
    try {
      if (!('wakeLock' in navigator)) return;
      const want = phoneBusy() && document.visibilityState === 'visible';
      if (want && !S.lock) { S.lock = await navigator.wakeLock.request('screen'); S.lock.addEventListener('release', () => { S.lock = null; }); }
      else if (!want && S.lock) { const l = S.lock; S.lock = null; await l.release(); }
    } catch { S.lock = null; }
  }
  function flashSky() { const f = $('#skyFlash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  // Viagem no tempo: o velocímetro sobe até 88 MPH em "ms" (pelo relógio, para durar o mesmo em qualquer celular) e vem o clarão.
  function warp(msg, cb, ms = 950) {
    const w = $('#warp'); $('#warpMsg').textContent = msg || L('ACCELERATING...', 'ACELERANDO...', 'ACELERANDO...');
    w.classList.remove('go'); w.classList.add('on'); w.setAttribute('aria-hidden', 'false');
    const t0 = performance.now(); clearInterval(warp._t);
    warp._t = setInterval(() => {
      const v = Math.min(88, Math.round(88 * (performance.now() - t0) / ms)); $('#warpSpeed').textContent = v;
      if (v >= 88) {
        clearInterval(warp._t); void w.offsetWidth; w.classList.add('go'); buzz([60, 40, 120]);
        setTimeout(() => { cb && cb(); }, 320);
        setTimeout(() => { w.classList.remove('on', 'go'); w.setAttribute('aria-hidden', 'true'); $('#warpSpeed').textContent = '0'; }, 700);
      }
    }, 42);
  }
  function setOffline(off) { S.offline = off; const b = $('#offline'); if (b) { b.textContent = L('⚠ Lost connection to the timeline · reconnecting…', '⚠ Sem conexão com a linha do tempo · reconectando…', '⚠ Sin conexión con la línea del tiempo · reconectando…'); b.classList.toggle('on', !!off); } }

  /* ---------------- rede ----------------
   * O tempo real vem por WebSocket. Para ninguém ficar com a tela parada: quando o celular volta (tela acesa, aba de
   * volta, rede de volta) a conexão é refeita na hora; se o WebSocket não responder, o estado vem por HTTP; e, de
   * tempos em tempos, o app confere por HTTP se está em dia. Se o servidor publicar uma versão nova, a página recarrega. */
  function connect() {
    // requestTimeout: no modo HTTP (polling), um pedido sem resposta desiste em 20 s (o servidor responde a cada 10 s): pedidos
    // presos numa rede muda não se acumulam (o navegador só abre 6 conexões por site e o app não voltaria sozinho)
    S.socket = io({ transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelay: 500, reconnectionDelayMax: 3000, timeout: 8000, requestTimeout: 20000 });
    S.socket.on('connect', () => { setOffline(false); hello(); });
    S.socket.on('connect_error', () => sync()); // o WebSocket não conectou: confere por HTTP (ver sync: se o HTTP responder, a próxima tentativa começa por ele)
    S.socket.on('disconnect', () => { setOffline(true); });
    S.socket.io.on('reconnect_attempt', () => { setOffline(true); });
    S.socket.on('state', st => { S.state = st; S.offset = st.now - Date.now(); checkBuild(st); maybeRender(); });
    S.socket.on('me', me => {
      if (me === null && S.token) { // check-in desfeito, evento reiniciado ou outro aparelho assumiu este nome
        // (o apresentador encerrou o check-in ou o mesmo nome entrou em outro celular: a mensagem não acusa ninguém)
        dropLogin(); toast(L('Your check-in ended on this phone (the host ended it or your name was picked on another phone). Pick your name again.', 'O seu check-in foi encerrado neste celular (pelo apresentador ou porque o seu nome entrou em outro aparelho). Escolha o seu nome de novo.', 'Tu check-in se cerró en este celular (lo cerró el presentador o tu nombre entró en otro aparato). Elige tu nombre de nuevo.'), true); maybeRender(true); return;
      }
      S.me = me; if (me) rememberMe(me); maybeRender();
    });
    S.socket.on('group:update', ({ groupId, position }) => {
      if (S.me && S.me.group && S.me.group.id === groupId && S.me.group.position !== position) { S.me.group.position = position; patchQuestion(true); }
    });
    // avisos das telas do townhall: em inglês, com versão em português e espanhol · avisos das dinâmicas: em português, com versão em espanhol
    S.socket.on('notify', n => { const x = (ui() !== 'en' && n[ui()]) || (S.lang === 'es' && !n.pt && n.es) || n; toast(`${x.title || ''}${x.body ? ' · ' + x.body : ''}`); });
    // Reconhecimento: a carga do Flux Capacitor sobe com os toques de todo mundo
    S.socket.on('cena:pulse', p => { const c = currentCena(); if (c && p && p.kind === c.kind && c.live) { c.live.carga = p.carga; patchCharge(); } });
  }
  function dropLogin() { clearToken(); rememberMe(null); S.me = null; S.wordsEdit = false; S.wordsDraft = ''; S.fbEdit = false; S.answerDraft = ''; S.pendingAnswer = null; if (S.screen === 'app') S.screen = 'splash'; }
  // O que o servidor respondeu (pelo WebSocket ou por HTTP): o estado do evento e quem sou eu
  function applySync(res) {
    if (!res || !res.state) return false;
    S.offset = (res.now || res.state.now) - Date.now(); S.state = res.state; S.lastSync = Date.now(); checkBuild(res.state);
    if (res.ok) {
      S.me = res.me; S.screen = 'app'; rememberMe(res.me); if (res.epoch) store.set('bttf.epoch', res.epoch);
      if (S.restored) { S.restored = false; resendWords(); }
    } else if (S.token) {
      // O servidor não conhece este login. Se o banco dele nasceu de novo (reiniciou e esqueceu todo mundo), o celular
      // refaz o check-in sozinho, com o mesmo nome. Se o banco é o mesmo, foi o apresentador que encerrou o check-in.
      const pid = Number(store.get('bttf.pid')), name = store.get('bttf.name'), was = store.get('bttf.epoch');
      if (res.epoch && was && res.epoch !== was && pid && name) { restore(pid, name); return true; }
      dropLogin();
    } else { S.me = null; if (S.screen === 'app') S.screen = 'splash'; }
    return true;
  }
  async function restore(pid, name) {
    if (S.restoring) return; S.restoring = true;
    try {
      const r = await api('/api/checkin', { personId: pid, name, token: S.token, answer: cachedWords()?.[0] });
      saveToken(r.token); if (r.epoch) store.set('bttf.epoch', r.epoch); S.restored = true;
    } catch (e) { if (e.status && e.status < 500) { dropLogin(); maybeRender(true); } } // recusado pelo servidor: volta para o login · sem rede ou servidor fora: tenta de novo no próximo ciclo
    finally { S.restoring = false; }
    if (S.restored) hello();
  }
  // depois de refazer o check-in sozinho, as respostas da nuvem de palavras que a pessoa já tinha escrito voltam para o servidor
  function cachedWords() { try { return JSON.parse(store.get('bttf.words') || 'null'); } catch { return null; } }
  function resendWords() {
    const w = cachedWords();
    if (S.me && !S.me.words && Array.isArray(w) && w[0]) api('/api/words', { token: S.token, words: w, restore: true }).then(r => { if (r.me) { S.me = r.me; maybeRender(); } }).catch(() => { /* a pessoa responde de novo */ });
  }
  function hello() {
    if (!S.socket) return;
    const token = S.token;
    S.socket.timeout(7000).emit('hello', { token }, (err, res) => {
      if (token !== S.token) return;
      if (err) { sync(); if (S.socket.connected) { S.socket.disconnect(); S.socket.connect(); } return; } // conexão "zumbi" (celular que dormiu): refaz
      applySync(res); maybeRender(true);
    });
  }
  // plano B por HTTP: o mesmo estado, sem depender do WebSocket. Desiste em 10 s (numa rede muda, pedidos presos se acumulariam
  // e ocupariam as conexões do navegador). Se o HTTP respondeu e o WebSocket continua sem conectar, a rede "engole" o WebSocket
  // (alguns Wi-Fi de evento): as próximas tentativas começam pelo HTTP (polling) e sobem para WebSocket quando der.
  async function sync() {
    if (S.syncing) return; S.syncing = true; // um pedido por vez
    const token = S.token, ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = ctl ? setTimeout(() => ctl.abort(), 10000) : 0;
    try {
      const r = await fetch('/api/me?token=' + encodeURIComponent(token || ''), { cache: 'no-store', ...(ctl ? { signal: ctl.signal } : {}) });
      if (!r.ok) return;
      const result = await r.json();
      if (S.socket && !S.socket.connected) { const o = S.socket.io.opts; if (o.transports[0] !== 'polling') o.transports = ['polling', 'websocket']; }
      if (token === S.token && applySync(result)) maybeRender();
    } catch { /* sem rede agora: o próximo ciclo tenta de novo */ }
    finally { clearTimeout(tm); S.syncing = false; }
  }
  // o celular voltou (tela acesa, aba de volta, rede de volta): atualiza na hora
  function wake() {
    if (!S.socket) return;
    if (S.socket.connected) hello(); else { S.socket.connect(); sync(); }
    wakeLock(); unlockAudio();
  }
  setInterval(() => {
    if (document.hidden || !S.socket) return;
    if (!S.socket.connected) { S.socket.connect(); sync(); }
    else if (Date.now() - S.lastSync > 70000) sync(); // de tempos em tempos confere por HTTP (e mantém o servidor acordado)
  }, 15000 + Math.floor(Math.random() * 5000));
  // versão nova do app publicada: recarrega sozinho (sem atrapalhar quem está digitando e sem entrar em laço)
  function checkBuild(st) {
    if (!st || !st.build) return;
    if (!S.build) { S.build = st.build; return; }
    if (st.build === S.build || S.reloading) return;
    let done = null; try { done = sessionStorage.getItem('bttf.reload'); } catch { done = null; }
    if (done === st.build) return;
    S.reloading = true;
    // espera enquanto houver algo começado na tela (texto, estrelas, nome escolhido, ordem do voto); no máximo 10 min
    const t0 = Date.now(), go = () => {
      const a = document.activeElement, fb = S.fbDraft || {}, fbOpen = S.state && S.state.block === 'closing' && S.me && (!S.me.feedback || S.fbEdit);
      // (campo de texto em foco com algo escrito; a caixinha escondida da vibração do iPhone não conta)
      const typing = (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/checkbox|radio/.test(a.type))) && a.value) || S.answerDraft || S.sending || S.rfSending || S.wordsSending || S.checkingIn || S.fbSending
        || S.pick || ((S.wordsDraft || '').trim() && (S.wordsEdit || needWords())) || (S.draft && S.draft.length) || S.editing
        || (fbOpen && (fb.rating || (fb.liked || '').trim() || (fb.improve || '').trim()));
      if (typing && Date.now() - t0 < 600000) return setTimeout(go, 3000);
      try { sessionStorage.setItem('bttf.reload', st.build); } catch { /* segue */ }
      location.reload();
    };
    setTimeout(go, 500 + Math.random() * 2500); // os celulares não recarregam todos no mesmo instante
  }
  // Pedidos com prazo. Os envios (check-in, nuvem, Sucesso, feedback, checkout) não duplicam no servidor, então, quando a rede
  // falha, tentam de novo sozinhos: até 6 vezes (uns 45 s no pior caso), cada uma desistindo em 6 s (cada tentativa abortada
  // descarta uma conexão "morta": roteador que reiniciou, troca de ponto de acesso), com pausas crescentes entre elas (0,4 s
  // até 3 s: cobrem a troca de Wi-Fi para 4G, quando o erro é imediato). Enquanto tenta, avisa "Conexão instável". A lista de
  // nomes (GET) tenta uma vez, em até 15 s, e tem a sua própria repetição. Resposta do servidor com erro não repete, menos 502,
  // 503 e 504 (o Render reiniciando). Sem rede de vez: avisa no idioma da pessoa, sem status, e quem chamou guarda o que foi escrito.
  const offMsg = () => L('No connection. Try again.', 'Sem conexão. Tente de novo.', 'Sin conexión. Inténtalo de nuevo.');
  // Os avisos do servidor que podem chegar ao celular vêm numa língua só (português ou inglês): aqui saem na língua da pessoa.
  // Aviso que não estiver na lista aparece como veio.
  const SRV_MSG = {
    'Pessoa não encontrada.': ['Person not found.', 'Pessoa não encontrada.', 'Persona no encontrada.'],
    'Essa pessoa está marcada como ausente. Fale com o apresentador.': ['This person is marked as absent. Talk to the presenter.', 'Essa pessoa está marcada como ausente. Fale com o apresentador.', 'Esta persona está marcada como ausente. Habla con el presentador.'],
    'Write your answer.': ['Write your answer.', 'Escreva a sua resposta.', 'Escribe tu respuesta.'],
    'Your check-in is no longer active. Pick your name again.': ['Your check-in is no longer active. Pick your name again.', 'O seu check-in não está mais ativo. Escolha o seu nome de novo.', 'Tu check-in ya no está activo. Elige tu nombre de nuevo.'],
    'Seu check-in não está mais ativo. Escolha seu nome de novo.': ['Your check-in is no longer active. Pick your name again.', 'O seu check-in não está mais ativo. Escolha o seu nome de novo.', 'Tu check-in ya no está activo. Elige tu nombre de nuevo.'],
    'The word cloud is already closed.': ['The word cloud is already closed.', 'A nuvem de palavras já foi fechada.', 'La nube de palabras ya está cerrada.'],
    'The feedback form opens at the end of the Townhall.': ['The feedback form opens at the end of the Townhall.', 'O feedback abre no fim do Townhall.', 'El feedback se abre al final del Townhall.'],
    'Pick a rating from 1 to 5.': ['Pick a rating from 1 to 5.', 'Escolha uma nota de 1 a 5.', 'Elige una nota del 1 al 5.'],
    'Answer both feedback questions.': ['Answer both feedback questions.', 'Responda as duas perguntas do feedback.', 'Responde las dos preguntas del feedback.'],
    'Escreva uma resposta de até 50 caracteres.': ['Write an answer of up to 50 characters.', 'Escreva uma resposta de até 50 caracteres.', 'Escribe una respuesta de hasta 50 caracteres.'],
    'Recebimento pausado pelo apresentador.': ['The presenter paused the answers.', 'Recebimento pausado pelo apresentador.', 'El presentador pausó las respuestas.'],
    'O recebimento desta dinâmica foi encerrado.': ['This activity is no longer taking answers.', 'O recebimento desta dinâmica foi encerrado.', 'Esta dinámica ya no recibe respuestas.'],
    'Aguarde o apresentador iniciar esta dinâmica.': ['Wait for the presenter to start this activity.', 'Aguarde o apresentador iniciar esta dinâmica.', 'Espera a que el presentador inicie esta dinámica.'],
    'Sala não encontrada. Confira o QR code.': ['Room not found. Check the QR code.', 'Sala não encontrada. Confira o QR code.', 'Sala no encontrada. Revisa el código QR.'],
    'Você está na coordenação deste bloco e não participa das respostas.': ['You are coordinating this block, so you do not answer.', 'Você está na coordenação deste bloco e não participa das respostas.', 'Coordinas este bloque, así que no participas de las respuestas.'],
    'Nenhuma dinâmica está aberta agora.': ['No activity is open right now.', 'Nenhuma dinâmica está aberta agora.', 'Ninguna dinámica está abierta ahora.'],
    'As dinâmicas do Sucesso ainda estão carregando. Tente de novo em instantes.': ['The activities are still loading. Try again in a moment.', 'As dinâmicas do Sucesso ainda estão carregando. Tente de novo em instantes.', 'Las dinámicas todavía están cargando. Inténtalo de nuevo en un momento.'],
    'Mensagem muito longa.': ['Message too long.', 'Mensagem muito longa.', 'Mensaje demasiado largo.'],
    'Você não está em nenhuma dupla nesta viagem.': ['You are not in a pair on this trip.', 'Você não está em nenhuma dupla nesta viagem.', 'No estás en ninguna pareja en este viaje.'],
    'Nenhuma viagem foi realizada ainda.': ['No trip has happened yet.', 'Nenhuma viagem foi realizada ainda.', 'Todavía no se hizo ningún viaje.'],
    'A votação não está aberta.': ['Voting is not open.', 'A votação não está aberta.', 'La votación no está abierta.'],
    'Você não participou de nenhuma viagem.': ['You did not take part in any trip.', 'Você não participou de nenhuma viagem.', 'No participaste en ningún viaje.'],
    'Coloque todas as pessoas em ordem (1º, 2º, 3º…) sem repetir posições.': ['Put everyone in order (1st, 2nd, 3rd…) without repeating places.', 'Coloque todas as pessoas em ordem (1º, 2º, 3º…) sem repetir posições.', 'Ordena a todas las personas (1.º, 2.º, 3.º…) sin repetir posiciones.'],
  };
  const srvMsg = m => (m && SRV_MSG[m] ? L(...SRV_MSG[m]) : m);
  const RETRY_WAIT = [400, 800, 1500, 2500, 3000];
  // done (opcional): diz se o servidor já tem o envio. Quando a resposta HTTP se perde mas o socket já trouxe o "me" novo,
  // o envio está feito: para de tentar e segue como sucesso (sem aviso de erro com a resposta já na tela).
  async function api(path, body, done) {
    const tries = body ? RETRY_WAIT.length + 1 : 1;
    for (let i = 1; ; i++) {
      try { return await apiOnce(path, body, body ? 6000 : 15000); }
      catch (e) {
        if (done && done()) return { ok: true, me: S.me };
        if ((e.status && (e.status < 502 || e.status > 504)) || i >= tries) throw e;
        toast(L('Unstable connection · retrying…', 'Conexão instável · tentando de novo…', 'Conexión inestable · reintentando…'));
        await new Promise(r => setTimeout(r, RETRY_WAIT[i - 1] + Math.random() * 300));
        if (done && done()) return { ok: true, me: S.me };
      }
    }
  }
  // mesmo texto, sem contar espaços, pontuação e maiúsculas (o servidor limpa o que recebe); só emoji: compara inteiro
  const sameText = (a, b) => {
    const n = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), x = n(a), y = n(b);
    return x || y ? x === y : String(a ?? '').trim() === String(b ?? '').trim() && !!String(a ?? '').trim();
  };
  async function apiOnce(path, body, ms) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    try {
      let r;
      try { r = await fetch(path, { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), ...(ctl ? { signal: ctl.signal } : {}) }); }
      catch { throw new Error(offMsg()); }
      let j; try { j = await r.json(); } catch { if (r.ok) throw new Error(offMsg()); j = {}; }
      if (!r.ok) throw Object.assign(new Error(srvMsg(j.error) || L('Network error', 'Erro de rede', 'Error de red')), { status: r.status });
      return j;
    } finally { clearTimeout(tm); }
  }
  // a lista de nomes: se falhar, a tela dos nomes tenta de novo sozinha (e não diz "nenhum nome encontrado" com a lista vazia)
  async function loadPeople() {
    try { S.people = await api('/api/people'); S.peopleAt = Date.now(); S.peopleErr = false; }
    catch (e) {
      if (!S.peopleErr) toast(e.message, true);
      S.peopleErr = true; clearTimeout(loadPeople._t);
      loadPeople._t = setTimeout(() => { if (S.screen === 'identify' && !S.pick) loadPeople().then(() => { const l = $('#plist'); if (l) l.innerHTML = vPeopleList(); }); }, 3000);
    }
  }
  function refreshPeopleSoon() {
    if (S.screen !== 'identify' || S.pick || Date.now() - (S.peopleAt || 0) < 4000) return;
    S.peopleAt = Date.now();
    loadPeople().then(() => { const l = $('#plist'); if (l) l.innerHTML = vPeopleList(); });
  }

  /* ---------------- render ---------------- */
  // Dinâmica do "De Volta para o Sucesso" liberada pelo Doc. A resposta usa o nome do check-in,
  // então quem ainda não entrou passa primeiro pelo login e cai direto na dinâmica.
  function currentPresentation() {
    const p = S.screen === 'app' && S.me && S.state && S.state.presentation;
    if (!p || typeof p.roomId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(p.roomId) || !['d1', 'd2', 'd3', 'd4'].includes(p.activityId)) return null;
    return p;
  }
  // Cena do deck do townhall no ar (vídeo de abertura, boas-vindas, plano de voo, almanaque, reconhecimento…): a atenção é no telão
  function currentCena() {
    return (S.screen === 'app' && S.me && S.state && !currentPresentation() && S.state.block === 'cena' && S.state.cena) || null;
  }
  // A resposta do check-in alimenta a nuvem. Durante essa etapa, quem já estava a bordo e ainda não respondeu recebe a pergunta aberta.
  const wordsQ = () => { const q = (S.state && S.state.words && S.state.words.q) || {}; return q[S.lang] || q.pt || q.en || ['']; };
  const wordsTip = () => { const x = (S.state && S.state.words && S.state.words.tip) || {}; return x[S.lang] || x.pt || x.en || ''; };
  const wordsLive = () => !!(S.state && S.state.words && S.state.words.live);
  const needsCheckinAnswer = () => !!(S.state?.words?.open && !S.pick?.answeredWords);
  function needWords() {
    if (S.screen !== 'app' || !S.me || !S.state || !S.state.words || !S.state.words.open || currentPresentation()) return false;
    return S.wordsEdit || !S.me.words;
  }
  const wordsSig = i => { const w = S.state && S.state.words; return w && w.clouds ? `${w.count}:${(w.clouds[i] || []).map(x => x[0] + x[1]).join('|')}` : ''; };
  // Quem coordena um bloco faz o login (conta presença), mas não participa dele: nada de dupla, voto ou resposta.
  const sitsOut = block => !!(S.me && S.me.skip && S.me.skip[block]);
  const coordinating = block => `<div class="panel glow msgbox"><div class="e">🎬</div><h2>${esc(t('coordTitle'))}</h2><p>${esc(t('coord', block))}</p></div>`;
  function viewKey() {
    if (needWords()) return ['words', S.me.person.id, S.wordsSending ? 'env' : '', S.wordsEdit ? 'edit' : '', wordsLive() ? 'live' : '', S.lang, hash(JSON.stringify([S.state.words.q, S.state.words.tip, fixedEn()]))].join('|');
    const pr = currentPresentation();
    if (pr) {
      const su = S.me.sucesso || {}, d = pr.draw;
      return ['presentation', pr.roomId, pr.activityId, sucPhase(pr), (pr.live && pr.live.roundId) || '', (su.answers || []).length, su.drawn && !drawSpinning(d) ? 'eu' : '', d ? d.at + (drawSpinning(d) ? 's' : '') : '', S.pendingAnswer ? 'pend' : '', sitsOut('sucesso') ? 'fora' : '', S.lang].join('|');
    }
    const cn = currentCena();
    if (cn) { // o que muda a tela do celular em cada cena (o resto é atualizado por cima)
      const l = cn.live || {}, sub = cn.kind === 'reconhecimento' ? [l.fase, l.premio, l.passo, (l.feitos || []).join('.'), l.rodada || 0].join(':') : cn.kind === 'intervalo' ? ivPhase(cn) : cn.kind === 'mph' ? (l.at ? (serverNow() - l.at >= MPH_MS ? 'chegou' : 'indo:' + l.at) : 'antes')
        : cn.kind === 'almanaque' ? `${l.mes}:${l.pagina ? 1 : 0}` : cn.kind === 'agenda' ? cn.itens.map(x => x.estado[0] || '-').join('') : cn.kind === 'abertura' ? `${l.play ? 1 : 0}${l.fim ? 'f' : ''}` : cn.kind === 'visao' ? (l.aberta ? 'aberta' : 'capa') : cn.kind === 'ia26' ? `${l.slide || 0}:${l.fw ? 1 : 0}:${l.caso}` : cn.kind === 'sucfim' ? l.fase || '' : '';
      const content = JSON.stringify([cn.titulo, cn.kicker, cn.itens && cn.kind === 'agenda' ? cn.itens : '', cn.texto, cn.frase, cn.pessoas, cn.quem, cn.pergunta, cn.chegada, cn.premios, cn.carga, cn.hosts, cn.kind === 'nuvem' ? S.state.words.q : '', cn.sub, S.me.person, S.me.words, S.lang, fixedEn()]);
      return ['cena', cn.kind, sub, hash(content)].join('|');
    }
    if (S.screen !== 'app' || !S.state) return `${S.screen}|${S.pick?.id || ''}|${S.lang}|${fixedEn() ? 'en' : ''}|${S.pick && S.state ? (needsCheckinAnswer() ? hash(JSON.stringify([wordsQ(), wordsTip()])) : 'ready') : ''}`;
    const c = S.state.conn, g = S.me && S.me.group, tm = c.timer;
    const dc = S.state.doc || {}, docKey = S.state.block === 'doc' ? [dc.status, !!dc.play, dc.phones, dc.phones ? dc.rev : 0] : ''; // Visão 2027: espera, cena no telão, mensagem no celular
    const fbKey = S.state.block === 'closing' ? [S.me && S.me.feedback, S.fbEdit, S.fbSending] : '';         // encerramento: o formulário de feedback
    const w = S.state.words || {}, wKey = S.state.block === 'welcome' ? [w.open, w.q, S.me && S.me.words] : '';   // check-in: as respostas das duas perguntas (ou o botão para responder)
    const content = JSON.stringify([docKey, fbKey, wKey, S.state.message, S.state.event, S.state.settings, S.state.block === 'stage' ? S.state.stage : '', S.me && S.me.person, S.me && S.me.skip, g && g.partners, g && g.code, g && g.queue && g.queue.length, S.me && S.me.conversations, S.me && S.me.toRank, S.me && S.me.ranking, S.me && S.me.result, c.locked, tm ? tm.kind : '', S.lang, g && g.room, g && g.sitOut, S.me && S.me.connSide, S.me && S.me.connGroup]);
    return ['app', S.state.block, c.phase, c.round, '', g ? g.id : '', g && g.missing ? 'miss' : '', S.me && S.me.ranking ? 'ranked' : '', S.editing ? 'edit' : '', S.me && S.me.result ? 'res' : '', S.howMatch ? 'help' : '', S.me && S.me.online ? 'online' : '', hash(content)].join('|');
  }
  // O bloco que está no ar para este celular (depois do login). Quando ele muda, entra a transição
  // do filme: o velocímetro sobe até 88 MPH com o destino escrito embaixo. Avisos e "olhos no telão" entram direto.
  function blockNow() {
    if (S.screen !== 'app' || !S.me || !S.state) return null;
    if (needWords()) return { id: 'words' };
    const st = S.state, pr = currentPresentation(), i = st.step ? st.step.index : 0;
    if (pr) return { id: 'sucesso:' + pr.activityId, msg: t('wDest', pr.title), dyn: true };
    switch (st.block) {
      case 'stage': return { id: 'stage:' + i, msg: `${L('NEXT STOP', 'PRÓXIMA PARADA', 'PRÓXIMA PARADA')}: ${(st.stage && st.stage.title) || L('ON STAGE', 'NO PALCO', 'EN EL ESCENARIO')}` };
      case 'connections': return { id: 'connections', msg: t('wConn'), dyn: true };
      case 'closing': return { id: 'closing', msg: L('END OF THE JOURNEY · TO BE CONTINUED…', 'FIM DA VIAGEM · CONTINUA…', 'FIN DEL VIAJE · CONTINUARÁ…') };
      case 'doc': return { id: 'doc', msg: t('wDest', '2027'), dyn: true };
      case 'cena': return st.cena ? { id: 'cena:' + st.cena.kind, msg: `${L('DESTINATION', 'DESTINO', 'DESTINO')}: ${st.cena.name}` } : { id: 'cena' };
      case 'message': return { id: 'message' };
      case 'standby': return { id: 'standby' };
      default: return { id: 'welcome', msg: L('TIME CIRCUITS ON', 'CIRCUITOS DO TEMPO LIGADOS', 'CIRCUITOS DEL TIEMPO ENCENDIDOS') };
    }
  }
  function maybeRender(force) {
    const k = viewKey();
    if (!force && k === S.lastKey) { patch(); return; }
    const prev = S.lastKey; S.lastKey = k;
    const p = prev.split('|'), n = k.split('|');
    // (sair da tela das duas perguntas não é troca de bloco: a entrada no app tem a sua própria animação)
    const blk = blockNow(), moved = !!(prev && blk && blk.msg && S.blk && S.blk !== 'words' && S.blk !== blk.id && S.state.settings.transitions !== false && (!S.state.step || S.state.step.transition !== false));
    // chegou um bloco que entra direto (sem transição) enquanto a transição do bloco anterior ainda passava: ela sai da frente
    if (prev && blk && S.blk && S.blk !== blk.id && !moved && warp._hold) { warp._hold = false; clearInterval(warp._t); const w = $('#warp'); w.classList.remove('on', 'go'); w.setAttribute('aria-hidden', 'true'); }
    S.blk = blk ? blk.id : null;
    // a transição de bloco não é interrompida por atualizações que chegam logo em seguida: a tela nova entra por baixo
    // dura o mesmo que a transição do telão (8 s por padrão), pedindo para a pessoa olhar para lá
    const secs = Number(S.state && S.state.settings.transitionSeconds) || 1.5, long = secs >= 7, jump = secs < 3; // no salto relâmpago do telão, o celular também é rápido
    const show = () => { if (!moved) return render(); warp._hold = true; warp(`${long ? (blk.dyn ? t('lookWarp') : L('👀 LOOK AT THE BIG SCREEN', '👀 OLHE PARA O TELÃO', '👀 MIRA LA PANTALLA')) + '\n\n' : ''}${blk.msg.toUpperCase()}`, () => { warp._hold = false; render(); }, long ? secs * 1000 - 700 : jump ? 650 : 1500); };
    const stopWarp = () => { if (warp._hold) return; clearInterval(warp._t); $('#warp').classList.remove('on', 'go'); };
    S.jump = !prev || p.slice(0, 4).join('|') !== n.slice(0, 4).join('|');
    if (n[0] === 'presentation' || p[0] === 'presentation') {
      stopWarp();
      if (p[0] === 'presentation' && (n[0] !== 'presentation' || p[1] !== n[1] || p[2] !== n[2] || p[4] !== n[4])) { S.answerDraft = ''; S.pendingAnswer = null; }
      if (prev && n[0] === 'presentation') {
        if (n[6] === 'eu' && p[6] !== 'eu') { beep('result'); buzz([120, 60, 120, 60, 240]); flashSky(); }            // fui sorteado(a)
        else if (p[0] !== 'presentation' || (n[3] === 'run' && p[3] !== 'run')) { beep('ok'); buzz([80, 40, 160]); flashSky(); } // dinâmica liberada / recebimento aberto
        else if (n[3] === 'done' && p[3] === 'run') { beep('end'); buzz(120); }
      }
      return show();
    }
    if (n[0] === 'cena' || p[0] === 'cena') {
      stopWarp();
      if (prev && n[0] === 'cena' && !moved) {
        const [, kind, sub] = n, was = p[0] === 'cena' && p[1] === kind ? p[2] : '';
        if (kind === 'mph' && sub.startsWith('indo') && sub !== was) { // o Doc acelerou: o celular também vai a 88 MPH
          const c = currentCena(), left = MPH_MS - (serverNow() - c.live.at);
          beep('ok'); buzz([80, 40, 80]); if (left > 900) return warp(L('ACCELERATING TO 2027…', 'ACELERANDO PARA 2027…', 'ACELERANDO HACIA 2027…'), render, left);
        }
        if (kind === 'mph' && sub === 'chegou' && was !== 'chegou') { beep('result'); buzz([120, 60, 120, 60, 240]); flashSky(); }
        if (kind === 'reconhecimento' && sub !== was) {
          const passo = sub.split(':')[2], fase = sub.split(':')[0];
          if (fase === 'cerimonia' && passo === 'carga') { beep('ok'); buzz([80, 40, 160]); flashSky(); }                 // hora de carregar o Flux Capacitor
          else if (fase === 'cerimonia' && passo === 'vencedor') { beep('result'); buzz([120, 60, 120, 60, 240]); flashSky(); } // vencedor revelado
        }
        if (kind === 'intervalo' && sub === 'done' && was === 'run') { beep('end'); buzz([200, 80, 200]); flashSky(); }
        if (kind === 'nuvem' && p[1] !== 'nuvem') { beep('ok'); buzz([80, 40, 160]); flashSky(); }                       // as duas perguntas chegaram no celular
      }
      if (prev && n[0] === 'cena' && n[1] === 'nuvem' && p[1] !== 'nuvem') { S.wordsEdit = false; S.wordsDraft = [...((S.me && S.me.words) || ['', ''])]; }
      return show();
    }
    const enteringPhase = ph => n[0] === 'app' && n[1] === 'connections' && n[2] === ph && !(p[1] === 'connections' && p[2] === ph && p[3] === n[3]);
    const quiet = b => b === 'standby' || b === 'stage'; // telas calmas: ao sair delas, o celular chama a atenção
    if (prev && p[0] === 'app' && quiet(p[1]) && n[0] === 'app' && n[1] && !quiet(n[1])) { beep('ok'); buzz([80, 40, 160]); flashSky(); }
    if (prev && n[0] === 'app' && n[1] === 'closing' && p[1] !== 'closing') { S.fbEdit = false; if (!moved) { beep('ok'); buzz([80, 40, 160]); } } // encerramento: o feedback é no celular
    if (prev && enteringPhase('matching')) { beep('ok'); buzz([80, 40, 80]); return warp(t('wTrip', n[3], roundEra(+n[3]).year), render); }
    if (prev && enteringPhase('howto')) { beep('ok'); buzz([80, 40, 160]); return warp(t('wBack'), render); }
    if (prev && enteringPhase('ranking')) { beep('ok'); haptic([120, 60, 120]); flashSky(); }
    if (prev && enteringPhase('results')) { beep('result'); buzz([120, 60, 120, 60, 240]); return warp(t('wCalc'), render); }
    if (prev && enteringPhase('talk')) { beep('ok'); haptic([300, 120, 300, 120, 500]); flashSky(); } // começou a conversa: a placa do nome gigante fecha e as perguntas aparecem
    if (prev && enteringPhase('roundEnd')) { beep('end'); buzz([200, 80, 200]); }
    show();
  }
  function render() {
    const app = $('#app');
    const words = needWords(), presentation = currentPresentation(), cena = currentCena();
    const ae = document.activeElement, typing = ae && ae.id === 'ans', writing = ae && ['w1', 'fbLiked', 'fbImprove'].includes(ae.id) ? ae.id : null;
    document.documentElement.lang = { pt: 'pt-BR', es: 'es', en: 'en' }[ui()];
    if (words) app.innerHTML = vWords();
    else if (presentation) app.innerHTML = vPresentation(presentation);
    else if (cena) app.innerHTML = vCena(cena);
    else if (S.screen === 'splash') app.innerHTML = vSplash();
    else if (S.screen === 'identify') app.innerHTML = S.pick ? vConfirm() : vIdentify();
    else if (!S.state || !S.me) app.innerHTML = vLoading();
    else {
      const b = S.state.block;
      app.innerHTML = b === 'standby' ? vStandby() : b === 'stage' ? vStage() : b === 'welcome' ? vWelcome() : b === 'message' ? vMessage() : b === 'closing' ? vClosing() : b === 'doc' ? vDoc() : vConnections();
    }
    // "olhos no telão" e blocos de fala: tela calma, com o fundo mais apagado (mas sempre rodando: parado, parecia travado)
    const calm = !words && !presentation && S.screen === 'app' && !!S.state && !!S.me && (['standby', 'stage'].includes(S.state.block) || (!!cena && CENA_CALM.includes(cena.kind)));
    document.body.classList.toggle('off', calm);
    if (window.Delorean3D) Delorean3D.pause(false);
    const ans = $('#ans'); if (ans) { ans.value = S.answerDraft; countAnswer(); if (typing && !ans.disabled) { ans.focus(); ans.setSelectionRange(ans.value.length, ans.value.length); } }
    // campos de texto livre (nuvem de palavras e feedback): o rascunho volta para o campo e o cursor continua onde estava
    const word = $('#w1'); if (word) { word.value = S.wordsDraft; countField(word); }
    [['fbLiked', 'liked'], ['fbImprove', 'improve']].forEach(([id, k]) => { const el = $('#' + id); if (el) el.value = S.fbDraft[k] || ''; });
    updateSubmitButtons();
    if (writing) { const el = $('#' + writing); if (el && !el.disabled) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
    [0, 1].forEach(i => { const wc = $('#wcloud' + i); if (wc) wc.dataset.sig = wordsSig(i); });
    mountCar();
    if (S.bigName) bigDraw();
    wakeLock();
    if (S.jump !== false) window.scrollTo(0, 0);
    S.jump = true;
    if (S.screen === 'identify' && !S.pick) { const i = $('#q'); if (i) { i.value = S.q; i.focus(); } }
    tick();
  }
  function patch() {
    if (!S.state) return;
    checkAlert();
    // nuvens de palavras: entra resposta nova sem redesenhar a tela
    [0, 1].forEach(i => { const wc = $('#wcloud' + i); if (wc && wc.dataset.sig !== wordsSig(i)) { wc.innerHTML = cloudHtml(i); wc.dataset.sig = wordsSig(i); } });
    const wn = $('#wcN'); if (wn && S.state.words) wn.textContent = S.state.words.count;
    const fn = $('#fbN'); if (fn && S.state.feedback) fn.textContent = S.state.feedback.count;
    if (needWords()) return;
    const pr = currentPresentation();
    if (pr) { const n = $('#sucCount'); if (n && pr.live) n.textContent = pr.live.responseCount; return; }
    if (currentCena()) { patchCharge(); return; }
    const c = $('#count'); if (c) { c.textContent = S.state.counts.checkedIn; setEnergy(S.state.counts.checkedIn / Math.max(1, S.state.counts.total), true); }
    const rp = $('#rankProgress'); if (rp) rp.textContent = t('rankedT', S.state.conn.rankingDone, S.state.conn.rankingTotal);
    if (S.screen === 'identify' && !S.pick) refreshPeopleSoon();
    if (S.me && S.me.group && S.state.conn.phase === 'talk') patchQuestion(false);
  }

  /* ---- DeLorean 3D + flux capacitor (do painel "De Volta para o Sucesso") ---- */
  const carBox = () => `<div class="carbox"><canvas class="car3d" data-car></canvas>
      <div class="energy"><div class="lbl"><span><svg class="fluxi" viewBox="0 0 24 24"><line x1="4" y1="4" x2="12" y2="12"/><line x1="20" y1="4" x2="12" y2="12"/><line x1="12" y1="12" x2="12" y2="21"/></svg>FLUX CAPACITOR</span><span id="gw"></span></div><div class="ebar" id="ebarW"><i id="ebar"></i></div></div></div>`;
  function setEnergy(e, animate) {
    e = Math.max(0, Math.min(1, e || 0));
    const gain = e - (S.energy || 0); S.energy = e;
    const bar = $('#ebar'), gw = $('#gw');
    if (bar) bar.style.width = (e * 100).toFixed(1) + '%';
    if (gw) gw.textContent = `${(e * 1.21).toFixed(2)} / 1.21 GW`;
    if (!S.car) return;
    if (animate && gain > 0) {
      S.car.charge(e);
      const box = $('.carbox'); if (box) { const g = document.createElement('div'); g.className = 'gwplus'; g.textContent = `+${(gain * 1.21).toFixed(2)} GW ⚡`; box.appendChild(g); setTimeout(() => g.remove(), 1300); }
    } else S.car.setEnergy(e);
  }
  function mountCar() {
    const cv = $('[data-car]');
    if (S.car && S.car.cv === cv) return;
    S.car = cv && window.Delorean3D ? Delorean3D.car(cv, { dprMax: 1.5 }) : null;
    S.energy = 0;
    if (S.car && S.state) setEnergy(S.state.counts.checkedIn / Math.max(1, S.state.counts.total), false);
  }
  setInterval(() => { if (S.car && S.car.cv.isConnected && !document.hidden && S.energy > 0 && Math.random() < S.energy * .5) S.car.spark(); }, 900);

  // Tela liberada pelo Doc: mesma identidade do painel do Sucesso (mostradores 2026 → 2027).
  const DYN = { d1: { n: '01', c: 'var(--cyan)' }, d2: { n: '02', c: 'var(--yellow)' }, d3: { n: '03', c: 'var(--magenta)' }, d4: { n: '04', c: 'var(--orange)' } };
  // fase da dinâmica como o celular enxerga (o prazo pode acabar entre um aviso e outro do servidor)
  function sucPhase(p) {
    const l = p.live; if (!l) return 'sync';
    return l.phase === 'run' && l.endsAt && l.endsAt <= serverNow() ? 'done' : l.phase;
  }
  const SUC_ANSWER_MAX = 50;
  function countAnswer() { const a = $('#ans'), c = $('#ansCount'); if (a && c) c.textContent = `${a.value.length} / ${SUC_ANSWER_MAX}`; }
  const feedbackComplete = () => S.fbDraft.rating >= 1 && S.fbDraft.rating <= 5 && !!S.fbDraft.liked.trim() && !!S.fbDraft.improve.trim();
  function updateSubmitButtons() {
    const checkin = $('[data-action=checkin]'), words = $('[data-action=sendWords]');
    const answer = $('[data-action=sendAnswer]'), feedback = $('[data-action=fbSend]');
    if (checkin) checkin.disabled = S.checkingIn || !S.state || (needsCheckinAnswer() && !S.wordsDraft.trim());
    if (words) words.disabled = S.wordsSending || !S.wordsDraft.trim();
    if (answer) answer.disabled = S.sending || !S.answerDraft.trim();
    if (feedback) feedback.disabled = S.fbSending || !feedbackComplete();
  }
  function vPresentation(p) {
    const d = DYN[p.activityId] || DYN.d1, l = p.live || {}, ph = sucPhase(p), me = S.me.person;
    const su = S.me.sucesso || {}, mine = su.answers || [], draw = p.draw;
    const timer = l.endsAt || ph === 'paused' ? `<span class="suc-timer">⏱ <b id="sucTimer">--:--</b></span>` : '<span></span>';
    const myAnswers = mine.length ? `<div class="panel"><div class="kicker">${esc(t('myAnswers', mine.length))}</div>${mine.map(a => `<p class="myans">“${esc(a.answer)}”${a.anonymous ? ` <span class="small">· ${esc(t('noName'))}</span>` : ''}</p>`).join('')}</div>` : '';
    let body;
    if (drawSpinning(draw)) { // o telão ainda está girando os nomes: suspense aqui também
      body = `<div class="panel glow center"><div class="kicker">${esc(t('drawn'))}</div><div class="clap" style="animation:spin 0.8s linear infinite;display:inline-block">🎲</div>
          <p class="muted" style="margin-top:10px">${esc(L('Drawing a traveler… eyes on the big screen!', 'Sorteando um viajante… olhos no telão!', 'Sorteando un viajero… ¡ojos en la pantalla!'))}</p></div>${myAnswers}`;
    } else if (su.drawn) {
      body = `<div class="panel glow drawn"><div class="kicker">${esc(t('drawn'))}</div><h2>${esc(t('itsYou', first(me.name)))}</h2>
          <p class="myans">“${esc(su.drawnAnswer || '')}”</p>
          ${l.guide ? `<div class="guide">${l.guide.map(g => `<span>${esc(S.lang === 'es' ? GUIDE_ES[g] || g : g)}</span>`).join('<i>→</i>')}</div>` : ''}
          <div class="countdown amber" id="talkTimer">--:--</div><div class="kicker" style="margin-top:8px">${esc(t('talkTime'))}</div>
          <p class="muted" style="margin-top:10px">${esc(t('tellAll'))}</p></div>`;
    } else if (draw) {
      body = `<div class="panel center"><div class="kicker">${esc(t('drawn'))}</div><div class="pname" style="margin-top:8px">${esc(draw.name)}</div><p class="muted" style="margin-top:10px">${esc(t('eyes'))}</p></div>${myAnswers}`;
    } else if (sitsOut('sucesso')) {
      body = coordinating('sucesso');
    } else if (ph === 'run' && !mine.length) {
      body = `<div class="panel">
          <div class="who">${esc(t('answeringAs'))} <b>${esc(me.name)}</b></div>
          <textarea class="input" id="ans" maxlength="${SUC_ANSWER_MAX}" rows="4" placeholder="${esc(t('ansPh'))}" required ${S.sending ? 'disabled' : ''}></textarea>
          <div class="ansmeta">${timer}<span id="ansCount">0 / ${SUC_ANSWER_MAX}</span></div>
          <button class="btn" data-action="sendAnswer" ${S.sending ? 'disabled' : ''}>${esc(S.sending ? t('sending') : S.pendingAnswer ? t('retry') : t('send'))}</button>
          <p class="small center" style="margin-top:8px">${esc(t('mayShow'))}</p>
        </div>${myAnswers}`;
    } else if (ph === 'run') {
      body = `<div class="panel glow msgbox"><div class="e">📡</div><h2>${esc(t('sent'))}</h2><div class="ansmeta" style="justify-content:center;margin-top:10px">${timer}</div></div>${myAnswers}`;
    } else if (ph === 'paused') {
      body = `<div class="panel center"><div class="ptag" style="display:inline-block">${esc(t('sPaused'))}</div><div class="ansmeta" style="justify-content:center;margin-top:10px">${timer}</div></div>${myAnswers}`;
    } else if (ph === 'done') {
      body = `<div class="panel glow msgbox"><div class="e">🏁</div><h2>${esc(t('sDone'))}</h2><p>${esc(t('look'))}</p></div>${myAnswers}`;
    } else {
      body = `<div class="panel"><div class="wait"><div class="flux"><i></i><i></i><i></i><b></b></div><p class="muted">${esc(ph === 'sync' ? t('syncing') : t('sWait'))}</p></div></div>${myAnswers}`;
    }
    const card = `<section class="panel glow presentation-card" style="--c:${d.c}" aria-labelledby="liveTitle">
        <div class="kicker">${esc(t('sKick', d.n))}</div>
        <h1 id="liveTitle">${esc(p.title)}</h1>
        <p class="pq">${esc(sucQ(p))}</p>
        ${l.responseCount !== undefined ? `<p class="small center" style="margin-top:10px"><b id="sucCount">${l.responseCount}</b> ${esc(t('received'))}</p>` : ''}
      </section>`;
    return su.drawn ? `${vHeader()}${body}${card}` : `${vHeader()}${here()}${card}${body}`; // sorteado(a): o aviso e o tempo de fala vêm primeiro
  }
  /* ---- Cenas do deck do townhall ----
   * A atenção é no telão: o celular mostra onde o evento está (ato, tema, quem fala). Em algumas cenas ele participa:
   * a agenda completa, as duas perguntas da nuvem de palavras, o cronômetro do intervalo (e o alerta de volta), o botão que carrega o Flux Capacitor na
   * cerimônia dos prêmios (cada toque soma energia no telão), o vencedor de cada prêmio e a chegada a 2027. */
  const CENA_CALM = ['abertura', 'boasvindas', 'almanaque', 'visao'];
  const ACT_C = ['var(--cyan)', 'var(--orange)', 'var(--yellow)', 'var(--green)'];
  const MPH_MS = 6000;
  const plain = s => String(s ?? '').replace(/\*/g, '');
  const ivPhase = c => { const l = c.live; return l.phase === 'run' && l.endsAt && l.endsAt <= serverNow() ? 'done' : l.phase; };
  const ivLeft = c => { const l = c.live, ph = ivPhase(c); return ph === 'run' ? Math.max(0, Math.ceil((l.endsAt - serverNow()) / 1000)) : ph === 'done' ? 0 : l.remaining; };
  const actLine = c => (c.ato ? `${c.ato.n} · ${c.ato.nome}` : 'CDIO HC + BPC · 2026 TOWNHALL');
  // quem conduz o bloco (Preparar → Agenda e cenas → Quem conduz): as fotos de perfil, lado a lado
  const hostFaces = c => (c.hosts && c.hosts.length ? `<div class="hostrow">${c.hosts.map(h => av({ name: h.nome, photo: h.foto })).join('')}</div>` : '');
  // tela calma, no estilo do logo: ato, título e quem fala
  const cenaLook = (c, title, who, note) => `<div class="spacer"></div>
      ${logo(true, 'dim')}
      <div class="stage">
        <div class="kicker">${esc(actLine(c))}</div><i class="st-arrow"></i>
        <div class="st-theme ${title.length > 22 || /\S{12,}/.test(title) ? 'long' : ''}"><span>${esc(title)}</span></div>
        ${hostFaces(c)}${who ? `<p class="st-speaker">${L('with', 'com', 'con')} ${esc(who)}</p>` : ''}
        <p class="muted">${note || look()}</p>
      </div>
      <div class="spacer"></div>`;
  const cenaCard = (c, kicker, title, extra = '', col = 'var(--yellow)') => `<section class="panel glow presentation-card compact" style="--c:${col}"><div class="kicker">${esc(kicker)}</div><h1>${esc(title)}</h1>${extra}</section>`;
  function patchCharge() { // barra de carga do Flux Capacitor (cerimônia dos prêmios)
    const c = currentCena(), bar = $('#cgBar'); if (!c || !bar || !c.live) return;
    const v = Math.max(0, Math.min(1, c.live.carga || 0)); bar.style.width = (v * 100).toFixed(1) + '%';
    const n = $('#cgNum'); if (n) n.textContent = `${(v * 1.21).toFixed(2)} / 1.21 GW`;
  }
  function vCena(c) {
    const l = c.live || {};
    if (c.kind === 'agenda') {
      return `${vHeader()}${cenaCard(c, c.kicker, plain(c.titulo), `<p class="small center">${esc(c.data)}</p>`, 'var(--cyan)')}
        ${c.atos.map((a, k) => `<div class="panel ag" style="--c:${ACT_C[k]}"><div class="ag-h"><b>${esc(a.n)} · ${esc(a.nome)}</b> <small>${a.min} min</small></div>
          ${c.itens.filter(x => x.ato === k + 1).map(x => `<div class="ag-it"><span>${esc(x.t)}<small>${esc(x.d)}</small></span>${x.min ? `<em>${x.min} min</em>` : ''}${x.fone ? '<i>📱</i>' : ''}</div>`).join('')}</div>`).join('')}
        <p class="small center">${esc(L('📱 = this one happens on your phone, in this app', '📱 = acontece no seu celular, neste app', '📱 = ocurre en tu celular, en esta app'))}</p>`;
    }
    if (c.kind === 'nuvem') { // o passo da nuvem: as respostas da pessoa e as duas nuvens crescendo (quem ainda não respondeu vê as perguntas antes)
      const q = wordsQ(), w = S.state.words || { count: 0 };
      return `${vHeader()}${cenaCard(c, L('Word cloud', 'Nuvem de palavras', 'Nube de palabras'), L('The crew, in your own words', 'A tripulação, com as suas palavras', 'La tripulación, con tus palabras'), '', 'var(--cyan)')}
        <div class="panel glow center"><div class="kicker" style="color:var(--green)">${esc(L('✓ Your answer is in', '✓ Sua resposta chegou', '✓ Tu respuesta llegó'))}</div>${myWords()}</div>
        ${q.map((text, i) => `<div class="panel wc"><div class="kicker">${esc(text)}</div><div class="wcloud" id="wcloud${i}">${cloudHtml(i)}</div></div>`).join('')}
        <p class="small center"><b id="wcN">${w.count}</b> ${esc(L('travelers answered · 👀 the word cloud is on the big screen', 'viajantes responderam · 👀 a nuvem de palavras está no telão', 'viajeros respondieron · 👀 la nube de palabras está en la pantalla'))}</p>`;
    }
    if (c.kind === 'sucfim') { // encerramento do Sucesso (em português ou espanhol, como a dinâmica): acompanha a fase do telão
      const f = l.fase || 'slide7', vid = f === 'video1' || f === 'video2';
      const msg = f === 'nuvem' ? tx('☁️ No telão: a nuvem com as respostas da pergunta 4 (Look Ahead).', '☁️ En la pantalla: la nube con las respuestas de la pregunta 4 (Look Ahead).')
        : vid ? tx('🎬 Passando agora · olhe para o telão.', '🎬 En pantalla ahora · mira la pantalla.')
        : tx('👀 Olhe para o telão.', '👀 Mira la pantalla.');
      const big = f === 'slide8' ? tx('É sobre o que podemos conquistar com ela.', 'Es sobre lo que podemos lograr con ella.') : f === 'nuvem' ? tx('Como será o sucesso em 2027?', '¿Qué será el éxito en 2027?') : tx('De Volta ao Presente', 'De Vuelta al Presente');
      return `<div class="spacer"></div>${logo(true, 'dim')}
        <div class="standby cena-look">
          <div class="kicker">${esc(tx('Frente 3 · De Volta para o Sucesso', 'Frente 3 · De Vuelta al Éxito'))}</div><i class="st-arrow"></i>
          <div class="st-theme ${big.length > 22 ? 'long' : ''}"><span>${esc(big)}</span></div>
          ${hostFaces(c)}${c.quem ? `<p class="st-speaker">${esc(tx('com', 'con'))} ${esc(c.quem)}</p>` : ''}
          <p class="muted">${esc(msg)}</p>
        </div><div class="spacer"></div>`;
    }
    if (c.kind === 'sucessocapa' || c.kind === 'capasucesso') { // abre o bloco Sucesso: a capa e o roteiro da viagem (no celular, em português ou espanhol, como a dinâmica)
      const big = c.kind === 'sucessocapa' ? tx('De Volta para o Sucesso', 'De Vuelta al Éxito') : tx('O roteiro da viagem', 'La ruta del viaje');
      return `<div class="spacer"></div>${logo(true, 'dim')}
        <div class="standby cena-look">
          <div class="kicker">${esc(tx('Frente 3 · De Volta para o Sucesso', 'Frente 3 · De Vuelta al Éxito'))}</div><i class="st-arrow"></i>
          <div class="st-theme ${big.length > 22 ? 'long' : ''}"><span>${esc(big)}</span></div>
          ${hostFaces(c)}${c.quem ? `<p class="st-speaker">${esc(tx('com', 'con'))} ${esc(c.quem)}</p>` : ''}
          <p class="muted">${esc(tx('👀 Olhe para o telão. Em instantes, a dinâmica acontece aqui no celular.', '👀 Mira la pantalla. En instantes, la dinámica ocurre aquí en el celular.'))}</p>
          <div class="phonechip" style="margin-top:12px">${esc(tx('📱 Deixe o celular por perto', '📱 Ten el celular a mano'))}</div>
        </div><div class="spacer"></div>`;
    }
    if (c.kind === 'plano26') return cenaLook(c, plain(c.titulo), (c.lideres || []).map(x => x.nome).join(', '));
    if (c.kind === 'capajornada') return cenaLook(c, plain(c.titulo), c.quem);
    if (c.kind === 'ia26') { // How AI Helped Us: o celular acompanha o slide do telão (e o AI Framework ou o caso que está passando)
      const i = l.slide || 0, x = c.slides[i] || {}, cs = (c.casos || [])[l.caso];
      const now = l.fw ? `◆ ${L('The AI Framework', 'O AI Framework', 'El AI Framework')}` : cs ? `🎬 ${L('Now playing', 'Passando agora', 'En pantalla')}: ${cs.nome}` : '';
      const dots = `<span class="ia-dots">${c.slides.map((y, n) => `<i class="${n === i ? 'on' : n < i ? 'seen' : ''}"></i>`).join('')}</span>`;
      return cenaLook(c, plain(x.tipo === 'pergunta' ? x.titulo : x.titulo || c.name), c.quem, `${dots}<b style="color:var(--cyan)">${String(i + 1).padStart(2, '0')} / ${String(c.slides.length).padStart(2, '0')} · ${esc(String(x.parada || '').toUpperCase())}</b>${now ? `<br><b style="color:var(--orange)">${esc(now)}</b>` : ''}<br>${look()}`);
    }
    if (c.kind === 'abertura') return cenaLook(c, c.name, '', l.play ? L('🎬 Now playing · look at the big screen.', '🎬 Passando agora · olhe para o telão.', '🎬 En pantalla ahora · mira la pantalla.') : l.fim ? L('🍿 That was the opening.', '🍿 Essa foi a abertura.', '🍿 Esa fue la apertura.') : L('🎬 The opening video is about to start.', '🎬 O vídeo de abertura já vai começar.', '🎬 El video de apertura está por comenzar.') + '<br>' + look());
    if (c.kind === 'intervalo') {
      const ph = ivPhase(c), msg = { idle: L('The break is about to start.', 'O intervalo já vai começar.', 'El receso está por comenzar.'), run: L('Be back before the clock hits zero. Your phone will ring the alarm when it is time.', 'Volte antes de o relógio zerar. O celular toca o alarme quando for a hora.', 'Vuelve antes de que el reloj llegue a cero. Tu celular sonará la alarma cuando sea la hora.'),
        paused: L('❚❚ Timer paused by the host.', '❚❚ Cronômetro pausado pelo apresentador.', '❚❚ Cronómetro pausado por el presentador.'), done: L('🚨 The break is over. Back to your seat!', '🚨 O intervalo acabou. De volta para o seu lugar!', '🚨 El receso terminó. ¡De vuelta a tu lugar!') }[ph];
      return `${vHeader()}${cenaCard(c, actLine(c), plain(c.titulo), '', 'var(--green)')}
        <div class="panel center"><div class="countdown green ${ph === 'done' ? 'hurry' : ''}" id="ivCd">${fmt(ivLeft(c))}</div><p class="muted" style="margin-top:12px">${esc(msg)}</p></div>
        <div class="panel"><p class="myans" style="margin-top:0">☕ ${esc(own(c.texto))}</p></div>`;
    }
    if (c.kind === 'mph') {
      const arrived = l.at && serverNow() - l.at >= MPH_MS;
      return arrived ? `${vHeader()}<div class="panel glow msgbox"><div class="e">🏁</div><h2>${esc(c.chegada)}</h2><p>${esc(c.depois)}</p><div class="docyear">2027</div></div>`
        : cenaLook(c, '88 MPH', '', l.at ? L('⚡ Accelerating…', '⚡ Acelerando…', '⚡ Acelerando…') : `${esc(c.antes)}<br>${look()}`);
    }
    if (c.kind === 'reconhecimento') {
      const win = p => (p.vencedor === undefined ? null : p.indicados[p.vencedor]);
      if (l.fase === 'cerimonia' && c.premios[l.premio]) {
        const p = c.premios[l.premio], w = win(p), head = cenaCard(c, `${L('THE 2026 AWARD FOR', 'PRÊMIO 2026 ·', 'PREMIO 2026 ·')} ${p.k}`, p.n, l.passo === 'categoria' ? `<p class="small center">${esc(p.porque)}</p>` : '');
        if (l.passo === 'carga') { // o Flux Capacitor carrega com os aplausos da sala (microfone), com os toques no celular, ou com os dois
          const mic = c.carga !== 'toques', tap = c.carga !== 'mic';
          return `${vHeader()}${head}
          <div class="panel glow center"><div class="kicker">${esc(L('MAKE SOME NOISE!', 'FAÇAM BARULHO!', '¡HAGAN RUIDO!'))}</div>
            ${mic ? `<div class="clap">👏</div><p class="muted">${esc(tap ? L('Clap and tap the button: both charge the flux capacitor on the big screen.', 'Bata palmas e toque no botão: os dois carregam o Flux Capacitor no telão.', 'Aplaude y toca el botón: los dos cargan el Flux Capacitor en la pantalla.') : L('Put your phone down and clap! The louder the room, the faster the flux capacitor charges.', 'Largue o celular e bata palmas! Quanto mais barulho na sala, mais rápido o Flux Capacitor carrega.', '¡Deja el celular y aplaude! Cuanto más ruido en la sala, más rápido se carga el Flux Capacitor.'))}</p>` : `<p class="muted">${esc(L('Every tap charges the flux capacitor on the big screen.', 'Cada toque carrega o Flux Capacitor no telão.', 'Cada toque carga el Flux Capacitor en la pantalla.'))}</p>`}
            ${tap ? `<button class="btn charge" data-action="tapCharge">⚡ ${L('CHARGE', 'CARREGAR', 'CARGAR')}</button>` : ''}
            <div class="ebar" style="margin-top:14px"><i id="cgBar" style="width:${((l.carga || 0) * 100).toFixed(1)}%"></i></div><p class="small" id="cgNum" style="margin-top:6px"></p></div>`;
        }
        if (l.passo === 'vencedor' && w) return `${vHeader()}${head}
          <div class="panel glow center"><div class="kicker">${esc((p.ja || []).length ? L('AND THE AWARD ALSO GOES TO…', 'E O PRÊMIO TAMBÉM VAI PARA…', 'Y EL PREMIO TAMBIÉN ES PARA…') : L('AND THE AWARD GOES TO…', 'E O PRÊMIO VAI PARA…', 'Y EL PREMIO ES PARA…'))}</div><div class="polaroids"><div class="polaroid"><div class="photo">${w.boneco ? `<img src="${esc(w.boneco)}" alt="" style="width:100%;height:100%;object-fit:contain">` : av({ name: w.nome, photo: (w.fotos || [])[0] })}</div><div class="cap">${esc(first(w.nome))} · 2026</div></div></div>
            <div class="pname">${esc(w.nome)}</div>${w.projeto ? `<p class="small" style="margin-top:6px;color:var(--cyan)">${esc(w.projeto)}</p>` : ''}${p.citacao ? `<p class="myans">“${esc(p.citacao)}”</p>` : ''}</div>`;
        // os indicados são cartas viradas: o celular também não mostra os nomes antes de a carta virar no telão
        const list = l.passo === 'categoria' ? '' : `<div class="panel center"><div class="kicker">${esc(L(`${p.indicados.length} nominees · sealed`, `${p.indicados.length} indicados · em segredo`, `${p.indicados.length} nominados · en secreto`))}</div>
          <div class="rc-cards">${p.indicados.map((x, j) => `<i style="--j:${j}"><b>?</b></i>`).join('')}</div>
          <p class="small" style="margin-top:10px">${esc(L('The names stay hidden until the card flips on the big screen.', 'Os nomes ficam em segredo até a carta virar no telão.', 'Los nombres quedan en secreto hasta que la carta se dé vuelta en la pantalla.'))}</p></div>`;
        return `${vHeader()}${head}${list}<div class="panel center"><p class="muted">${l.passo === 'sorteio' ? esc(L('🃏 The card is about to flip… eyes on the big screen!', '🃏 A carta já vai virar… olhos no telão!', '🃏 La carta está por darse vuelta… ¡ojos en la pantalla!')) : look()}</p></div>`;
      }
      if (l.fase === 'premios' || l.fase === 'hall') {
        return `${vHeader()}${cenaCard(c, actLine(c), l.fase === 'hall' ? c.hallTitulo : plain(c.premiosTitulo))}
          <div class="panel"><div class="rf-list">${c.premios.map(p => { const ws = p.feito ? (p.vencedores || []).map(j => p.indicados[j]).filter(x => x && x.nome) : []; return `<div class="rf-item ${ws.length ? 'ok' : ''}" style="--c:var(--yellow)"><b>${ws.length ? '🏆' : '✉️'}</b><span>${esc(p.n)}<small>${ws.length ? esc(ws.map(x => x.nome).join(' & ')) : esc(p.k)}</small></span></div>`; }).join('')}</div></div>
          <div class="panel center"><p class="muted">${look()}</p></div>`;
      }
      return cenaLook(c, c.name, c.quem, l.fase === 'vozes' ? L('🎙️ Stakeholder voices · look at the big screen.', '🎙️ Recado dos stakeholders · olhe para o telão.', '🎙️ Mensaje de los stakeholders · mira la pantalla.')
        : l.fase === 'estags' && c.estagiarios ? `🛹 ${esc(c.estagiarios.titulo)} · ${L('look at the big screen.', 'olhe para o telão.', 'mira la pantalla.')}` : '');
    }
    if (c.kind === 'boasvindas') {
      const faces = { ...c, hosts: (c.pessoas || []).map(p => ({ nome: p.nome, foto: (p.fotos || [])[0] })) };
      return cenaLook(faces, c.name, (c.pessoas || []).map(p => p.nome).join(', '));
    }
    if (c.kind === 'almanaque') return cenaLook(c, c.name, c.quem, l.pagina ? `📄 ${c.stats.entregues} ${L('deliveries', 'entregas', 'entregas')} · ${esc(c.stats.beneficiosTxt)} ${L('in benefits', 'em benefícios', 'en beneficios')}<br>${look()}` : l.mes >= 0 ? `📅 ${esc(c.meses[l.mes])} 2026<br>${look()}` : '');
    if (c.kind === 'encerramento') return cenaLook(c, plain(c.titulo), '', esc(plain(c.frase || '')));
    if (c.kind === 'visao') return cenaLook(c, plain(c.titulo), c.quem, l.aberta ? L('🔭 The 2027 strategy is on the big screen.', '🔭 A estratégia 2027 está no telão.', '🔭 La estrategia 2027 está en la pantalla.') : '');
    return cenaLook(c, plain(c.titulo || c.name), c.quem);
  }
  // Bloco de fala: o celular mostra o nome e o tema do bloco e fica quieto.
  function vStage() {
    const st = S.state.stage || {}, theme = (st.theme || '').trim();
    return `<div class="spacer"></div>
      ${logo(true, 'dim')}
      <div class="stage">
        <div class="kicker">${esc(theme ? st.title : L('On stage now', 'No palco agora', 'En el escenario ahora'))}</div><i class="st-arrow"></i>
        <div class="st-theme ${(theme || st.title || '').length > 22 ? 'long' : ''}"><span>${esc(theme || st.title || L('On stage', 'No palco', 'En el escenario'))}</span></div>
        ${st.speaker ? `<p class="st-speaker">${L('with', 'com', 'con')} ${esc(st.speaker)}</p>` : ''}
        <p class="muted">${esc(own(S.state.event.stageText || 'All eyes on the stage.'))}</p>
      </div>
      <div class="spacer"></div>`;
  }

  // o logo do evento, no estilo do logo do filme
  const logo = (sm = false, cls = '') => `<div class="logo ${sm ? 'sm' : ''} ${cls}"><div class="l1">BACK TO THE</div><div class="l2">FUTURE</div><div class="bar"></div>${sm ? '' : '<div class="l3">TOWNHALL · 2026</div>'}</div>`;

  // Primeira tela: a pessoa escolhe o idioma. O toque já configura o app nesse idioma e segue para o login.
  function vSplash() {
    return `<div class="spacer"></div>${logo()}
      <p class="muted center" style="margin-top:18px">CDIO HC + BPC · 2026 Townhall</p>
      <div class="spacer"></div>
      <div class="langstart">
        <div class="kicker">${fixedEn() ? 'Language for the activities<br>Idioma das dinâmicas · Idioma de las dinámicas' : 'Escolha o seu idioma<br>Elige tu idioma'}</div>
        ${langOpts().map(k => `<button class="btn ghost ${S.lang === k ? 'sug' : ''}" data-action="start" data-lang="${k}">${LANGS[k]}</button>`).join('')}
      </div>`;
  }
  function vPeopleList() {
    const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const q = norm(S.q.trim());
    if (!q) return `<p class="muted center plist-hint">${esc(L('Start typing your name and it will show up here.', 'Comece a digitar o seu nome e ele aparece aqui.', 'Empieza a escribir tu nombre y aparecerá aquí.'))}</p>`;
    // Só aparece quem tem o nome ou um sobrenome COMEÇANDO com o que foi digitado ("ni" acha Nicolas, não Vinicius).
    // Dá para digitar mais de uma palavra ("nico ku"): cada uma tem de ser o começo de uma palavra do nome.
    // Primeiro vêm os que batem pelo primeiro nome; quem já embarcou aparece marcado (para quem está voltando).
    const PART = ['de', 'da', 'do', 'das', 'dos', 'e'], toks = q.split(/\s+/).filter(Boolean);
    const rank = p => {
      const n = norm(p.name), words = n.split(/[\s-]+/).filter(Boolean), real = words.filter(w => !PART.includes(w));
      if (n.startsWith(q)) return 0;
      if (toks.length > 1) { const used = new Set(); return toks.every(tk => { const i = words.findIndex((w, k) => !used.has(k) && w.startsWith(tk)); if (i < 0) return false; used.add(i); return true; }) ? (words[0].startsWith(toks[0]) ? 0 : 1) : 9; }
      return real.some(w => w.startsWith(q)) ? 1 : 9;
    };
    const list = S.people.map(p => ({ p, r: rank(p) })).filter(x => x.r < 9).sort((a, b) => a.r - b.r || a.p.name.localeCompare(b.p.name)).map(x => x.p);
    if (!S.people.length) return `<p class="muted center plist-hint">${esc(S.peopleErr ? L('No connection · trying again…', 'Sem conexão · tentando de novo…', 'Sin conexión · intentando de nuevo…') : L('Loading the names…', 'Carregando os nomes…', 'Cargando los nombres…'))}</p>`;
    if (!list.length) return `<p class="muted center plist-hint">${esc(L('No name found. Check the spelling or ask the host.', 'Nenhum nome encontrado. Confira como escreveu ou fale com o apresentador.', 'No se encontró ningún nombre. Revisa cómo lo escribiste o habla con el presentador.'))}</p>`;
    const shown = list.slice(0, 8);
    return shown.map(p => `<button class="pitem" data-action="pick" data-id="${p.id}">${av(p)}<div><div class="n">${esc(p.name)}</div>${p.checkedIn ? `<div class="m">${esc(L('already aboard · tap if this is you', 'já embarcou · toque se for você', 'ya está a bordo · toca si eres tú'))}</div>` : ''}</div>${p.checkedIn ? `<span class="in">${L('ABOARD', 'A BORDO', 'A BORDO')}</span>` : ''}</button>`).join('')
      + (list.length > shown.length ? `<p class="small center" style="padding-top:6px">${esc(L('Keep typing to find your name.', 'Continue digitando para achar o seu nome.', 'Sigue escribiendo para encontrar tu nombre.'))}</p>` : '');
  }
  function vIdentify() {
    return `${logo(true)}
      <h2>${esc(L('Who are you?', 'Quem é você?', '¿Quién eres?'))}</h2>
      <input class="input" id="q" placeholder="${esc(L('Type your name…', 'Digite o seu nome…', 'Escribe tu nombre…'))}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
      <div class="plist" id="plist">${vPeopleList()}</div>
      <div class="spacer"></div>
      <button class="linkbtn" data-action="back">🌐 ${esc(LANGS[S.lang])} · ${esc(L('change language', 'trocar o idioma', 'cambiar el idioma'))}</button>`;
  }
  // o que o idioma escolhido muda (aparece na confirmação do nome)
  const langNote = () => (fixedEn() ? `The app is in English. The activities on your phone (Connection and Success) and the opening question will be in ${LANGS[S.lang]}.` : '');
  function vConfirm() {
    const p = S.pick, note = langNote();
    return `${logo(true)}
      <div class="panel glow match">
        <div class="who" style="display:flex;justify-content:center;margin:14px 0 8px">${av(p, 'xl')}</div>
        <div class="pname">${esc(p.name)}</div>
        ${p.checkedIn ? `<p class="small" style="margin-top:12px;color:var(--amber)">${esc(L('This name is already checked in on another phone. If it\'s you, go ahead.', 'Este nome já fez check-in em outro celular. Se for você, pode seguir.', 'Este nombre ya hizo check-in en otro celular. Si eres tú, continúa.'))}</p>` : ''}
        <p class="small" style="margin-top:12px">🌐 ${esc(LANGS[S.lang])}${note ? ` · ${esc(note)}` : ''}</p>
      </div>
      ${needsCheckinAnswer() ? `<div class="panel wq">${wordField(S.checkingIn)}</div>` : ''}
      <button class="btn" data-action="checkin">⚡ ${esc(needsCheckinAnswer() ? L('Send answer and check in', 'Enviar resposta e fazer check-in', 'Enviar respuesta y hacer check-in') : L('That\'s me, let\'s go', 'Sou eu, vamos lá', 'Soy yo, vamos'))}</button>
      <button class="btn ghost" data-action="unpick" ${S.checkingIn ? 'disabled' : ''}>${esc(L('Not me', 'Não sou eu', 'No soy yo'))}</button>`;
  }
  function vLoading() { return `${logo()}<div class="wait"><div class="flux"><i></i><i></i><i></i><b></b></div><p class="muted">${esc(L('Syncing with the timeline…', 'Sincronizando com a linha do tempo…', 'Sincronizando con la línea del tiempo…'))}</p></div>`; }

  // cabeçalho: o logo, o idioma (um toque troca) e o nome
  function vHeader() {
    const me = S.me.person, tip = L('Language', 'Idioma', 'Idioma');
    return `<div class="trip">${logo(true)}<div class="hdr"><button type="button" class="langchip" data-action="langToggle" title="${tip}: ${LANGS[S.lang]}" aria-label="${tip}: ${LANGS[S.lang]}">${langOpts().map(k => `<b class="${S.lang === k ? 'on' : ''}">${k.toUpperCase()}</b>`).join('')}</button><div class="small">${esc(first(me.name))}</div></div></div>`;
  }
  function wordField(sending) {
    const tip = wordsTip();
    return `<label class="wq-q" for="w1"><span>${esc(wordsQ()[0])}</span></label>
      <textarea class="input short" id="w1" maxlength="80" rows="2" enterkeyhint="send" placeholder="${esc(L('Write your answer here…', 'Escreva a sua resposta aqui…', 'Escribe tu respuesta aquí…'))}" required ${sending ? 'disabled' : ''}></textarea>
      <div class="ansmeta"><span></span><span id="w1c">0 / 80</span></div>
      ${tip ? `<p class="small" style="margin-bottom:12px">💡 ${esc(tip)}</p>` : ''}`;
  }
  function vWords() {
    const me = S.me.person, live = wordsLive(), has = !!S.me.words;
    return `${vHeader()}
      <section class="panel glow presentation-card compact" style="--c:var(--cyan)"><div class="kicker">${esc(L('Before we take off · word cloud', 'Antes de decolar · nuvem de palavras', 'Antes de despegar · nube de palabras'))}</div>
        <h1>${esc(L(`One quick question, ${first(me.name)}`, `Uma pergunta rápida, ${first(me.name)}`, `Una pregunta rápida, ${first(me.name)}`))}</h1>
        <p class="small center">${esc(live ? L('Your answer goes straight to the word cloud on the big screen.', 'A sua resposta vai direto para a nuvem de palavras no telão.', 'Tu respuesta va directo a la nube de palabras en la pantalla.')
          : L('Your answer will be part of the word cloud on the big screen.', 'A sua resposta vai entrar na nuvem de palavras no telão.', 'Tu respuesta entrará en la nube de palabras en la pantalla.'))}</p></section>
      <div class="panel wq">
        ${wordField(S.wordsSending)}
        <button class="btn" data-action="sendWords" ${S.wordsSending ? 'disabled' : ''}>${esc(S.wordsSending ? L('Sending…', 'Enviando…', 'Enviando…') : L('⚡ Send my answer', '⚡ Enviar minha resposta', '⚡ Enviar mi respuesta'))}</button>
        ${has ? `<button class="linkbtn" data-action="cancelWords" style="display:block;margin:8px auto 0">${esc(L('← keep my answer', '← manter minha resposta', '← mantener mi respuesta'))}</button>`
          : ''}
      </div>`;
  }
  // as respostas da pessoa (check-in e passo da nuvem), com o link para trocar
  const myWords = () => { const q = wordsQ(), mine = S.me.words || []; return `${q.map((text, i) => `<div class="rf-drawn" style="text-align:left"><small>${esc(text)}</small><b>${esc(mine[i] || '')}</b></div>`).join('')}
      <button type="button" class="linkbtn" data-action="editWords" style="margin-top:10px">${esc(L('change my answer', 'trocar minha resposta', 'cambiar mi respuesta'))}</button>`; };
  // uma nuvem no celular (i = qual pergunta): cada termo no tamanho de quantas pessoas o escreveram; a minha resposta fica marcada
  function cloudHtml(i) {
    const w = (S.state && S.state.words) || {}, top = (w.clouds && w.clouds[i]) || [], ans = String(((S.me && S.me.words) || [])[i] || '').replace(/[.,;:!?¡¿()“”…]+/g, ' ').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
    const mine = new Set(ans.length <= 24 && ans.split(' ').length <= 3 ? [ans] : ans.split(' ')); // resposta curta entra inteira; frase vira palavras (como no servidor)
    if (!top.length) return `<p class="muted center wc-empty">${esc(L('Waiting for the first answers…', 'Aguardando as primeiras respostas…', 'Esperando las primeras respuestas…'))}</p>`;
    const max = Math.max(...top.map(x => x[1]));
    return top.slice(0, 50).sort((a, b) => hash(a[0]) % 97 - hash(b[0]) % 97)
      .map(([word, n]) => `<span class="${mine.has(word.toLocaleLowerCase()) ? 'me' : ''}" style="--s:${(max > 1 ? .85 + 1.15 * Math.sqrt(n / max) : 1.15).toFixed(2)};--c:${color(word)};--d:${(hash(word) % 40) / 10}s">${esc(word)}</span>`).join('');
  }
  function countField(el) { const c = $('#' + el.id + 'c'); if (c) c.textContent = `${el.value.length} / ${el.maxLength}`; }
  // textos padrão que o Doc pode trocar em Ajustes: enquanto forem os originais (em inglês), aparecem no idioma da pessoa
  const DEF_TEXT = {
    'Hang tight: the journey is about to begin.': ['Aguarde: a viagem começa em breve.', 'Espera: el viaje está por comenzar.'],
    'Thank you for travelling with us. Now go grab that coffee with your connection!': ['Obrigado por viajar com a gente. Agora marque aquele café com a sua conexão!', 'Gracias por viajar con nosotros. ¡Ahora agenda ese café con tu conexión!'],
    'You don\'t need your phone right now.': ['Agora você não precisa do celular.', 'Ahora no necesitas el celular.'],
    'All eyes on the stage.': ['Agora a atenção é no palco.', 'Ahora la atención está en el escenario.'],
    'Emergency alert': ['Alerta de emergência', 'Alerta de emergencia'],
    'The break is over. The DeLorean leaves for 2027 in a moment: return to your seat now.': ['O intervalo acabou. A DeLorean parte para 2027 em instantes: volte para o seu lugar agora.', 'El receso terminó. La DeLorean sale hacia 2027 en un momento: vuelve a tu lugar ahora.'],
    'Hill Valley Civil Defense · Time Travel Division': ['Defesa Civil de Hill Valley · Divisão de Viagens no Tempo', 'Defensa Civil de Hill Valley · División de Viajes en el Tiempo'],
    'Mr. Fusion is recharging. Grab a coffee, meet someone new, and be back before the clock hits zero.': ['O Mr. Fusion está recarregando. Pegue um café, conheça alguém novo e volte antes de o relógio zerar.', 'El Mr. Fusion se está recargando. Toma un café, conoce a alguien nuevo y vuelve antes de que el reloj llegue a cero.'],
  };
  const own = text => { const d = DEF_TEXT[String(text || '').trim()]; return d ? L(text, d[0], d[1]) : text; };
  function vWelcome() {
    const st = S.state, me = S.me.person, w = st.words || {};
    return `${vHeader()}
      <div class="panel glow match">
        <div class="polaroids"><div class="polaroid"><div class="photo">${av(me)}</div><div class="cap">${esc(first(me.name))} · Hill Valley</div></div></div>
        <div class="pname">${esc(L(`Welcome aboard, ${first(me.name)}!`, `Bem-vindo(a) a bordo, ${first(me.name)}!`, `¡Bienvenido(a) a bordo, ${first(me.name)}!`))}</div>
        <p class="muted" style="margin-top:12px">${esc(own(st.event.welcomeText))}</p>
      </div>
      ${!w.open ? '' : S.me.words ? `<div class="panel center"><div class="kicker" style="color:var(--green)">${esc(L('✓ Your answer for the word cloud', '✓ Sua resposta para a nuvem de palavras', '✓ Tu respuesta para la nube de palabras'))}</div>${myWords()}</div>`
        : `<button type="button" class="btn ghost" data-action="editWords">✍️ ${esc(L('Answer the question', 'Responder a pergunta', 'Responder la pregunta'))}</button>`}
      <div class="panel center">
        <div class="kicker">${esc(L('Aboard', 'A bordo', 'A bordo'))}</div>
        <div class="big"><span id="count">${st.counts.checkedIn}</span><span style="font-size:18px;color:var(--muted)"> / ${st.counts.total}</span></div>
        ${carBox()}
      </div>
      <div class="spacer"></div>
      <button class="linkbtn" data-action="checkout">${esc(L(`Not ${first(me.name)}? Switch`, `Não é ${first(me.name)}? Trocar`, `¿No eres ${first(me.name)}? Cambiar`))}</button>`;
  }
  function vMessage() {
    const m = S.state.message;
    return `${vHeader()}<div class="panel glow msgbox"><div class="e">${esc(m.emoji || '📣')}</div><h2>${esc(m.title)}</h2><p>${linkify(m.body)}</p></div>`;
  }
  // Encerramento: a mensagem final e o formulário de feedback (nota de 1 a 5 e dois textos livres).
  const fbLabel = n => [L('Tap to rate: 1 (low) to 5 (high)', 'Toque para dar a nota: 1 (baixa) a 5 (alta)', 'Toca para calificar: 1 (baja) a 5 (alta)'), L('Great Scott… not good', 'Great Scott… não foi bom', 'Great Scott… no estuvo bien'), L('Could be better', 'Podia ser melhor', 'Podría ser mejor'),
    L('Good', 'Bom', 'Bueno'), L('Great', 'Ótimo', 'Muy bueno'), L('1.21 gigawatts! Loved it', '1,21 gigawatts! Amei', '¡1,21 gigawatts! Me encantó')][n] || '';
  function vFeedback() {
    const f = S.me.feedback, d = S.fbDraft, n = (S.state.feedback || {}).count || 0, required = L('Required', 'Obrigatório', 'Obligatorio');
    if (f && !S.fbEdit) return `<div class="panel glow center fb"><div class="kicker" style="color:var(--green)">${esc(L('✓ FEEDBACK RECEIVED', '✓ FEEDBACK RECEBIDO', '✓ FEEDBACK RECIBIDO'))}</div>
        <div class="fb-stars done">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= f.rating ? 'on' : ''}">⚡</i>`).join('')}</div>
        <p class="muted">${esc(L('Thank you! Your feedback helps us build the next Townhall.', 'Obrigado! O seu feedback ajuda a construir o próximo Townhall.', '¡Gracias! Tu feedback nos ayuda a construir el próximo Townhall.'))}</p>
        <button type="button" class="linkbtn" data-action="fbEdit" style="margin-top:8px">${esc(L('change my feedback', 'trocar meu feedback', 'cambiar mi feedback'))}</button>
        <p class="small" style="margin-top:8px"><b id="fbN">${n}</b> ${esc(L('travelers already answered', 'viajantes já responderam', 'viajeros ya respondieron'))}</p></div>`;
    return `<div class="panel glow fb">
        <div class="phonechip">${esc(L('📱 One last thing · 1 minute', '📱 Só mais uma coisa · 1 minuto', '📱 Una última cosa · 1 minuto'))}</div>
        <h2 class="fb-h">${esc(L('How was the Townhall for you?', 'Como foi o Townhall para você?', '¿Cómo estuvo el Townhall para ti?'))}</h2>
        <div class="fb-stars" role="radiogroup" aria-required="true" aria-label="1–5">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= d.rating ? 'on' : ''}" data-action="fbRate" data-n="${i}" role="radio" aria-checked="${i === d.rating}" aria-label="${i} / 5" ${S.fbSending ? 'disabled' : ''}>⚡</button>`).join('')}</div>
        <p class="fb-label" id="fbLabel">${esc(fbLabel(d.rating))}</p>
        <label class="wq-q" for="fbLiked"><span>${esc(L('What did you like the most?', 'Do que você mais gostou?', '¿Qué fue lo que más te gustó?'))}</span></label>
        <textarea class="input short" id="fbLiked" maxlength="600" rows="3" placeholder="${esc(required)}" required ${S.fbSending ? 'disabled' : ''}></textarea>
        <label class="wq-q" for="fbImprove" style="margin-top:12px"><span>${esc(L('What should we do better next time?', 'O que podemos fazer melhor na próxima?', '¿Qué podemos hacer mejor la próxima vez?'))}</span></label>
        <textarea class="input short" id="fbImprove" maxlength="600" rows="3" placeholder="${esc(required)}" required ${S.fbSending ? 'disabled' : ''}></textarea>
        <button class="btn" data-action="fbSend" style="margin-top:14px" ${S.fbSending ? 'disabled' : ''}>${esc(S.fbSending ? L('Sending…', 'Enviando…', 'Enviando…') : L('⚡ Send feedback', '⚡ Enviar feedback', '⚡ Enviar feedback'))}</button>
        ${S.fbEdit ? `<button class="linkbtn" data-action="fbCancel" style="display:block;margin:8px auto 0">${esc(L('← keep my feedback', '← manter meu feedback', '← mantener mi feedback'))}</button>` : ''}
      </div>`;
  }
  function vClosing() {
    const r = S.me.result;
    return `${vHeader()}
      <div class="panel glow msgbox slim"><div class="e">🕰️</div><h2>${esc(L('End of the journey', 'Fim da viagem', 'Fin del viaje'))}</h2><p>${esc(own(S.state.event.closingText))}</p></div>
      ${vFeedback()}
      ${r && r.match ? `<div class="panel center"><div class="kicker">${esc(L('Your connection', 'Sua conexão', 'Tu conexión'))}</div><div class="polaroids"><div class="polaroid"><div class="photo">${av(r.match)}</div><div class="cap">${esc(first(r.match.name))}</div></div></div><div class="pname" style="font-size:18px">${esc(r.match.name)}</div></div>` : ''}`;
  }
  // Visão 2027: enquanto o Doc fala no telão, o celular pede para olhar para lá; depois, a mensagem fica no celular.
  const DOC_C = { d1: 'var(--cyan)', d2: 'var(--yellow)', d3: 'var(--magenta)', d4: 'var(--orange)' };
  function vDoc() {
    const d = S.state.doc || {}, m = d.message;
    if (d.phones && m) {
      return `${vHeader()}
        <section class="panel glow presentation-card" style="--c:var(--orange)"><div class="kicker">${esc(t('docMsg'))}</div><h1>${esc(m.titulo)}</h1></section>
        <div class="panel docm"><p>${esc(m.abertura)}</p></div>
        ${(m.blocos || []).map(b => `<div class="panel docm" style="--c:${DOC_C[b.id] || 'var(--cyan)'}"><div class="kicker">${b.id.slice(1).padStart(2, '0')} · ${esc(b.titulo)}</div><p>${esc(b.fala)}</p>${b.palavras && b.palavras.length ? `<div class="docw">${b.palavras.map(w => `<span>${esc(w)}</span>`).join('')}</div>` : ''}</div>`).join('')}
        <div class="panel docpaper"><b>${esc(t('gazette'))}</b>${(m.manchetes || []).map(h => `<span>${esc(h)}</span>`).join('')}</div>
        <div class="panel glow docm end"><p>${esc(m.encerramento)}</p><div class="docyear">2027</div></div>`;
    }
    return `<div class="spacer"></div>
      ${logo(true, 'dim')}
      <div class="standby">
        <div class="power">${d.play ? '👀' : '⚡'}</div>
        <div class="st-title">${esc(d.play ? t('lookBig') : t('docComing'))}</div>
        <p class="muted">${esc(d.play ? t('docArrived') : t('docSignal'))}</p>
        <div class="flux" style="margin:18px auto 0"><i></i><i></i><i></i><b></b></div>
      </div>
      <div class="spacer"></div>`;
  }
  function vStandby() {
    return `<div class="spacer"></div>
      ${logo(true, 'dim')}
      <div class="standby">
        <div class="power">📺</div>
        <div class="st-title">${esc(L('EYES ON THE BIG SCREEN', 'OLHOS NO TELÃO', 'OJOS EN LA PANTALLA'))}</div>
        <p class="muted">${esc(own(S.state.event.standbyText || 'You don\'t need your phone right now.'))}</p>
      </div>
      <div class="spacer"></div>`;
  }

  /* ---- Conexões (em português ou espanhol) ---- */
  function tripBar(round) {
    const era = roundEra(round);
    return `<div class="trip"><div class="t">${esc(t('trip'))} ${round}/3 · ${esc(era.label)} ${esc(era.year)}</div><div class="dots">${[1, 2, 3].map(i => `<i class="${i < round ? 'done' : i === round ? 'on' : ''}"></i>`).join('')}</div></div>`;
  }
  const countdown = (kind, label) => `<div class="cdbox" id="cdbox" data-kind="${kind}"><div class="countdown ${kind === 'matching' ? 'amber' : kind === 'ranking' ? 'green' : ''}" id="cd">--:--</div><div class="kicker" style="margin-top:8px">${esc(label)}</div><div class="ptag" id="pauseTag" style="display:none">${esc(t('pausedDoc'))}</div></div>`;
  // quem é a sua dupla: só a foto grande e o nome (sem placa), e o botão do "nome gigante" para levantar o celular
  function partnerCard(g) {
    const ps = g.partners;
    return `<div class="panel glow match duo">
      <div class="kicker">${esc(L('YOUR PARTNER', ps.length > 1 ? 'SUA DUPLA (TRIO)' : 'SUA DUPLA', ps.length > 1 ? 'TU PAREJA (TRÍO)' : 'TU PAREJA'))}${g.room ? ` · 🎥 ${esc(L(`ROOM ${g.room}`, `SALINHA ${g.room}`, `SALA ${g.room}`))}` : ''}</div>
      ${g.room && S.me && S.me.connSide && S.me.connSide.reforco ? `<p class="muted" style="margin:6px 0 0">🔁 ${esc(L(`You're covering for the online group: join room ${g.room} on the video call.`, `Você está cobrindo o grupo online: entre na salinha ${g.room} da chamada de vídeo.`, `Estás cubriendo el grupo online: entra en la sala ${g.room} de la videollamada.`))}</p>` : ''}
      <div class="duo-list ${ps.length > 1 ? 'multi' : ''}">${ps.map(p => `<div class="duo-p"><div class="duo-photo">${av(p)}</div><div class="pname">${esc(p.name)}</div></div>`).join('')}</div>
      ${bigBtn()}
    </div>`;
  }
  const bigBtn = (cls = '') => `<button class="btn bigname-btn ${cls}" data-action="bigOpen">📣 ${esc(L('Giant name', 'Nome gigante', 'Nombre gigante'))}<small>${esc(L('phone sideways, name huge: hold it up so your partner finds you', 'celular na horizontal, nome enorme: levante para a sua dupla te achar', 'celular en horizontal, nombre enorme: levántalo para que tu pareja te encuentre'))}</small></button>`;

  /* ---- nome gigante: o celular fica na horizontal com o nome da dupla enorme, como uma placa de desembarque no aeroporto.
   * Abre em tela cheia e trava na horizontal onde o navegador deixa (Android); onde não deixa (iPhone), a própria tela gira
   * 90°. Dá para trocar para o seu próprio nome. Fecha sozinho quando a dupla deixa de valer (fim da conversa, outra fase). */
  const bigOk = () => { const c = S.state && S.state.conn, g = S.me && S.me.group; return !!(S.screen === 'app' && S.state && S.state.block === 'connections' && !currentCena() && !currentPresentation() && g && !g.missing && (g.partners || []).length && c && c.phase === 'matching'); }; // começou a conversa: a placa fecha e ficam as perguntas
  function bigOpen() {
    S.bigName = 'partner';
    const d = document.documentElement;
    try {
      const fs = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : null;
      const lock = () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch { /* sem trava */ } };
      if (fs && fs.then) fs.then(lock).catch(() => {}); else lock();
    } catch { /* sem tela cheia: a tela gira pelo CSS */ }
    buzz(30); bigDraw();
  }
  function bigClose() {
    S.bigName = null; const o = $('#bigName'); if (o) o.remove();
    document.body.classList.remove('bn-on');
    try { const o = screen.orientation; if (o && o.unlock) o.unlock(); } catch { /* nada */ }
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch { /* nada */ }
  }
  function bigDraw() {
    if (!S.bigName) return;
    if (!bigOk()) return bigClose();
    const me = S.bigName === 'me', people = me ? [{ name: S.me.person.name }] : S.me.group.partners;
    let o = $('#bigName');
    if (!o) { o = document.createElement('div'); o.id = 'bigName'; o.className = 'bigname'; document.body.appendChild(o); }
    document.body.classList.add('bn-on');
    const rest = n => String(n).trim().split(/\s+/).slice(1).join(' ');
    o.innerHTML = `<div class="bn-in"><div class="bn-k">${esc(me ? L('THIS IS ME', 'EU SOU', 'YO SOY') : L('LOOKING FOR', 'PROCURANDO', 'BUSCANDO'))}</div>
      <div class="bn-names">${people.map(p => `<div class="bn-p"><div class="bn-n">${esc(first(p.name))}</div>${rest(p.name) ? `<div class="bn-s">${esc(rest(p.name))}</div>` : ''}</div>`).join('')}</div>
      <div class="bn-bar"><button data-action="bigSwap">${esc(me ? L('Show my partner\'s name', 'Mostrar o nome da dupla', 'Mostrar el nombre de mi pareja') : L('Show my name', 'Mostrar o meu nome', 'Mostrar mi nombre'))}</button><button data-action="bigClose">✕ ${esc(L('Close', 'Fechar', 'Cerrar'))}</button></div></div>`;
    bigFit();
  }
  // o maior tamanho de letra que cabe na tela (na largura e na altura), seja qual for o tamanho do nome
  function bigFit() {
    requestAnimationFrame(() => {
      const o = $('#bigName'); if (!o) return;
      const box = o.querySelector('.bn-names'), ps = [...o.querySelectorAll('.bn-p')]; if (!box || !ps.length) return;
      const W = box.clientWidth, H = box.clientHeight, set = f => ps.forEach(p => { p.querySelector('.bn-n').style.fontSize = f + 'px'; const sn = p.querySelector('.bn-s'); if (sn) sn.style.fontSize = Math.max(14, f * .36) + 'px'; });
      let f = Math.min(H / ps.length / 1.42, 420); set(f);
      const wide = Math.max(...ps.map(p => Math.max(...[...p.children].map(c => c.scrollWidth))));
      if (wide > W) { f = f * W / wide * .96; set(f); }
    });
  }
  addEventListener('resize', () => { if (S.bigName) bigFit(); });
  document.addEventListener('fullscreenchange', () => { if (S.bigName) bigFit(); });
  function gauge() {
    const cx = 125, cy = 112, R = 96;
    const ang = v => (-90 + (v / 88) * 180) * Math.PI / 180;
    const pt = (v, r) => ({ x: +(cx + r * Math.sin(ang(v))).toFixed(1), y: +(cy - r * Math.cos(ang(v))).toFixed(1) });
    const a0 = pt(0, R), a1 = pt(88, R);
    let ticks = '';
    for (let v = 0; v <= 88; v += 8) {
      const major = v % 16 === 0 || v === 88;
      const p1 = pt(v, R), p2 = pt(v, R - (major ? 12 : 7));
      ticks += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${v === 88 ? '#ffd21f' : '#bcaee0'}" stroke-width="${v === 88 ? 3 : 2}" stroke-linecap="round"/>`;
      if (v % 32 === 0 || v === 88) { const pl = pt(v, R - 26); ticks += `<text x="${pl.x}" y="${pl.y + 4}" text-anchor="middle" font-family="Orbitron" font-size="${v === 88 ? 13 : 10}" font-weight="900" fill="${v === 88 ? '#ffd21f' : '#bcaee0'}">${v}</text>`; }
    }
    const arc = `M ${a0.x} ${a0.y} A ${R} ${R} 0 0 1 ${a1.x} ${a1.y}`;
    return `<div class="gauge" id="gauge"><svg viewBox="0 0 250 162">
      <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#2ee6d6"/><stop offset=".55" stop-color="#ffd21f"/><stop offset="1" stop-color="#ff2a00"/></linearGradient></defs>
      <path d="${arc}" fill="none" stroke="#2a1d55" stroke-width="10" stroke-linecap="round"/>
      <path id="gaugeArc" d="${arc}" fill="none" stroke="url(#gg)" stroke-width="10" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/>
      ${ticks}
      <text x="125" y="96" text-anchor="middle" font-family="Orbitron" font-size="8" font-weight="700" fill="#bcaee0" letter-spacing="3">MPH</text>
      <g id="needle" class="needle"><line x1="125" y1="112" x2="125" y2="32" stroke="#ff3b30" stroke-width="4" stroke-linecap="round"/><circle cx="125" cy="112" r="8" fill="#1d1142" stroke="#bcaee0" stroke-width="2"/></g>
      <text id="clock" class="clocktext" x="125" y="154" text-anchor="middle">--:--</text>
    </svg></div>`;
  }
  function questionCard(g) {
    const q = g.queue[g.position];
    if (!q) return `<div class="question"><div class="ic">🛸</div><div class="k">${esc(t('noQ'))}</div><div class="q">${esc(t('noQBody'))}</div></div>`;
    // só a pergunta e a categoria dela: a tela não mostra quantas perguntas já foram nem quantas faltam
    // (a dupla vê a mesma pergunta, cada pessoa no idioma que escolheu)
    const cat = ((S.state.conn.cats || {})[q.cat]) || { icon: '⚡', label: '', color: '' }, label = S.lang === 'es' ? CAT_ES[q.cat] || cat.label : cat.label;
    return `<div class="question" id="qcard" ${cat.color ? `style="--qc:${esc(cat.color)}"` : ''}>
      <div class="ic">${esc(cat.icon || '⚡')}</div>
      ${label ? `<div class="k">${esc(label)}</div>` : ''}
      <div class="q">${esc(tx(q.text, q.es))}</div>
    </div>`;
  }
  function patchQuestion(animate) {
    const g = S.me && S.me.group; const box = $('#qbox'); if (!g || !box) return;
    if (animate || !$('#qcard') || $('#qcard').dataset.pos !== String(g.position)) {
      box.innerHTML = questionCard(g);
      const card = $('#qcard'); if (card) card.dataset.pos = String(g.position);
      const prev = $('#qprev'), next = $('#qnext');
      if (prev) prev.disabled = g.position <= 0;
      if (next) next.disabled = g.position >= g.queue.length - 1;
      if (animate) buzz(25);
    }
  }
  function patchRanking() {
    document.querySelectorAll('.rank').forEach(card => {
      const i = S.draft.indexOf(+card.dataset.pid);
      card.classList.toggle('on', i >= 0);
      const pos = card.querySelector('.pos'); if (pos) pos.textContent = i >= 0 ? `${i + 1}º` : '—';
    });
    const btn = $('[data-action=submit]'); if (btn && S.me) btn.disabled = S.draft.length !== (S.me.toRank || []).length;
  }
  /* ---- Conexões: a mini página "como funciona o match" (abre por um botão; some sozinha quando a fase muda) ---- */
  const howBtn = (cls = '') => `<button class="btn ghost ${cls}" data-action="howMatch">❓ ${esc(L('How does the match work?', 'Como funciona o match?', '¿Cómo funciona el match?'))}</button>`;
  const dur = s => { s = Number(s) || 0; const m = Math.floor(s / 60), r = s % 60; return s < 60 ? `${s} s` : r ? `${m} min ${r} s` : `${m} min`; };
  function vHowMatch() {
    const st = S.state.settings || {}, grp = S.me.connGroup;
    const steps = [
      ['🎲', L('The draw', 'O sorteio', 'El sorteo'),
        L('The app pairs people from different areas and levels (WL), so you meet someone you don\'t know yet, and, among those, people with interests in common (from the questionnaire). If someone is left over, a trio is formed. There are 3 trips, always with someone new.',
          'O app forma duplas com pessoas de áreas e níveis (WL) diferentes, para você conhecer quem ainda não conhece, e, entre elas, com interesses em comum (pelo questionário). Se sobrar alguém, vira um trio. São 3 viagens, sempre com gente nova.',
          'La app forma parejas con personas de áreas y niveles (WL) diferentes, para que conozcas a quien aún no conoces, y, entre ellas, con intereses en común (según el cuestionario). Si sobra alguien, se forma un trío. Son 3 viajes, siempre con gente nueva.')
        + (grp ? `\n${L(`You are in the ${grp} group: your partners are only the people in your group.`, `Você está no grupo ${grp}: as suas duplas são só com quem está no seu grupo.`, `Estás en el grupo ${grp}: tus parejas son solo con quienes están en tu grupo.`)}` : '')],
      ['🗣️', L('The conversations', 'As conversas', 'Las conversaciones'),
        L(`Find your partner (the giant name button helps) and talk using the questions on your phone: ${dur(st.roundSeconds)} per trip.`,
          `Ache a sua dupla (o botão do nome gigante ajuda) e conversem com as perguntas que aparecem no celular: ${dur(st.roundSeconds)} por viagem.`,
          `Encuentra a tu pareja (el botón del nombre gigante ayuda) y conversen con las preguntas que aparecen en el celular: ${dur(st.roundSeconds)} por viaje.`)],
      ['🏆', L('The vote', 'A votação', 'La votación'),
        L('After the 3 trips, put the people you talked to in order (in a trio, each person counts on their own): 1st place = 3 points, 2nd = 2, 3rd = 1, 4th = 0. The other travellers don\'t see your order.',
          'Depois das 3 viagens, coloque em ordem as pessoas com quem você conversou (no trio, cada pessoa conta separado): 1º lugar = 3 pontos, 2º = 2, 3º = 1, 4º = 0. Os outros viajantes não veem a sua ordem.',
          'Después de los 3 viajes, ordena a las personas con las que conversaste (en el trío, cada persona cuenta por separado): 1.º lugar = 3 puntos, 2.º = 2, 3.º = 1, 4.º = 0. Los demás viajeros no ven tu orden.')],
      ['⚡', L('The match', 'O match', 'El match'),
        L('For each person you talked to, the app adds the points you gave them to the points they gave you. The highest total is your connection from the future. A tie? The one who ranked you higher wins; if it\'s still tied, the one with more interests in common (questionnaire).',
          'Para cada pessoa com quem você conversou, o app soma os pontos que você deu com os pontos que ela te deu. A maior soma é a sua conexão do futuro. Empate? Vale quem te colocou mais alto; se ainda empatar, quem tem mais interesses em comum (questionário).',
          'Por cada persona con la que conversaste, la app suma los puntos que tú le diste con los que ella te dio. La suma más alta es tu conexión del futuro. ¿Empate? Gana quien te puso más arriba; si sigue el empate, quien tiene más intereses en común (cuestionario).')],
      ['🤝', L('Mutual connection', 'Conexão mútua', 'Conexión mutua'),
        L('If you are each other\'s match, you\'ll see ⚡ MUTUAL CONNECTION. Then all that\'s left is to book that coffee ☕.',
          'Se vocês dois forem o match um do outro, aparece ⚡ CONEXÃO MÚTUA. Aí é só marcar o café ☕.',
          'Si ustedes dos son el match del otro, aparece ⚡ CONEXIÓN MUTUA. Entonces solo falta agendar el café ☕.')],
    ];
    const o = n => L(`${n}${['st', 'nd', 'rd'][n - 1]}`, `${n}º`, `${n}.º`), row = (who, gave, got, win) => `<tr class="${win ? 'win' : ''}"><td>${esc(who)}</td><td>${o(gave)} · ${4 - gave}</td><td>${o(got)} · ${4 - got}</td><td class="n">${8 - gave - got}${win ? ' ⚡' : ''}</td></tr>`;
    return `${vHeader()}
      <div class="panel howm">
        <div class="kicker">${esc(L('CONNECTIONS · HOW IT WORKS', 'CONEXÕES · COMO FUNCIONA', 'CONEXIONES · CÓMO FUNCIONA'))}</div>
        <h2>${esc(L('How the match works ⚡', 'Como funciona o match ⚡', 'Cómo funciona el match ⚡'))}</h2>
        <ol>${steps.map(([i, h, p]) => `<li><span class="i">${i}</span><div><b>${esc(h)}</b><p>${esc(p)}</p></div></li>`).join('')}</ol>
        <div class="ex"><div class="kicker">${esc(L('EXAMPLE', 'EXEMPLO', 'EJEMPLO'))}</div>
          <table><tr><th></th><th>${esc(L('you gave', 'você deu', 'tú diste'))}</th><th>${esc(L('they gave', 'te deu', 'te dio'))}</th><th class="n">${esc(L('total', 'total', 'total'))}</th></tr>
            ${row('Ana', 1, 2, false)}${row('Bruno', 2, 1, true)}${row('Carla', 3, 3, false)}</table>
          <p class="note muted">${esc(L('Ana and Bruno tie on 5: Bruno wins, because he ranked you 1st. Your connection from the future: Bruno.', 'Ana e Bruno empatam com 5: vence o Bruno, que te colocou em 1º. A sua conexão do futuro: Bruno.', 'Ana y Bruno empatan con 5: gana Bruno, que te puso en 1.º. Tu conexión del futuro: Bruno.'))}</p>
        </div>
      </div>
      <button class="btn" data-action="howMatchClose">← ${esc(L('Back', 'Voltar', 'Volver'))}</button>`;
  }
  function vConnections() {
    const c = S.state.conn, g = S.me.group, r = c.round, tm = c.timer;
    if (S.howMatch) { if (S.howMatch === c.phase) return vHowMatch(); S.howMatch = null; } // a fase mudou: volta para a dinâmica
    const head = vHeader() + here();
    // participa online: as duplas são presenciais, então fica fora do sorteio (e pode ver como funciona o match)
    if (S.me.online && !S.me.connGroup && !(S.me.conversations || []).length && (!g || g.missing)) {
      return `${vHeader()}<div class="panel glow msgbox"><div class="e">🌐</div><h2>${esc(L('You\'re online', 'Você está online', 'Estás en línea'))}</h2>
        <p>${esc(L('Connections happen in person, in pairs in the room, so you are not in the draw. Follow along on the broadcast; in the other activities you take part right here.', 'As Conexões são presenciais, em duplas na sala, então você não entra no sorteio. Acompanhe pela transmissão; nas outras dinâmicas você participa por aqui.', 'Las Conexiones son presenciales, en parejas en la sala, así que no entras en el sorteo. Síguelas por la transmisión; en las otras dinámicas participas por aquí.'))}</p></div>
        ${howBtn()}`;
    }
    if (sitsOut('connections') && !(S.me.conversations || []).length && (!g || g.missing)) return `${vHeader()}${coordinating('connections')}`; // coordena as Conexões: sem dupla
    if (c.phase === 'idle' || c.phase === 'ready') {
      return `${head}
        <div class="panel"><div class="wait"><div class="flux"><i></i><i></i><i></i><b></b></div>
          <h2>${esc(t('prep'))}</h2>
          ${S.me.connSide && S.me.connSide.side === 'A' ? `<p class="muted" style="margin-top:10px">🎥 ${esc(L('Online group: you stay in your room and the people from Brazil who are online come to talk with you, a different one each trip.', 'Grupo online: você fica na sua salinha e o pessoal do Brasil que está online vem conversar com você, uma pessoa diferente a cada viagem.', 'Grupo online: te quedas en tu sala y las personas de Brasil que están online vienen a conversar contigo, una distinta en cada viaje.'))}</p>`
            : S.me.connSide && S.me.connSide.reforco ? `<p class="muted" style="margin-top:10px">🔁 ${esc(L(`You were called to the online group to cover someone who couldn't come: your partners are the people from ${S.me.connSide.name}, by video call. Each trip, join the room shown on your partner card.`, `Você foi chamado(a) para o grupo online, para cobrir quem não pôde vir: as suas duplas são com o pessoal da ${S.me.connSide.name}, por chamada de vídeo. A cada viagem, entre na salinha que aparece no cartão da sua dupla.`, `Te llamaron al grupo online para cubrir a alguien que no pudo venir: tus parejas son con las personas de ${S.me.connSide.name}, por videollamada. En cada viaje, entra en la sala que aparece en la tarjeta de tu pareja.`))}</p>`
            : S.me.connSide ? `<p class="muted" style="margin-top:10px">🎥 ${esc(L(`Online group: your partners are the people from ${S.me.connSide.name}; each trip, a different room.`, `Grupo online: as suas duplas são com o pessoal da ${S.me.connSide.name}; a cada viagem, uma salinha diferente.`, `Grupo online: tus parejas son con las personas de ${S.me.connSide.name}; en cada viaje, una sala diferente.`))}</p>`
            : S.me.connGroup && S.me.online ? `<p class="muted" style="margin-top:10px">🌐 ${esc(L(`You're online: your partners are in the ${S.me.connGroup} group.`, `Você está online: as suas duplas são com o grupo ${S.me.connGroup}.`, `Estás en línea: tus parejas son con el grupo ${S.me.connGroup}.`))}</p>`
            : S.me.connGroup ? `<p class="muted" style="margin-top:10px">🗺️ ${esc(L(`${S.me.connGroup} group: your partners are the people in your group.`, `Grupo ${S.me.connGroup}: as suas duplas são com quem está no seu grupo.`, `Grupo ${S.me.connGroup}: tus parejas son con quienes están en tu grupo.`))}</p>` : ''}
        </div></div>${howBtn()}`;
    }
    if (c.phase === 'matching' || c.phase === 'talk' || c.phase === 'roundEnd') {
      if (g && g.missing && g.sitOut) { // a dupla faltou e não sobrou ninguém para esta viagem: espera a próxima
        return `${vHeader()}${tripBar(r)}
          <div class="panel glow msgbox"><div class="e">⏳</div><h2>${esc(L('No partner this trip', 'Sem dupla nesta viagem', 'Sin pareja en este viaje'))}</h2><p>${esc(L('Your partner for this trip couldn\'t make it. Stay where you are: the next trip is coming.', 'A sua dupla desta viagem não pôde vir. Fique onde está: a próxima viagem já vem.', 'Tu pareja de este viaje no pudo venir. Quédate donde estás: el próximo viaje ya viene.'))}</p></div>`;
      }
      if (!g || g.missing) {
        return `${vHeader()}${tripBar(r)}
          <div class="panel glow msgbox"><div class="e">🧭</div><h2>${esc(t('offRoute'))}</h2><p>${esc(t('offRouteBody'))}</p></div>`;
      }
      if (c.phase === 'matching') {
        return `${vHeader()}${tripBar(r)}${partnerCard(g)}
          <div class="panel cyan center">
            ${tm && tm.kind === 'matching' ? countdown('matching', t('talkIn')) : `<div class="sync"><i></i> ${esc(t('waiting'))}</div>`}
            <p class="muted" style="margin-top:12px">${t('find', esc(g.partners.map(p => first(p.name)).join(` ${t('and')} `)))}</p>
          </div>`;
      }
      if (c.phase === 'talk') {
        const ps = g.partners.map(p => first(p.name)).join(` ${t('and')} `);
        return `${vHeader()}${tripBar(r)}
          <div class="panel center">
            ${gauge()}
            <div class="kicker" style="margin-top:10px">${esc(t('with'))} ${esc(ps)}</div>
            <div class="ptag" id="pauseTag" style="display:none">${esc(t('paused'))}</div>
          </div>
          <div id="qbox">${questionCard(g)}</div>
          <div class="qnav">
            <button class="btn ghost prev" id="qprev" data-action="prev" ${g.position <= 0 ? 'disabled' : ''}>←</button>
            <button class="btn" id="qnext" data-action="next" ${g.position >= g.queue.length - 1 ? 'disabled' : ''}>${esc(t('next'))}</button>
          </div>`;
      }
      const last = r >= c.totalRounds;
      return `${vHeader()}${tripBar(r)}
        <div class="panel glow msgbox"><div class="e">⚡</div><h2>${esc(t('mph'))}</h2>
          ${tm && tm.kind === 'break' ? `<div style="margin-top:14px">${countdown('break', last ? t('rankIn') : t('nextTripIn'))}</div>` : `<div class="sync" style="margin-top:12px"><i></i> ${esc(t('waiting'))}</div>`}
        </div>`;
    }
    if (c.phase === 'howto') return vHowto();
    if (c.phase === 'ranking') return vRanking();
    if (c.phase === 'results') return vResults();
    return `${vHeader()}<div class="panel"><p class="muted">${esc(c.phase)}</p></div>`;
  }
  // depois da última viagem: como funciona o match (simples: a simulação completa fica no telão) e em quem a pessoa vai votar
  function vHowto() {
    const who = S.me.toRank || [];
    return `${vHeader()}
      <div class="panel center">
        <div class="kicker">${esc(L('CONNECTIONS · THE MATCH', 'CONEXÕES · O MATCH', 'CONEXIONES · EL MATCH'))}</div>
        <h2>${esc(t('howT'))} ⚡</h2>
        <div class="howsteps">${t('howSteps').map((s, i) => `<div><b>${i + 1}</b><span>${esc(s)}</span></div>`).join('')}</div>
        <div class="sync" style="margin-top:14px"><i></i> ${esc(t('howWait'))}</div>
      </div>
      ${who.length ? `<div class="panel"><div class="kicker">${esc(t('howWho'))}</div>${who.map(p => `<div class="ritem">${av(p)}<div class="grow"><div class="nm">${esc(p.name)}</div><div class="small">${esc(t('tripN', p.round))} · ${esc(p.era.year)}</div></div></div>`).join('')}</div>` : ''}`;
  }
  // a votação: cada pessoa com quem conversou, uma vez (o trio conta as duas); toque na ordem, do 1º ao último
  function vRanking() {
    const me = S.me, who = me.toRank || [], c = S.state.conn, tm = c.timer;
    const sent = me.ranking && !S.editing;
    if (!who.length) return `${vHeader()}<div class="panel glow msgbox"><div class="e">🧭</div><h2>${esc(t('noTrips'))}</h2><p>${esc(t('noTripsBody'))}</p></div>`;
    if (c.locked && !me.ranking) return `${vHeader()}<div class="panel glow msgbox"><div class="e">⏳</div><h2>${esc(t('locked'))}</h2><p>${esc(t('lockedLate'))}</p></div>`;
    if (sent || c.locked) {
      const order = who.filter(p => me.ranking[p.id]).sort((a, b) => me.ranking[a.id] - me.ranking[b.id]);
      return `${vHeader()}
        <div class="panel glow msgbox"><div class="e">${c.locked ? '⏳' : '📡'}</div><h2>${esc(c.locked ? t('locked') : t('rankSent'))}</h2>${c.locked ? `<p>${esc(t('lockedBody'))}</p>` : `<p class="small" id="rankProgress">${esc(t('ranked', c.rankingDone, c.rankingTotal))}</p>`}
          ${!c.locked && tm && tm.kind === 'ranking' ? `<div style="margin-top:14px">${countdown('ranking', t('rankCloses'))}</div>` : ''}</div>
        <div class="panel">${order.map(p => `<div class="ritem">${av(p)}<div class="grow"><div class="nm">${me.ranking[p.id]}º · ${esc(p.name)}</div></div></div>`).join('')}</div>
        ${c.locked ? '' : `<button class="btn ghost" data-action="edit">${esc(t('change'))}</button>`}${howBtn()}`;
    }
    const pos = id => { const i = S.draft.indexOf(id); return i < 0 ? null : i + 1; };
    const done = S.draft.length === who.length;
    return `${vHeader()}${here()}
      <div><h2>${esc(t('rankTitle'))}</h2><p class="muted">${esc(t('rankHow'))}</p></div>
      ${tm && tm.kind === 'ranking' ? countdown('ranking', t('rankCloses')) : ''}
      ${who.map(p => { const n = pos(p.id); return `<button class="rank ${n ? 'on' : ''}" data-action="rank" data-pid="${p.id}"><div class="pos">${n ? n + 'º' : '—'}</div>${av(p)}<div><div class="nm">${esc(p.name)}</div><div class="th">${esc(t('tripN', p.round))} · ${esc(p.era.label)} ${esc(p.era.year)}</div></div></button>`; }).join('')}
      <div class="row"><button class="btn ghost" data-action="clear">${esc(t('redo'))}</button><button class="btn" data-action="submit" ${done ? '' : 'disabled'}>${esc(t('sendRank'))}</button></div>
      <p class="small center" id="rankProgress">${esc(t('ranked', S.state.conn.rankingDone, S.state.conn.rankingTotal))}</p>${howBtn()}`;
  }
  function vResults() {
    const r = S.me.result;
    if (!r || !r.match) return `${vHeader()}<div class="panel glow msgbox"><div class="e">🛸</div><h2>${esc(t('noConn'))}</h2><p>${esc(t('talkHost'))}</p></div>`;
    const top = r.detail[0];
    const era = top ? roundEra(top.round) : null;
    return `${vHeader()}
      <div class="panel dest">
        <div class="kicker">${esc(t('yourConn'))}</div>
        <div class="polaroids"><div class="polaroid"><div class="photo">${av(r.match)}</div><div class="cap">${esc(first(r.match.name))} · ${era ? esc(era.year) : 'Hill Valley'}</div></div></div>
        <div class="pname">${esc(r.match.name)}</div>
        ${r.mutual ? `<div class="mutual">${esc(t('mutual'))}</div>` : ''}
        <p class="muted" style="margin-top:14px">${esc(t('coffee', first(r.match.name)))}</p>
      </div>${howBtn()}`;
  }

  /* ---------------- timer ---------------- */
  function tick() {
    if (!S.state) return;
    checkAlert();
    const led = $('#ledNow'); if (led) led.textContent = ledNow();
    const osdNow = $('#osdNow'); if (osdNow) osdNow.textContent = ledNow();
    if (needWords()) return;
    const pr = currentPresentation();
    if (pr) { // dinâmica do Sucesso: prazo de recebimento e tempo de fala do sorteado
      const l = pr.live, st = $('#sucTimer');
      if (st && l) st.textContent = fmt(l.phase === 'run' && l.endsAt ? Math.max(0, Math.ceil((l.endsAt - serverNow()) / 1000)) : l.remainingSeconds || 0);
      const tt = $('#talkTimer'), talk = pr.draw && pr.draw.talk;
      if (tt && talk) { const left = talk.endsAt ? Math.max(0, Math.ceil((talk.endsAt - serverNow()) / 1000)) : talk.remaining; tt.textContent = fmt(left); tt.classList.toggle('hurry', !!talk.endsAt && left > 0 && left <= 30); }
      if (viewKey() !== S.lastKey) maybeRender();
      return;
    }
    const cn = currentCena();
    if (cn) { // cenas do deck: cronômetro do intervalo; o fim do prazo e a chegada aos 88 viram a tela sozinhos
      const cd = $('#ivCd'); if (cd && cn.kind === 'intervalo') cd.textContent = fmt(ivLeft(cn));
      if (!warp._hold && viewKey() !== S.lastKey) maybeRender();
      return;
    }
    const c = S.state.conn, tm = c.timer; if (!tm) return;
    const left = tm.paused ? tm.remaining : Math.max(0, Math.round((tm.endsAt - serverNow()) / 1000));
    const pt = $('#pauseTag'); if (pt) pt.style.display = tm.paused ? 'inline-block' : 'none';
    if (tm.kind === 'talk') {
      const clock = $('#clock'); if (clock) clock.textContent = fmt(left);
      const g = $('#gauge');
      if (g) {
        const frac = Math.min(1, Math.max(0, 1 - left / Math.max(1, tm.duration)));
        const needle = $('#needle'); if (needle) needle.style.transform = `rotate(${-90 + frac * 180}deg)`;
        const arc = $('#gaugeArc'); if (arc) arc.setAttribute('stroke-dasharray', `${(frac * 100).toFixed(1)} 100`);
        g.classList.toggle('hurry', !tm.paused && left <= Math.min(30, tm.duration * .25));
        g.classList.toggle('paused', !!tm.paused);
      }
      return;
    }
    const cd = $('#cd'), box = $('#cdbox');
    if (cd && box && box.dataset.kind === tm.kind) {
      cd.textContent = fmt(left);
      box.classList.toggle('hurry', !tm.paused && left <= 10);
      box.classList.toggle('paused', !!tm.paused);
    }
  }
  setInterval(tick, 500);

  /* ---------------- ações ---------------- */
  function setLang(l) { if (!LANGS[l]) return; S.lang = l; store.set('bttf.lang', l); }
  async function act(action, el) {
    try {
      switch (action) {
        // o toque no idioma já configura o app e segue para o login
        case 'start': unlockAudio(); setLang(el.dataset.lang); S.screen = 'identify'; S.q = ''; maybeRender(true); await loadPeople(); maybeRender(true); break;
        case 'back': S.screen = 'splash'; S.pick = null; maybeRender(true); break;
        case 'langToggle': // o chip do cabeçalho troca entre português e espanhol
          setLang(S.lang === 'pt' ? 'es' : 'pt'); toast(fixedEn() ? t('langSet') : L('', 'App em português', 'App en español')); buzz(20); S.jump = false; maybeRender(true); break;
        case 'sendAnswer': {
          const text = (S.answerDraft || '').trim(), roundId = currentPresentation()?.live?.roundId, token = S.token;
          if (S.sending || !roundId || S.me?.sucesso?.answers?.length) break;
          if (!text) { toast(t('tWrite'), true); const a = $('#ans'); if (a) a.focus(); break; }
          // reenvio do mesmo texto usa o mesmo identificador: o servidor não duplica a resposta
          if (!S.pendingAnswer || S.pendingAnswer.answer !== text) S.pendingAnswer = { answer: text, roundId, clientRequestId: uuid() };
          S.sending = true; maybeRender(true);
          try {
            const r = await api('/api/sucesso/answer', { token, ...S.pendingAnswer }, () => (S.me?.sucesso?.answers || []).some(a => sameText(a.answer, text)));
            if (S.token !== token || currentPresentation()?.live?.roundId !== roundId) break;
            S.pendingAnswer = null; S.answerDraft = ''; if (r.me) S.me = r.me;
            toast(r.duplicate ? t('tDup') : t('tSent')); buzz(60); beep('ok');
          } catch (e) {
            if (S.token !== token || currentPresentation()?.live?.roundId !== roundId) break;
            if (e.status && e.status < 500) S.pendingAnswer = null;
            toast(e.status ? e.message : t('tOffAns'), true);
          } finally { S.sending = false; maybeRender(true); }
          break;
        }
        case 'tapCharge': { // cada toque soma energia no telão (o servidor limita a 12 por segundo por pessoa)
          const c = currentCena(); if (!c || !c.live) break;
          buzz(12); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
          S.socket.emit('cena:tap', { token: S.token });
          break;
        }
        // --- resposta da nuvem de palavras ---
        case 'sendWords': {
          const word = S.wordsDraft.trim();
          if (S.wordsSending || !word) break;
          S.wordsSending = true; maybeRender(true);
          try {
            const r = await api('/api/words', { token: S.token, words: [word] }, () => sameText(S.me?.words?.[0], word));
            S.wordsSending = false; S.wordsEdit = false; if (r.me) S.me = r.me;
            store.set('bttf.words', JSON.stringify(r.me?.words || [word]));
            buzz([40, 30, 90]); beep('result'); flashSky();
            if (wordsLive()) { toast(L('Answer received ⚡ Watch the big screen.', 'Resposta recebida ⚡ Olhe para o telão.', 'Respuesta recibida ⚡ Mira la pantalla.')); maybeRender(true); break; }
            // entra na tela de sempre com uma viagem curta (não é troca de bloco: a tela nova já fica registrada)
            S.lastKey = viewKey(); const b = blockNow(); S.blk = b ? b.id : null;
            warp(L('ANSWER RECEIVED ⚡\n\nWELCOME ABOARD', 'RESPOSTA RECEBIDA ⚡\n\nBEM-VINDO(A) A BORDO', 'RESPUESTA RECIBIDA ⚡\n\nBIENVENIDO(A) A BORDO'), render, 1100);
          } catch (e) { S.wordsSending = false; toast(e.status ? e.message : L('No connection. Tap send again.', 'Sem conexão. Toque em enviar de novo.', 'Sin conexión. Toca enviar de nuevo.'), true); maybeRender(true); }
          break;
        }
        case 'cancelWords': S.wordsEdit = false; maybeRender(true); break;
        case 'editWords': S.wordsEdit = true; S.wordsDraft = S.me?.words?.[0] || ''; maybeRender(true); $('#w1')?.focus(); break;
        // --- feedback do encerramento ---
        case 'fbRate': { // a nota muda na hora, sem redesenhar (para não mexer no que a pessoa está escrevendo)
          S.fbDraft.rating = +el.dataset.n || 0; buzz(15);
          document.querySelectorAll('.fb-stars button').forEach(b => { const on = +b.dataset.n <= S.fbDraft.rating; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(+b.dataset.n === S.fbDraft.rating)); });
          const lb = $('#fbLabel'); if (lb) lb.textContent = fbLabel(S.fbDraft.rating);
          updateSubmitButtons();
          break;
        }
        case 'fbSend': {
          if (S.fbSending || !feedbackComplete()) break;
          S.fbSending = true; maybeRender(true);
          try {
            const d = { ...S.fbDraft };
            const r = await api('/api/feedback', { token: S.token, ...d }, () => { const f = S.me?.feedback; return !!f && f.rating === d.rating && sameText(f.liked, d.liked) && sameText(f.improve, d.improve); });
            S.fbSending = false; S.fbEdit = false; if (r.me) S.me = r.me;
            buzz([40, 30, 90]); beep('result'); flashSky(); toast(L('Thank you! ⚡', 'Obrigado! ⚡', '¡Gracias! ⚡')); maybeRender(true);
          } catch (e) { S.fbSending = false; toast(e.status ? e.message : L('No connection. Tap send again.', 'Sem conexão. Toque em enviar de novo.', 'Sin conexión. Toca enviar de nuevo.'), true); maybeRender(true); }
          break;
        }
        case 'fbEdit': { const f = S.me && S.me.feedback; if (f) S.fbDraft = { rating: f.rating, liked: f.liked, improve: f.improve }; S.fbEdit = true; maybeRender(true); break; }
        case 'fbCancel': S.fbEdit = false; maybeRender(true); break;
        // --- alerta de volta do intervalo ---
        case 'alertOk': dismissAlert(); break;
        // --- nome gigante (Conexões) ---
        case 'bigOpen': bigOpen(); break;
        case 'howMatch': S.howMatch = S.state.conn.phase; maybeRender(true); window.scrollTo(0, 0); break;
        case 'howMatchClose': S.howMatch = null; maybeRender(true); window.scrollTo(0, 0); break;
        case 'bigClose': bigClose(); break;
        case 'bigSwap': S.bigName = S.bigName === 'me' ? 'partner' : 'me'; buzz(20); bigDraw(); break;
        case 'pick': S.pick = S.people.find(p => p.id === +el.dataset.id) || null; maybeRender(true); break;
        case 'unpick': S.pick = null; S.wordsDraft = ''; maybeRender(true); break;
        case 'checkin': {
          if (S.checkingIn || !S.state || !S.pick || (needsCheckinAnswer() && !S.wordsDraft.trim())) break;
          unlockAudio(); S.checkingIn = true; maybeRender(true);
          try {
            const r = await api('/api/checkin', { personId: S.pick.id, token: S.token, answer: S.wordsDraft });
            saveToken(r.token); if (r.epoch) store.set('bttf.epoch', r.epoch); store.set('bttf.lang', S.lang);
            if (r.words) store.set('bttf.words', JSON.stringify(r.words)); else store.del('bttf.words');
            S.pick = null; S.q = ''; S.screen = 'app'; S.me = null; S.wordsEdit = false; S.wordsDraft = ''; S.fbEdit = false; S.fbDraft = { rating: 0, liked: '', improve: '' };
            hello(); toast(L(`Welcome aboard, ${first(r.person.name)}! ⚡`, `A bordo, ${first(r.person.name)}! ⚡`, `¡A bordo, ${first(r.person.name)}! ⚡`)); buzz(60);
          } catch (e) {
            if (e.status === 400 && S.pick.answeredWords) {
              await loadPeople();
              S.pick = S.people.find(p => p.id === S.pick.id) || null;
            }
            throw e;
          } finally { S.checkingIn = false; maybeRender(true); }
          break;
        }
        case 'checkout': {
          if (!confirm(L('Go back to the list and pick another name?', 'Voltar para a lista e escolher outro nome?', '¿Volver a la lista y elegir otro nombre?'))) break;
          el.disabled = true;
          await api('/api/checkout', { token: S.token });
          clearToken(); rememberMe(null); S.me = null; S.screen = 'identify'; S.q = ''; S.pick = null;
          await loadPeople(); maybeRender(true); hello(); toast(L('Check-in undone. Pick your name.', 'Check-in desfeito. Escolha o seu nome.', 'Check-in deshecho. Elige tu nombre.'));
          break;
        }
        case 'next': case 'prev': {
          el.disabled = true;
          const g = S.me && S.me.group;
          // sem resposta em 8 s (conexão "zumbi" de quem estava com a tela apagada): avisa, refaz a conexão e libera o botão
          S.socket.timeout(8000).emit('group:step', { dir: action === 'next' ? 1 : -1, from: g ? g.position : null, token: S.token }, (err, res) => {
            if (err) { toast(t('noServer'), true); el.disabled = false; if (S.socket.connected) { S.socket.disconnect(); S.socket.connect(); } return; }
            if (!res || !res.ok) { toast(srvMsg(res && res.error) || t('noServer'), true); el.disabled = false; return; }
            if (S.me && S.me.group && S.me.group.id === res.groupId && S.me.group.position !== res.position) { S.me.group.position = res.position; patchQuestion(true); }
            else if (S.me && S.me.group) patchQuestion(false), (el.disabled = false);
          });
          break;
        }
        case 'rank': {
          const r = +el.dataset.pid, i = S.draft.indexOf(r);
          if (i >= 0) S.draft.splice(i, 1); else S.draft.push(r);
          buzz(20); patchRanking(); break;
        }
        case 'clear': S.draft = []; patchRanking(); break;
        case 'edit': S.editing = true; S.draft = (S.me.toRank || []).filter(p => S.me.ranking[p.id]).sort((a, b) => S.me.ranking[a.id] - S.me.ranking[b.id]).map(p => p.id); maybeRender(true); break;
        case 'submit': {
          const ranks = {}; S.draft.forEach((id, i) => { ranks[id] = i + 1; });
          el.disabled = true;
          // o voto não pode se perder calado: sem resposta em 8 s, refaz a conexão e manda de novo (o servidor troca o voto,
          // não duplica); se ainda assim não for, avisa e libera o botão
          const send = left => S.socket.timeout(8000).emit('ranking:submit', { ranks, token: S.token }, (err, res) => {
            if (err) {
              if (S.socket.connected) { S.socket.disconnect(); S.socket.connect(); }
              if (left > 0) return setTimeout(() => send(left - 1), 1500);
              toast(L('No connection. Tap send again.', 'Sem conexão. Toque em enviar de novo.', 'Sin conexión. Toca enviar de nuevo.'), true); el.disabled = false; return;
            }
            if (!res || !res.ok) { toast(srvMsg(res && res.error) || t('noServer'), true); el.disabled = false; return; }
            S.editing = false; S.draft = []; toast(t('tRanked')); buzz(60); maybeRender(true);
          });
          send(1);
          break;
        }
      }
    } catch (e) { toast(e.message || String(e), true); if (el) el.disabled = false; }
  }
  document.addEventListener('click', e => { const el = e.target.closest('[data-action]'); if (el) act(el.dataset.action, el); });
  document.addEventListener('input', e => {
    if (e.target.id === 'q') { S.q = e.target.value; const l = $('#plist'); if (l) l.innerHTML = vPeopleList(); }
    if (e.target.id === 'ans') { S.answerDraft = e.target.value; countAnswer(); }
    if (e.target.id === 'w1') { S.wordsDraft = e.target.value; countField(e.target); }
    if (e.target.id === 'fbLiked') S.fbDraft.liked = e.target.value;
    if (e.target.id === 'fbImprove') S.fbDraft.improve = e.target.value;
    if (['ans', 'w1', 'fbLiked', 'fbImprove'].includes(e.target.id)) updateSubmitButtons();
  });
  // A resposta curta pode ser enviada com Enter quando o botão estiver habilitado.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.target.id !== 'w1') return;
    e.preventDefault();
    const button = $('[data-action=sendWords], [data-action=checkin]');
    if (button && !button.disabled) button.click();
  });
  // foto de perfil que não carregou: sai, e as iniciais que estavam por baixo aparecem
  document.addEventListener('error', e => { const el = e.target; if (el && el.tagName === 'IMG' && el.parentNode && el.parentNode.classList.contains('av')) { el.parentNode.classList.remove('ph'); el.remove(); } }, true);
  // o celular voltou: tela acesa de novo, aba de volta (inclusive pelo "voltar" do navegador), rede de volta
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  window.addEventListener('pageshow', e => { if (e.persisted) wake(); });
  window.addEventListener('online', wake);
  window.addEventListener('focus', () => { if (S.socket && !S.socket.connected) wake(); });
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('touchstart', unlockAudio, { passive: true });
  setInterval(() => { if (Math.random() < .08) flashSky(); }, 6000);

  // fundo 3D: o mesmo céu e a mesma estrada do painel do Sucesso (mais leve no celular)
  if (window.Delorean3D) { Delorean3D.setFps(24); Delorean3D.background($('#bg3d'), { dprMax: 1, speed: 6 }); }
  render();
  connect();
})();
