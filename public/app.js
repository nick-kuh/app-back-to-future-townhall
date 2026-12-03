/* ===== Back to the Future · app do participante =====
 * A primeira coisa que a pessoa faz é escolher o idioma (Português ou Español): o app inteiro passa para ele, inclusive
 * as dinâmicas (Conexões, Reflexão e Sucesso). O conteúdo do deck (agenda, títulos das cenas, prêmios) fica como foi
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
    answerDraft: '', anon: false, another: false, sending: false, pendingAnswer: null, // resposta das dinâmicas do Sucesso
    rfProjects: null, rfRev: null, rfPick: null, rfQ: '', rfSending: false,             // Reflexão: lista de projetos e o voto em andamento
    wordsDraft: [''], wordsSending: false, wordsEdit: false, wordsSkip: false,          // nuvem de palavras: a resposta da pergunta (logo depois do login)
    fbDraft: { rating: 0, liked: '', improve: '' }, fbSending: false, fbEdit: false,                   // feedback do encerramento
    alertOn: 0,                                                                         // alerta de volta do intervalo que está na tela
    build: null, lastSync: 0, restoring: false, restored: false,
  };
  if (S.token && !store.get('bttf.token')) store.set('bttf.token', S.token); // voltou pelo cookie: guarda de novo no navegador
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16)));
  // O nome do check-in vale para tudo: fica guardado para o formulário do Sucesso (/participar) também usar.
  function rememberMe(me) {
    if (me && me.person) { store.set('bttf.name', me.person.name); store.set('bttf.pid', String(me.person.id)); }
    else { store.del('bttf.name'); store.del('bttf.pid'); store.del('bttf.epoch'); store.del('bttf.words'); }
  }
  // Veio do QR do painel do Sucesso sem estar logado: depois do check-in, volta para lá.
  function nextPage() {
    const next = new URLSearchParams(location.search).get('next');
    return next && /^\/participar\/[0-9a-f-]{36}(\?d=d[1-4])?$/i.test(next) ? next : null;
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
      coordTitle: 'Você está na coordenação', coord: w => `Você não participa ${{ sucesso: 'desta dinâmica', reflexao: 'da votação', connections: 'das duplas deste bloco' }[w]}. Acompanhe pelo telão.`,
      look: 'Olhe para o telão.', eyes: 'Olhos no telão. 👀', and: 'e', with: 'com',
      // Sucesso
      sKick: n => `DE VOLTA PARA O SUCESSO · DINÂMICA ${n}`, myAnswers: n => (n > 1 ? 'Suas respostas' : 'Sua resposta'), noName: 'sem nome',
      drawn: 'Viajante sorteado', itsYou: n => `É você, ${n}! ⚡`, talkTime: 'tempo de fala', tellAll: 'Conte para todo mundo. O telão está com você.',
      answeringAs: 'Respondendo como', ansPh: 'Compartilhe sua ideia…', anon: 'Enviar sem meu nome', sending: 'Enviando…', retry: '↻ Tentar enviar de novo', send: '⚡ Enviar resposta',
      mayShow: 'Sua resposta pode aparecer no telão.', sent: 'Resposta enviada!', another: 'Enviar outra resposta', sPaused: '❚❚ RECEBIMENTO PAUSADO PELO DOC', sDone: 'Recebimento encerrado',
      syncing: 'Sincronizando com a linha do tempo…', sWait: 'Aguarde: o Doc vai abrir o recebimento.', received: 'respostas recebidas',
      tWrite: 'Escreva sua resposta antes de enviar.', tDup: 'Envio confirmado! Sua resposta já está no telão.', tSent: 'Resposta enviada! ⚡', tOffAns: 'Sem conexão. Sua resposta está guardada: toque para tentar de novo.',
      // Reflexão
      rf: 'REFLEXÃO', rfStop: n => `REFLEXÃO · PARADA ${n}`, rfNext: 'Aguarde: o Doc vai abrir a próxima parada.', myVote: 'Seu voto nesta parada', andTop: 'E os mais votados são…', top: 'Projetos mais votados',
      nth: k => `${k}º MAIS VOTADO`, vote1: 'VOTO', voteN: 'VOTOS', votingAs: 'Votando como', pick1: 'Escolha 1 projeto', rfSearch: '🔎 Buscar projeto ou responsável…', sendVote: '⚡ Enviar voto',
      voted: 'Voto registrado!', plusEnergy: '+energia para o Flux Capacitor', rfPaused: '❚❚ VOTAÇÃO PAUSADA PELO DOC', rfDone: 'Votação encerrada', rfWait: 'Aguarde: o Doc vai abrir a votação.', rfVotes: 'Votos no Flux Capacitor:',
      loadingProj: 'Carregando projetos…', noProj: 'Nenhum projeto encontrado', tPick: 'Escolha um projeto antes de enviar.', tVoted: 'Voto registrado! ⚡', tOffVote: 'Sem conexão. Toque em enviar de novo.',
      // Conexões
      prep: 'Preparando as viagens', trip: 'VIAGEM', eras: { presente: 'PRESENTE', passado: 'PASSADO', futuro: 'FUTURO' }, offRoute: 'Fora da rota', offRouteBody: 'Você entrou depois do sorteio. Fale com o apresentador.',
      talkIn: 'a conversa começa em', waiting: 'aguardando', find: names => `Encontre ${names} pela foto. Não se conhecem? Toque em <b style="color:var(--txt)">Nome gigante</b> e levante o celular.`, paused: '❚❚ PAUSADO', pausedDoc: '❚❚ PAUSADO PELO DOC', next: 'Próxima →',
      mph: '88 MPH atingidos!', rankIn: 'avaliação em', nextTripIn: 'próxima viagem em', route: 'OUTATIME · ROTA', noQ: 'SEM PERGUNTAS', noQBody: 'O banco de perguntas está vazio. Conversem livremente!',
      noTrips: 'Sem viagens registradas', noTripsBody: 'Você não participou das rodadas, então não há conversas para avaliar.', rankSent: 'Avaliação enviada!', ranked: (a, b) => `${a} de ${b} já avaliaram`, rankedT: (a, b) => `${a} de ${b} viajantes já avaliaram`,
      resultIn: 'resultado em', change: 'Alterar ordem', rankTitle: 'Avalie as conversas', rankHow: 'Toque na ordem: primeiro a melhor.', rankCloses: 'a avaliação fecha em', tripN: n => `Viagem ${n}`, redo: 'Refazer', sendRank: 'Enviar ⚡',
      tRanked: 'Avaliação enviada! ⚡', noServer: 'Sem resposta do servidor', noConn: 'Sem conexão', talkHost: 'Fale com o apresentador.', yourConn: 'Sua conexão do futuro', mutual: '⚡ CONEXÃO MÚTUA', coffee: n => `Marque um café com ${n}. ☕`,
      wTrip: (n, y) => `VIAGEM ${n} · RUMO A ${y}`, wBack: 'VOLTANDO PARA O PRESENTE...', wCalc: 'CALCULANDO CONEXÕES...', wConn: 'RUMO ÀS CONEXÕES', wFuel: 'ABASTECENDO: 1,21 GIGAWATTS', wDest: x => `DESTINO: ${x}`, lookWarp: '👀 OLHE PARA O TELÃO',
      // Visão 2027 · o Doc (fecha o Sucesso)
      docMsg: 'MENSAGEM DO DOC · DIRETO DE 2027', gazette: 'GAZETA DO FUTURO · 1º DE JANEIRO DE 2027', lookBig: 'OLHE PARA O TELÃO', docComing: 'O DOC ESTÁ CHEGANDO', docArrived: 'O Doc acabou de chegar de 2027 com uma mensagem para vocês.', docSignal: 'Um sinal vindo de 2027 está chegando ao telão.',
    },
    es: {
      here: '📱 Esta dinámica ocurre aquí, en tu celular', langSet: 'Dinámicas en español',
      coordTitle: 'Estás en la coordinación', coord: w => `No participas ${{ sucesso: 'en esta dinámica', reflexao: 'en la votación', connections: 'en las parejas de este bloque' }[w]}. Síguelo en la pantalla.`,
      look: 'Mira la pantalla.', eyes: 'Ojos en la pantalla. 👀', and: 'y', with: 'con',
      sKick: n => `DE VUELTA AL ÉXITO · DINÁMICA ${n}`, myAnswers: n => (n > 1 ? 'Tus respuestas' : 'Tu respuesta'), noName: 'sin nombre',
      drawn: 'Viajero sorteado', itsYou: n => `¡Eres tú, ${n}! ⚡`, talkTime: 'tiempo para hablar', tellAll: 'Cuéntaselo a todos. La pantalla está contigo.',
      answeringAs: 'Respondiendo como', ansPh: 'Comparte tu idea…', anon: 'Enviar sin mi nombre', sending: 'Enviando…', retry: '↻ Intentar enviar de nuevo', send: '⚡ Enviar respuesta',
      mayShow: 'Tu respuesta puede aparecer en la pantalla.', sent: '¡Respuesta enviada!', another: 'Enviar otra respuesta', sPaused: '❚❚ RECEPCIÓN PAUSADA POR EL DOC', sDone: 'Recepción cerrada',
      syncing: 'Sincronizando con la línea del tiempo…', sWait: 'Espera: el Doc va a abrir la recepción.', received: 'respuestas recibidas',
      tWrite: 'Escribe tu respuesta antes de enviar.', tDup: '¡Envío confirmado! Tu respuesta ya está en la pantalla.', tSent: '¡Respuesta enviada! ⚡', tOffAns: 'Sin conexión. Tu respuesta está guardada: toca para intentar de nuevo.',
      rf: 'REFLEXIÓN', rfStop: n => `REFLEXIÓN · PARADA ${n}`, rfNext: 'Espera: el Doc va a abrir la próxima parada.', myVote: 'Tu voto en esta parada', andTop: 'Y los más votados son…', top: 'Proyectos más votados',
      nth: k => `${k}.º MÁS VOTADO`, vote1: 'VOTO', voteN: 'VOTOS', votingAs: 'Votando como', pick1: 'Elige 1 proyecto', rfSearch: '🔎 Buscar proyecto o responsable…', sendVote: '⚡ Enviar voto',
      voted: '¡Voto registrado!', plusEnergy: '+energía para el Flux Capacitor', rfPaused: '❚❚ VOTACIÓN PAUSADA POR EL DOC', rfDone: 'Votación cerrada', rfWait: 'Espera: el Doc va a abrir la votación.', rfVotes: 'Votos en el Flux Capacitor:',
      loadingProj: 'Cargando proyectos…', noProj: 'Ningún proyecto encontrado', tPick: 'Elige un proyecto antes de enviar.', tVoted: '¡Voto registrado! ⚡', tOffVote: 'Sin conexión. Toca enviar de nuevo.',
      prep: 'Preparando los viajes', trip: 'VIAJE', eras: { presente: 'PRESENTE', passado: 'PASADO', futuro: 'FUTURO' }, offRoute: 'Fuera de ruta', offRouteBody: 'Entraste después del sorteo. Habla con el presentador.',
      talkIn: 'la conversación empieza en', waiting: 'esperando', find: names => `Encuentra a ${names} por la foto. ¿No se conocen? Toca <b style="color:var(--txt)">Nombre gigante</b> y levanta el celular.`, paused: '❚❚ PAUSADO', pausedDoc: '❚❚ PAUSADO POR EL DOC', next: 'Siguiente →',
      mph: '¡88 MPH alcanzadas!', rankIn: 'evaluación en', nextTripIn: 'próximo viaje en', route: 'OUTATIME · RUTA', noQ: 'SIN PREGUNTAS', noQBody: 'El banco de preguntas está vacío. ¡Conversen libremente!',
      noTrips: 'Sin viajes registrados', noTripsBody: 'No participaste en las rondas, así que no hay conversaciones para evaluar.', rankSent: '¡Evaluación enviada!', ranked: (a, b) => `${a} de ${b} ya evaluaron`, rankedT: (a, b) => `${a} de ${b} viajeros ya evaluaron`,
      resultIn: 'resultado en', change: 'Cambiar el orden', rankTitle: 'Evalúa las conversaciones', rankHow: 'Toca en orden: primero la mejor.', rankCloses: 'la evaluación cierra en', tripN: n => `Viaje ${n}`, redo: 'Rehacer', sendRank: 'Enviar ⚡',
      tRanked: '¡Evaluación enviada! ⚡', noServer: 'Sin respuesta del servidor', noConn: 'Sin conexión', talkHost: 'Habla con el presentador.', yourConn: 'Tu conexión del futuro', mutual: '⚡ CONEXIÓN MUTUA', coffee: n => `Agenda un café con ${n}. ☕`,
      wTrip: (n, y) => `VIAJE ${n} · RUMBO A ${y}`, wBack: 'VOLVIENDO AL PRESENTE...', wCalc: 'CALCULANDO CONEXIONES...', wConn: 'RUMBO A LAS CONEXIONES', wFuel: 'CARGANDO: 1,21 GIGAWATTS', wDest: x => `DESTINO: ${x}`, lookWarp: '👀 MIRA LA PANTALLA',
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
        g.gain.setValueAtTime(.06, c.currentTime + i * .16); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + i * .16 + .15);
        o.connect(g).connect(c.destination); o.start(c.currentTime + i * .16); o.stop(c.currentTime + i * .16 + .16);
      });
    } catch { /* ignora */ }
  }
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch { /* ignora */ } };
  /* ---- Alerta de volta do intervalo ----
   * Quando o cronômetro do intervalo zera (ou o Doc dispara na mão), o celular mostra um "alerta de emergência" como os da
   * defesa civil: cartão por cima de tudo, o toque de duas notas e vibração. Sai com OK, quando o Doc silencia ou quando o
   * evento segue. (Só aparece com o app aberto: uma página da web não consegue acordar um celular bloqueado.) */
  function siren() {
    try {
      if (!S.audio) return; const c = S.audio; if (c.state === 'suspended') c.resume();
      const t0 = c.currentTime + .05;
      for (let i = 0; i < 4; i++) for (const f of [853, 960]) { // as duas notas dos alertas de emergência, em 4 toques
        const o = c.createOscillator(), g = c.createGain(), at = t0 + i * 1.15; o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.09, at + .02); g.gain.setValueAtTime(.09, at + .78); g.gain.linearRampToValueAtTime(0, at + .82);
        o.connect(g).connect(c.destination); o.start(at); o.stop(at + .85);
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
      siren(); buzz([700, 250, 700, 250, 700, 250, 1200]); flashSky();
      clearInterval(checkAlert._t); let n = 0; checkAlert._t = setInterval(() => { if (!S.alertOn || ++n > 2) return clearInterval(checkAlert._t); siren(); buzz([700, 250, 700]); }, 9000); // insiste mais duas vezes
    } else if (S.alertOn) hideAlert();
  }
  function hideAlert() { S.alertOn = 0; clearInterval(checkAlert._t); buzz(0); const el = $('#ealert'); if (el) { el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); } }
  function dismissAlert() { const at = alertAt() || S.alertOn; if (at) store.set('bttf.alert', String(at)); hideAlert(); }
  // A tela do celular fica acesa nos momentos em que a dinâmica é no celular: encontro e conversa das Conexões,
  // votação aberta da Reflexão e recebimento aberto do Sucesso.
  function phoneBusy() {
    if (S.screen !== 'app' || !S.state || !S.me) return false;
    const pr = currentPresentation(); if (pr) return sucPhase(pr) === 'run';
    const rf = currentReflexao(); if (rf) return !!rf.cur && rfPhase(rf.cur) === 'run';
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
    S.socket = io({ transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelay: 500, reconnectionDelayMax: 3000, timeout: 8000 });
    S.socket.on('connect', () => { setOffline(false); hello(); });
    S.socket.on('disconnect', () => { setOffline(true); });
    S.socket.io.on('reconnect_attempt', () => { setOffline(true); });
    S.socket.on('state', st => { S.state = st; S.offset = st.now - Date.now(); checkBuild(st); maybeRender(); });
    S.socket.on('me', me => {
      if (me === null && S.token) { // check-in desfeito, evento reiniciado ou outro aparelho assumiu este nome
        dropLogin(); toast(L('Your check-in was ended by the host. Pick your name again.', 'O apresentador encerrou o seu check-in. Escolha o seu nome de novo.', 'El presentador cerró tu check-in. Elige tu nombre de nuevo.'), true); maybeRender(true); return;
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
  function dropLogin() { clearToken(); rememberMe(null); S.me = null; S.wordsEdit = false; S.wordsSkip = false; S.fbEdit = false; if (S.screen === 'app') S.screen = 'splash'; }
  // O que o servidor respondeu (pelo WebSocket ou por HTTP): o estado do evento e quem sou eu
  function applySync(res) {
    if (!res || !res.state) return false;
    S.offset = (res.now || res.state.now) - Date.now(); S.state = res.state; S.lastSync = Date.now(); checkBuild(res.state);
    if (res.ok) {
      S.me = res.me; S.screen = 'app'; rememberMe(res.me); if (res.epoch) store.set('bttf.epoch', res.epoch);
      if (S.restored) { S.restored = false; resendWords(); }
      const next = nextPage(); if (next) { location.replace(next); return true; }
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
      const r = await api('/api/checkin', { personId: pid, name, token: S.token });
      saveToken(r.token); if (r.epoch) store.set('bttf.epoch', r.epoch); S.restored = true;
    } catch (e) { if (e.status) { dropLogin(); maybeRender(true); } } // recusado pelo servidor: volta para o login · sem rede: tenta de novo no próximo ciclo
    finally { S.restoring = false; }
    if (S.restored) hello();
  }
  // depois de refazer o check-in sozinho, as respostas da nuvem de palavras que a pessoa já tinha escrito voltam para o servidor
  function resendWords() {
    let w = null; try { w = JSON.parse(store.get('bttf.words') || 'null'); } catch { w = null; }
    if (S.me && !S.me.words && Array.isArray(w) && w[0]) api('/api/words', { token: S.token, words: w, restore: true }).then(r => { if (r.me) { S.me = r.me; maybeRender(); } }).catch(() => { /* a pessoa responde de novo */ });
  }
  function hello() {
    if (!S.socket) return;
    S.socket.timeout(7000).emit('hello', { token: S.token }, (err, res) => {
      if (err) { sync(); if (S.socket.connected) { S.socket.disconnect(); S.socket.connect(); } return; } // conexão "zumbi" (celular que dormiu): refaz
      applySync(res); maybeRender(true);
    });
  }
  // plano B por HTTP: o mesmo estado, sem depender do WebSocket
  async function sync() {
    try {
      const r = await fetch('/api/me?token=' + encodeURIComponent(S.token || ''), { cache: 'no-store' });
      if (!r.ok) return;
      if (applySync(await r.json())) maybeRender();
    } catch { /* sem rede agora: o próximo ciclo tenta de novo */ }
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
    const t0 = Date.now(), go = () => {
      const a = document.activeElement, typing = (a && /INPUT|TEXTAREA/.test(a.tagName) && a.value) || S.answerDraft || S.sending || S.rfSending || S.wordsSending;
      if (typing && Date.now() - t0 < 60000) return setTimeout(go, 3000);
      try { sessionStorage.setItem('bttf.reload', st.build); } catch { /* segue */ }
      location.reload();
    };
    setTimeout(go, 500 + Math.random() * 2500); // os celulares não recarregam todos no mesmo instante
  }
  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || L('Network error', 'Erro de rede', 'Error de red')), { status: r.status });
    return j;
  }
  async function loadPeople() { try { S.people = await api('/api/people'); S.peopleAt = Date.now(); } catch (e) { toast(e.message, true); } }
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
  // Bloco Reflexão no ar (votação em projetos, parada por parada): também usa o nome do check-in.
  function currentReflexao() {
    return (S.screen === 'app' && S.me && S.state && !currentPresentation() && S.state.reflexao) || null;
  }
  // Cena do deck do townhall no ar (vídeo de abertura, boas-vindas, plano de voo, almanaque, reconhecimento…): a atenção é no telão
  function currentCena() {
    return (S.screen === 'app' && S.me && S.state && !currentPresentation() && S.state.block === 'cena' && S.state.cena) || null;
  }
  // Nuvem de palavras: as duas perguntas (texto livre) são a primeira tela depois do login, do check-in até o passo da nuvem.
  // Depois de responder, a pessoa entra na tela de sempre. Quem já respondeu não vê de novo, mesmo entrando por outro aparelho:
  // a resposta fica no servidor. Quando o passo da nuvem entra no ar, quem ainda não respondeu vê as perguntas de novo (sem o
  // "responder depois") e as nuvens crescem no telão; quem já respondeu vê as nuvens também no celular.
  const wordsQ = () => { const q = (S.state && S.state.words && S.state.words.q) || {}; return q[S.lang] || q.pt || q.en || ['', '']; };
  const wordsTip = () => { const x = (S.state && S.state.words && S.state.words.tip) || {}; return x[S.lang] || x.pt || x.en || ''; };
  const wordsLive = () => !!(S.state && S.state.words && S.state.words.live);
  function needWords() {
    if (S.screen !== 'app' || !S.me || !S.state || !S.state.words || !S.state.words.open || currentPresentation() || currentReflexao()) return false;
    return S.wordsEdit || (!S.me.words && (wordsLive() || !S.wordsSkip));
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
      return ['presentation', pr.roomId, pr.activityId, sucPhase(pr), (pr.live && pr.live.roundId) || '', (su.answers || []).length, su.drawn ? 'eu' : '', d ? d.at : '', S.another ? 'outra' : '', S.pendingAnswer ? 'pend' : '', sitsOut('sucesso') ? 'fora' : '', S.lang].join('|');
    }
    const rf = currentReflexao();
    if (rf) {
      const c = rf.cur, mine = (S.me.reflexao && S.me.reflexao.votes) || [], d = c && c.top;
      return ['reflexao', rf.open === null ? 'menu' : rf.open, c ? rfPhase(c) : '', mine.filter(Boolean).length, d ? `${d.at}:${rfShown(d) ? 'ok' : 'suspense'}:${d.items.map(v => v.votes).join()}` : '', rf.rev, S.rfSending ? 'env' : '', S.rfProjects ? 'lista' : '', sitsOut('reflexao') ? 'fora' : '', S.lang].join('|');
    }
    const cn = currentCena();
    if (cn) { // o que muda a tela do celular em cada cena (o resto é atualizado por cima)
      const l = cn.live || {}, sub = cn.kind === 'reconhecimento' ? [l.fase, l.premio, l.passo, (l.feitos || []).join('.')].join(':') : cn.kind === 'intervalo' ? ivPhase(cn) : cn.kind === 'mph' ? (l.at ? (serverNow() - l.at >= MPH_MS ? 'chegou' : 'indo:' + l.at) : 'antes')
        : cn.kind === 'almanaque' ? `${l.mes}:${l.pagina ? 1 : 0}` : cn.kind === 'agenda' ? cn.itens.map(x => x.estado[0] || '-').join('') : cn.kind === 'abertura' ? `${l.play ? 1 : 0}${l.fim ? 'f' : ''}` : cn.kind === 'visao' ? (l.aberta ? 'aberta' : 'capa') : cn.kind === 'ia26' ? `${l.slide || 0}:${l.fw ? 1 : 0}:${l.caso}` : cn.kind === 'sucfim' ? l.fase || '' : '';
      const content = JSON.stringify([cn.titulo, cn.kicker, cn.itens && cn.kind === 'agenda' ? cn.itens : '', cn.texto, cn.frase, cn.pessoas, cn.quem, cn.pergunta, cn.chegada, cn.premios, cn.carga, cn.hosts, cn.kind === 'nuvem' ? S.state.words.q : '', cn.sub, S.me.person, S.me.words, S.lang, fixedEn()]);
      return ['cena', cn.kind, sub, hash(content)].join('|');
    }
    if (S.screen !== 'app' || !S.state) return `${S.screen}|${S.pick ? S.pick.id : ''}|${S.lang}|${fixedEn() ? 'en' : ''}`;
    const c = S.state.conn, g = S.me && S.me.group, tm = c.timer;
    const dc = S.state.doc || {}, docKey = S.state.block === 'doc' ? [dc.status, !!dc.play, dc.phones, dc.phones ? dc.rev : 0] : ''; // Visão 2027: espera, cena no telão, mensagem no celular
    const au = S.state.aura || {}, auraKey = S.state.block === 'aura' ? [!!au.play, au.phones, au.phones ? au.rev : 0] : ''; // AURA: espera, falando no telão, texto no celular
    const fbKey = S.state.block === 'closing' ? [S.me && S.me.feedback, S.fbEdit, S.fbSending] : '';         // encerramento: o formulário de feedback
    const w = S.state.words || {}, wKey = S.state.block === 'welcome' ? [w.open, w.q, S.me && S.me.words] : '';   // check-in: as respostas das duas perguntas (ou o botão para responder)
    const content = JSON.stringify([docKey, auraKey, fbKey, wKey, S.state.message, S.state.event, S.state.settings, S.state.block === 'stage' ? S.state.stage : '', S.me && S.me.person, S.me && S.me.skip, g && g.partners, g && g.code, g && g.queue && g.queue.length, S.me && S.me.conversations, S.me && S.me.ranking, S.me && S.me.result, tm ? tm.kind : '', S.lang]);
    return ['app', S.state.block, c.phase, c.round, '', g ? g.id : '', g && g.missing ? 'miss' : '', S.me && S.me.ranking ? 'ranked' : '', S.editing ? 'edit' : '', S.me && S.me.result ? 'res' : '', S.howMatch ? 'help' : '', S.matchInfoOk ? 'info-ok' : '', S.me && S.me.online ? 'online' : '', hash(content)].join('|');
  }
  // O bloco que está no ar para este celular (depois do login). Quando ele muda, entra a transição
  // do filme: o velocímetro sobe até 88 MPH com o destino escrito embaixo. Avisos e "olhos no telão" entram direto.
  function blockNow() {
    if (S.screen !== 'app' || !S.me || !S.state) return null;
    if (needWords()) return { id: 'words' };
    const st = S.state, pr = currentPresentation(), i = st.step ? st.step.index : 0;
    if (pr) return { id: 'sucesso:' + pr.activityId, msg: t('wDest', pr.title), dyn: true };
    if (st.reflexao) return { id: 'reflexao', msg: t('wFuel'), dyn: true };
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
      if (n[0] === 'presentation' && (p[0] !== 'presentation' || p[2] !== n[2] || p[4] !== n[4])) { S.another = false; if (p[0] === 'presentation') { S.answerDraft = ''; S.pendingAnswer = null; } }
      if (prev && n[0] === 'presentation') {
        if (n[6] === 'eu' && p[6] !== 'eu') { beep('result'); buzz([120, 60, 120, 60, 240]); flashSky(); }            // fui sorteado(a)
        else if (p[0] !== 'presentation' || (n[3] === 'run' && p[3] !== 'run')) { beep('ok'); buzz([80, 40, 160]); flashSky(); } // dinâmica liberada / recebimento aberto
        else if (n[3] === 'done' && p[3] === 'run') { beep('end'); buzz(120); }
      }
      return show();
    }
    if (n[0] === 'reflexao' || p[0] === 'reflexao') {
      stopWarp();
      if (n[0] === 'reflexao') {
        if (p[0] !== 'reflexao' || p[1] !== n[1]) { S.rfPick = null; S.rfQ = ''; }                                                    // outra parada: escolha nova
        if (prev && n[4].includes(':ok:') && !p[4].includes(':ok:')) { beep('result'); buzz([120, 60, 120]); flashSky(); }           // mais votados revelados
        else if (prev && (p[0] !== 'reflexao' || p[1] !== n[1] || (n[2] === 'run' && p[2] !== 'run'))) { beep('ok'); buzz([80, 40, 160]); flashSky(); } // parada aberta / votação aberta
        else if (prev && n[2] === 'done' && p[2] === 'run') { beep('end'); buzz(120); }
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
    if (prev && enteringPhase('ranking')) { beep('ok'); return warp(t('wBack'), render); }
    if (prev && enteringPhase('results')) { beep('result'); buzz([120, 60, 120, 60, 240]); return warp(t('wCalc'), render); }
    if (prev && enteringPhase('talk')) { beep('ok'); buzz(90); flashSky(); }
    if (prev && enteringPhase('roundEnd')) { beep('end'); buzz([200, 80, 200]); }
    show();
  }
  function render() {
    const app = $('#app');
    const words = needWords(), presentation = currentPresentation(), reflexao = currentReflexao(), cena = currentCena();
    const ae = document.activeElement, typing = ae && ae.id === 'ans', searching = ae && ae.id === 'rfQ', writing = ae && ['w1', 'w2', 'fbLiked', 'fbImprove'].includes(ae.id) ? ae.id : null;
    document.documentElement.lang = { pt: 'pt-BR', es: 'es', en: 'en' }[ui()];
    if (words) app.innerHTML = vWords();
    else if (presentation) app.innerHTML = vPresentation(presentation);
    else if (reflexao) app.innerHTML = vReflexao(reflexao);
    else if (cena) app.innerHTML = vCena(cena);
    else if (S.screen === 'splash') app.innerHTML = vSplash();
    else if (S.screen === 'identify') app.innerHTML = S.pick ? vConfirm() : vIdentify();
    else if (!S.state || !S.me) app.innerHTML = vLoading();
    else {
      const b = S.state.block;
      app.innerHTML = b === 'standby' ? vStandby() : b === 'stage' ? vStage() : b === 'welcome' ? vWelcome() : b === 'message' ? vMessage() : b === 'closing' ? vClosing() : b === 'doc' ? vDoc() : b === 'aura' ? vAura() : vConnections();
    }
    // "olhos no telão" e blocos de fala: tela calma, com o fundo mais apagado (mas sempre rodando: parado, parecia travado)
    const calm = !words && !presentation && S.screen === 'app' && !!S.state && !!S.me && (['standby', 'stage'].includes(S.state.block) || (!!cena && CENA_CALM.includes(cena.kind)));
    document.body.classList.toggle('off', calm);
    if (window.Delorean3D) Delorean3D.pause(false);
    const ans = $('#ans'); if (ans) { ans.value = S.answerDraft; countAnswer(); if (typing && !ans.disabled) { ans.focus(); ans.setSelectionRange(ans.value.length, ans.value.length); } }
    const rq = $('#rfQ'); if (rq) { rq.value = S.rfQ; if (searching) { rq.focus(); rq.setSelectionRange(rq.value.length, rq.value.length); } }
    // campos de texto livre (nuvem de palavras e feedback): o rascunho volta para o campo e o cursor continua onde estava
    ['w1', 'w2'].forEach((id, i) => { const el = $('#' + id); if (el) { el.value = S.wordsDraft[i] || ''; countField(el); } });
    [['fbLiked', 'liked'], ['fbImprove', 'improve']].forEach(([id, k]) => { const el = $('#' + id); if (el) el.value = S.fbDraft[k] || ''; });
    if (writing) { const el = $('#' + writing); if (el && !el.disabled) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
    [0, 1].forEach(i => { const wc = $('#wcloud' + i); if (wc) wc.dataset.sig = wordsSig(i); });
    if (reflexao) loadProjects(reflexao.rev);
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
    const rf = currentReflexao();
    if (rf) { const n = $('#rfCount'); if (n && rf.cur) n.textContent = rf.cur.votes; return; }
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
  function countAnswer() { const a = $('#ans'), c = $('#ansCount'); if (a && c) c.textContent = `${a.value.length} / 200`; }
  function vPresentation(p) {
    const d = DYN[p.activityId] || DYN.d1, l = p.live || {}, ph = sucPhase(p), me = S.me.person;
    const su = S.me.sucesso || {}, mine = su.answers || [], draw = p.draw;
    const timer = l.endsAt || (ph === 'paused' && p.activityId !== 'd1') ? `<span class="suc-timer">⏱ <b id="sucTimer">--:--</b></span>` : '<span></span>';
    const myAnswers = mine.length ? `<div class="panel"><div class="kicker">${esc(t('myAnswers', mine.length))}</div>${mine.map(a => `<p class="myans">“${esc(a.answer)}”${a.anonymous ? ` <span class="small">· ${esc(t('noName'))}</span>` : ''}</p>`).join('')}</div>` : '';
    let body;
    if (su.drawn) {
      body = `<div class="panel glow drawn"><div class="kicker">${esc(t('drawn'))}</div><h2>${esc(t('itsYou', first(me.name)))}</h2>
          <p class="myans">“${esc(su.drawnAnswer || '')}”</p>
          ${l.guide ? `<div class="guide">${l.guide.map(g => `<span>${esc(S.lang === 'es' ? GUIDE_ES[g] || g : g)}</span>`).join('<i>→</i>')}</div>` : ''}
          <div class="countdown amber" id="talkTimer">--:--</div><div class="kicker" style="margin-top:8px">${esc(t('talkTime'))}</div>
          <p class="muted" style="margin-top:10px">${esc(t('tellAll'))}</p></div>`;
    } else if (draw) {
      body = `<div class="panel center"><div class="kicker">${esc(t('drawn'))}</div><div class="pname" style="margin-top:8px">${esc(draw.name)}</div><p class="muted" style="margin-top:10px">${esc(t('eyes'))}</p></div>${myAnswers}`;
    } else if (sitsOut('sucesso')) {
      body = coordinating('sucesso');
    } else if (ph === 'run' && (!mine.length || S.another || S.pendingAnswer)) {
      body = `<div class="panel">
          <div class="who">${esc(t('answeringAs'))} <b>${esc(me.name)}</b></div>
          <textarea class="input" id="ans" maxlength="200" rows="4" placeholder="${esc(t('ansPh'))}" ${S.sending ? 'disabled' : ''}></textarea>
          <div class="ansmeta">${timer}<span id="ansCount">0 / 200</span></div>
          <button class="btn" data-action="sendAnswer" ${S.sending ? 'disabled' : ''}>${esc(S.sending ? t('sending') : S.pendingAnswer ? t('retry') : t('send'))}</button>
          <p class="small center" style="margin-top:8px">${esc(t('mayShow'))}</p>
        </div>${myAnswers}`;
    } else if (ph === 'run') {
      body = `<div class="panel glow msgbox"><div class="e">📡</div><h2>${esc(t('sent'))}</h2><div class="ansmeta" style="justify-content:center;margin-top:10px">${timer}</div></div>${myAnswers}
        <button class="btn ghost" data-action="anotherAnswer">${esc(t('another'))}</button>`;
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
  /* ---- Reflexão · Ato 1: O Combustível do Futuro ----
   * Menu das paradas e, com uma parada aberta, a votação: a pessoa escolhe 1 projeto da lista
   * (com busca) e envia. O nome é o do check-in; vale um voto por parada. */
  const rfPhase = c => (c.phase === 'run' && c.endsAt && c.endsAt <= serverNow() ? 'done' : c.phase);
  const rfShown = top => serverNow() - top.at > 6200; // o telão faz o suspense primeiro: o celular só mostra os nomes depois
  const rfNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  async function loadProjects(rev) {
    if (S.rfRev === rev) return; S.rfRev = rev;
    try { S.rfProjects = (await api('/api/reflexao/projects')).projects || []; } catch { S.rfRev = null; return; }
    const l = $('#rfList'); if (l) l.innerHTML = vProjects();
  }
  function vProjects() {
    if (!S.rfProjects) return `<p class="muted center" style="padding:14px">${esc(t('loadingProj'))}</p>`;
    const q = rfNorm(S.rfQ), list = S.rfProjects.filter(x => !q || rfNorm(x.name + ' ' + x.owner).includes(q));
    return list.length ? list.map(x => `<button type="button" class="rf-proj ${S.rfPick === x.name ? 'on' : ''}" data-action="pickProject" data-name="${esc(x.name)}"><small>${esc(tx(x.owner, x.ownerEs))}</small><span>${esc(x.name)}</span></button>`).join('')
      : `<p class="muted center" style="padding:14px">${esc(t('noProj'))}</p>`;
  }
  function vReflexao(r) {
    const me = S.me.person, mine = (S.me.reflexao && S.me.reflexao.votes) || [];
    const head = (kicker, title, q, c, extra = '') => `<section class="panel glow presentation-card ${extra ? 'compact' : ''}" style="--c:${c}"><div class="kicker">${esc(kicker)}</div><h1>${esc(title)}</h1>${q ? `<p class="pq">${esc(q)}</p>` : ''}${extra}</section>`;
    if (r.open === null || !r.cur) {
      return `${vHeader()}${here()}${head(t('rf'), tx(r.title, r.titleEs), tx(r.subtitle, r.subtitleEs), 'var(--yellow)')}
        <div class="panel"><div class="rf-list">${r.themes.map((th, i) => `<div class="rf-item ${mine[i] ? 'ok' : ''}" style="--c:${th.c}"><b>${th.n}</b><span>${esc(tx(th.t, th.tEs))}<small>${mine[i] ? '✓ ' + esc(mine[i].project) : esc(tx(th.q, th.qEs))}</small></span></div>`).join('')}</div>
        <p class="muted center" style="margin-top:12px">${esc(t('rfNext'))}</p></div>`;
    }
    const c = r.cur, th = r.themes[r.open], ph = rfPhase(c), my = mine[r.open], d = c.top;
    const timer = '<span class="suc-timer">⏱ <b id="rfTimer">--:--</b></span>';
    const myVote = my ? `<div class="panel"><div class="kicker">${esc(t('myVote'))}</div><p class="myans">${esc(my.project)}</p><p class="small">${esc(tx(my.owner, my.ownerEs))}</p></div>` : '';
    let body;
    if (d && !rfShown(d)) {
      body = `<div class="panel glow msgbox"><div class="e">🥁</div><h2>${esc(t('andTop'))}</h2><p>${esc(t('eyes'))}</p></div>${myVote}`;
    } else if (d) {
      body = `<div class="panel glow"><div class="kicker">${esc(t('top'))}</div>${d.items.map((v, k) => `<div class="rf-drawn"><small>${esc(t('nth', k + 1))}${v.votes === undefined ? '' : ` · ${v.votes} ${v.votes === 1 ? t('vote1') : t('voteN')}`}</small><b>${esc(v.name)}</b><span>${esc(tx(v.owner, v.ownerEs))}</span></div>`).join('')}</div>${myVote}`;
    } else if (sitsOut('reflexao')) {
      body = coordinating('reflexao');
    } else if (ph === 'run' && !my) {
      body = `<div class="panel">
          <div class="who">${esc(t('votingAs'))} <b>${esc(me.name)}</b></div>
          <div class="ansmeta" style="margin:8px 0">${timer}<span>${esc(t('pick1'))}</span></div>
          <input class="input" id="rfQ" placeholder="${esc(t('rfSearch'))}" autocomplete="off" autocapitalize="off" spellcheck="false">
          <div class="rf-projects" id="rfList">${vProjects()}</div>
          <button class="btn" id="rfSend" data-action="sendVote" ${S.rfPick && !S.rfSending ? '' : 'disabled'}>${esc(S.rfSending ? t('sending') : t('sendVote'))}</button>
        </div>`;
    } else if (ph === 'run') {
      body = `<div class="panel glow msgbox"><div class="e">⚡</div><h2>${esc(t('voted'))}</h2><p>${esc(t('plusEnergy'))}</p><div class="ansmeta" style="justify-content:center;margin-top:10px">${timer}</div></div>${myVote}`;
    } else if (ph === 'paused') {
      body = `<div class="panel center"><div class="ptag" style="display:inline-block">${esc(t('rfPaused'))}</div><div class="ansmeta" style="justify-content:center;margin-top:10px">${timer}</div></div>${myVote}`;
    } else if (ph === 'done') {
      body = `<div class="panel glow msgbox"><div class="e">🏁</div><h2>${esc(t('rfDone'))}</h2><p>${esc(t('look'))}</p></div>${myVote}`;
    } else {
      body = `<div class="panel"><div class="wait"><div class="flux"><i></i><i></i><i></i><b></b></div><p class="muted">${esc(t('rfWait'))}</p></div></div>${myVote}`;
    }
    return `${vHeader()}${here()}${head(t('rfStop', th.n), tx(th.t, th.tEs), tx(th.q, th.qEs), th.c, `<p class="small center" style="margin-top:10px">${esc(t('rfVotes'))} <b id="rfCount">${c.votes}</b></p>`)}${body}`;
  }
  /* ---- Cenas do deck do townhall ----
   * A atenção é no telão: o celular mostra onde o evento está (ato, tema, quem fala). Em algumas cenas ele participa:
   * a agenda completa, as duas perguntas da nuvem de palavras, o cronômetro do intervalo (e o alerta de volta), o botão que carrega o Flux Capacitor na
   * cerimônia dos prêmios (cada toque soma energia no telão), o vencedor de cada prêmio e a chegada a 2027. */
  const CENA_CALM = ['abertura', 'boasvindas', 'almanaque', 'ia', 'visao', 'manifesto'];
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
    if (c.kind === 'agenda') { // o plano de voo: os horários de cada item (sem a duração) e, com 📱, o que acontece no celular
      return `${vHeader()}${cenaCard(c, c.kicker, plain(c.titulo), `<p class="small center">${esc(c.data)} · ${esc(c.inicio)} – ${esc(c.fim)}</p>`, 'var(--cyan)')}
        ${c.atos.map((a, k) => `<div class="panel ag" style="--c:${ACT_C[k]}"><div class="ag-h"><b>${esc(a.n)} · ${esc(a.nome)}</b><span>${esc(a.de)} – ${esc(a.ate)}</span></div>
          ${c.itens.filter(x => x.ato === k + 1).map(x => `<div class="ag-it"><b>${esc(x.hora)}</b><span>${esc(x.t)}<small>${esc(x.d)}</small></span>${x.fone ? '<i>📱</i>' : ''}</div>`).join('')}</div>`).join('')}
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
      const msg = f === 'nuvem' ? tx('☁️ No telão: a nuvem com as respostas de todo mundo sobre o sucesso em 2027.', '☁️ En la pantalla: la nube con las respuestas de todos sobre el éxito en 2027.')
        : vid ? tx('🎬 Passando agora · olhe para o telão.', '🎬 En pantalla ahora · mira la pantalla.')
        : f === 'fim' ? tx('⚡ Obrigado(a)! Destino: 2027.', '⚡ ¡Gracias! Destino: 2027.')
        : tx('👀 Olhe para o telão.', '👀 Mira la pantalla.');
      const big = f === 'slide8' || f === 'fim' ? tx(c.frase2 || plain(c.name), 'Es sobre lo que podemos lograr con ella.') : f === 'nuvem' ? tx(c.nuvemTitulo || plain(c.name), '¿Qué será el éxito en 2027?') : tx('De Volta ao Presente', 'De Vuelta al Presente');
      return `<div class="spacer"></div>${logo(true, 'dim')}
        <div class="standby cena-look">
          <div class="kicker">${esc(tx('Frente 3 · De Volta para o Sucesso', 'Frente 3 · De Vuelta al Éxito'))}</div><i class="st-arrow"></i>
          <div class="st-theme ${big.length > 22 ? 'long' : ''}"><span>${esc(big)}</span></div>
          ${hostFaces(c)}${c.quem ? `<p class="st-speaker">${esc(tx('com', 'con'))} ${esc(c.quem)}</p>` : ''}
          <p class="muted">${esc(msg)}</p>
        </div><div class="spacer"></div>`;
    }
    if (c.kind === 'capasucesso') { // abre o bloco Sucesso: o roteiro da viagem (em português ou espanhol, como a dinâmica)
      return `<div class="spacer"></div>${logo(true, 'dim')}
        <div class="standby cena-look">
          <div class="kicker">${esc(tx(c.kicker, 'Frente 3 · De Vuelta al Éxito'))}</div><i class="st-arrow"></i>
          <div class="st-theme ${plain(c.titulo).length > 22 ? 'long' : ''}"><span>${esc(tx(plain(c.titulo), 'La ruta del viaje'))}</span></div>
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
          <div class="panel glow center"><div class="kicker">${esc(L('AND THE AWARD GOES TO…', 'E O PRÊMIO VAI PARA…', 'Y EL PREMIO ES PARA…'))}</div><div class="polaroids"><div class="polaroid"><div class="photo">${av({ name: w.nome, photo: (w.fotos || [])[0] })}</div><div class="cap">${esc(first(w.nome))} · 2026</div></div></div>
            <div class="pname">${esc(w.nome)}</div><p class="small" style="margin-top:6px;color:var(--cyan)">${esc(w.projeto)}</p><p class="myans">“${esc(p.citacao)}”</p></div>`;
        // os indicados são cartas viradas: o celular também não mostra os nomes antes de a carta virar no telão
        const list = l.passo === 'categoria' ? '' : `<div class="panel center"><div class="kicker">${esc(L(`${p.indicados.length} nominees · sealed`, `${p.indicados.length} indicados · em segredo`, `${p.indicados.length} nominados · en secreto`))}</div>
          <div class="rc-cards">${p.indicados.map((x, j) => `<i style="--j:${j}"><b>?</b></i>`).join('')}</div>
          <p class="small" style="margin-top:10px">${esc(L('The names stay hidden until the card flips on the big screen.', 'Os nomes ficam em segredo até a carta virar no telão.', 'Los nombres quedan en secreto hasta que la carta se dé vuelta en la pantalla.'))}</p></div>`;
        return `${vHeader()}${head}${list}<div class="panel center"><p class="muted">${l.passo === 'sorteio' ? esc(L('🃏 The card is about to flip… eyes on the big screen!', '🃏 A carta já vai virar… olhos no telão!', '🃏 La carta está por darse vuelta… ¡ojos en la pantalla!')) : look()}</p></div>`;
      }
      if (l.fase === 'premios' || l.fase === 'hall') {
        return `${vHeader()}${cenaCard(c, actLine(c), l.fase === 'hall' ? c.hallTitulo : plain(c.premiosTitulo))}
          <div class="panel"><div class="rf-list">${c.premios.map(p => { const w = p.feito && win(p); return `<div class="rf-item ${w ? 'ok' : ''}" style="--c:var(--yellow)"><b>${w ? '🏆' : '✉️'}</b><span>${esc(p.n)}<small>${w ? `${esc(w.nome)} · ${esc(w.projeto)}` : esc(p.k)}</small></span></div>`; }).join('')}</div></div>
          <div class="panel center"><p class="muted">${look()}</p></div>`;
      }
      return cenaLook(c, c.name, l.fase === 'tributo' ? c.fala : c.quem, l.fase === 'tributo' ? L('🎬 Tribute · look at the big screen.', '🎬 Tributo · olhe para o telão.', '🎬 Tributo · mira la pantalla.') : '');
    }
    if (c.kind === 'boasvindas') {
      const faces = { ...c, hosts: (c.pessoas || []).map(p => ({ nome: p.nome, foto: (p.fotos || [])[0] })) };
      return cenaLook(faces, c.name, (c.pessoas || []).map(p => p.nome).join(', '));
    }
    if (c.kind === 'almanaque') return cenaLook(c, c.name, c.quem, l.pagina ? `📄 ${c.stats.entregues} ${L('deliveries', 'entregas', 'entregas')} · ${esc(c.stats.beneficiosTxt)} ${L('in benefits', 'em benefícios', 'en beneficios')}<br>${look()}` : l.mes >= 0 ? `📅 ${esc(c.meses[l.mes])} 2026<br>${look()}` : '');
    if (c.kind === 'visao') return cenaLook(c, plain(c.titulo), c.quem, l.aberta ? L('🔭 The 2027 strategy is on the big screen.', '🔭 A estratégia 2027 está no telão.', '🔭 La estrategia 2027 está en la pantalla.') : '');
    if (c.kind === 'manifesto') return cenaLook(c, c.name, c.quem, `${esc(c.titulo)} <b style="color:var(--yellow)">${esc(c.pergunta)}</b><br>${look()}`);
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
  const langNote = () => (fixedEn() ? `The app is in English. The three activities on your phone (Connection, Reflection and Success) and the two opening questions will be in ${LANGS[S.lang]}.` : '');
  function vConfirm() {
    const p = S.pick, note = langNote();
    return `${logo(true)}
      <div class="panel glow match">
        <div class="who" style="display:flex;justify-content:center;margin:14px 0 8px">${av(p, 'xl')}</div>
        <div class="pname">${esc(p.name)}</div>
        ${p.checkedIn ? `<p class="small" style="margin-top:12px;color:var(--amber)">${esc(L('This name is already checked in on another phone. If it\'s you, go ahead.', 'Este nome já fez check-in em outro celular. Se for você, pode seguir.', 'Este nombre ya hizo check-in en otro celular. Si eres tú, continúa.'))}</p>` : ''}
        <p class="small" style="margin-top:12px">🌐 ${esc(LANGS[S.lang])}${note ? ` · ${esc(note)}` : ''}</p>
      </div>
      <button class="btn" data-action="checkin">⚡ ${esc(L('That\'s me, let\'s go', 'Sou eu, vamos lá', 'Soy yo, vamos'))}</button>
      <button class="btn ghost" data-action="unpick">${esc(L('Not me', 'Não sou eu', 'No soy yo'))}</button>`;
  }
  function vLoading() { return `${logo()}<div class="wait"><div class="flux"><i></i><i></i><i></i><b></b></div><p class="muted">${esc(L('Syncing with the timeline…', 'Sincronizando com a linha do tempo…', 'Sincronizando con la línea del tiempo…'))}</p></div>`; }

  // cabeçalho: o logo, o idioma (um toque troca) e o nome
  function vHeader() {
    const me = S.me.person, tip = L('Language', 'Idioma', 'Idioma');
    return `<div class="trip">${logo(true)}<div class="hdr"><button type="button" class="langchip" data-action="langToggle" title="${tip}: ${LANGS[S.lang]}" aria-label="${tip}: ${LANGS[S.lang]}">${langOpts().map(k => `<b class="${S.lang === k ? 'on' : ''}">${k.toUpperCase()}</b>`).join('')}</button><div class="small">${esc(first(me.name))}</div></div></div>`;
  }
  /* ---- As duas perguntas da nuvem de palavras: a primeira tela depois do login ----
   * Cada pergunta tem um campo de texto livre. Depois de enviar, a pessoa entra na tela de sempre. */
  function vWords() {
    const me = S.me.person, q = wordsQ(), tip = wordsTip(), live = wordsLive(), has = !!S.me.words;
    return `${vHeader()}
      <section class="panel glow presentation-card compact" style="--c:var(--cyan)"><div class="kicker">${esc(L('Before we take off · word cloud', 'Antes de decolar · nuvem de palavras', 'Antes de despegar · nube de palabras'))}</div>
        <h1>${esc(L(`One quick question, ${first(me.name)}`, `Uma pergunta rápida, ${first(me.name)}`, `Una pregunta rápida, ${first(me.name)}`))}</h1>
        <p class="small center">${esc(live ? L('Your answer goes straight to the word cloud on the big screen.', 'A sua resposta vai direto para a nuvem de palavras no telão.', 'Tu respuesta va directo a la nube de palabras en la pantalla.')
          : L('Your answer will be part of the word cloud on the big screen.', 'A sua resposta vai entrar na nuvem de palavras no telão.', 'Tu respuesta entrará en la nube de palabras en la pantalla.'))}</p></section>
      <div class="panel wq">
        ${q.map((text, i) => `<label class="wq-q" for="w${i + 1}">${q.length > 1 ? `<b>${i + 1}</b>` : ''}<span>${esc(text)}</span></label>
        <textarea class="input short" id="w${i + 1}" maxlength="80" rows="2" enterkeyhint="${i === q.length - 1 ? 'send' : 'next'}" placeholder="${esc(L('Write your answer here…', 'Escreva a sua resposta aqui…', 'Escribe tu respuesta aquí…'))}" ${S.wordsSending ? 'disabled' : ''}></textarea>
        <div class="ansmeta"><span></span><span id="w${i + 1}c">0 / 80</span></div>`).join('')}
        ${tip ? `<p class="small" style="margin-bottom:12px">💡 ${esc(tip)}</p>` : ''}
        <button class="btn" data-action="sendWords" ${S.wordsSending ? 'disabled' : ''}>${esc(S.wordsSending ? L('Sending…', 'Enviando…', 'Enviando…') : L('⚡ Send my answer', '⚡ Enviar minha resposta', '⚡ Enviar mi respuesta'))}</button>
        ${has ? `<button class="linkbtn" data-action="cancelWords" style="display:block;margin:8px auto 0">${esc(L('← keep my answer', '← manter minha resposta', '← mantener mi respuesta'))}</button>`
          : live ? '' : `<button class="linkbtn" data-action="skipWords" style="display:block;margin:8px auto 0">${esc(L('answer later', 'responder depois', 'responder después'))}</button>`}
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
  // Encerramento: a mensagem final e o formulário de feedback (nota de 1 a 5 e dois textos livres, opcionais).
  const fbLabel = n => [L('Tap to rate: 1 (low) to 5 (high)', 'Toque para dar a nota: 1 (baixa) a 5 (alta)', 'Toca para calificar: 1 (baja) a 5 (alta)'), L('Great Scott… not good', 'Great Scott… não foi bom', 'Great Scott… no estuvo bien'), L('Could be better', 'Podia ser melhor', 'Podría ser mejor'),
    L('Good', 'Bom', 'Bueno'), L('Great', 'Ótimo', 'Muy bueno'), L('1.21 gigawatts! Loved it', '1,21 gigawatts! Amei', '¡1,21 gigawatts! Me encantó')][n] || '';
  function vFeedback() {
    const f = S.me.feedback, d = S.fbDraft, n = (S.state.feedback || {}).count || 0, opt = L('Optional · any language', 'Opcional', 'Opcional');
    if (f && !S.fbEdit) return `<div class="panel glow center fb"><div class="kicker" style="color:var(--green)">${esc(L('✓ FEEDBACK RECEIVED', '✓ FEEDBACK RECEBIDO', '✓ FEEDBACK RECIBIDO'))}</div>
        <div class="fb-stars done">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= f.rating ? 'on' : ''}">⚡</i>`).join('')}</div>
        <p class="muted">${esc(L('Thank you! Your feedback helps us build the next Townhall.', 'Obrigado! O seu feedback ajuda a construir o próximo Townhall.', '¡Gracias! Tu feedback nos ayuda a construir el próximo Townhall.'))}</p>
        <button type="button" class="linkbtn" data-action="fbEdit" style="margin-top:8px">${esc(L('change my feedback', 'trocar meu feedback', 'cambiar mi feedback'))}</button>
        <p class="small" style="margin-top:8px"><b id="fbN">${n}</b> ${esc(L('travelers already answered', 'viajantes já responderam', 'viajeros ya respondieron'))}</p></div>`;
    return `<div class="panel glow fb">
        <div class="phonechip">${esc(L('📱 One last thing · 1 minute', '📱 Só mais uma coisa · 1 minuto', '📱 Una última cosa · 1 minuto'))}</div>
        <h2 class="fb-h">${esc(L('How was the Townhall for you?', 'Como foi o Townhall para você?', '¿Cómo estuvo el Townhall para ti?'))}</h2>
        <div class="fb-stars" role="radiogroup" aria-label="1–5">${[1, 2, 3, 4, 5].map(i => `<button type="button" class="${i <= d.rating ? 'on' : ''}" data-action="fbRate" data-n="${i}" role="radio" aria-checked="${i === d.rating}" aria-label="${i} / 5">⚡</button>`).join('')}</div>
        <p class="fb-label" id="fbLabel">${esc(fbLabel(d.rating))}</p>
        <label class="wq-q" for="fbLiked"><span>${esc(L('What did you like the most?', 'Do que você mais gostou?', '¿Qué fue lo que más te gustó?'))}</span></label>
        <textarea class="input short" id="fbLiked" maxlength="600" rows="3" placeholder="${esc(opt)}" ${S.fbSending ? 'disabled' : ''}></textarea>
        <label class="wq-q" for="fbImprove" style="margin-top:12px"><span>${esc(L('What should we do better next time?', 'O que podemos fazer melhor na próxima?', '¿Qué podemos hacer mejor la próxima vez?'))}</span></label>
        <textarea class="input short" id="fbImprove" maxlength="600" rows="3" placeholder="${esc(opt)}" ${S.fbSending ? 'disabled' : ''}></textarea>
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
  // AURA: "olhe para o telão" enquanto ele fala; depois, o texto no celular (se o painel enviar)
  function vAura() {
    const a = S.state.aura || {};
    if (a.phones && a.text) {
      return `${vHeader()}
        <section class="panel glow presentation-card aura-card" style="--c:#23E7FF"><div class="kicker">AURA · AI UNIFIED REPORTING AGENT</div><h1>O que o AURA disse</h1></section>
        <div class="panel docm aura-msg"><p>${esc(a.text)}</p></div>`;
    }
    return `<div class="spacer"></div>
      <div class="standby aura-wait">
        <div class="aura-orb"><img src="/aura/orb.webp" alt=""></div>
        <div class="st-title">${a.play ? 'OLHE PARA O TELÃO' : 'O AURA VAI FALAR'}</div>
        <p class="muted">${a.play ? 'O AURA está falando agora.' : 'Fique de olho no telão.'}</p>
      </div>
      <div class="spacer"></div>`;
  }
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
      <div class="kicker">${esc(L('YOUR PARTNER', ps.length > 1 ? 'SUA DUPLA (TRIO)' : 'SUA DUPLA', ps.length > 1 ? 'TU PAREJA (TRÍO)' : 'TU PAREJA'))}</div>
      <div class="duo-list ${ps.length > 1 ? 'multi' : ''}">${ps.map(p => `<div class="duo-p"><div class="duo-photo">${av(p)}</div><div class="pname">${esc(p.name)}</div></div>`).join('')}</div>
      ${bigBtn()}
    </div>`;
  }
  const bigBtn = (cls = '') => `<button class="btn bigname-btn ${cls}" data-action="bigOpen">📣 ${esc(L('Giant name', 'Nome gigante', 'Nombre gigante'))}<small>${esc(L('phone sideways, name huge: hold it up so your partner finds you', 'celular na horizontal, nome enorme: levante para a sua dupla te achar', 'celular en horizontal, nombre enorme: levántalo para que tu pareja te encuentre'))}</small></button>`;

  /* ---- nome gigante: o celular fica na horizontal com o nome da dupla enorme, como uma placa de desembarque no aeroporto.
   * Abre em tela cheia e trava na horizontal onde o navegador deixa (Android); onde não deixa (iPhone), a própria tela gira
   * 90°. Dá para trocar para o seu próprio nome. Fecha sozinho quando a dupla deixa de valer (fim da conversa, outra fase). */
  const bigOk = () => { const c = S.state && S.state.conn, g = S.me && S.me.group; return !!(S.screen === 'app' && S.state && S.state.block === 'connections' && !currentCena() && !currentPresentation() && g && !g.missing && (g.partners || []).length && c && (c.phase === 'matching' || c.phase === 'talk')); };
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
      const i = S.draft.indexOf(+card.dataset.round);
      card.classList.toggle('on', i >= 0);
      const pos = card.querySelector('.pos'); if (pos) pos.textContent = i >= 0 ? `${i + 1}º` : '—';
    });
    const btn = $('[data-action=submit]'); if (btn && S.me) btn.disabled = S.draft.length !== (S.me.conversations || []).length;
  }
  /* ---- Conexões: a mini página "como funciona o match" (abre por um botão; some sozinha quando a fase muda) ---- */
  const howBtn = (cls = '') => `<button class="btn ghost ${cls}" data-action="howMatch">❓ ${esc(L('How does the match work?', 'Como funciona o match?', '¿Cómo funciona el match?'))}</button>`;
  const dur = s => { s = Number(s) || 0; const m = Math.floor(s / 60), r = s % 60; return s < 60 ? `${s} s` : r ? `${m} min ${r} s` : `${m} min`; };
  function vHowMatch() {
    return `${vHeader()}${howMatchPanel()}
      <button class="btn" data-action="howMatchClose">← ${esc(L('Back', 'Voltar', 'Volver'))}</button>`;
  }
  function howMatchPanel(kicker) {
    const st = S.state.settings || {}, grp = S.me.connGroup;
    const steps = [
      ['🎲', L('The draw', 'O sorteio', 'El sorteo'),
        L('The app pairs people from different areas and levels (WL), so you meet someone you don\'t know yet. If someone is left over, a trio is formed. There are 3 trips, always with someone new.',
          'O app forma duplas com pessoas de áreas e níveis (WL) diferentes, para você conhecer quem ainda não conhece. Se sobrar alguém, vira um trio. São 3 viagens, sempre com gente nova.',
          'La app forma parejas con personas de áreas y niveles (WL) diferentes, para que conozcas a quien aún no conoces. Si sobra alguien, se forma un trío. Son 3 viajes, siempre con gente nueva.')
        + (grp ? `\n${L(`You are in the ${grp} group: your partners are only the people in your group.`, `Você está no grupo ${grp}: as suas duplas são só com quem está no seu grupo.`, `Estás en el grupo ${grp}: tus parejas son solo con quienes están en tu grupo.`)}` : '')],
      ['🗣️', L('The conversations', 'As conversas', 'Las conversaciones'),
        L(`Find your partner (the giant name button helps) and talk using the questions on your phone: ${dur(st.roundSeconds)} per trip.`,
          `Ache a sua dupla (o botão do nome gigante ajuda) e conversem com as perguntas que aparecem no celular: ${dur(st.roundSeconds)} por viagem.`,
          `Encuentra a tu pareja (el botón del nombre gigante ayuda) y conversen con las preguntas que aparecen en el celular: ${dur(st.roundSeconds)} por viaje.`)],
      ['🏆', L('The rating', 'A avaliação', 'La evaluación'),
        L('At the end, put your 3 conversations in order: 1st place = 3 points, 2nd = 2 points, 3rd = 1 point. The other travellers don\'t see your order.',
          'No fim, coloque as 3 conversas em ordem: 1º lugar = 3 pontos, 2º = 2 pontos, 3º = 1 ponto. Os outros viajantes não veem a sua ordem.',
          'Al final, ordena las 3 conversaciones: 1.º lugar = 3 puntos, 2.º = 2 puntos, 3.º = 1 punto. Los demás viajeros no ven tu orden.')],
      ['⚡', L('The match', 'O match', 'El match'),
        L('For each person you talked to, the app adds the points you gave them to the points they gave you. The highest total is your connection from the future. A tie? The one who ranked you higher wins.',
          'Para cada pessoa com quem você conversou, o app soma os pontos que você deu com os pontos que ela te deu. A maior soma é a sua conexão do futuro. Empate? Vale quem te colocou mais alto.',
          'Por cada persona con la que conversaste, la app suma los puntos que tú le diste con los que ella te dio. La suma más alta es tu conexión del futuro. ¿Empate? Gana quien te puso más arriba.')],
      ['🤝', L('Mutual connection', 'Conexão mútua', 'Conexión mutua'),
        L('If you are each other\'s match, you\'ll see ⚡ MUTUAL CONNECTION. Then all that\'s left is to book that coffee ☕.',
          'Se vocês dois forem o match um do outro, aparece ⚡ CONEXÃO MÚTUA. Aí é só marcar o café ☕.',
          'Si ustedes dos son el match del otro, aparece ⚡ CONEXIÓN MUTUA. Entonces solo falta agendar el café ☕.')],
    ];
    const o = n => L(`${n}${['st', 'nd', 'rd'][n - 1]}`, `${n}º`, `${n}.º`), row = (who, gave, got, win) => `<tr class="${win ? 'win' : ''}"><td>${esc(who)}</td><td>${o(gave)} · ${4 - gave}</td><td>${o(got)} · ${4 - got}</td><td class="n">${8 - gave - got}${win ? ' ⚡' : ''}</td></tr>`;
    return `<div class="panel howm">
        <div class="kicker">${esc(kicker || L('CONNECTIONS · HOW IT WORKS', 'CONEXÕES · COMO FUNCIONA', 'CONEXIONES · CÓMO FUNCIONA'))}</div>
        <h2>${esc(L('How the match works ⚡', 'Como funciona o match ⚡', 'Cómo funciona el match ⚡'))}</h2>
        <ol>${steps.map(([i, h, p]) => `<li><span class="i">${i}</span><div><b>${esc(h)}</b><p>${esc(p)}</p></div></li>`).join('')}</ol>
        <div class="ex"><div class="kicker">${esc(L('EXAMPLE', 'EXEMPLO', 'EJEMPLO'))}</div>
          <table><tr><th></th><th>${esc(L('you gave', 'você deu', 'tú diste'))}</th><th>${esc(L('they gave', 'te deu', 'te dio'))}</th><th class="n">${esc(L('total', 'total', 'total'))}</th></tr>
            ${row('Ana', 1, 2, false)}${row('Bruno', 2, 1, true)}${row('Carla', 3, 3, false)}</table>
          <p class="note muted">${esc(L('Ana and Bruno tie on 5: Bruno wins, because he ranked you 1st. Your connection from the future: Bruno.', 'Ana e Bruno empatam com 5: vence o Bruno, que te colocou em 1º. A sua conexão do futuro: Bruno.', 'Ana y Bruno empatan con 5: gana Bruno, que te puso en 1.º. Tu conexión del futuro: Bruno.'))}</p>
        </div>
      </div>`;
  }
  const beforeRank = () => L('BEFORE YOU RATE · HOW THE MATCH WORKS', 'ANTES DE AVALIAR · COMO FUNCIONA O MATCH', 'ANTES DE EVALUAR · CÓMO FUNCIONA EL MATCH');
  function vConnections() {
    const c = S.state.conn, g = S.me.group, r = c.round, tm = c.timer;
    if (S.howMatch) { if (S.howMatch === c.phase) return vHowMatch(); S.howMatch = null; } // a fase mudou: volta para a dinâmica
    const head = vHeader() + here();
    // participa online: as duplas são presenciais, então fica fora do sorteio (e pode ver como funciona o match)
    if (S.me.online && !(S.me.conversations || []).length && (!g || g.missing)) {
      return `${vHeader()}<div class="panel glow msgbox"><div class="e">🌐</div><h2>${esc(L('You\'re online', 'Você está online', 'Estás en línea'))}</h2>
        <p>${esc(L('Connections happen in person, in pairs in the room, so you are not in the draw. Follow along on the broadcast; in the other activities you take part right here.', 'As Conexões são presenciais, em duplas na sala, então você não entra no sorteio. Acompanhe pela transmissão; nas outras dinâmicas você participa por aqui.', 'Las Conexiones son presenciales, en parejas en la sala, así que no entras en el sorteo. Síguelas por la transmisión; en las otras dinámicas participas por aquí.'))}</p></div>
        ${howBtn()}`;
    }
    if (sitsOut('connections') && !(S.me.conversations || []).length && (!g || g.missing)) return `${vHeader()}${coordinating('connections')}`; // coordena as Conexões: sem dupla
    if (c.phase === 'idle' || c.phase === 'ready') {
      S.matchInfoOk = false; // viagens novas: a explicação volta a aparecer antes da avaliação
      return `${head}
        <div class="panel"><div class="wait"><div class="flux"><i></i><i></i><i></i><b></b></div>
          <h2>${esc(t('prep'))}</h2>
          ${S.me.connGroup ? `<p class="muted" style="margin-top:10px">🗺️ ${esc(L(`${S.me.connGroup} group: your partners are the people in your group.`, `Grupo ${S.me.connGroup}: as suas duplas são com quem está no seu grupo.`, `Grupo ${S.me.connGroup}: tus parejas son con quienes están en tu grupo.`))}</p>` : ''}
        </div></div>${howBtn()}`;
    }
    if (c.phase === 'matching' || c.phase === 'talk' || c.phase === 'roundEnd') {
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
          <button class="btn ghost bigname-mini" data-action="bigOpen">📣 ${esc(L('Still looking? Giant name', 'Ainda procurando? Nome gigante', '¿Aún buscando? Nombre gigante'))}</button>
          <div id="qbox">${questionCard(g)}</div>
          <div class="qnav">
            <button class="btn ghost prev" id="qprev" data-action="prev" ${g.position <= 0 ? 'disabled' : ''}>←</button>
            <button class="btn" id="qnext" data-action="next" ${g.position >= g.queue.length - 1 ? 'disabled' : ''}>${esc(t('next'))}</button>
          </div>`;
      }
      const last = r >= c.totalRounds, info = last && !S.matchInfoOk;
      return `${vHeader()}${tripBar(r)}
        <div class="panel glow msgbox ${info ? 'slim' : ''}"><div class="e">⚡</div><h2>${esc(t('mph'))}</h2>
          ${tm && tm.kind === 'break' ? `<div style="margin-top:14px">${countdown('break', last ? t('rankIn') : t('nextTripIn'))}</div>` : `<div class="sync" style="margin-top:12px"><i></i> ${esc(t('waiting'))}</div>`}
        </div>${info ? `${howMatchPanel(beforeRank())}<button class="btn" data-action="matchInfoOk">✔ ${esc(L('Got it', 'Entendi', 'Entendido'))}</button>` : ''}`;
    }
    if (c.phase === 'ranking') return vRanking();
    if (c.phase === 'results') return vResults();
    return `${vHeader()}<div class="panel"><p class="muted">${esc(c.phase)}</p></div>`;
  }
  function vRanking() {
    const me = S.me, convs = me.conversations || [], tm = S.state.conn.timer;
    const sent = me.ranking && !S.editing;
    if (!convs.length) return `${vHeader()}<div class="panel glow msgbox"><div class="e">🧭</div><h2>${esc(t('noTrips'))}</h2><p>${esc(t('noTripsBody'))}</p></div>`;
    if (!sent && !S.matchInfoOk) { // antes de avaliar: como funciona o match (uma vez; depois fica no botão)
      return `${vHeader()}${tm && tm.kind === 'ranking' ? countdown('ranking', t('rankCloses')) : ''}${howMatchPanel(beforeRank())}
        <button class="btn" data-action="matchInfoOk">${esc(L('Got it, let\'s rate →', 'Entendi, vamos avaliar →', 'Entendido, ¡a evaluar! →'))}</button>`;
    }
    if (sent) {
      const order = convs.slice().sort((a, b) => me.ranking[a.round] - me.ranking[b.round]);
      return `${vHeader()}
        <div class="panel glow msgbox"><div class="e">📡</div><h2>${esc(t('rankSent'))}</h2><p class="small" id="rankProgress">${esc(t('ranked', S.state.conn.rankingDone, S.state.conn.rankingTotal))}</p>
          ${tm && tm.kind === 'ranking' ? `<div style="margin-top:14px">${countdown('ranking', t('resultIn'))}</div>` : ''}</div>
        <div class="panel">${order.map(cv => `<div class="ritem">${av(cv.partners[0] || me.person)}<div class="grow"><div class="nm">${me.ranking[cv.round]}º · ${esc(cv.partners.map(p => p.name).join(' & '))}</div></div></div>`).join('')}</div>
        <button class="btn ghost" data-action="edit">${esc(t('change'))}</button>${howBtn()}`;
    }
    const pos = round => { const i = S.draft.indexOf(round); return i < 0 ? null : i + 1; };
    const done = S.draft.length === convs.length;
    return `${vHeader()}${here()}
      <div><h2>${esc(t('rankTitle'))}</h2><p class="muted">${esc(t('rankHow'))}</p></div>
      ${tm && tm.kind === 'ranking' ? countdown('ranking', t('rankCloses')) : ''}
      ${convs.map(cv => { const p = pos(cv.round), era = roundEra(cv.round); return `<button class="rank ${p ? 'on' : ''}" data-action="rank" data-round="${cv.round}"><div class="pos">${p ? p + 'º' : '—'}</div>${av(cv.partners[0] || me.person)}<div><div class="nm">${esc(cv.partners.map(x => x.name).join(' & '))}</div><div class="th">${esc(t('tripN', cv.round))} · ${esc(era.label)} ${esc(era.year)}</div></div></button>`; }).join('')}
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
    const rf = currentReflexao();
    if (rf) { // Reflexão: prazo da votação
      const c = rf.cur, el = $('#rfTimer');
      if (el && c) el.textContent = fmt(c.phase === 'run' && c.endsAt ? Math.max(0, Math.ceil((c.endsAt - serverNow()) / 1000)) : c.remaining || 0);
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
        case 'anotherAnswer': S.another = true; maybeRender(true); { const a = $('#ans'); if (a) a.focus(); } break;
        case 'sendAnswer': {
          const text = (S.answerDraft || '').trim();
          if (!text) { toast(t('tWrite'), true); const a = $('#ans'); if (a) a.focus(); break; }
          // reenvio do mesmo texto usa o mesmo identificador: o servidor não duplica a resposta
          if (!S.pendingAnswer || S.pendingAnswer.answer !== text) S.pendingAnswer = { answer: text, clientRequestId: uuid() };
          S.sending = true; maybeRender(true);
          try {
            const r = await api('/api/sucesso/answer', { token: S.token, ...S.pendingAnswer });
            S.pendingAnswer = null; S.answerDraft = ''; S.another = false; if (r.me) S.me = r.me;
            toast(r.duplicate ? t('tDup') : t('tSent')); buzz(60); beep('ok');
          } catch (e) {
            if (e.status && e.status < 500) S.pendingAnswer = null; // recusa confirmada pelo servidor: pode ajustar e enviar de novo
            toast(e.status ? e.message : t('tOffAns'), true);
          } finally { S.sending = false; maybeRender(true); }
          break;
        }
        case 'pickProject': { // marca o projeto sem redesenhar a lista (a rolagem fica onde está)
          S.rfPick = el.dataset.name; buzz(20);
          document.querySelectorAll('.rf-proj.on').forEach(x => x.classList.remove('on')); el.classList.add('on');
          const b = $('#rfSend'); if (b) b.disabled = false;
          break;
        }
        case 'sendVote': {
          if (!S.rfPick) { toast(t('tPick'), true); break; }
          S.rfSending = true; maybeRender(true);
          try {
            const r = await api('/api/reflexao/vote', { token: S.token, project: S.rfPick });
            S.rfPick = null; S.rfQ = ''; if (r.me) S.me = r.me;
            toast(t('tVoted')); buzz(60); beep('ok');
          } catch (e) { toast(e.status ? e.message : t('tOffVote'), true); }
          finally { S.rfSending = false; maybeRender(true); }
          break;
        }
        case 'tapCharge': { // cada toque soma energia no telão (o servidor limita a 12 por segundo por pessoa)
          const c = currentCena(); if (!c || !c.live) break;
          buzz(12); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
          S.socket.emit('cena:tap', { token: S.token });
          break;
        }
        // --- as duas perguntas da nuvem de palavras ---
        case 'sendWords': {
          const list = wordsQ().map((_, i) => String(S.wordsDraft[i] || '').replace(/\s+/g, ' ').trim());
          const miss = list.findIndex(x => !x);
          if (miss >= 0) { toast(L('Write your answer first.', 'Escreva a sua resposta antes de enviar.', 'Escribe tu respuesta antes de enviar.'), true); const f = $('#w' + (miss + 1)); if (f) f.focus(); break; }
          S.wordsSending = true; maybeRender(true);
          try {
            const r = await api('/api/words', { token: S.token, words: list });
            S.wordsSending = false; S.wordsEdit = false; S.wordsSkip = false; if (r.me) S.me = r.me;
            store.set('bttf.words', JSON.stringify((r.me && r.me.words) || list));
            buzz([40, 30, 90]); beep('result'); flashSky();
            if (wordsLive()) { toast(L('Answer received ⚡ Watch the big screen.', 'Resposta recebida ⚡ Olhe para o telão.', 'Respuesta recibida ⚡ Mira la pantalla.')); maybeRender(true); break; }
            // entra na tela de sempre com uma viagem curta (não é troca de bloco: a tela nova já fica registrada)
            S.lastKey = viewKey(); const b = blockNow(); S.blk = b ? b.id : null;
            warp(L('ANSWER RECEIVED ⚡\n\nWELCOME ABOARD', 'RESPOSTA RECEBIDA ⚡\n\nBEM-VINDO(A) A BORDO', 'RESPUESTA RECIBIDA ⚡\n\nBIENVENIDO(A) A BORDO'), render, 1100);
          } catch (e) { S.wordsSending = false; toast(e.status ? e.message : L('No connection. Tap send again.', 'Sem conexão. Toque em enviar de novo.', 'Sin conexión. Toca enviar de nuevo.'), true); maybeRender(true); }
          break;
        }
        case 'skipWords': S.wordsSkip = true; S.wordsEdit = false; maybeRender(true); break;
        case 'cancelWords': S.wordsEdit = false; maybeRender(true); break;
        case 'editWords': S.wordsEdit = true; S.wordsSkip = false; S.wordsDraft = [...((S.me && S.me.words) || []), '', ''].slice(0, 2); maybeRender(true); { const f = $('#w1'); if (f) f.focus(); } break;
        // --- feedback do encerramento ---
        case 'fbRate': { // a nota muda na hora, sem redesenhar (para não mexer no que a pessoa está escrevendo)
          S.fbDraft.rating = +el.dataset.n || 0; buzz(15);
          document.querySelectorAll('.fb-stars button').forEach(b => { const on = +b.dataset.n <= S.fbDraft.rating; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(+b.dataset.n === S.fbDraft.rating)); });
          const lb = $('#fbLabel'); if (lb) lb.textContent = fbLabel(S.fbDraft.rating);
          break;
        }
        case 'fbSend': {
          if (!S.fbDraft.rating) { toast(L('Tap a rating from 1 to 5 first.', 'Toque em uma nota de 1 a 5 antes.', 'Toca una calificación de 1 a 5 primero.'), true); break; }
          S.fbSending = true; maybeRender(true);
          try {
            const r = await api('/api/feedback', { token: S.token, ...S.fbDraft });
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
        case 'matchInfoOk': S.matchInfoOk = true; buzz(20); maybeRender(true); window.scrollTo(0, 0); break;
        case 'bigClose': bigClose(); break;
        case 'bigSwap': S.bigName = S.bigName === 'me' ? 'partner' : 'me'; buzz(20); bigDraw(); break;
        case 'pick': S.pick = S.people.find(p => p.id === +el.dataset.id) || null; maybeRender(true); break;
        case 'unpick': S.pick = null; maybeRender(true); break;
        case 'checkin': {
          unlockAudio(); el.disabled = true;
          const r = await api('/api/checkin', { personId: S.pick.id, token: S.token });
          saveToken(r.token); if (r.epoch) store.set('bttf.epoch', r.epoch); store.set('bttf.lang', S.lang);
          S.pick = null; S.q = ''; S.screen = 'app'; S.me = null; S.wordsEdit = false; S.wordsSkip = false; S.wordsDraft = ['']; S.fbEdit = false; S.fbDraft = { rating: 0, liked: '', improve: '' };
          maybeRender(true); hello(); toast(L(`Welcome aboard, ${first(r.person.name)}! ⚡`, `A bordo, ${first(r.person.name)}! ⚡`, `¡A bordo, ${first(r.person.name)}! ⚡`)); buzz(60);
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
          S.socket.emit('group:step', { dir: action === 'next' ? 1 : -1, from: g ? g.position : null, token: S.token }, res => {
            if (!res || !res.ok) { toast((res && res.error) || t('noServer'), true); el.disabled = false; return; }
            if (S.me && S.me.group && S.me.group.id === res.groupId && S.me.group.position !== res.position) { S.me.group.position = res.position; patchQuestion(true); }
            else if (S.me && S.me.group) patchQuestion(false), (el.disabled = false);
          });
          break;
        }
        case 'rank': {
          const r = +el.dataset.round, i = S.draft.indexOf(r);
          if (i >= 0) S.draft.splice(i, 1); else S.draft.push(r);
          buzz(20); patchRanking(); break;
        }
        case 'clear': S.draft = []; patchRanking(); break;
        case 'edit': S.editing = true; S.draft = S.me.conversations.slice().sort((a, b) => S.me.ranking[a.round] - S.me.ranking[b.round]).map(c => c.round); maybeRender(true); break;
        case 'submit': {
          const ranks = {}; S.draft.forEach((round, i) => { ranks[round] = i + 1; });
          el.disabled = true;
          S.socket.emit('ranking:submit', { ranks, token: S.token }, res => {
            if (!res || !res.ok) { toast((res && res.error) || t('noServer'), true); el.disabled = false; return; }
            S.editing = false; S.draft = []; toast(t('tRanked')); buzz(60); maybeRender(true);
          });
          break;
        }
      }
    } catch (e) { toast(e.message || String(e), true); if (el) el.disabled = false; }
  }
  document.addEventListener('click', e => { const el = e.target.closest('[data-action]'); if (el) act(el.dataset.action, el); });
  document.addEventListener('input', e => {
    if (e.target.id === 'q') { S.q = e.target.value; const l = $('#plist'); if (l) l.innerHTML = vPeopleList(); }
    if (e.target.id === 'ans') { S.answerDraft = e.target.value; countAnswer(); }
    if (e.target.id === 'rfQ') { S.rfQ = e.target.value; const l = $('#rfList'); if (l) l.innerHTML = vProjects(); }
    if (e.target.id === 'w1' || e.target.id === 'w2') { S.wordsDraft[e.target.id === 'w1' ? 0 : 1] = e.target.value; countField(e.target); }
    if (e.target.id === 'fbLiked') S.fbDraft.liked = e.target.value;
    if (e.target.id === 'fbImprove') S.fbDraft.improve = e.target.value;
  });
  // nuvem de palavras: Enter no primeiro campo vai para o segundo; no segundo, envia (a resposta é curta, sem quebra de linha)
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    if (e.target.id === 'w1') { e.preventDefault(); const f = $('#w2'); if (f) f.focus(); else { e.target.blur(); act('sendWords', e.target); } } // com uma pergunta só, Enter envia
    if (e.target.id === 'w2') { e.preventDefault(); e.target.blur(); act('sendWords', e.target); }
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
