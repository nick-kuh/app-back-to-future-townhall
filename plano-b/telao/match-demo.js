/* Plano B: cópia de public/match-demo.js (endereços ajustados pelo scripts/plano-b/montar.js) */
/* Simulação da votação do match: um celular com a cara do app, em loop, mostrando o passo a passo como ele acontece de verdade.
 * Usada no telão (big: em inglês, com a lista de passos ao lado). O celular mostra só três passos curtos (vHowto em app.js).
 *   MatchDemo.html({ lang: 'en' | 'pt' | 'es', small, big })  → o HTML
 *   MatchDemo.mount(root)                                     → liga a animação (para sozinha quando o elemento sai da página)
 * O roteiro: a lista de quem você conversou (no trio, cada pessoa separada) → toques na ordem → enviar → as outras pessoas
 * votando (o contador sobe) → votação encerrada → o match chega no celular. Sem placar de pontos: só o que o celular mostra. */
(() => {
  const T = {
    en: {
      me: 'Marty', here: '📱 This activity happens here, on your phone', title: 'Vote for the people',
      how: 'Tap in order: first the person you clicked with the most. In the trio, each person counts on their own.',
      closes: 'voting closes in', trip: n => `Trip ${n}`, eras: ['PRESENT', 'PAST', 'FUTURE'], redo: 'Redo', send: 'Send ⚡',
      sent: 'Vote sent!', ranked: (a, b) => `${a} of ${b} travelers have voted`, toastSent: 'Vote sent! ⚡',
      locked: 'Voting closed', lockedBody: 'The match is coming. Keep an eye on your phone.',
      conn: 'Your connection of the future', mutual: '⚡ MUTUAL CONNECTION', coffee: n => `Book a coffee with ${n}. ☕`,
      toastRes: 'Your connection of the future has arrived!',
      steps: ['Everyone you talked to shows up on your phone. In the trio, each person counts on their own.', 'Tap in order: first the person you clicked with the most.',
        'Send. Nobody sees your order.', 'Everyone votes at the same time.', 'When the hosts release it, your connection of the future arrives on your phone.'],
    },
    pt: {
      me: 'Marty', here: '📱 Esta dinâmica acontece aqui, no seu celular', title: 'Vote nas pessoas',
      how: 'Toque na ordem: primeiro quem mais combinou com você. No trio, cada pessoa conta separado.',
      closes: 'a votação fecha em', trip: n => `Viagem ${n}`, eras: ['PRESENTE', 'PASSADO', 'FUTURO'], redo: 'Refazer', send: 'Enviar ⚡',
      sent: 'Voto enviado!', ranked: (a, b) => `${a} de ${b} viajantes já votaram`, toastSent: 'Voto enviado! ⚡',
      locked: 'Votação encerrada', lockedBody: 'O match já vai chegar. Fique de olho no celular.',
      conn: 'Sua conexão do futuro', mutual: '⚡ CONEXÃO MÚTUA', coffee: n => `Marque um café com ${n}. ☕`,
      toastRes: 'Sua conexão do futuro chegou!',
      steps: ['Todo mundo com quem você conversou aparece no celular. No trio, cada pessoa conta separado.', 'Toque na ordem: primeiro quem mais combinou com você.',
        'Envie. Ninguém vê a sua ordem.', 'Todo mundo vota ao mesmo tempo.', 'Quando o Doc liberar, a sua conexão do futuro chega no celular.'],
    },
    es: {
      me: 'Marty', here: '📱 Esta dinámica ocurre aquí, en tu celular', title: 'Vota por las personas',
      how: 'Toca en orden: primero quien más conectó contigo. En el trío, cada persona cuenta por separado.',
      closes: 'la votación cierra en', trip: n => `Viaje ${n}`, eras: ['PRESENTE', 'PASADO', 'FUTURO'], redo: 'Rehacer', send: 'Enviar ⚡',
      sent: '¡Voto enviado!', ranked: (a, b) => `${a} de ${b} viajeros ya votaron`, toastSent: '¡Voto enviado! ⚡',
      locked: 'Votación cerrada', lockedBody: 'El match ya llega. Atento al celular.',
      conn: 'Tu conexión del futuro', mutual: '⚡ CONEXIÓN MUTUA', coffee: n => `Agenda un café con ${n}. ☕`,
      toastRes: '¡Llegó tu conexión del futuro!',
      steps: ['Todas las personas con las que conversaste aparecen en el celular. En el trío, cada persona cuenta por separado.', 'Toca en orden: primero quien más conectó contigo.',
        'Envía. Nadie ve tu orden.', 'Todos votan al mismo tiempo.', 'Cuando el Doc lo libere, tu conexión del futuro llega al celular.'],
    },
  };
  // quem "você" conheceu: três viagens, a terceira em trio. order = a ordem em que você toca
  const YEARS = ['1985', '1955', '2026'];
  const PEOPLE = [
    { n: 'Ana Lima', c: '#ff6b9d', trip: 1, order: 2 },
    { n: 'Bruno Costa', c: '#2ee6d6', trip: 2, order: 1 },
    { n: 'Carla Souza', c: '#ffd21f', trip: 3, order: 4 },
    { n: 'Diego Ramos', c: '#9b7bff', trip: 3, order: 3 },
  ];
  const MATCH = PEOPLE[1], TOTAL = 48;
  const FACES = ['#ff6b9d', '#2ee6d6', '#ffd21f', '#9b7bff', '#39ff6a', '#ff8a00', '#5ab0ff'];
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const ini = n => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const first = n => n.split(/\s+/)[0];
  const av = p => `<div class="m-av" style="--c:${p.c}">${esc(ini(p.n))}</div>`;

  function css() {
    if (document.getElementById('mdemoCss')) return;
    const st = document.createElement('style'); st.id = 'mdemoCss';
    // tamanhos em em: a tela do celular tem 19.5em de largura, então 1px do app ≈ .05em
    st.textContent = `
.mdemo{--bg:#0b0618;--panel:#150b2e;--panel2:#1d1142;--line:#3b2a6e;--line2:#5c47a8;--yellow:#ffd21f;--orange:#ff6a00;--cyan:#2ee6d6;--magenta:#ff2d95;--txt:#fff3e0;--muted:#bcaee0;--dim:#7462ad;
  display:flex;flex-direction:column;align-items:center;gap:1.1em;font-size:12px;margin:.8em auto 0;text-align:left;font-family:Inter,system-ui,-apple-system,sans-serif;color:var(--txt)}
.mdemo.big{flex-direction:row;justify-content:center;gap:3.2em;font-size:min(1.42vh,1.1vw);margin-top:0}
.mdemo .m-dev{position:relative;flex:none;width:21.3em;height:44em;padding:.9em;border-radius:3.2em;background:linear-gradient(145deg,#3a3352,#14101f 40%,#2a2440);box-shadow:0 0 0 .14em #57507a,0 2.4em 4em rgba(0,0,0,.6),0 0 3em rgba(46,230,214,.12)}
.mdemo .m-dev::before{content:"";position:absolute;right:-.28em;top:9em;width:.28em;height:4.2em;border-radius:0 .2em .2em 0;background:#3a3352}
.mdemo .m-scr{position:relative;width:100%;height:100%;border-radius:2.4em;overflow:hidden;background:var(--bg)}
.mdemo .m-sky{position:absolute;inset:0;background:linear-gradient(180deg,#0b0618 0%,#1a0b3e 38%,#4a1260 58%,#0b0618 60%)}
.mdemo .m-sun{position:absolute;left:50%;top:40%;width:13em;height:13em;margin-left:-6.5em;border-radius:50%;background:linear-gradient(180deg,#ffd21f,#ff6a00 55%,#ff2d95);opacity:.55;
  -webkit-mask:linear-gradient(180deg,#000 55%,transparent 56%,transparent 60%,#000 61%,#000 66%,transparent 67%,transparent 70%,#000 71%);mask:linear-gradient(180deg,#000 55%,transparent 56%,transparent 60%,#000 61%,#000 66%,transparent 67%,transparent 70%,#000 71%)}
.mdemo .m-grid{position:absolute;left:-40%;right:-40%;top:60%;bottom:-10%;background-image:linear-gradient(rgba(255,45,149,.55) .08em,transparent .08em),linear-gradient(90deg,rgba(255,45,149,.55) .08em,transparent .08em);background-size:2.2em 2.2em;transform:perspective(12em) rotateX(62deg);transform-origin:top;animation:mGrid 1.6s linear infinite}
@keyframes mGrid{to{background-position:0 2.2em}}
.mdemo .m-island{position:absolute;left:50%;top:.55em;width:5.6em;height:1.5em;margin-left:-2.8em;border-radius:1em;background:#000;z-index:5}
.mdemo .m-bar{position:relative;z-index:4;display:flex;justify-content:space-between;align-items:center;padding:.85em 1.9em 0;font:700 .72em/1 Inter,system-ui,sans-serif;color:#fff}
.mdemo .m-bar i{display:inline-block;width:1.6em;height:.8em;border:.1em solid #fff;border-radius:.22em;position:relative;margin-left:.3em;vertical-align:-.05em}
.mdemo .m-bar i::after{content:"";position:absolute;inset:.1em .5em .1em .1em;background:#fff;border-radius:.08em}
.mdemo .m-app{position:absolute;inset:2.4em 0 0;z-index:3;padding:.4em .8em 1em;display:flex;flex-direction:column;gap:.6em;transition:opacity .33s}
.mdemo .m-app.fade{opacity:0}
.mdemo .m-head{display:flex;align-items:center;justify-content:space-between}
.mdemo .m-logo{line-height:1;text-align:center}
.mdemo .m-logo b{display:block;font:400 .4em Michroma,Orbitron,sans-serif;letter-spacing:.5em;color:var(--yellow)}
.mdemo .m-logo span{display:inline-block;font:900 1.35em Orbitron,sans-serif;font-style:italic;letter-spacing:-.02em;background:linear-gradient(180deg,#fff6b0,#ffd21f 28%,#ff8a00 52%,#ff2a00 78%,#7a0a00);-webkit-background-clip:text;background-clip:text;color:transparent;transform:skewX(-7deg)}
.mdemo .m-logo i{display:block;width:4.8em;height:.2em;margin:.2em auto 0;background:linear-gradient(90deg,#ff2a00,#ff6a00,#ffd21f)}
.mdemo .m-hdr{display:flex;align-items:center;gap:.5em;font-size:.6em;color:var(--muted)}
.mdemo .m-lang{display:inline-flex;border:.06em solid var(--line2);border-radius:99em;padding:.12em}
.mdemo .m-lang u{text-decoration:none;font:700 .8em Orbitron,sans-serif;color:var(--dim);padding:.3em .55em;border-radius:99em}
.mdemo .m-lang u.on{background:var(--cyan);color:#0b0618}
.mdemo .m-chip{align-self:center;font:700 .57em/1.2 Inter,sans-serif;color:#0b0618;background:linear-gradient(90deg,var(--cyan),#9ff8ef);border-radius:99em;padding:.5em 1.1em;box-shadow:0 0 1.2em rgba(46,230,214,.45);white-space:nowrap}
.mdemo .m-h2{font:800 .95em/1.2 Inter,sans-serif;text-shadow:-.05em 0 rgba(255,45,149,.6),.05em 0 rgba(46,230,214,.6)}
.mdemo .m-muted{font-size:.66em;line-height:1.45;color:var(--muted);margin-top:.3em}
.mdemo .m-cd{align-self:center;text-align:center}
.mdemo .m-cd b{display:inline-block;font:400 2.2em/1.1 'Share Tech Mono',monospace;letter-spacing:.08em;color:#39ff6a;text-shadow:0 0 .5em #39ff6a;background:#040404;border:.06em solid #333;border-radius:.3em;padding:.12em .4em}
.mdemo .m-cd small{display:block;font:400 .38em 'Press Start 2P',monospace;color:var(--muted);margin-top:.5em;letter-spacing:.06em}
.mdemo .m-rank{position:relative;display:flex;align-items:center;gap:.6em;background:var(--panel);border:.1em solid var(--line);border-radius:.7em;padding:.55em;transition:border-color .2s,box-shadow .2s,transform .15s}
.mdemo .m-rank.on{border-color:var(--yellow);box-shadow:0 0 .8em rgba(255,210,31,.25)}
.mdemo .m-rank.tap{transform:scale(.96)}
.mdemo .m-pos{width:2.3em;height:2.3em;flex:none;display:grid;place-items:center;border-radius:.6em;font:900 .8em Orbitron,sans-serif;background:#0a0618;border:.06em dashed var(--line2);color:var(--dim)}
.mdemo .m-rank.on .m-pos{background:linear-gradient(180deg,#ffe27a,#ff6a00);color:#2a0900;border:0}
.mdemo .m-av{width:2em;height:2em;flex:none;border-radius:50%;display:grid;place-items:center;font:800 .62em Orbitron,sans-serif;color:#1a0b2e;background:var(--c);box-shadow:0 0 0 .15em #150b2e,0 0 0 .22em var(--c)}
.mdemo .m-rank .m-av{width:3.2em;height:3.2em}
.mdemo .m-nm{font-weight:800;font-size:.75em}.mdemo .m-th{font-size:.55em;color:var(--muted);margin-top:.15em}
.mdemo .m-row{display:flex;gap:.5em;margin-top:.1em}
.mdemo .m-btn{flex:1;text-align:center;font:900 .7em Orbitron,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:.95em .5em;border-radius:.75em;color:#2a0900;background:linear-gradient(180deg,#ffe27a,#ffb300 45%,#ff6a00);border-bottom:.25em solid #7a1a00;transition:filter .3s,opacity .3s,transform .15s}
.mdemo .m-btn.off{filter:grayscale(1);opacity:.38}
.mdemo .m-btn.ghost{flex:.7;background:transparent;color:var(--txt);border:.12em solid var(--line2);border-bottom-width:.12em}
.mdemo .m-btn.tap{transform:translateY(.12em);border-bottom-width:.1em}
.mdemo .m-panel{position:relative;background:linear-gradient(180deg,var(--panel2),var(--panel));border:.06em solid var(--line2);border-radius:.8em;padding:.9em .8em .8em;overflow:hidden}
.mdemo .m-panel::before{content:"";position:absolute;left:0;right:0;top:0;height:.2em;background:linear-gradient(90deg,#ff2a00,var(--orange),var(--yellow),var(--magenta),var(--cyan))}
.mdemo .m-panel.glow{border-color:rgba(255,106,0,.6);box-shadow:0 0 1.8em rgba(255,106,0,.2)}
.mdemo .m-msg{text-align:center;padding:1.3em .8em}
.mdemo .m-msg .m-e{font-size:3em;line-height:1}
.mdemo .m-msg .m-h2{font-size:1.15em;margin-top:.5em}
.mdemo .m-msg p{font-size:.72em;line-height:1.45;margin-top:.5em}
.mdemo .m-prog{height:.45em;border-radius:99em;background:#0a0618;border:.06em solid var(--line2);margin-top:.7em;overflow:hidden}
.mdemo .m-prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--cyan),var(--yellow),var(--orange));transition:width .25s}
.mdemo .m-ritem{display:flex;align-items:center;gap:.5em;padding:.4em .3em;border-bottom:.06em dashed var(--line)}
.mdemo .m-ritem:last-child{border-bottom:0}
.mdemo .m-ritem .m-av{width:2.4em;height:2.4em;font-size:.55em}
.mdemo .m-ritem b{font-size:.66em}
.mdemo .m-faces{display:flex;justify-content:center;margin-top:.7em;min-height:1.6em}
.mdemo .m-faces .m-av{width:1.6em;height:1.6em;margin-left:-.35em;animation:mPop .35s ease-out}
@keyframes mPop{from{transform:scale(.2);opacity:0}to{transform:none;opacity:1}}
.mdemo .m-dest{text-align:center;border-color:rgba(255,106,0,.6);background:radial-gradient(circle at 50% 0%,rgba(255,106,0,.3),transparent 65%),linear-gradient(180deg,var(--panel2),var(--panel));box-shadow:0 0 2.2em rgba(255,106,0,.25)}
.mdemo .m-kick{font:400 .4em/1.6 'Press Start 2P',monospace;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
.mdemo .m-pol{width:8.4em;margin:.8em auto .3em;background:#f7f3e8;padding:.45em .45em 1.5em;transform:rotate(-3deg);box-shadow:0 .5em 1.2em rgba(0,0,0,.55);position:relative;animation:mDrop .7s cubic-bezier(.2,1.4,.4,1)}
@keyframes mDrop{from{transform:translateY(-3em) rotate(-14deg);opacity:0}to{transform:rotate(-3deg);opacity:1}}
.mdemo .m-photo{aspect-ratio:1;display:grid;place-items:center;background:radial-gradient(circle at 50% 110%,rgba(255,210,31,.5),transparent 55%),linear-gradient(180deg,#1b0a3e,#5a1a7a 45%,#ff2d95 75%,#ff6a00)}
.mdemo .m-photo .m-av{width:3.5em;height:3.5em;font-size:1.2em;box-shadow:0 0 0 .2em rgba(0,0,0,.25)}
.mdemo .m-cap{position:absolute;left:0;right:0;bottom:.35em;text-align:center;font:400 .7em 'Permanent Marker',cursive;color:#3a2a14}
.mdemo .m-pname{font:900 1.1em/1.15 Orbitron,sans-serif;margin-top:.4em}
.mdemo .m-mutual{display:inline-block;margin-top:.5em;font:400 .4em 'Press Start 2P',monospace;color:#2a0900;background:linear-gradient(180deg,#ffe27a,#ff6a00);padding:.8em 1.1em;border-radius:99em;animation:mGlow 1.2s ease-in-out infinite alternate}
@keyframes mGlow{to{box-shadow:0 0 1.5em rgba(255,210,31,.8)}}
.mdemo .m-dest .m-muted{margin-top:.8em}
.mdemo .m-toast{position:absolute;left:50%;bottom:1.4em;z-index:6;width:max-content;max-width:86%;transform:translate(-50%,1em);opacity:0;background:#0b0618;border:.1em solid var(--cyan);border-radius:.6em;padding:.6em .8em;font-size:.62em;transition:.25s;box-shadow:0 0 1.2em rgba(46,230,214,.3)}
.mdemo .m-toast.on{opacity:1;transform:translate(-50%,0)}
.mdemo .m-hand{position:absolute;z-index:7;left:0;top:0;font-size:1.9em;line-height:1;pointer-events:none;opacity:0;transition:transform .45s cubic-bezier(.4,0,.2,1),opacity .3s;filter:drop-shadow(0 .1em .2em rgba(0,0,0,.6))}
.mdemo .m-hand.on{opacity:1}
.mdemo .m-hand.press::after{content:"";position:absolute;left:.15em;top:-.05em;width:.6em;height:.6em;border-radius:50%;border:.08em solid #fff;animation:mRing .4s ease-out}
@keyframes mRing{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}
.mdemo .m-steps{max-width:32em;list-style:none;display:flex;flex-direction:column;gap:1em;counter-reset:s;padding:1.6em 1.8em;border-radius:1.3em;background:rgba(8,4,22,.86);border:.1em solid rgba(46,230,214,.3);box-shadow:0 1em 3em rgba(0,0,0,.5)}
.mdemo .m-steps li{counter-increment:s;display:flex;gap:.8em;align-items:flex-start;font:600 1.5em/1.35 Inter,sans-serif;color:rgba(255,243,224,.42);transition:color .35s,transform .35s}
.mdemo .m-steps li::before{content:counter(s);flex:none;width:1.7em;height:1.7em;border-radius:50%;display:grid;place-items:center;font:900 .75em Orbitron,sans-serif;color:var(--muted);border:.12em solid var(--line2);margin-top:.1em}
.mdemo .m-steps li.on{color:#fff;transform:translateX(.3em)}
.mdemo .m-steps li.on::before{background:var(--cyan);border-color:var(--cyan);color:#0b0618;box-shadow:0 0 1em rgba(46,230,214,.6)}
.mdemo .m-steps li.done::before{border-color:var(--cyan);color:var(--cyan)}
.mdemo .m-say{max-width:24em;min-height:3.2em;text-align:center;font:700 1.05em/1.4 Inter,sans-serif;color:#fff}
@media (prefers-reduced-motion:reduce){.mdemo *{transition:none!important;animation:none!important}}`;
    document.head.appendChild(st);
  }

  function html(opts = {}) {
    css();
    const lang = T[opts.lang] ? opts.lang : 'en', L = T[lang];
    const side = opts.big ? `<ol class="m-steps">${L.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : `<div class="m-say">${esc(L.steps[0])}</div>`;
    return `<div class="mdemo ${opts.small ? 'small' : opts.big ? 'big' : ''}" data-lang="${lang}">
      <div class="m-dev"><div class="m-scr"><div class="m-sky"></div><div class="m-sun"></div><div class="m-grid"></div><div class="m-island"></div>
        <div class="m-bar"><span>9:41</span><span>5G<i></i></span></div>
        <div class="m-app"></div><div class="m-toast"></div><div class="m-hand">👆</div></div></div>
      ${side}</div>`;
  }

  // as telas do app, com o mesmo desenho do celular de verdade
  const head = L => `<div class="m-head"><div class="m-logo"><b>BACK TO THE</b><span>FUTURE</span><i></i></div>
    <div class="m-hdr"><span class="m-lang"><u class="${L === T.es ? '' : 'on'}">PT</u><u class="${L === T.es ? 'on' : ''}">ES</u></span>${esc(L.me)}</div></div>`;
  const scrRank = L => `${head(L)}<div class="m-chip">${esc(L.here)}</div>
    <div><div class="m-h2">${esc(L.title)}</div><div class="m-muted">${esc(L.how)}</div></div>
    <div class="m-cd"><b class="m-clock">01:58</b><small>${esc(L.closes.toUpperCase())}</small></div>
    ${PEOPLE.map((p, i) => `<div class="m-rank" data-i="${i}"><div class="m-pos">—</div>${av(p)}<div><div class="m-nm">${esc(p.n)}</div><div class="m-th">${esc(L.trip(p.trip))} · ${esc(L.eras[p.trip - 1])} ${YEARS[p.trip - 1]}</div></div></div>`).join('')}
    <div class="m-row"><div class="m-btn ghost">${esc(L.redo)}</div><div class="m-btn off m-send">${esc(L.send)}</div></div>`;
  const scrSent = L => `${head(L)}<div class="m-panel glow m-msg"><div class="m-e">📡</div><div class="m-h2">${esc(L.sent)}</div>
      <p class="m-count">${esc(L.ranked(1, TOTAL))}</p><div class="m-prog"><i></i></div><div class="m-faces"></div></div>
    <div class="m-panel">${PEOPLE.slice().sort((a, b) => a.order - b.order).map(p => `<div class="m-ritem">${av(p)}<b>${p.order}º · ${esc(p.n)}</b></div>`).join('')}</div>`;
  const scrLocked = L => `${head(L)}<div class="m-panel glow m-msg"><div class="m-e">⏳</div><div class="m-h2">${esc(L.locked)}</div><p>${esc(L.lockedBody)}</p></div>`;
  const scrResult = L => `${head(L)}<div class="m-panel m-dest"><div class="m-kick">${esc(L.conn)}</div>
      <div class="m-pol"><div class="m-photo">${av(MATCH)}</div><div class="m-cap">${esc(first(MATCH.n))} · ${YEARS[MATCH.trip - 1]}</div></div>
      <div class="m-pname">${esc(MATCH.n)}</div><div class="m-mutual">${esc(L.mutual)}</div><div class="m-muted">${esc(L.coffee(first(MATCH.n)))}</div></div>`;

  function run(el) {
    const L = T[el.dataset.lang] || T.en, $ = s => el.querySelector(s), app = $('.m-app'), scr = $('.m-scr'), hand = $('.m-hand'), toast = $('.m-toast');
    const alive = () => el.isConnected;
    const wait = ms => new Promise(res => setTimeout(res, ms));
    const step = n => {
      el.querySelectorAll('.m-steps li').forEach((li, i) => { li.classList.toggle('on', i === n); li.classList.toggle('done', i < n); });
      const s = $('.m-say'); if (s && s.textContent !== L.steps[n]) s.textContent = L.steps[n];
    };
    const show = async (h, fade = true) => { if (fade) { app.classList.add('fade'); await wait(330); } app.innerHTML = h; app.classList.remove('fade'); };
    const say = async (msg, ms) => { toast.textContent = msg; toast.classList.add('on'); await wait(ms); toast.classList.remove('on'); };
    // a mão vai até o elemento (a conta desfaz qualquer escala aplicada por fora, como a entrada da cena no telão)
    const point = target => {
      const a = scr.getBoundingClientRect(), b = target.getBoundingClientRect(), k = scr.offsetWidth / (a.width || 1);
      hand.style.transform = `translate(${((b.left - a.left) + b.width * .62) * k}px,${((b.top - a.top) + b.height * .45) * k}px)`;
      hand.classList.add('on');
    };
    const tap = async target => { point(target); await wait(520); hand.classList.add('press'); target.classList.add('tap'); await wait(170); target.classList.remove('tap'); hand.classList.remove('press'); };
    let clockT = null;
    const clock = () => {
      let s = 118; clearInterval(clockT);
      clockT = setInterval(() => { const c = $('.m-clock'); if (!alive() || !c) return clearInterval(clockT); s = Math.max(0, s - 1); c.textContent = `0${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
    };

    (async () => {
      let firstLoop = true;
      while (alive()) {
        step(0); await show(scrRank(L), !firstLoop); firstLoop = false; clock();
        hand.classList.remove('on'); hand.style.transform = `translate(${scr.offsetWidth * .55}px,${scr.offsetHeight * .98}px)`;
        await wait(2600); if (!alive()) break;
        step(1);
        let n = 0;
        for (const p of PEOPLE.slice().sort((a, b) => a.order - b.order)) {
          const card = $(`.m-rank[data-i="${PEOPLE.indexOf(p)}"]`); if (!card) break;
          await tap(card); n++;
          card.classList.add('on'); card.querySelector('.m-pos').textContent = `${n}º`;
          await wait(420);
        }
        const send = $('.m-send'); if (!send || !alive()) break;
        send.classList.remove('off'); await wait(600);
        step(2); await tap(send); await wait(150); hand.classList.remove('on');
        say(L.toastSent, 1500); await wait(900);
        clearInterval(clockT);
        step(3); await show(scrSent(L));
        // as outras pessoas votando: o contador sobe até todo mundo
        for (let v = 1, f = 0; alive(); v = Math.min(TOTAL, v + 2 + Math.floor(Math.random() * 4))) {
          const c = $('.m-count'), bar = $('.m-prog i'), faces = $('.m-faces'); if (!c) break;
          c.textContent = L.ranked(v, TOTAL); bar.style.width = `${Math.round(100 * v / TOTAL)}%`;
          if (faces.children.length < 7) { faces.insertAdjacentHTML('beforeend', `<div class="m-av" style="--c:${FACES[f % FACES.length]}"></div>`); f++; }
          if (v === TOTAL) break;
          await wait(230);
        }
        await wait(1100);
        await show(scrLocked(L)); await wait(1900);
        step(4); await show(scrResult(L)); say(L.toastRes, 2600);
        await wait(6000);
      }
      clearInterval(clockT);
    })();
  }

  function mount(root) {
    (root || document).querySelectorAll('.mdemo:not([data-on])').forEach(el => { el.dataset.on = '1'; run(el); });
  }

  window.MatchDemo = { html, mount };
})();
