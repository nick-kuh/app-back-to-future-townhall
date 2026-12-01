/* ===== AURA · voz no telão (estilo "Onda") =====
 * O administrador envia um .txt no painel, a fala é montada no servidor e o AURA fala aqui: a esfera brilha,
 * a onda sobe com a voz e a legenda acende palavra por palavra.
 * Voz: o áudio gerado no servidor (Gemini TTS; a onda segue a amplitude real do áudio) ou a voz do navegador
 * (presets do protótipo: JARVIS = Antonio grave e calmo, Antonio, Francisca, Thalita, Google). Sem voz, a legenda
 * avança no ritmo de leitura.
 *   AuraCena.html(state) · mount(el, state) · update(state) · unmount() · progress() · onChange(fn) · speaking · testVoice(state)
 */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const PRESETS = {
    jarvis: { re: /Antonio/i, rate: .95, pitch: .8 }, antonio: { re: /Antonio/i, rate: 1.05, pitch: 1 },
    francisca: { re: /Francisca/i, rate: 1, pitch: 1 }, thalita: { re: /Thalita/i, rate: 1, pitch: 1.05 }, google: { re: /Google.*portugu/i, rate: 1, pitch: 1 },
  };
  const synth = window.speechSynthesis || null;
  let voices = [];
  const loadVoices = () => { if (synth) voices = synth.getVoices() || []; };
  if (synth) { loadVoices(); synth.addEventListener && synth.addEventListener('voiceschanged', loadVoices); }
  const canTalk = () => !!synth && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
  function pickVoice(set) {
    if (!voices.length) loadVoices();
    const pt = voices.filter(v => /^pt/i.test(v.lang)); if (!pt.length) return null;
    const p = PRESETS[set.auraBrowserPreset] || PRESETS.jarvis;
    return pt.find(v => p.re.test(v.name)) || pt.find(v => /Natural/i.test(v.name)) || pt[0];
  }
  const sentences = t => (String(t || '').match(/[^.!?…]+[.!?…]*\s*/g) || [String(t || '')]).map(s => s.trim()).filter(Boolean);

  const C = { el: null, stage: null, st: null, seq: null, paused: false, tok: 0, speaking: false, done: false, mode: '', voice: '', listeners: [],
    raf: 0, lvl: 0, target: 0, t0: 0, audio: null, src: null, analyser: null, data: null, timers: [], ivs: [], sent: 0, waiting: false, fit: null };
  let actx = null;
  const later = (ms, fn) => { const t = setTimeout(fn, ms); C.timers.push(t); return t; };
  const every = (ms, fn) => { const t = setInterval(fn, ms); C.ivs.push(t); return t; };
  const notify = () => { for (const fn of C.listeners) { try { fn(); } catch { /* segue */ } } };

  function html(st) {
    const set = st.settings || {};
    return `<section class="aurax ${set.auraLogo === false ? 'nologo' : ''}" data-state="idle"><div class="ax-stage">
      <div class="ax-stars"></div><div class="ax-vig"></div>
      <div class="ax-status"><i></i><span class="ax-st">AURA · aguardando</span></div>
      <div class="ax-paused">❚❚ PAUSADO</div>
      <div class="ax-logo"><img src="/aura/gdt.webp" alt="Unilever | Global Digital &amp; Technology"></div>
      <div class="ax-core"><div class="ax-halo"></div><div class="ax-orb"><img src="/aura/orb.webp" alt="AURA"></div></div>
      <canvas class="ax-wave" width="1920" height="200"></canvas>
      <div class="ax-brand"><img src="/aura/aura.webp" alt="AURA"><p>AI Unified Reporting Agent</p></div>
      <div class="ax-think">Lendo o arquivo e montando o relatório<em>…</em></div>
      <div class="ax-cap"><p></p></div>
      <button class="ax-voice" type="button" hidden>🔊 Clique aqui para liberar a voz do AURA</button>
      <audio class="ax-audio" preload="auto"></audio>
    </div></section>`;
  }

  /* ---------- estado na tela ---------- */
  function label() {
    const a = (C.st && C.st.aura) || {};
    const s = C.el ? C.el.dataset.state : 'idle';
    return s === 'speaking' ? 'falando' : s === 'thinking' ? 'montando o relatório' : s === 'paused' ? 'pausado' : C.done ? 'pronto' : a.ready ? 'pronto para falar' : 'aguardando o arquivo';
  }
  function setState(s) { if (!C.el) return; C.el.dataset.state = s; $('.ax-st', C.el).textContent = 'AURA · ' + label(); }
  const busy = a => a && (a.status === 'generating' || (a.audio && a.audio.status === 'generating'));
  function cap(text) { const p = C.el && $('.ax-cap p', C.el); if (!p) return []; p.innerHTML = ''; if (!text) return []; let pos = 0; return text.split(/\s+/).map(w => { const sp = document.createElement('span'); sp.textContent = w + ' '; sp.dataset.start = text.indexOf(w, pos); pos = +sp.dataset.start + w.length; p.appendChild(sp); return sp; }); }
  const light = (spans, k) => spans.forEach((sp, i) => { sp.classList.toggle('on', i <= k); sp.classList.toggle('now', i === k); });
  const kick = (v = .75 + Math.random() * .25) => { C.target = Math.max(C.target, v); };
  function setSpeaking(on) { if (C.speaking === on) return; C.speaking = on; notify(); }
  function voiceChip(show) { const b = C.el && $('.ax-voice', C.el); if (b) b.hidden = !show; }

  /* ---------- animação: a onda e o brilho seguem a voz ---------- */
  function frame(t) {
    if (!C.el) return;
    C.raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - (C.t0 || t)) / 1000); C.t0 = t;
    let real = -1;
    if (C.analyser && C.speaking && C.mode === 'gemini') { // amplitude real do áudio
      C.analyser.getByteTimeDomainData(C.data); let sum = 0; for (let i = 0; i < C.data.length; i++) { const v = (C.data[i] - 128) / 128; sum += v * v; }
      real = Math.min(1, Math.sqrt(sum / C.data.length) * 4.2);
    }
    const syll = C.speaking ? (.35 + .3 * Math.abs(Math.sin(t / 95)) * Math.abs(Math.sin(t / 157 + 1))) : 0;
    C.target = Math.max(real >= 0 ? real : syll, C.target - dt * 2.4);
    C.lvl += (C.target - C.lvl) * Math.min(1, dt * 14);
    C.el.style.setProperty('--lvl', C.lvl.toFixed(3));
    const cv = $('.ax-wave', C.el), c = cv.getContext('2d'), W = 1920, H = 200; c.clearRect(0, 0, W, H);
    for (const [f, amp, col, w] of [[1, .9, 'rgba(255,255,255,.9)', 3], [1.6, .6, 'rgba(35,231,255,.8)', 2.5], [2.3, .45, 'rgba(143,243,223,.7)', 2], [.7, .35, 'rgba(26,155,232,.8)', 2]]) {
      c.beginPath(); c.strokeStyle = col; c.lineWidth = w;
      for (let x = 0; x <= W; x += 6) {
        const env = Math.sin(Math.PI * x / W) ** 2, A = (6 + C.lvl * 80) * amp * env;
        const y = H / 2 + Math.sin(x / W * Math.PI * 2 * 3 * f + t / (300 / f)) * A * Math.sin(t / 700 + f);
        x ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.stroke();
    }
  }

  /* ---------- fala ---------- */
  function clearAll() {
    C.timers.forEach(clearTimeout); C.ivs.forEach(clearInterval); C.timers = []; C.ivs = []; C.tok++;
    if (synth) synth.cancel();
    if (C.audio) { C.audio.onended = C.audio.onerror = null; try { C.audio.pause(); } catch { /* segue */ } }
    setSpeaking(false); C.target = 0;
  }
  function stopSpeech() { clearAll(); C.waiting = false; cap(''); setState(busy(C.st && C.st.aura) ? 'thinking' : 'idle'); notify(); }
  function finish(tok) {
    if (tok !== C.tok) return;
    setSpeaking(false); C.done = true; setState('idle'); notify();
    later(1800, () => { if (tok === C.tok) cap(''); });
  }
  function ensureGraph() {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !C.audio) return;
    if (!actx) { try { actx = new AC(); } catch { return; } }
    if (actx.state !== 'running') actx.resume().catch(() => {});
    if (actx.state === 'running' && !C.src) { // só liga o analisador com o áudio já liberado (senão ficaria mudo)
      try { C.src = actx.createMediaElementSource(C.audio); C.analyser = actx.createAnalyser(); C.analyser.fftSize = 1024; C.data = new Uint8Array(C.analyser.fftSize); C.src.connect(C.analyser); C.analyser.connect(actx.destination); } catch { C.src = null; C.analyser = null; }
    }
  }
  function startSpeech(from = 0) {
    clearAll(); C.done = false;
    const st = C.st, a = st.aura || {}, set = st.settings || {}, text = a.text || '';
    if (!text) return setState('idle');
    const au = a.audio || {};
    if (set.auraEngine !== 'browser' && au.status === 'generating') { C.waiting = true; setState('thinking'); return notify(); } // espera a voz ficar pronta
    C.waiting = false; setState('speaking');
    if (set.auraEngine !== 'browser' && au.status === 'ready' && au.url) return playAudio(au.url, text);
    return speakBrowser(text, from);
  }
  // Áudio do servidor: legenda por frase, no tempo proporcional às palavras
  function playAudio(url, text) {
    const tok = C.tok, el = C.audio; C.mode = 'gemini'; C.voice = 'Gemini · ' + (((C.st || {}).settings || {}).auraVoice || 'Charon'); notify();
    const sents = sentences(text), words = sents.map(s => s.split(/\s+/).length), total = words.reduce((x, y) => x + y, 0) || 1, start = [];
    words.reduce((acc, n, i) => { start[i] = acc; return acc + n; }, 0);
    let cur = -1, spans = [];
    if (el.getAttribute('src') !== url) el.src = url;
    try { el.currentTime = 0; } catch { /* ainda carregando */ }
    ensureGraph();
    every(90, () => {
      if (tok !== C.tok || !el.duration) return;
      const w = Math.min(total - 1, Math.floor(el.currentTime / el.duration * total));
      let s = 0; while (s < sents.length - 1 && start[s + 1] <= w) s++;
      if (s !== cur) { cur = s; spans = cap(sents[s]); }
      light(spans, w - start[s]);
    });
    el.onended = () => finish(tok);
    el.onerror = () => { if (tok !== C.tok) return; clearAll(); setState('speaking'); speakBrowser(text, 0); }; // áudio não carregou: voz do navegador
    setSpeaking(true);
    el.play().catch(() => { if (tok !== C.tok) return; voiceChip(true); readAlong(text, 0, tok); }); // sem o clique que libera o som: legenda no ritmo de leitura
  }
  // Voz do navegador, frase a frase, com a palavra falada acesa
  function speakBrowser(text, from) {
    const tok = C.tok, set = (C.st && C.st.settings) || {}, sents = sentences(text);
    const v = canTalk() ? pickVoice(set) : null;
    C.mode = v ? 'browser' : 'leitura'; C.voice = v ? v.name : ''; notify();
    if (!v) { if (synth && !canTalk()) voiceChip(true); return readAlong(text, from, tok); }
    const p = PRESETS[set.auraBrowserPreset] || PRESETS.jarvis;
    const rate = Number(set.auraRate) || p.rate, pitch = Number(set.auraPitch) || p.pitch;
    setSpeaking(true);
    const next = i => {
      if (tok !== C.tok) return;
      if (i >= sents.length) return finish(tok);
      C.sent = i; const s = sents[i], spans = cap(s), u = new SpeechSynthesisUtterance(s);
      u.voice = v; u.lang = v.lang; u.rate = rate; u.pitch = pitch;
      let got = false, k = -1, ended = false;
      const fake = every(60000 / (165 * rate), () => { if (got || tok !== C.tok) return; k = Math.min(spans.length - 1, k + 1); light(spans, k); kick(.6); });
      u.onboundary = e => { if (e.name && e.name !== 'word') return; got = true; const j = spans.findIndex((sp, n) => n > k && +sp.dataset.start >= e.charIndex - 1); k = j < 0 ? k + 1 : j; light(spans, k); kick(); };
      const end = () => { if (ended) return; ended = true; clearInterval(fake); clearTimeout(guard); light(spans, spans.length - 1); later(260, () => next(i + 1)); };
      u.onend = end; u.onerror = e => { if (e.error === 'not-allowed') voiceChip(true); end(); };
      const guard = later(Math.max(6000, s.split(/\s+/).length / (1.1 * rate) * 1000 + 4000), end);
      synth.speak(u);
    };
    if (synth.speaking || synth.pending) synth.cancel();
    later(60, () => next(from));
  }
  // Sem voz: legenda no ritmo de leitura (~2,6 palavras por segundo) e a mesma animação
  function readAlong(text, from, tok) {
    const sents = sentences(text); setSpeaking(true);
    const next = i => {
      if (tok !== C.tok) return;
      if (i >= sents.length) return finish(tok);
      C.sent = i; const spans = cap(sents[i]); let k = 0;
      const step = () => { if (tok !== C.tok) return; if (k >= spans.length) return later(260, () => next(i + 1)); light(spans, k++); kick(); later(60000 / 156, step); };
      step();
    };
    next(from);
  }
  function pauseSpeech() {
    if (C.mode === 'gemini' && C.audio && !C.audio.paused) { C.audio.pause(); setSpeaking(false); }
    else { const s = C.sent; clearAll(); C.sent = s; }
    setState('paused'); notify();
  }
  function resumeSpeech() {
    if (C.mode === 'gemini' && C.audio && C.audio.src && C.speaking === false && C.audio.currentTime > 0 && !C.audio.ended) { setState('speaking'); setSpeaking(true); C.audio.play().catch(() => voiceChip(true)); return; }
    setState('speaking'); startSpeech(C.sent || 0);
  }

  /* ---------- ciclo de vida ---------- */
  function mount(el, st) {
    unmount();
    C.el = $('.aurax', el) || el; C.stage = $('.ax-stage', C.el); C.audio = $('.ax-audio', C.el); C.src = null; C.analyser = null;
    C.seq = null; C.paused = false; C.done = false; C.sent = 0;
    document.body.classList.add('aura-on');
    const stars = $('.ax-stars', C.el);
    for (let i = 0; i < 34; i++) { const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.top = Math.random() * 100 + '%'; s.style.animationDelay = (-Math.random() * 4) + 's'; if (Math.random() < .3) s.style.width = s.style.height = '4px'; stars.appendChild(s); }
    C.fit = () => { if (!C.stage) return; const k = Math.min(innerWidth / 1920, innerHeight / 1080); C.stage.style.transform = `scale(${k})`; };
    addEventListener('resize', C.fit); C.fit();
    const vb = $('.ax-voice', C.el);
    vb.onclick = () => { vb.hidden = true; if (actx && actx.state !== 'running') actx.resume().catch(() => {}); const p = C.st && C.st.aura && C.st.aura.play; if (p && !p.paused) startSpeech(C.sent || 0); };
    C.el.addEventListener('pointerdown', () => { if (actx && actx.state !== 'running') actx.resume().catch(() => {}); });
    C.raf = requestAnimationFrame(frame);
    update(st);
  }
  function update(st) {
    if (!C.el) return;
    C.st = st; const a = st.aura || {}, p = a.play, set = st.settings || {};
    C.el.classList.toggle('nologo', set.auraLogo === false);
    if (!p) { if (C.seq !== null || C.speaking || C.waiting) stopSpeech(); C.seq = null; if (!C.speaking) setState(busy(a) ? 'thinking' : 'idle'); return; }
    if (p.seq !== C.seq) { C.seq = p.seq; C.paused = !!p.paused; if (p.paused) { clearAll(); setState('paused'); } else startSpeech(0); notify(); return; }
    if (C.waiting && !(a.audio && a.audio.status === 'generating')) { startSpeech(0); return; } // a voz ficou pronta (ou falhou: voz do navegador)
    if (!!p.paused !== C.paused) { C.paused = !!p.paused; if (p.paused) pauseSpeech(); else resumeSpeech(); }
    else if (!C.speaking && !C.done && !C.paused && !C.waiting) setState(busy(a) ? 'thinking' : 'idle');
  }
  function unmount() {
    document.body.classList.remove('aura-on');
    if (!C.el) return;
    clearAll(); cancelAnimationFrame(C.raf); removeEventListener('resize', C.fit);
    if (C.src) { try { C.src.disconnect(); C.analyser.disconnect(); } catch { /* segue */ } }
    C.el = null; C.stage = null; C.audio = null; C.src = null; C.analyser = null; C.seq = null; notify();
  }
  // "Testar a voz no telão": a voz escolhida diz uma frase (o áudio do Gemini, se já existir, toca o começo)
  function testVoice(st) {
    const set = (st && st.settings) || {}, a = (st && st.aura) || {};
    if (set.auraEngine !== 'browser' && a.audio && a.audio.status === 'ready' && a.audio.url) {
      const t = new Audio(a.audio.url); t.play().catch(() => {}); setTimeout(() => t.pause(), 6000);
      return 'Gemini · ' + (set.auraVoice || 'Charon');
    }
    const v = synth && pickVoice(set); if (!v) return '';
    const p = PRESETS[set.auraBrowserPreset] || PRESETS.jarvis;
    synth.cancel(); const u = new SpeechSynthesisUtterance('Olá. Eu sou o AURA. Esta é a minha voz.');
    u.voice = v; u.lang = v.lang; u.rate = Number(set.auraRate) || p.rate; u.pitch = Number(set.auraPitch) || p.pitch; synth.speak(u);
    return v.name;
  }

  window.AuraCena = {
    html, mount, update, unmount, testVoice,
    get speaking() { return C.speaking; },
    progress: () => (C.el ? { seq: C.seq || 0, speaking: C.speaking, done: C.done, mode: C.mode, voice: C.voice } : null),
    onChange(fn) { C.listeners.push(fn); },
  };
})();
