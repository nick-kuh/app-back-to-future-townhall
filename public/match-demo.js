/* Conexões · "como funciona o match": uma animação em loop que simula a votação no celular e o cálculo do match.
 * Usada no telão (em inglês) e nos celulares (português ou espanhol) na fase "howto", antes de o Doc abrir a votação.
 *   MatchDemo.html({ lang: 'en' | 'pt' | 'es', small, big })  → o HTML (big: no telão)
 *   MatchDemo.mount(root)                                 → começa a animação de cada .mdemo dentro de root (para sozinha quando sai da tela)
 */
(function () {
  const T = {
    en: {
      you: 'YOUR PHONE', send: 'Send ⚡', trip: n => `Trip ${n}`, trio: 'trio', board: 'THE MATCH', gave: 'you', got: 'them', mutual: '⚡ MUTUAL CONNECTION',
      ord: n => `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`, pts: '1st = 3 pts · 2nd = 2 · 3rd = 1 · 4th = 0',
      cap: [
        'Everyone you talked to shows up on your phone. In a trio, each person counts on their own.',
        'Tap in order: first, the person you connected with the most.',
        'Send it. Nobody else sees your order.',
        'Each position is worth points.',
        'Your points + their points: the highest total is your connection from the future.',
        'Bruno also put you 1st: it\'s a mutual connection!',
      ],
    },
    pt: {
      you: 'SEU CELULAR', send: 'Enviar ⚡', trip: n => `Viagem ${n}`, trio: 'trio', board: 'O MATCH', gave: 'você', got: 'ela', mutual: '⚡ CONEXÃO MÚTUA',
      ord: n => `${n}º`, pts: '1º = 3 pts · 2º = 2 · 3º = 1 · 4º = 0',
      cap: [
        'Todo mundo com quem você conversou aparece no celular. No trio, cada pessoa conta separado.',
        'Toque na ordem: primeiro quem mais combinou com você.',
        'Envie. Ninguém vê a sua ordem.',
        'Cada posição vale pontos.',
        'Seus pontos + os pontos que a pessoa te deu: a maior soma é a sua conexão do futuro.',
        'O Bruno também te colocou em 1º: conexão mútua!',
      ],
    },
    es: {
      you: 'TU CELULAR', send: 'Enviar ⚡', trip: n => `Viaje ${n}`, trio: 'trío', board: 'EL MATCH', gave: 'tú', got: 'ella', mutual: '⚡ CONEXIÓN MUTUA',
      ord: n => `${n}.º`, pts: '1.º = 3 pts · 2.º = 2 · 3.º = 1 · 4.º = 0',
      cap: [
        'Todas las personas con las que conversaste aparecen en el celular. En el trío, cada persona cuenta por separado.',
        'Toca en orden: primero quien más conectó contigo.',
        'Envía. Nadie ve tu orden.',
        'Cada posición vale puntos.',
        'Tus puntos + los que la persona te dio: la suma más alta es tu conexión del futuro.',
        '¡Bruno también te puso en 1.º: conexión mutua!',
      ],
    },
  };
  // as quatro pessoas do exemplo: três viagens, a terceira em trio. order = a ordem em que "você" toca; back = a posição que cada uma te deu
  const PEOPLE = [
    { n: 'Ana', c: '#ff6b9d', trip: 1, order: 2, back: 3 },
    { n: 'Bruno', c: '#2ee6d6', trip: 2, order: 1, back: 1 },
    { n: 'Carla', c: '#ffd21f', trip: 3, order: 4, back: 2, trio: true },
    { n: 'Diego', c: '#9b7bff', trip: 3, order: 3, back: 2, trio: true },
  ];
  const PTS = r => ({ 1: 3, 2: 2, 3: 1 })[r] || 0;
  // a linha do tempo (um passo a cada ~0,95 s): o que está marcado, a legenda e o que o placar mostra
  const STEPS = [
    { ranked: 0, cap: 0 }, { ranked: 0, cap: 0 },
    { ranked: 1, cap: 1 }, { ranked: 2, cap: 1 }, { ranked: 3, cap: 1 }, { ranked: 4, cap: 1 },
    { ranked: 4, cap: 2, send: true }, { ranked: 4, cap: 2, sent: true },
    { ranked: 4, cap: 3, sent: true, board: 0 },
    { ranked: 4, cap: 4, sent: true, board: 1 }, { ranked: 4, cap: 4, sent: true, board: 2 }, { ranked: 4, cap: 4, sent: true, board: 3 }, { ranked: 4, cap: 4, sent: true, board: 4 },
    { ranked: 4, cap: 5, sent: true, board: 4, win: true }, { ranked: 4, cap: 5, sent: true, board: 4, win: true }, { ranked: 4, cap: 5, sent: true, board: 4, win: true },
  ];
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

  function css() {
    if (document.getElementById('mdemoCss')) return;
    const st = document.createElement('style'); st.id = 'mdemoCss';
    st.textContent = `
.mdemo{--mc:#2ee6d6;display:flex;gap:2.2em;align-items:center;justify-content:center;font-size:clamp(11px,1.15vw,22px);margin:1.2em auto 0;max-width:62em;text-align:left}
.mdemo.small{font-size:12px;gap:1em;flex-direction:column;margin-top:.6em}
.mdemo.big{font-size:clamp(14px,1.55vw,30px);max-width:none;gap:3em;margin-top:.4em}
.mdemo.big .md-right{max-width:30em;padding:1.1em 1.3em;border-radius:1.2em;background:rgba(8,4,22,.82);border:.1em solid rgba(46,230,214,.3)}
.mdemo .md-phone{width:17em;flex:none;border:.18em solid rgba(255,255,255,.25);border-radius:1.8em;padding:1.1em .9em 1em;background:linear-gradient(180deg,rgba(18,10,40,.95),rgba(8,4,22,.95));box-shadow:0 0 2.4em rgba(46,230,214,.18)}
.mdemo.small .md-phone{width:min(19em,100%)}
.mdemo .md-k{font:900 .62em/1 Orbitron,system-ui,sans-serif;letter-spacing:.18em;color:#bcaee0;text-align:center;margin-bottom:.8em}
.mdemo .md-card{position:relative;display:flex;align-items:center;gap:.7em;padding:.55em .7em;margin:.42em 0;border-radius:.8em;border:.1em solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);transition:border-color .3s,background .3s,transform .25s}
.mdemo .md-card.on{border-color:var(--mc);background:rgba(46,230,214,.12)}
.mdemo .md-card.tap{transform:scale(.95)}
.mdemo .md-card.tap::after{content:"👆";position:absolute;right:.4em;bottom:-.35em;font-size:1.5em;animation:mdTap .5s ease-out}
@keyframes mdTap{from{transform:translateY(.6em);opacity:0}to{transform:none;opacity:1}}
.mdemo .md-pos{width:2.3em;text-align:center;font:900 1em/1 Orbitron,system-ui,sans-serif;color:rgba(255,255,255,.35)}
.mdemo .md-card.on .md-pos{color:var(--mc)}
.mdemo .md-av{width:2.2em;height:2.2em;border-radius:50%;display:grid;place-items:center;font-weight:900;color:#140a2a;background:var(--c)}
.mdemo .md-nm{font-weight:800;color:#fff}.mdemo .md-th{font-size:.72em;color:#bcaee0}
.mdemo .md-send{margin-top:.7em;text-align:center;padding:.55em;border-radius:.8em;background:rgba(255,255,255,.08);color:rgba(255,255,255,.4);font-weight:900;transition:all .3s}
.mdemo .md-send.ready{background:var(--mc);color:#140a2a}
.mdemo .md-send.press{transform:scale(.94);box-shadow:0 0 1.6em var(--mc)}
.mdemo .md-send.sent{background:rgba(46,230,214,.18);color:var(--mc)}
.mdemo .md-right{flex:1;min-width:0}
.mdemo.small .md-right{width:100%}
.mdemo .md-cap{min-height:3.4em;font-size:1.15em;line-height:1.35;color:#fff;font-weight:700;transition:opacity .3s}
.mdemo.small .md-cap{min-height:4.2em;text-align:center;font-size:1.05em}
.mdemo .md-board{margin-top:.8em;opacity:0;transition:opacity .4s}
.mdemo .md-board.on{opacity:1}
.mdemo .md-legend{font:700 .78em/1.4 system-ui,sans-serif;color:#ffd21f;margin-bottom:.5em}
.mdemo .md-row{display:flex;align-items:center;gap:.6em;padding:.38em .6em;margin:.28em 0;border-radius:.6em;background:rgba(255,255,255,.04);opacity:0;transform:translateX(-.6em);transition:all .35s}
.mdemo .md-row.on{opacity:1;transform:none}
.mdemo .md-row .md-av{width:1.8em;height:1.8em;font-size:.85em}
.mdemo .md-row .md-sum{margin-left:auto;font:900 .95em/1 Orbitron,system-ui,sans-serif;color:#fff;white-space:nowrap}
.mdemo .md-row .md-sum small{font:600 .72em/1 system-ui,sans-serif;color:#bcaee0;margin-right:.4em}
.mdemo .md-row.win{background:rgba(255,210,31,.16);box-shadow:0 0 0 .12em #ffd21f inset}
.mdemo .md-mutual{margin-top:.6em;text-align:center;font:900 1.1em/1 Orbitron,system-ui,sans-serif;color:#ffd21f;letter-spacing:.06em;opacity:0;transform:scale(.8);transition:all .4s}
.mdemo .md-mutual.on{opacity:1;transform:none;text-shadow:0 0 1em rgba(255,210,31,.7)}
@media (prefers-reduced-motion:reduce){.mdemo *{transition:none!important;animation:none!important}}`;
    document.head.appendChild(st);
  }

  function html(opts = {}) {
    css();
    const L = T[opts.lang] || T.en;
    const card = p => `<div class="md-card" data-n="${esc(p.n)}"><div class="md-pos">—</div><div class="md-av" style="--c:${p.c}">${esc(p.n[0])}</div><div><div class="md-nm">${esc(p.n)}</div><div class="md-th">${esc(L.trip(p.trip))}${p.trio ? ` · ${esc(L.trio)}` : ''}</div></div></div>`;
    // o placar na ordem do resultado: Bruno 6, Ana 3, Diego 3, Carla 2
    const rows = PEOPLE.map(p => ({ p, mine: PTS(p.order), theirs: PTS(p.back) })).sort((a, b) => (b.mine + b.theirs) - (a.mine + a.theirs) || b.theirs - a.theirs);
    return `<div class="mdemo ${opts.small ? 'small' : opts.big ? 'big' : ''}" data-lang="${esc(opts.lang || 'en')}">
      <div class="md-phone"><div class="md-k">${esc(L.you)}</div>${PEOPLE.map(card).join('')}<div class="md-send">${esc(L.send)}</div></div>
      <div class="md-right"><div class="md-cap">${esc(L.cap[0])}</div>
        <div class="md-board"><div class="md-k" style="text-align:left">${esc(L.board)}</div><div class="md-legend">${esc(L.pts)}</div>
          ${rows.map((r, i) => `<div class="md-row" data-i="${i}" data-n="${esc(r.p.n)}"><div class="md-av" style="--c:${r.p.c}">${esc(r.p.n[0])}</div><b>${esc(r.p.n)}</b><span class="md-sum"><small>${esc(L.gave)} ${r.mine} + ${esc(L.got)} ${r.theirs}</small>= ${r.mine + r.theirs}</span></div>`).join('')}
          <div class="md-mutual">${esc(L.mutual)}</div></div></div></div>`;
  }

  function paint(el, i) {
    const s = STEPS[i % STEPS.length], L = T[el.dataset.lang] || T.en;
    const byOrder = PEOPLE.slice().sort((a, b) => a.order - b.order);
    el.querySelectorAll('.md-card').forEach(card => {
      const p = PEOPLE.find(x => x.n === card.dataset.n), on = p.order <= s.ranked;
      card.classList.toggle('on', on);
      card.querySelector('.md-pos').textContent = on ? L.ord(p.order) : '—';
      card.classList.toggle('tap', s.ranked > 0 && byOrder[s.ranked - 1] === p && STEPS[(i - 1 + STEPS.length) % STEPS.length].ranked < s.ranked);
    });
    const send = el.querySelector('.md-send');
    send.classList.toggle('ready', s.ranked === PEOPLE.length && !s.sent);
    send.classList.toggle('press', !!s.send);
    send.classList.toggle('sent', !!s.sent);
    send.textContent = s.sent ? '✓' : L.send;
    const cap = el.querySelector('.md-cap'); if (cap.textContent !== L.cap[s.cap]) cap.textContent = L.cap[s.cap];
    el.querySelector('.md-board').classList.toggle('on', s.board !== undefined);
    el.querySelectorAll('.md-row').forEach(r => { r.classList.toggle('on', s.board !== undefined && +r.dataset.i < s.board); r.classList.toggle('win', !!s.win && +r.dataset.i === 0); });
    el.querySelector('.md-mutual').classList.toggle('on', !!s.win);
  }

  function mount(root) {
    (root || document).querySelectorAll('.mdemo:not([data-on])').forEach(el => {
      el.dataset.on = '1';
      let i = 0; paint(el, 0);
      const t = setInterval(() => { if (!el.isConnected) return clearInterval(t); paint(el, ++i); }, 950);
    });
  }

  window.MatchDemo = { html, mount };
})();
