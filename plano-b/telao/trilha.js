/* Plano B: cópia de public/trilha.js (endereços ajustados pelo scripts/plano-b/montar.js) */
/* ===== Efeitos sonoros do townhall =====
 * Gerados no navegador com a Web Audio API: nenhuma gravação e nenhum arquivo. A música do evento vem do Spotify
 * (Painel do Doc); aqui ficam só os efeitos, com volume próprio, separado do volume da música.
 *
 *   Trilha.apply({ sfx: 0..100, beeps: true|false })   volume dos efeitos (0 = mudo) e bipes do cronômetro
 *   Trilha.unlock()   chamar num clique/tecla: os navegadores só liberam som depois de um gesto
 *   Trilha.locked     true quando há som pedido mas o navegador ainda não liberou
 *   Trilha.sfx(nome, arg, atraso)
 *     'blip' · 'reveal' · 'fanfare' · 'whoosh' · 'roll' · 'key' · 'hum' · 'thunder' · 'warp' · 'alarm'
 *     'zap' (o raio carrega o carro) · 'crackle' (faísca no carro)
 *     'tick' · 'tick30' · 'timeup' (sons do cronômetro: seguem o botão "Bipes")
 *   Trilha.countdown(id, ms)   bipes do cronômetro: um "pi" aos 30 s e um por segundo nos últimos 10 s
 */
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;

  function tone(C, dest, o) {
    const t = o.t, dur = o.dur, peak = o.gain || .1, attack = Math.min(o.attack || .006, dur * .5), release = Math.min(o.release || .08, dur * .6);
    const g = C.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + dur - release); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    const osc = C.createOscillator(); osc.type = o.type || 'triangle'; osc.frequency.setValueAtTime(o.f, t);
    osc.connect(g); osc.start(t); osc.stop(t + dur + .03);
    g.connect(dest);
  }
  function noiseBuffer(C) { const b = C.createBuffer(1, C.sampleRate, C.sampleRate), d = b.getChannelData(0); let seed = 4242; for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = seed / 1073741823 - 1; } return b; }
  // saída: volume dos efeitos → limitador (segura os picos, para o volume alto não distorcer) → alto-falante
  function chain(C) {
    const fx = C.createGain(), comp = C.createDynamicsCompressor();
    comp.threshold.value = -9; comp.knee.value = 4; comp.ratio.value = 14; comp.attack.value = .002; comp.release.value = .18;
    fx.connect(comp); comp.connect(C.destination);
    // a sirene do alerta passa pelo mesmo limitador (num volume próprio, fora do controle dos efeitos): sem isso ela estourava
    // quando somava com o último bipe do cronômetro ou com uma transição
    const alarm = C.createGain(); alarm.connect(comp);
    return { fx, comp, alarm, noise: noiseBuffer(C) };
  }

  let ctx = null, io = null;
  const want = { sfx: 100, beeps: true };
  const needsAudio = () => want.sfx > 0 || want.beeps;
  // efeitos altos: no máximo, cerca de 3x o nível antigo (o limitador segura os picos)
  const fxGain = () => Math.pow(Math.max(0, Math.min(100, want.sfx)) / 100, 1.3) * 3.2;
  function ensure() {
    if (ctx || !AC) return ctx;
    ctx = new AC({ latencyHint: 'interactive' }); io = chain(ctx); io.fx.gain.value = fxGain();
    ctx.addEventListener('statechange', notify);
    return ctx;
  }
  const listeners = [];
  function notify() { for (const fn of listeners) { try { fn(api.locked); } catch { /* segue */ } } }
  function sync() {
    if (!needsAudio()) { notify(); return; }
    if (!ensure()) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    io.fx.gain.setTargetAtTime(fxGain(), ctx.currentTime, .08);
    notify();
  }
  const ticks = new Map(); // último segundo visto de cada cronômetro
  function beep(f, t, dur, gain, type) { tone(ctx, io.fx, { type: type || 'triangle', f, t, dur, gain, attack: .004, release: dur * .6 }); }
  function noise(t, dur, gain, from, to) {
    const n = ctx.createBufferSource(), ng = ctx.createGain(), nf = ctx.createBiquadFilter();
    n.buffer = io.noise; n.loop = true; nf.type = 'lowpass'; nf.frequency.setValueAtTime(from, t); nf.frequency.exponentialRampToValueAtTime(to, t + dur);
    ng.gain.setValueAtTime(.0001, t); ng.gain.exponentialRampToValueAtTime(gain, t + .03); ng.gain.exponentialRampToValueAtTime(.0001, t + dur);
    n.connect(nf); nf.connect(ng); ng.connect(io.fx); n.start(t); n.stop(t + dur + .1);
  }
  const api = {
    apply(next) {
      if (next && next.sfx !== undefined) want.sfx = Math.max(0, Math.min(100, Number(next.sfx) || 0));
      if (next && next.beeps !== undefined) want.beeps = !!next.beeps;
      sync();
    },
    unlock() { if (needsAudio() && ensure() && ctx.state !== 'running') ctx.resume().then(notify).catch(() => {}); },
    // cala a sirene que está tocando (silenciar o alerta, trocar de tela)
    hush() { const b = io && io.alarmBus; if (!b) return; io.alarmBus = null; b.gain.setTargetAtTime(0, ctx.currentTime, .015); setTimeout(() => b.disconnect(), 300); },
    get locked() { return needsAudio() && (!ctx || ctx.state !== 'running'); },
    get volume() { return want.sfx; },
    onChange(fn) { listeners.push(fn); },
    sfx(name, arg, delay) {
      if (!ctx || ctx.state !== 'running') return;
      const clock = name === 'tick' || name === 'tick30' || name === 'timeup';   // sons do cronômetro: seguem o botão "Bipes"
      // a sirene do alerta de volta do intervalo toca sempre que o som do telão já foi liberado (mesmo com os efeitos no zero)
      if (name !== 'alarm' && (clock ? !want.beeps || want.sfx <= 0 : want.sfx <= 0)) return;
      const t = ctx.currentTime + .02 + (delay || 0);
      if (name === 'alarm') { // as duas notas dos alertas de emergência, em 4 toques (volume cheio, fora do controle dos efeitos); uma sirene nova substitui a anterior
        api.hush();
        const bus = io.alarmBus = ctx.createGain(); bus.connect(io.alarm);
        for (let i = 0; i < 4; i++) for (const f of [853, 960]) tone(ctx, bus, { type: 'square', f, t: t + i * 1.15, dur: .82, gain: .3, attack: .004, release: .5 });
        return;
      }
      if (name === 'zap') { if (t - (io.lastZap || -1) < .12) return; io.lastZap = t; } // rajada de check-ins: no máximo ~8 estalos por segundo (sem estourar o limitador)
      if (name === 'blip') { beep(880, t, .09, .06, 'sine'); beep(1320, t + .07, .12, .05, 'sine'); }
      else if (name === 'reveal') [523, 659, 784, 1047].forEach((f, i) => beep(f, t + i * .11, .22, .09));
      else if (name === 'fanfare') { // vencedor e grandes revelações: acorde que sobe e fica
        [523, 659, 784, 1047].forEach((f, i) => beep(f, t + i * .09, .18, .08, 'square'));
        [523, 659, 784, 1047, 1319].forEach(f => beep(f, t + .42, 1.3, .05, 'triangle'));
        noise(t + .4, .9, .05, 6000, 900);
      } else if (name === 'zap') { // o raio cai no carro e carrega o Flux Capacitor: estalo, choque elétrico e a carga subindo
        const e = Math.max(0, Math.min(1, arg || .5)), dur = .7;
        const hp = ctx.createBiquadFilter(), n = ctx.createBufferSource(), ng = ctx.createGain();
        hp.type = 'highpass'; hp.frequency.value = 1800; n.buffer = io.noise; n.loop = true;
        ng.gain.setValueAtTime(.0001, t); ng.gain.exponentialRampToValueAtTime(.32, t + .006); ng.gain.exponentialRampToValueAtTime(.05, t + .08); ng.gain.exponentialRampToValueAtTime(.0001, t + .35);
        n.connect(hp); hp.connect(ng); ng.connect(io.fx); n.start(t, Math.random() * .5); n.stop(t + .4);
        const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(160 + 260 * e, t + dur);
        lfo.type = 'square'; lfo.frequency.value = 38; lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency);
        f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(2600, t + dur); f.Q.value = 1.4;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(f); f.connect(g); g.connect(io.fx); o.start(t); lfo.start(t); o.stop(t + dur + .05); lfo.stop(t + dur + .05);
        beep(660 + 660 * e, t + .18, .32, .06, 'sine'); beep(990 + 990 * e, t + .3, .38, .05, 'sine'); // a carga subindo (mais aguda quanto mais cheio)
        noise(t, .5, .08, 2200, 120);
      } else if (name === 'crackle') { // faísca no carro: um estalo curto
        const hp = ctx.createBiquadFilter(), n = ctx.createBufferSource(), ng = ctx.createGain();
        hp.type = 'highpass'; hp.frequency.value = 2500 + Math.random() * 2000; n.buffer = io.noise; n.loop = true;
        for (let i = 0, at = t; i < 2 + (Math.random() * 3 | 0); i++, at += .025 + Math.random() * .04) {
          ng.gain.setValueAtTime(.0001, at); ng.gain.exponentialRampToValueAtTime(.12, at + .004); ng.gain.exponentialRampToValueAtTime(.0001, at + .03);
        }
        n.connect(hp); hp.connect(ng); ng.connect(io.fx); n.start(t, Math.random() * .5); n.stop(t + .25);
      } else if (name === 'whoosh') { // troca de slide ou de tela: um sopro rápido
        noise(t, .45, .09, 500, 4200);
      } else if (name === 'timeup') { beep(440, t, .35, .12, 'square'); beep(440, t + .5, .35, .12, 'square'); beep(880, t + 1, .6, .12, 'square'); }
      else if (name === 'tick30') beep(988, t, .28, .13, 'square');                          // "pi" dos 30 segundos
      else if (name === 'tick') beep(arg <= 3 ? 1319 : 988, t, .13, .13, 'square');          // contagem final: um por segundo, mais agudo nos 3 últimos
      else if (name === 'key') beep(1400 + (arg || 0) % 5 * 90, t, .05, .06, 'square');                    // teclado dos circuitos de tempo
      else if (name === 'hum') { // Flux Capacitor carregando: zumbido que sobe e pulsa
        const dur = Math.max(.5, arg || 3), o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(330, t + dur);
        l.frequency.setValueAtTime(3, t); l.frequency.linearRampToValueAtTime(14, t + dur); lg.gain.setValueAtTime(.035, t); lg.gain.setValueAtTime(.035, t + dur * .7); lg.gain.linearRampToValueAtTime(0, t + dur + .1); l.connect(lg); lg.connect(g.gain); // o tremor some junto com o som (sem estalo no fim)
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + dur * .7); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .1);
        o.connect(g); g.connect(io.fx); o.start(t); l.start(t); o.stop(t + dur + .2); l.stop(t + dur + .2);
      } else if (name === 'thunder') noise(t, 1.2, .24, 3000, 100); // raio
      else if (name === 'roll') { // suspense: rufar que acelera e cresce
        const dur = Math.max(.5, arg || 3); let at = 0, i = 0;
        while (at < dur) { const k = at / dur; beep(i % 2 ? 196 : 147, t + at, .07, .04 + .07 * k, 'triangle'); at += .16 - .09 * k; i++; }
      } else if (name === 'warp') { // viagem no tempo: o motor sobe até 88 mph e o raio estoura
        const dur = Math.max(.6, arg || 2.4), o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(65, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
        f.type = 'lowpass'; f.Q.value = 2; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(5200, t + dur);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + dur * .85); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .12);
        o.connect(f); f.connect(g); g.connect(io.fx); o.start(t); o.stop(t + dur + .2);
        noise(t + dur - .03, 1.3, .2, 2400, 110);
      }
    },
    // Bipes do cronômetro. Chamar várias vezes por segundo com os milissegundos que faltam (null = parado).
    // Cada bipe é agendado um instante antes, no relógio do áudio, para cair exatamente na virada do segundo.
    // Ao abrir a página no meio da contagem, pausar ou ganhar +30 s, recomeça quieto a partir do próximo segundo.
    countdown(id, ms, opts) {
      if (ms === null || ms === undefined || Number.isNaN(ms)) { ticks.delete(id); return; }
      ms = Math.max(0, ms);
      const sec = Math.ceil(ms / 1000), st = ticks.get(id);
      if (!st || sec > st.sec) { ticks.set(id, { sec, done: sec }); return; }
      const wanted = n => n === 30 || (n >= 1 && n <= 10) || (n === 0 && !(opts && opts.end === false));
      const fire = (n, delay) => api.sfx(n === 30 ? 'tick30' : n === 0 ? 'timeup' : 'tick', n, delay);
      let done = st.done; // menor segundo já anunciado
      if (sec < done) { // a página ficou sem rodar e pulou segundos: toca o que importa agora
        if (done > 30 && sec < 30 && sec >= 27) fire(30, 0); else if (wanted(sec)) fire(sec, 0);
        done = sec;
      }
      const next = sec - 1, wait = ms - next * 1000; // quanto falta para o mostrador virar para "next"
      if (next >= 0 && next < done && wait <= 260) { if (wanted(next)) fire(next, wait / 1000); done = next; }
      ticks.set(id, { sec, done });
    },
    get _debug() { return { ctx, io, want: { ...want } }; },
  };
  window.Trilha = api;
})();
