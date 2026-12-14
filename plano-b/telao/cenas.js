/* Plano B: cópia de public/cenas.js (endereços ajustados pelo scripts/plano-b/montar.js) */
/* ===== Cenas do deck do townhall no telão =====
 * O conteúdo do deck "CDIO HC + BPC · 2026 Townhall" (agenda v18), em INGLÊS (como no deck) e com a cara do app:
 * vídeo de abertura, boas-vindas, nuvem de palavras (duas perguntas), plano de voo, Estratégia 2026, almanaque 2026, reconhecimento
 * (prêmios), intervalo, Visão 2027 (a estratégia, no arquivo original), o roteiro da viagem e o encerramento do Sucesso
 * (slides 7 e 8, os dois vídeos e a nuvem do Look Ahead) e 88 MPH.
 * O telão segue o estado do servidor: quem comanda é o Painel do Doc (server/cenas.js guarda conteúdo e estado).
 *   Cenas.html(state) → HTML da cena · Cenas.mount(el, state, hooks) · Cenas.update(state) · Cenas.unmount()
 *   Cenas.tick() (a cada 0,5 s) · Cenas.pulse(p) (carga do Flux Capacitor) · Cenas.calm(state) · Cenas.info(state)
 *   Cenas.videos() → quais vídeos (abertura, recado dos stakeholders, casos do How AI Helped Us) já estão carregados neste telão
 */
window.Cenas = (() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fire = (s, format = esc) => String(s ?? '').split(/\*([^*]+)\*/g)
    .map((part, i) => i % 2 ? `<span class="fire">${format(part)}</span>` : format(part)).join(''); // *palavras* em destaque
  const plain = s => String(s ?? '').replace(/\*/g, '');
  const ini = n => String(n || '?').replace('&', ' ').trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const pad = n => String(n).padStart(2, '0');
  const fmt = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  const ACT_C = ['var(--cyan)', 'var(--orange)', 'var(--yellow)', 'var(--green)'];
  const TIPO_C = { E: 'var(--green)', M: 'var(--cyan)', R: 'var(--yellow)', C: '#b08cff' };
  const ICO = { i: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', c: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c1-3.5 3.5-5 6-5s5 1.5 6 5M10 20c1-3.5 3.5-5 6-5s5 1.5 6 5"/>',
    b: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>', f: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' };
  // a DeLorean do deck (desenho simples, de perfil): só entra na linha do tempo do almanaque se o carro 3D não puder ser desenhado
  const CAR = `<g transform="translate(340 0) scale(-1 1)"><path d="M10 72 L28 52 L120 44 L168 18 L236 16 L292 40 L328 48 L332 74 L10 78Z" fill="#a9b1bd" stroke="#3a3f4a" stroke-width="1.5"/><path d="M176 24 L232 22 L270 42 L160 44Z" fill="#1b2433" stroke="#3a3f4a"/>
    <rect x="44" y="58" width="260" height="3" fill="#59606c"/><path d="M300 54 h28 v8 h-28z" fill="#ff3b5c" opacity=".8"/><path d="M12 58 h20 v6 h-20z" fill="#fff3c4"/>
    <circle cx="80" cy="80" r="18" fill="#15181e"/><circle cx="80" cy="80" r="9" fill="#9aa2ad"/><circle cx="262" cy="80" r="19" fill="#15181e"/><circle cx="262" cy="80" r="9" fill="#9aa2ad"/></g>`;
  const FLUX = '<div class="flux"><i></i><i></i><i></i><b></b></div>';
  // rosto de quem aparece na cena: a foto de perfil (até duas, para duplas como "Giovana & Lucas") ou as iniciais
  const faces = x => x && x.boneco ? `<div class="bon"><img src="${esc(x.boneco)}" alt=""></div>` : facesApp(x);
  const facesApp = x => { const f = (x && x.fotos) || []; return f.length ? `<div class="avs">${f.map(u => `<div class="av foto">${f.length === 1 ? esc(ini(x.nome)) : ''}<img src="${esc(u)}" alt=""></div>`).join('')}</div>` : `<div class="av">${esc(ini(x && x.nome))}</div>`; };
  document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList.contains('av')) { t.parentNode.classList.remove('foto'); t.remove(); } }, true);

  /* Vídeos (abertura, stakeholders, casos): o arquivo arrastado para a tela fica guardado NESTE navegador (IndexedDB). Recarregar a
   * página, fechar o telão ou trocar de cena não perde o vídeo: ele só sai se outro for arrastado ou em "remover". */
  const Vid = (() => {
    const mem = {}, has = {};
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('bttf-telao', 1); r.onupgradeneeded = () => r.result.createObjectStore('videos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('videos', mode), q = fn(t.objectStore('videos')); t.oncomplete = () => { db.close(); res(q && q.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; }); };
    // Ler as chaves informa o painel sem abrir os arquivos de vídeo.
    const inventory = tx('readonly', o => o.getAllKeys()).then(keys => {
      for (const key of keys) if (!(key in has)) has[key] = true;
    }).catch(() => {});
    return {
      has,
      saveOpening(record) { return tx('readwrite', o => o.put(record, 'sucesso-opening')); },
      async available(k) { await inventory; return !!has[k]; },
      async get(k) {
        if (mem[k]) return mem[k];
        try { return await tx('readonly', o => o.get(k)) || null; } catch { return null; }
      },
      async set(k, f) {
        mem[k] = f; has[k] = true;
        try {
          await tx('readwrite', o => o.put(f, k));
          if (mem[k] === f) delete mem[k];
          return true;
        } catch { return false; } // quota esgotada: ainda pode tocar nesta sessão
      },
      async del(k) { delete mem[k]; has[k] = false; try { await tx('readwrite', o => o.delete(k)); } catch { /* segue */ } },
    };
  })();
  function releaseVideo(v) {
    if (!v?.hasAttribute('src')) return;
    v.pause();
    v.removeAttribute('src');
    v.load();
  }
  const isVideo = f => !!f && /^video\//.test(f.type || 'video/');
  const mb = f => (f && f.size ? ` · ${f.size >= 1048576 ? (f.size / 1048576).toFixed(0) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB'}` : '');

  // Uma cópia completa da abertura do Sucesso no próprio telão. A chave fixa substitui
  // a edição anterior no IndexedDB. Só mantemos uma URL de reprodução durante o bloco.
  let opening = null;
  async function prepareOpening(url, mayStart, notify) {
    if (opening?.url === url) {
      if (!mayStart && opening.pending) opening.controller.abort();
      if (!mayStart || !opening.controller.signal.aborted || opening.local) return;
    }
    opening?.controller.abort();
    if (opening?.local) {
      URL.revokeObjectURL(opening.local);
      queueMicrotask(notify);
    }
    opening = null;
    if (!url || !mayStart) return;
    const entry = opening = { url, controller: new AbortController(), pending: true, local: null };
    const options = { signal: entry.controller.signal, cache: 'no-cache' };
    try {
      const address = new URL(url, location.href);
      if (address.origin !== location.origin) return;
      const meta = await fetch(address, { ...options, method: 'HEAD' });
      const size = Number(meta.headers.get('Content-Length')), tag = meta.headers.get('ETag');
      if (!meta.ok || !tag || size <= 0 || size > 128 * 1024 * 1024 || !meta.headers.get('Content-Type')?.startsWith('video/')) return;
      const version = JSON.stringify([address.href, tag, size]);
      const cached = await Vid.get('sucesso-opening');
      if (entry !== opening || options.signal.aborted) return;
      let file = cached?.version === version && cached.file?.size === size ? cached.file : null;
      if (!file) {
        const res = await fetch(address, options);
        if (!res.ok || Number(res.headers.get('Content-Length')) !== size || res.headers.get('ETag') !== tag) return;
        file = await res.blob();
        if (entry !== opening || options.signal.aborted || file.size !== size) return;
        // A cópia já pode tocar enquanto o navegador termina a gravação em disco.
        Vid.saveOpening({ version, file }).catch(() => {});
      }
      if (entry === opening) entry.local = URL.createObjectURL(file);
    } catch { /* URL externa, falta de espaço ou falha de rede: o player ainda pode usar o endereço original */ }
    finally { entry.pending = false; if (entry === opening) queueMicrotask(notify); }
  }
  let root = null, st = null, kind = null, hooks = {}, timers = [], L = {}, sig = '', offset = 0;
  const now = () => Date.now() + offset;
  const later = (ms, fn) => { const t = setTimeout(fn, Math.max(0, ms)); timers.push(t); return t; };
  const every = (ms, fn) => { const t = setInterval(fn, ms); timers.push(t); return t; };
  const sfx = (...a) => { if (window.Trilha) Trilha.sfx(...a); };
  const flash = () => { if (hooks.flash) hooks.flash(); };
  const cena = () => (st && st.cena) || null;

  /* ---------- peças ---------- */
  const head = (c, kick, format = esc) => `<div class="cn-head">${c.ato ? `<span class="cn-act" style="--c:${ACT_C[c.ato.k]}">${esc(c.ato.n)}</span>` : ''}<span class="cn-kick">${format(String(kick || c.kicker || '').toUpperCase())}</span></div>`;
  const chip = (html, c) => `<span class="cn-chip" ${c ? `style="--c:${c}"` : ''}><i></i>${html}</span>`;
  const strip = t => (t ? `<div class="cn-strip">${esc(t)}</div>` : '');
  // quem conduz o bloco: placas com a foto de perfil e o nome (vêm do servidor, em c.hosts)
  const hostsRow = (c, cls = '', label = 'WITH') => { const h = (c && c.hosts) || []; return h.length ? `<div class="hosts ${cls}">${label ? `<small>${label}</small>` : ''}${h.map(x => `<div class="host"><div class="av ${x.foto ? 'foto' : ''}">${esc(ini(x.nome))}${x.foto ? `<img src="${esc(x.foto)}" alt="">` : ''}</div><b>${esc(x.nome)}</b></div>`).join('')}</div>` : ''; };
  const who = c => `<div class="cn-chips">${c.quem ? chip(`With <b>${esc(c.quem)}</b>`, c.ato ? ACT_C[c.ato.k] : '') : ''}</div>`; // (sem os minutos do bloco)
  // Capa de bloco: o ato, o nome do bloco em letras do logo, a frase e quem conduz (placas com a foto), com a DeLorean na estrada
  const cover = (c, { title, sub = '', subHtml = '', label = 'WITH', note = '' }) => `<div class="cv"><div class="cv-txt">${head(c)}<i class="cv-arrow"></i>
      <h1 class="cv-title ${plain(title).length > 22 ? 'long' : ''}"><span class="bttf">${esc(plain(title))}</span></h1>
      ${sub ? `<p class="cv-sub">${esc(sub)}</p>` : ''}${subHtml}${hostsRow(c, 'stack cv-hosts', label)}${note ? `<div class="cv-note">${note}</div>` : ''}</div>
    <div class="carbox cv-car"><canvas class="car3d" data-car></canvas></div></div>`;
  function coverLive(first) { // a DeLorean da capa fica carregada e soltando faíscas
    if (!first) return;
    later(250, () => sfx('whoosh')); later(650, () => sfx('reveal'));
    const hero = () => (hooks.car ? hooks.car() : null);
    later(300, () => { const h = hero(); if (h && h.setEnergy) h.setEnergy(.6); });
    every(1300, () => { const h = hero(); if (h && h.spark && !document.hidden) h.spark(); });
  }
  function qrBox() {
    const url = (window.PLANO_B_ORIGEM || location.origin) + '/'; let svg = '';
    try { const q = qrcode(0, 'M'); q.addData(url); q.make(); svg = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch { svg = ''; }
    return `<div class="cn-qr">${svg ? `<div class="qr">${svg}</div>` : ''}<small>OPEN THE APP ON YOUR PHONE</small><b>${esc(url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</b></div>`;
  }
  function typeTo(el, text, ms = 45) { if (!el) return; let i = 0; el.textContent = ''; const iv = every(ms, () => { el.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(iv); }); }
  function scramble(el, text, ms = 600) {
    if (!el) return; let n = 0; const ch = 'ABCDEFGHJKLMNOPRSTUVXYZ0123456789';
    const iv = every(30, () => { el.textContent = [...text].map((c, k) => (k < n || c === ' ' ? c : ch[Math.floor(Math.random() * ch.length)])).join(''); n += text.length / (ms / 30); if (n >= text.length) { clearInterval(iv); el.textContent = text; } });
  }
  // confete (o mesmo do deck), num canvas por cima da cena
  function confetti(n = 200, ox = .5, oy = .48) {
    let cv = $('#cnConfetti');
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'cnConfetti'; cv.className = 'cn-confetti'; document.body.appendChild(cv); }
    const W = cv.width = innerWidth, H = cv.height = innerHeight, x = cv.getContext('2d'), P = [], k0 = W / 1600;
    for (let i = 0; i < n; i++) P.push({ x: ox * W, y: oy * H, vx: (Math.random() - .5) * 30 * k0, vy: (Math.random() * -24 - 4) * k0, s: (Math.random() * 9 + 4) * k0, c: ['#ffd21f', '#ff6a00', '#2ee6d6', '#ff2d95', '#fff', '#39ff6a'][i % 6], r: Math.random() * 6 });
    let k = 0; const run = ++confetti.run;
    (function a() {
      x.clearRect(0, 0, W, H);
      if (run !== confetti.run || !cv.isConnected) return;
      for (const p of P) { p.x += p.vx; p.y += p.vy; p.vy += .6 * k0; p.vx *= .985; p.r += .2; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
      if (k++ < 150) requestAnimationFrame(a); else x.clearRect(0, 0, W, H);
    })();
  }
  confetti.run = 0;

  /* ================= VÍDEO DE ABERTURA =================
   * Antes de tocar, o telão mostra o cartão do evento. O vídeo vem do endereço configurado no painel ou do arquivo
   * arrastado para esta tela (fica guardado neste navegador). O Doc toca, pausa e recomeça pelo painel; no fim, o telão
   * avisa o painel e volta para o cartão. */
  function vAbertura(c) {
    return `<div class="ab-card" id="abCard">${FLUX}${head(c)}<h1 class="ab-title"><span class="bttf">${esc(plain(c.titulo))}</span></h1><p class="cn-sub">${esc(c.sub)}</p>
        <div class="ab-hint" id="abHint"></div></div>
      <video class="ab-video" id="abVideo" playsinline preload="auto"></video>
      <input type="file" id="abFile" accept="video/*" hidden>`;
  }
  function mAbertura(c, first) {
    const v = $('#abVideo'), hint = $('#abHint'), l = c.live || {}; if (!v) return;
    const has = () => !!v.getAttribute('src');
    const paint = () => { // o que quem opera o telão vê no cartão (some quando o vídeo está tocando)
      const f = L.abFile;
      hint.innerHTML = has() ? `<b>🎬 OPENING VIDEO READY</b><small>${f ? `${esc(f.name || 'video')}${mb(f)} · ${L.abSaved === false ? 'loaded for now, but this browser could not save it: keep this page open' : 'saved in this browser'} · <a href="#" id="abDel">remove</a>` : 'from the address set in the control panel'}</small>${L.abBlocked ? '<em>CLICK THE SCREEN TO START THE VIDEO</em>' : ''}`
        : '<b>DRAG &amp; DROP THE OPENING VIDEO HERE</b><small>or click anywhere to choose the file · it stays saved in this browser</small>';
      const del = $('#abDel'); if (del) del.onclick = e => { e.preventDefault(); e.stopPropagation(); Vid.del('abertura').then(() => { L.abFile = null; v.removeAttribute('src'); v.load(); paint(); hooks.report && hooks.report(); }); };
    };
    const full = on => { root.classList.toggle('playing', on); document.body.classList.toggle('ab-playing', on); }; // em tela cheia: sem o relógio e as linhas de TV por cima
    const play = () => {
      if (!has()) return;
      full(true);
      v.play().catch(e => {
        if (e.name === 'AbortError' || !v.isConnected || !cena()?.live.play) return;
        L.abBlocked = true;
        full(false);
        paint();
      });
    };
    const apply = () => {
      const cur = cena(); if (!cur || cur.kind !== 'abertura') return; const s = cur.live || {};
      if (L.abAt !== s.at) { L.abAt = s.at; try { v.currentTime = 0; } catch { /* ainda carregando */ } }
      if (s.play && has()) play(); else { v.pause(); full(false); }
    };
    if (first) {
      L.abAt = l.at; L.abBlocked = false; L.abFile = null;
      const load = f => { if (!isVideo(f)) return; if (L.vurl) URL.revokeObjectURL(L.vurl); L.vurl = URL.createObjectURL(f); L.abFile = f; v.src = L.vurl; paint(); apply(); };
      const pick = f => { if (!isVideo(f)) return; load(f); Vid.set('abertura', f).then(ok => { L.abSaved = ok; paint(); if (hooks.report) hooks.report(); }); }; // se o navegador não conseguir guardar (arquivo grande demais), o telão avisa
      ['dragenter', 'dragover'].forEach(t => root.addEventListener(t, e => { e.preventDefault(); root.classList.add('drag'); }));
      ['dragleave', 'drop'].forEach(t => root.addEventListener(t, () => root.classList.remove('drag')));
      root.addEventListener('drop', e => { e.preventDefault(); pick(e.dataTransfer.files[0]); });
      $('#abFile').addEventListener('change', e => pick(e.target.files[0]));
      root.addEventListener('click', () => { if (L.abBlocked) { L.abBlocked = false; paint(); return apply(); } if (!has()) $('#abFile').click(); });
      v.addEventListener('play', () => hooks.duck && hooks.duck(true));
      ['pause', 'ended'].forEach(t => v.addEventListener(t, () => hooks.duck && hooks.duck(false)));
      v.addEventListener('ended', () => { full(false); if (hooks.emit) hooks.emit('cena:fim', { kind: 'abertura' }); });
      v.addEventListener('error', () => { if (has() && !L.abFile) { hint.innerHTML = '<b>THE VIDEO ADDRESS DID NOT LOAD</b><small>drag &amp; drop the file here instead</small>'; full(false); } });
      if (c.video) { v.src = c.video; paint(); apply(); }
      else { paint(); Vid.get('abertura').then(f => { if (f && v.isConnected && !has()) load(f); }); }
      return;
    }
    apply();
  }

  /* ================= PLANO DE VOO ================= */
  function vAgenda(c) {
    return `<div class="cn-top"><div>${head(c)}<h1 class="cn-h1">${fire(c.titulo)}</h1></div>
        <div class="cn-meta">${[['DATE', c.data], ['ACTS', c.atos.length]].map(([l, v]) => `<div class="tcbox"><b>${esc(v)}</b><span>${l}</span></div>`).join('')}</div></div>
      <div class="ag-bar" aria-hidden="true">${c.itens.map(x => `<i style="--c:${ACT_C[x.ato - 1]}"></i>`).join('')}</div>
      <div class="ag-acts">${c.atos.map((a, k) => `<div class="ag-act" style="--c:${ACT_C[k]}"><div class="n">${esc(a.n)}<span class="mn">${a.min} MIN</span></div><h3>${esc(a.nome)}</h3>
        ${c.itens.map((x, i) => (x.ato === k + 1 ? `<div class="ag-it" data-i="${i}"><b><span>${esc(x.t)}${x.fone ? '&nbsp;<i class="fone" title="On your phone">📱</i>' : ''}</span>${x.min ? `<em class="mn">${x.min} min</em>` : ''}</b><small>${esc(x.d)}</small></div>` : '')).join('')}</div>`).join('')}</div>
      <div class="ag-note">📱 = happens on your phone, in the app</div>`;
  }
  // Nenhum item fica marcado como "no ar": um destaque suave passeia por todos, um de cada vez, do começo ao fim do dia
  function mAgenda(c, first) {
    if (!first) return;
    sfx('whoosh'); later(400, () => sfx('reveal'));
    const its = $$('.cn-agenda .ag-it'), bar = $$('.cn-agenda .ag-bar i'); if (!its.length) return;
    let i = -1; const step = () => { i = (i + 1) % its.length; its.forEach((el, k) => el.classList.toggle('sp', +el.dataset.i === i)); bar.forEach((el, k) => el.classList.toggle('sp', k === i)); };
    later(900, step); every(2600, step);
  }

  /* ================= BOAS-VINDAS ================= */
  function mBoasvindas(c, first) { // as palavras entram uma a uma (.3 s + .11 s cada, como no CSS): uma tecla por palavra e a revelação no fim
    if (!first) return;
    const n = document.querySelectorAll('.bv-quote .w').length;
    for (let i = 0; i < n; i++) later(300 + i * 110, () => sfx('key', i));
    later(300 + n * 110 + 250, () => sfx('reveal'));
  }
  function vBoasvindas(c) {
    let on = false, i = 0;
    const words = String(c.frase || '').split(/\s+/).filter(Boolean).map(w => { // palavra por palavra, com as *destacadas* em chamas
      const open = w.startsWith('*'), close = /\*[.,;:!?…]*$/.test(w); if (open) on = true;
      const html = `<span class="w ${on ? 'fire' : ''}" style="--i:${i++}">${esc(w.replace(/\*/g, ''))}</span>`; if (close) on = false; return html;
    }).join(' ');
    return `${head(c)}<div class="bv-quote">${words}</div>
      <div class="bv-people">${(c.pessoas || []).map(p => `<div class="cn-person">${faces(p)}<div><b>${esc(p.nome)}</b></div></div>`).join('')}</div>
      ${strip(c.faixa)}`;
  }

  /* ================= NUVEM DE PALAVRAS · DUAS PERGUNTAS =================
   * Logo depois das boas-vindas: os celulares mostram as duas perguntas (texto livre) e cada uma forma a sua nuvem no telão.
   * No painel o Doc pode dar destaque a uma pergunta por vez (foco). */
  function vNuvem(c) {
    const q = c.perguntas || [];
    return `<div class="cn-top nv-top"><div>${head(c)}<h1 class="cn-h1">${fire(q.length === 1 ? q[0] : c.titulo)}</h1></div>
        <div class="nv-side"><div class="nv-call"><span>📱</span><div><b>NOT ANSWERED YET?</b><small>answer now on your phone · it goes straight to the cloud</small></div></div>
          <div class="nv-n"><b id="nvCount">0</b><small>ANSWERS</small></div></div></div>
      <div class="nv-grid" id="nvGrid" data-foco="0">${q.map((t, i) => `<div class="nv-box ${q.length === 1 ? 'solo' : ''}" data-i="${i + 1}" style="--c:${i ? 'var(--orange)' : 'var(--cyan)'}">
        ${q.length === 1 ? '' : `<div class="nv-q"><b>${i + 1}</b><span>${esc(t)}</span></div>`}<canvas id="nvC${i}"></canvas></div>`).join('')}</div>`; // com uma pergunta só, ela é o título e a nuvem ocupa a tela
  }
  const soloCloud = { scale: 2.1, wide: true, radius: .4, cy: .47 };
  function mNuvem(c, first) {
    const w = (st && st.words) || { clouds: [[]], count: 0 }, foco = (c.live && c.live.foco) || 0, grid = $('#nvGrid'), solo = (c.perguntas || []).length === 1; if (!grid) return;
    if (first) L.nv = [0, 1].map(i => (window.NuvemDePalavras && $('#nvC' + i) ? new NuvemDePalavras($('#nvC' + i), { ...(solo ? soloCloud : { scale: 1.5, wide: true, radius: .33, cy: .5 }), empty: 'WAITING FOR THE FIRST ANSWERS…' }) : null));
    (L.nv || []).forEach((n, i) => { if (n) n.sync((w.clouds && w.clouds[i]) || []); });
    const n = $('#nvCount'); if (n) n.textContent = w.count;
    if (!first && w.count > (L.nvCount || 0)) sfx('blip');
    if (grid.dataset.foco !== String(foco)) { grid.dataset.foco = foco; if (!first) sfx('reveal'); }
    L.nvCount = w.count;
  }

  /* ================= ESTRATÉGIA 2026 =================
   * O plano estratégico LATAM GDT 2026 no visual do filme: o destino (Desire at Scale) em cima, os três motores do meio
   * (Growth, Operational Effectiveness, Net Productivity) e a estrada (Governance & Culture) embaixo. No painel o Doc pode
   * dar destaque a uma parte por vez. */
  const P26_C = { topo: '#ff4fa3', p1: 'var(--green)', p2: 'var(--cyan)', p3: 'var(--orange)', base: 'var(--yellow)' };
  function vPlano26(c) {
    const item = x => `<li><b>${esc(x.t)}</b>${x.d ? `<span>${esc(x.d)}</span>` : ''}</li>`;
    const band = (k, n, tag) => { const p = c[k] || { itens: [] }; return `<section class="p26-band" data-p="${n}" style="--c:${P26_C[k]};--i:${n - 1}">
        <div class="p26-bh"><small>${tag}</small><h3>${esc(p.t)}</h3>${p.s ? `<em>${esc(p.s)}</em>` : ''}</div><ul class="p26-row n${Math.min(4, p.itens.length)}">${p.itens.map(item).join('')}</ul></section>`; };
    const col = (k, n) => { const p = c[k] || { itens: [] }; return `<section class="p26-col ${p.itens.length > 6 ? 'cmp' : ''}" data-p="${n}" style="--c:${P26_C[k]};--i:${n - 1}">
        <div class="p26-ch"><i>0${n - 1}</i><div><small>ENGINE 0${n - 1}</small><h3>${esc(p.t)}</h3>${p.s ? `<em>${esc(p.s)}</em>` : ''}</div></div><ul>${p.itens.map(item).join('')}</ul></section>`; };
    return `<div class="cn-top p26-top"><div>${head(c)}<h1 class="cn-h1">${fire(c.titulo)}</h1></div>
        <div class="p26-leads">${(c.lideres || []).map(x => `<div class="cn-person">${faces(x)}<div><b>${esc(x.nome)}</b><small>${esc(x.papel)}</small></div></div>`).join('')}</div></div>
      <div class="p26" id="p26" data-foco="0">${band('topo', 1, 'DESTINATION')}<div class="p26-cols">${col('p1', 2)}${col('p2', 3)}${col('p3', 4)}</div>${band('base', 5, 'THE ROAD')}</div>`;
  }
  function mPlano26(c, first) {
    const f = (c.live && c.live.foco) || 0, el = $('#p26'); if (!el) return;
    if (first) { sfx('whoosh'); later(450, () => sfx('reveal')); }
    if (el.dataset.foco !== String(f)) { el.dataset.foco = f; if (!first) sfx(f ? 'blip' : 'reveal'); }
  }

  /* ================= JORNADA 2026 · ALMANAQUE ================= */
  function vAlmanaque(c) {
    const s = c.stats, nSubs = Object.keys(c.subs || {}).length;
    return `<div class="cn-top al-top"><div>${head(c)}<h1 class="cn-h1">${fire(c.titulo)}</h1><p class="cn-sub">${esc(c.sub)}</p></div>
        <div class="al-kpis">${s.deptos.map(d => `<div class="al-kpi" style="--c:${d.cor}"><small>${esc(d.name)}</small><b data-kpi="${d.n}">${d.n}</b><em>${d.d === 'CON' ? `${nSubs} fronts · KPIs` : `delivered · ${esc(d.txt)}`}</em></div>`).join('')}</div></div>
      <div class="al-rib"><div class="line"></div><div class="fill" id="alFill"></div>
        ${['Q1', 'Q2', 'Q3', 'Q4'].map((q, i) => `<span class="q" style="left:${(i * 3 + 1) / 11 * 100}%">${q}</span>`).join('')}
        ${c.meses.map((m, i) => `<div class="mo ${c.itens.some(x => x.m === i && x.k === 'E') ? 'dl' : ''}" data-i="${i}" style="left:${i / 11 * 100}%"><i></i><span>${m}</span></div>`).join('')}
        <span class="rw">◀◀ REWINDING 2026</span>
        <div class="car" id="alCar"><i class="trail"></i><canvas aria-hidden="true"></canvas></div></div>
      <div class="al-focus"><div class="al-month"><div class="q" id="alQ"></div><div class="mn"><span class="bttf" id="alMn"></span></div><div class="stt" id="alSt"></div></div>
        <div class="al-cards" id="alCards"></div>
        <div class="al-hero"><div class="al-side">${head(c, c.ato ? c.ato.nome : c.kicker)}<div class="al-cover"><span class="bttf">${esc(c.name)}</span></div><p class="al-coversub">${fire(c.titulo)} · ${esc(c.sub)}</p>${hostsRow(c, 'stack')}</div>
          <div class="carbox"><canvas class="car3d" data-car></canvas></div></div></div>
      <div class="al-foot"><div class="al-leg" id="alLeg"></div><span class="src">${esc(c.fonte)}</span></div>
      <div class="al-page" id="alPage"></div>`;
  }
  // Referências do resumo que ficam com peso normal, inclusive quando contêm números.
  const pageReferences = String.raw`\b(?:2026|A10|A09|L05|Q[12]|Q4['’]27|13/10|Sep (?:7|30)|Oct 14|Wave [12]|goal 3|Horizon 2|(?:FEU|SKY) 2\.0|SKY 3\.0|CPFR 4\.0)\b`;
  const pageMetrics = String.raw`[+−-]?(?:[A-Z]{0,3}\p{Sc}\s*)?\d+(?:[.,/'’]\d+)*(?:\s*(?:[KMB](?!\p{L})|%|p\.p\.|(?:hours?|hrs?|h|min(?:utes?)?|days?|dias?)(?:\s*/\s*(?:week|day|month|semana|mês))?\b))?\+?`;
  const nextPageWord = String.raw`[^\S\r\n]+(?!${pageReferences})\p{L}[\p{L}\p{M}]*(?:[-’'][\p{L}\p{M}]+)*(?![\p{L}\p{M}\p{N}])`;
  const pageNumbers = new RegExp(`(?<reference>${pageReferences})|(?<metric>${pageMetrics})(?<word>${nextPageWord})?`, 'giu');
  function formatPageNumbers(text) {
    const value = String(text ?? '');
    let html = '', end = 0;
    for (const match of value.matchAll(pageNumbers)) {
      const { reference, metric, word } = match.groups;
      html += esc(value.slice(end, match.index));
      html += reference ? `<span class="pg-reference">${esc(reference)}</span>` : `<strong><span class="pg-number">${esc(metric)}</span>${esc(word)}</strong>`;
      end = match.index + match[0].length;
    }
    return html + esc(value.slice(end));
  }
  const dCor = (c, d) => (c.deptos[d] ? c.deptos[d][1] : '#5E6886');
  const dTag = (c, e) => (e.d === 'CON' && e.s && c.subs[e.s] ? `Consumer · ${c.subs[e.s]}` : c.deptos[e.d] ? c.deptos[e.d][0] : '');
  function alPage(c) { // o ano em uma página, por departamento (bloco v4): as entregas e os marcos de cada um; o Consumer mostra indicadores
    const s = c.stats, pg = c.pagina, ind = c.indicadores || [];
    const row = x => `<div class="pg-row${x.k !== 'E' ? ' nd' : ''}"><span>${c.meses[x.m]}</span><div>${formatPageNumbers(x.t)}</div></div>`;
    return `<div class="pg-head"><div>${head(c, pg.kicker, formatPageNumbers)}<h2 class="cn-h2">${fire(pg.titulo, formatPageNumbers)}</h2></div>
        <div class="pg-kpis"><div style="--c:var(--yellow)"><b>${s.entregues}</b><small>DELIVERED</small></div><div style="--c:var(--yellow)"><b>${esc(s.beneficiosTxt)}</b><small>BENEFITS</small></div>
          ${s.deptos.map(d => `<div style="--c:${d.cor}"><b>${d.n}</b><small>${esc(d.name.toUpperCase())}</small></div>`).join('')}</div></div>
      <div class="pg-cols">${s.deptos.map((d, k) => d.d === 'CON'
        ? `<div class="pg-col pg-con" style="--c:${d.cor};--i:${k}"><h4><span>${esc(d.name)} · key indicators</span></h4>
            <div class="pg-subs">${Object.keys(c.subs).map(sk => `<div class="pg-sub"><h5>${esc(c.subs[sk])}</h5><div class="pg-mt">${ind.filter(x => x.s === sk).map(x => `<div><b>${esc(x.v)}</b><small>${esc(x.l)}</small></div>`).join('')}</div></div>`).join('')}</div></div>`
        : `<div class="pg-col" style="--c:${d.cor};--i:${k}"><h4><span>${esc(d.name)}</span></h4>
            <div class="pg-ck"><span><b>${d.n}</b><small>DELIVERED</small></span><span><b>${esc(d.txt)}</b><small>BENEFITS</small></span></div>
            ${((r) => `<div class="pg-list${r.length > 30 ? ' three' : r.length > 20 ? ' two' : ''}">${r.map(row).join('')}</div>`)(c.itens.filter(x => x.d === d.d && x.k !== 'C'))}</div>`).join('')}</div>
      <p class="pg-note">${formatPageNumbers(pg.nota)}</p>`;
  }
  function alMonth(c, i, animate) {
    // A viagem é de trás para a frente: a DeLorean parte de dezembro e vai de ré, mês a mês, até janeiro (o rastro fica à direita).
    const blank = i < 0, m = blank ? 11 : i, it = blank ? [] : c.itens.filter(x => x.m === m), off = new Set(c.live.off || []);
    const car = $('#alCar'); car.style.left = m / 11 * 100 + '%'; if (animate) { car.classList.add('mv'); later(1000, () => car.classList.remove('mv')); }
    root.classList.toggle('blank', blank); // antes de a viagem começar: a DeLorean na estrada, pronta para partir
    $('#alFill').style.width = (11 - m) / 11 * 100 + '%';
    $$('.al-rib .mo').forEach((d, k) => { d.classList.toggle('cur', !blank && k === m); d.classList.toggle('seen', !blank && k > m); });
    const mn = $('#alMn'); mn.textContent = c.meses[m]; if (animate) { mn.classList.remove('flip'); void mn.offsetWidth; mn.classList.add('flip'); }
    $('#alQ').textContent = `Q${Math.floor(m / 3) + 1} · 2026`;
    const dl = it.filter(x => x.k === 'E').length, ms = it.filter(x => x.k === 'M').length;
    $('#alSt').innerHTML = `<span><b>${dl}</b>delivered</span><span><b>${ms}</b>${ms === 1 ? 'milestone in motion' : 'milestones in motion'}</span>`;
    const box = $('#alCards'); box.className = `al-cards ${it.length > 4 ? 'cmp' : ''} ${it.length > 6 ? 'cmp3' : ''} ${it.length > 12 ? 'cmp4' : ''} ${animate ? 'anim' : ''}`;
    box.innerHTML = blank ? '' : it.map((e, k) => `<div class="al-card k${e.k} ${off.has(e.k) || (e.d && off.has(e.d)) ? 'hid' : ''}" style="--i:${k};--c:${TIPO_C[e.k]};--b:${dCor(c, e.d)}"><small><span>${esc(c.tipos[e.k].toUpperCase())}${e.tbc ? '<span class="tbc">DATE TBC</span>' : ''}</span>${e.d ? `<em>${esc(dTag(c, e))}</em>` : ''}</small><p>${esc(e.t)}</p>${e.k === 'E' ? '<div class="stamp">DELIVERED<i>2026 ✓</i></div>' : ''}</div>`).join('');
    if (animate && !blank) { sfx('key', m); if (dl) { later(650, () => sfx('reveal')); later(900, () => { const r = $('.al-card.kE:not(.hid)'); if (r) { const b = r.getBoundingClientRect(); confetti(70, (b.right - 60) / innerWidth, (b.top + b.height / 2) / innerHeight); } }); } }
  }
  function alLegend(c) {
    const s = c.stats, off = new Set(c.live.off || []), b = (k, label, n, col) => `<span class="lg ${off.has(k) ? 'off' : ''}" style="--c:${col}"><i></i>${esc(label)} <b>${n}</b></span>`;
    $('#alLeg').innerHTML = s.deptos.map(d => b(d.d, d.name, s.porDepto[d.d], d.cor)).join('');
  }
  function kpiCount(step = 250) { // os números sobem contando, como no deck (step: o atraso entre um número e o próximo)
    $$('[data-kpi]').forEach((el, i) => {
      const txt = el.dataset.kpi, m = txt.match(/^([^0-9]*)([0-9]+(?:[.,][0-9]+)?)(.*)$/); if (!m) return;
      const target = parseFloat(m[2].replace(',', '.')), dec = (m[2].split(/[.,]/)[1] || '').length, sep = m[2].includes(',') ? ',' : '.', t0 = performance.now(), d = 1500 + Math.min(i * step, 2400);
      (function f(t) { const p = Math.min(1, (t - t0) / d), v = target * (1 - Math.pow(1 - p, 3)); el.textContent = m[1] + v.toFixed(dec).replace('.', sep) + m[3]; if (p < 1 && el.isConnected) requestAnimationFrame(f); else el.textContent = txt; })(t0);
    });
  }
  // A DeLorean de verdade (o modelo 3D do app, delorean-model.js) na linha do tempo: de perfil, com a frente para a direita
  // (o futuro). Quando o mês muda ela dá ré (as rodas giram para trás, luzes acesas e os rastros de fogo). Sem WebGL, entra o desenho simples.
  let carModule = null;
  function alCar3d(sel = '#alCar', dir = -1) { // dir: -1 = de ré (almanaque) · 1 = para a frente (How AI Helped Us)
    const box = $(sel), cv = box && box.querySelector('canvas'); if (!cv) return;
    const me = L.car = { raf: 0, view: null };
    const flat = () => { if (box.isConnected) box.innerHTML = `<svg viewBox="0 0 340 110">${CAR}</svg>`; };
    (carModule || (carModule = Promise.resolve(window.DeloreanModelIIFE))).then(m => {
      if (L.car !== me || !cv.isConnected) return;
      const view = me.view = m.createCarView(cv); let last = performance.now(), spin = 0, boost = 0;
      (function frame(t) {
        if (L.car !== me || !cv.isConnected) return;
        me.raf = requestAnimationFrame(frame);
        if (t - last < 33 || document.hidden || document.body.classList.contains('video-running')) return;
        const dt = Math.min(.1, (t - last) / 1000), w = cv.clientWidth, h = cv.clientHeight; last = t; if (!w || !h || view.lost) return;
        boost += ((box.classList.contains('mv') ? 1 : 0) - boost) * Math.min(1, dt * 6); spin += dir * dt * boost * 26; // parada, as rodas não giram; andando, giram no sentido do movimento
        view.resize(w, h, Math.min(devicePixelRatio || 1, 2)); view.setCamera({ x: 0, y: 1.45, z: 7.2 }, { x: 0, y: .66, z: 0 }, 21);
        view.update({ pos: { x: 0, y: .012 + Math.sin(t * .009) * .006, z: 0 }, ry: -.32, e: .3 + boost * .7, flash: 0, pulse: boost * .6, spin, visible: true });
        view.render();
      })(last);
    }).catch(err => { console.warn('Carro 3D indisponível; usando o desenho simples.', err); if (L.car === me) flat(); });
  }
  function mAlmanaque(c, first) {
    const l = c.live, p = L.al || {};
    if (first) {
      kpiCount(); alLegend(c); alMonth(c, l.mes, false); alCar3d();
      const hero = () => (hooks.car ? hooks.car() : null); // a DeLorean grande, na estrada, enquanto o ano não começa
      later(300, () => { const h = hero(); if (h && h.setEnergy) h.setEnergy(.5); });
      every(1300, () => { const h = hero(); if (h && h.spark && root && root.classList.contains('blank') && !document.hidden) h.spark(); });
    }
    else {
      if (p.mes !== l.mes) { alMonth(c, l.mes, true); if (p.mes < 0 && l.mes >= 0) kpiCount(); } // saiu da capa: os números sobem contando
      else if (p.off !== (l.off || []).join()) { alMonth(c, l.mes, false); alLegend(c); }
      if (l.fim && l.fim !== p.fim && now() - l.fim < 4000) { sfx('reveal'); flash(); confetti(220, .5, .46); } // chegou a janeiro: o ano inteiro foi revisto
    }
    const pg = $('#alPage');
    if (l.pagina && !pg.classList.contains('on')) { pg.innerHTML = alPage(c); void pg.offsetWidth; pg.classList.add('on'); if (!first) sfx('blip'); }
    else if (!l.pagina && pg.classList.contains('on')) pg.classList.remove('on');
    root.classList.toggle('playing', !!l.tocando);
    L.al = { mes: l.mes, off: (l.off || []).join(), fim: l.fim };
  }

  /* ================= HOW AI HELPED US =================
   * A DeLorean percorre cinco paradas. O AI Framework abre sobre a jornada, e cada vídeo de AI in Action
   * toca em tela grande sobre os cartões com os indicadores. */
  const IA_C = ['var(--cyan)', 'var(--magenta)', 'var(--orange)', 'var(--green)', 'var(--yellow)', '#b08cff'];
  const IA_O = { w: '#ffd34d', g: '#b48cff', l: '#4ce0a3' };                       // origem do marco: público · Unilever global · CDIO LATAM
  const IA_CC = { cyan: 'var(--cyan)', orange: 'var(--orange)', purple: '#b875ff', green: 'var(--green)', pro: '#a9bdd0', blue: '#3d8bff' };
  const iaCmd = (action, extra) => { if (hooks.emit) hooks.emit('cena:cmd', { kind: 'ia26', action, ...(extra || {}) }); };
  const kpi = v => (/^[~+−-]?[0-9][0-9.,]*[%+×hk]?$/.test(v) ? ` data-kpi="${esc(v)}"` : ''); // só os números simples sobem contando
  function iaHead(c, x) { return `<div class="ia-head">${head(c, x.kicker)}<h1 class="cn-h1">${fire(x.titulo)}</h1>${x.sub ? `<p class="cn-sub">${esc(x.sub)}</p>` : ''}</div>`; }
  function iaJornada(c) {
    const n = c.capitulos.length;
    return `<div class="ia-jr">
      <div class="ia-jrail"><i class="ln"></i><i class="spark"></i>${c.capitulos.map((x, k) => `<b style="left:${(k + .5) / n * 100}%;--c:${IA_CC[x.cor]};--d:${k}"></b>`).join('')}</div>
      <div class="ia-jcols">${c.capitulos.map((x, k) => `<article class="ia-jc ${x.cor === 'pro' ? 'pro' : ''}" style="--c:${IA_CC[x.cor]};--d:${k}">
        <span class="q">${esc(x.q)}</span><h2>${esc(x.t)}</h2><p class="story">${esc(x.h)}</p>
        <ul>${x.itens.map(([m, t, o]) => `<li><em>${esc(m)}</em><span>${esc(t)}<i style="background:${IA_O[o] || '#fff'}"></i></span></li>`).join('')}</ul>
        ${x.fw ? `<button type="button" class="ia-fwopen" data-ia="fw">${esc(c.fwBotao[0])} <span>${esc(c.fwBotao[1])}</span></button>` : ''}
        ${x.big ? `<div class="big"><strong${kpi(x.big[0])}>${esc(x.big[0])}</strong><small>${esc(x.big[1])}</small></div>` : ''}</article>`).join('')}</div>
      <div class="ia-data"><div class="band"><b>${esc(c.dados[0])}</b><span>${esc(c.dados[1])}</span></div>
        <div class="leg">${c.origens.map(([k, t]) => `<span><i style="background:${IA_O[k]}"></i>${esc(t)}</span>`).join('')}</div></div></div>`;
  }
  function iaFramework(c) {
    const f = c.framework;
    return `<div class="ia-fwin"><div class="fw-top"><div>${head({}, f.kicker)}<h1 class="cn-h1">${fire(f.titulo)}</h1></div><button type="button" class="ia-back" data-ia="fwclose">${esc(f.voltar)}</button></div>
      <div class="fw-grid">
        <div class="fw-loop">${f.loop.map(([n, t, d], k) => `<div class="q q${k}" style="--d:${k}"><strong>${esc(n)}</strong><b>${esc(t)}</b><small>${esc(d)}</small></div>`).join('')}
          <div class="core"><i></i><span>${esc(f.nucleo[0])}</span><b>${esc(f.nucleo[1])}</b></div></div>
        <div class="fw-right">
          <div class="fw-eng">${f.motores.map((m, k) => `<article class="e${k}" style="--d:${k + 4}"><span>${esc(m.k)}</span><h3>${esc(m.t)}</h3><p>${esc(m.d)}</p><ul>${m.itens.map(t => `<li>${esc(t)}</li>`).join('')}</ul><small>${esc(m.m)}</small></article>`).join('')}</div>
          <div class="fw-flow">${f.fluxo.map(([t, d], k) => `${k ? '<i>→</i>' : ''}<div style="--d:${k + 6}"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}</div></div></div>
      <div class="fw-en"><b>${esc(f.habilitadores[0])}</b>${f.habilitadores[1].map((t, k) => `<span style="--d:${k}">${esc(t)}</span>`).join('')}</div></div>`;
  }
  // Value Creation: os 8 casos entregues, cada um com a foto e o nome de quem fez
  const iaCadeia = c => `<div class="ia-ch"><div class="lab"><span>${esc(c.cadeia.label[0])}</span><small>${esc(c.cadeia.label[1])}</small></div>
    <div class="ia-chg">${c.cadeia.cards.map((x, k) => `<article class="${x.hc ? 'hcl' : ''}" style="--d:${k}"><header><span>${esc(x.area)}</span><mark>${esc(x.tag)}</mark></header>${x.hc ? `<i class="hct">${esc(x.hc)}</i>` : ''}
      <h2>${esc(x.t)}</h2><p>${esc(x.o)}</p><footer><strong>${esc(x.v)}</strong><small>${esc(x.l)}</small></footer>
      ${x.quem ? `<div class="who">${faces({ nome: x.foto || x.quem, fotos: (x.fotos || []).slice(0, 1) })}<b>${esc(x.quem)}</b></div>` : ''}</article>`).join('')}</div></div>`;
  function iaCasos(c) {
    const T = c.casoTextos;
    return `<div class="ia-cases" id="iaCases">${c.casos.map((x, k) => `<article class="ia-case" data-i="${k}" data-id="${esc(x.id)}" style="--c:${IA_CC[x.cor]};--d:${k}">
      <div class="face front"><div class="hd"><span class="tag">${esc(x.tag)}</span><span class="pill">${esc(x.pill)}</span></div>
        <h2>${esc(x.nome)}</h2><p class="sub">${esc(x.sub)}</p>
        <div class="what"><b>${esc(T.oque)}</b><p>${esc(x.oque)}</p></div>
        <div class="area"><span>${esc(T.area)}</span><b>${esc(x.area)}</b><p>${esc(x.areaTxt)}</p></div>
        <div class="kpis n${x.kpis.length}">${x.kpis.map(([v, l]) => `<div><b${kpi(v)}>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
        <button type="button" class="play" data-ia="caso" data-n="${k}">${x.id === 'raiz' ? 'Show presentation photo' : esc(T.play)}</button></div>
      <div class="face setup">
        <div class="empty"><b>${esc(x.nome)}</b>${x.id === 'raiz' ? '<p>Add the presentation photo in the admin panel.</p>' : `<p>${esc(T.sem)}</p><label class="btn">${esc(T.escolher)}<input type="file" accept="video/*" hidden></label><small>or drop the video file here</small><button type="button" class="btn ghost" data-ia="visto" data-n="${k}">${esc(T.pular)}</button>`}</div>
        <button type="button" class="x" data-ia="fechar" title="Back to details">✕</button></div></article>`).join('')}</div>
      <div class="ia-theater" id="iaTheater"><div class="tv"><video playsinline preload="auto"></video><img class="case-photo" alt="Da Raiz ao Share presentation photo" hidden><div class="cap"><b></b><span></span></div><button type="button" class="skip" data-ia="visto"></button></div></div>`;
  }
  function iaHabito(c) {
    const h = c.habito, mq = Math.max(...h.trimestres.map(x => x[1]));
    return `<div class="ia-hb">
      <div class="bigs">${h.bigs.map(([k, v, d, cor], i) => `<div class="b ${cor}" style="--d:${i}"><span>${esc(k)}</span><strong${kpi(v)}>${esc(v)}</strong><small>${esc(d)}</small></div>`).join('')}</div>
      <div class="pan">
        <section class="tq"><h3>${esc(h.trimestresTitulo)}</h3><div class="bars">${h.trimestres.map(([q, v], i) => `<div style="--h:${(v / mq * 100).toFixed(0)}%;--d:${i}"><b>${v}</b><i></i><span>${esc(q)}</span></div>`).join('')}</div></section>
        <section class="wv"><h3>${esc(h.ondasTitulo)}</h3>${h.ondas.map(([w, v, d], i) => `<div class="w w${i}" style="--d:${i}"><em>${esc(w)}</em><div><strong>${esc(v)}</strong><small>${esc(d)}</small></div></div>`).join('')}</section>
        <section class="bu"><h3>${esc(h.ativosTitulo[0])} <small>${esc(h.ativosTitulo[1])}</small></h3>
          <div class="act">${h.ativos.map(([b, v], i) => `<div style="--w:${v}%;--d:${i}"><b>${esc(b)}</b><span><i></i></span><strong>${v}%</strong></div>`).join('')}</div>
          <h3>${esc(h.promptsTitulo)}</h3><div class="pr">${h.prompts.map(([b, v, d], i) => `<div style="--d:${i}"><small>${esc(b)}</small><strong${kpi(v)}>${esc(v)}</strong><em>${esc(d)}</em></div>`).join('')}</div></section></div></div>`;
  }
  // AI spectrum: "onde você está no espectro da IA hoje?", seis memes (imagens em /img/ia26)
  const IA_MEMES = [['#ff8b23', 'DROWNING IN AI'], ['#ffdb52', 'JUST ADD AI'], ['#27d7d4', 'AUTOMATING MYSELF'], ['#ff8b23', 'STILL WAITING...'], ['#ffdb52', 'AI IS MY TEAM'], ['#27d7d4', 'HYPE OR FEAR?']];
  function iaSpectrum(x) {
    return `<div class="ia-spectrum"><div class="sp-top"><div><span class="sp-act">ACT I</span><span class="sp-kicker">${esc((x.kicker || '').replace(' · ', ' / '))}</span></div><span class="sp-date">DEC 11 2026</span></div><h1>${esc(String(x.titulo || '').toUpperCase())}</h1><p>Pick the meme that best describes you.</p><div class="sp-grid">${IA_MEMES.map(([cor, t], i) => `<article class="sp-card" style="--sp-color:${cor}"><header><span>${String(i + 1).padStart(2, '0')}</span><strong>${esc(t)}</strong></header><img src="../public/img/ia26/meme-${String(i + 1).padStart(2, '0')}.png" alt="${esc(t)}"></article>`).join('')}</div><div class="sp-bottom"><span>THE QUESTION</span><span>CDIO LATAM &nbsp; | &nbsp; TOWNHALL 2026</span></div></div>`;
  }
  function iaSlideHtml(c, i) {
    const x = c.slides[i] || {};
    if (x.tipo === 'spectrum') return iaSpectrum(x); // os memes do AI spectrum, em tela cheia (sem a estrada e o rodapé)
    if (x.tipo === 'pergunta') return `<div class="ia-q"><h1 id="iaQ" data-t="${esc(x.titulo)}">${esc(x.titulo)}</h1>${hostsRow(c, 'center ia-hosts')}</div>`;
    const body = { jornada: iaJornada, cadeia: iaCadeia, habito: iaHabito, casos: iaCasos }[x.tipo];
    return `${iaHead(c, x)}<div class="ia-body t-${x.tipo}">${body ? body(c) : ''}</div>`;
  }
  function vIa26(c) {
    const n = c.slides.length - 1, mk = (c.marca || '').split('|').map(s => s.trim());
    return `<div class="ia-slide" id="iaSlide"></div><div class="ia-fw" id="iaFw"></div>
      <div class="ia-rail" id="iaRail"><div class="line"></div><div class="fill" id="iaFill"></div>
        ${c.slides.map((x, k) => `<button type="button" class="st" data-ia="slide" data-n="${k}" style="left:${k / n * 100}%;--c:${IA_C[k]}"><i></i><span>${esc(x.parada)}</span></button>`).join('')}
        <div class="car" id="iaCar"><i class="trail"></i><canvas aria-hidden="true"></canvas></div></div>
      <div class="ia-foot"><span>${esc(mk[0] || '')}${mk[1] ? `<i></i>${esc(mk[1])}` : ''}</span><b id="iaNum"></b></div>`;
  }
  // o vídeo de cada caso: o link do painel (Preparar → Agenda e cenas) ou o arquivo escolhido/arrastado neste telão (fica guardado aqui)
  const iaVidKey = id => 'ia-' + id;
  function stopCaseMedia(theater) {
    L.iaPlaying = null;
    releaseVideo(theater?.querySelector('video'));
    theater?.querySelector('img').removeAttribute('src');
    if (L.iaUrl) { URL.revokeObjectURL(L.iaUrl); L.iaUrl = null; }
  }
  function iaWireCases(c) {
    $$('#iaCases .ia-case').forEach(card => {
      const id = card.dataset.id, inp = card.querySelector('input[type=file]');
      if (!inp) return;
      const set = f => {
        if (!isVideo(f)) return;
        card.classList.add('has');
        Vid.set(iaVidKey(id), f).then(() => hooks.report && hooks.report());
        const cc = cena();
        if (cc && cc.live.caso === +card.dataset.i) { L.iaPlaying = null; iaPlay(cc); }
      };
      inp.addEventListener('change', () => set(inp.files[0]));
      card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('drop'); });
      card.addEventListener('dragleave', () => card.classList.remove('drop'));
      card.addEventListener('drop', e => { e.preventDefault(); card.classList.remove('drop'); set(e.dataTransfer.files[0]); });
      if (c.videos?.[id]) card.classList.add('has');
      else Vid.available(iaVidKey(id)).then(has => { if (has && card.isConnected) card.classList.add('has'); });
    });
    const tv = $('#iaTheater video');
    if (tv) {
      tv.addEventListener('play', () => hooks.duck && hooks.duck(true)); ['pause', 'ended'].forEach(t => tv.addEventListener(t, () => hooks.duck && hooks.duck(false)));
      tv.addEventListener('ended', () => {
        const cc = cena();
        if (cc?.kind === 'ia26' && tv.isConnected && L.iaPlaying && cc.casos[cc.live.caso]?.id === L.iaPlaying.id && !cc.live.paused) hooks.emit?.('cena:fim', { kind: 'ia26', caso: cc.live.caso });
      });
    }
  }
  // O vídeo abre sobre os indicadores. Um caso sem vídeo oferece a seleção do arquivo no próprio cartão.
  function iaVideoPlayback(video, live) {
    if (live.paused) { video.pause(); return; }
    if (!video.paused || video.ended) return;
    video.play().catch(err => {
      const current = cena();
      if (err.name !== 'NotAllowedError' || !video.isConnected || current?.kind !== 'ia26' || current.live.caso !== live.caso || current.live.paused) return;
      video.muted = true;
      video.play().catch(() => {});
    });
  }
  function iaPlay(c) {
    const th = $('#iaTheater'); if (!th) return;
    const i = c.live.caso, x = c.casos[i];
    if (!x) { th.classList.remove('on'); stopCaseMedia(th); return; }
    const tv = th.querySelector('video'), photo = th.querySelector('img');
    const isPhoto = x.id === 'raiz', photoUrl = isPhoto ? c.raizPhoto : null;
    const current = L.iaPlaying;
    if (current?.id === x.id && current.photoUrl === photoUrl) {
      if (!isPhoto && th.classList.contains('on')) iaVideoPlayback(tv, c.live);
      return;
    }
    stopCaseMedia(th);
    th.classList.remove('on');
    if (isPhoto && !photoUrl) return;
    const playback = { id: x.id, photoUrl };
    L.iaPlaying = playback;
    th.style.setProperty('--c', IA_CC[x.cor]);
    th.querySelector('.cap b').textContent = x.nome;
    th.querySelector('.cap span').textContent = isPhoto ? 'LIVE PRESENTATION' : 'CASE VIDEO';
    th.querySelector('.skip').textContent = isPhoto ? 'Finish →' : 'Skip →';
    tv.hidden = isPhoto; photo.hidden = !isPhoto;
    const box = th.querySelector('.tv'); box.style.aspectRatio = '';
    // a foto em pé não fica espremida num quadro 16:9: o quadro toma a proporção da foto
    if (isPhoto) { photo.onload = () => { if (photo.naturalWidth && photo.naturalHeight) box.style.aspectRatio = `${photo.naturalWidth} / ${photo.naturalHeight}`; }; photo.src = photoUrl; th.classList.add('on'); return; }
    Promise.resolve(c.videos?.[x.id] || Vid.get(iaVidKey(x.id))).then(source => {
      if (L.iaPlaying !== playback || !th.isConnected) return;
      if (!source) { L.iaPlaying = null; return; }
      const u = typeof source === 'string' ? source : (L.iaUrl = URL.createObjectURL(source));
      if (tv.getAttribute('src') !== u) tv.src = u;
      th.classList.add('on');
      iaVideoPlayback(tv, cena()?.live || c.live);
    });
  }
  function iaCases(c) {
    const l = c.live, box = $('#iaCases'); if (!box) return;
    $$('#iaCases .ia-case').forEach((el, k) => el.classList.toggle('selected', l.caso === k));
    box.querySelector('[data-id="raiz"]')?.classList.toggle('has', !!c.raizPhoto);
    box.classList.toggle('playing', l.caso >= 0);
    iaPlay(c);
  }
  function iaFw(c, open, animate) {
    const fw = $('#iaFw'); if (!fw) return;
    if (open && !fw.classList.contains('on')) { fw.innerHTML = iaFramework(c); void fw.offsetWidth; fw.classList.add('on'); root.classList.add('fw-open'); if (animate) { sfx('reveal'); flash(); } }
    else if (!open && fw.classList.contains('on')) { fw.classList.remove('on'); root.classList.remove('fw-open'); if (animate) sfx('blip'); }
  }
  function iaGo(c, i, animate) {
    const n = c.slides.length - 1, el = $('#iaSlide'); if (!el) return;
    const x = c.slides[i] || {};
    root.dataset.slide = i; root.dataset.tipo = x.tipo; root.classList.toggle('ia-first', i === 0);
    stopCaseMedia($('#iaTheater'));
    el.innerHTML = iaSlideHtml(c, i); el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
    $('#iaNum').textContent = pad(i + 1);
    const car = $('#iaCar'); car.style.left = i / n * 100 + '%'; $('#iaFill').style.width = i / n * 100 + '%';
    $$('#iaRail .st').forEach((d, k) => { d.classList.toggle('cur', k === i); d.classList.toggle('seen', k < i); });
    if (animate) { car.classList.add('mv'); later(900, () => car.classList.toggle('mv', false)); sfx('whoosh'); sfx('key', i); }
    if (x.tipo === 'pergunta') { const q = $('#iaQ'); if (animate || !L.iaSeen) later(200, () => scramble(q, q.dataset.t, 900)); }
    if (x.tipo !== 'pergunta') later(animate ? 350 : 0, () => kpiCount(70));
    if (x.tipo === 'casos') { iaWireCases(c); iaCases(c); }
    L.iaSeen = true;
  }
  function mIa26(c, first) {
    const l = c.live || {}, i = Math.max(0, Math.min(c.slides.length - 1, l.slide || 0)), p = L.ia || {};
    if (first) {
      alCar3d('#iaCar', 1); sfx('whoosh'); later(400, () => sfx('reveal'));
      // Dá para abrir o AI Framework, escolher um caso ou trocar de slide direto no telão.
      if (!root.iaWired) root.addEventListener('click', e => {
        const b = e.target.closest('[data-ia]'); if (!b || !root.contains(b)) return;
        e.preventDefault(); e.stopPropagation(); const a = b.dataset.ia, n = b.dataset.n === undefined ? undefined : +b.dataset.n;
        if (a === 'fw') iaCmd('fw', { on: true }); else if (a === 'fwclose') iaCmd('fw', { on: false }); else iaCmd(a, n === undefined ? {} : { n });
      });
      if (!root.iaWired) root.addEventListener('click', e => { const card = e.target.closest('.ia-case'); if (card && !e.target.closest('label,input,video,button')) { const cc = cena(); const k = +card.dataset.i; if (cc && cc.live.caso !== k) iaCmd('caso', { n: k }); } });
      root.iaWired = true; iaGo(c, i, false); iaFw(c, !!l.fw, false);
    } else {
      if (p.i !== i) iaGo(c, i, true);
      if (p.fw !== !!l.fw) iaFw(c, !!l.fw, true);
      if (p.i === i && (p.caso !== l.caso || p.vistos !== (l.vistos || []).join() || p.raizPhoto !== c.raizPhoto)) {
        iaCases(c);
        if (l.caso >= 0 && p.caso !== l.caso) sfx('blip');
        if ((l.vistos || []).length > (p.vistos ? p.vistos.split(',').filter(Boolean).length : 0)) sfx('key', 3);
      }
    }
    if (p.i === i && p.caso === l.caso && p.paused !== l.paused && l.caso >= 0) iaPlay(c);
    L.ia = { i, fw: !!l.fw, caso: l.caso, vistos: (l.vistos || []).join(), paused: l.paused, raizPhoto: c.raizPhoto };
  }

  /* ================= RECONHECIMENTO 2026 ================= */
  const winnerOf = p => (p.vencedor === undefined ? null : p.indicados[p.vencedor] || null);
  const winnersOf = p => (p.vencedores || (p.vencedor === undefined ? [] : [p.vencedor])).map(j => p.indicados[j]).filter(x => x && x.nome);
  function vReconhecimento(c) {
    const l = c.live, n = c.premios.length, done = c.premios.filter(p => p.feito).length;
    if (l.fase === 'intro') return `<div class="rc-intro">${FLUX}${head(c)}<div class="rc-lines">${(c.abertura || []).map((t, i) => `<span style="--i:${i}">${fire(t)}</span>`).join('')}</div><p class="rc-sub" style="--i:${(c.abertura || []).length}">${esc(c.aberturaSub)}</p>${hostsRow(c, 'center')}</div>`;
    if (l.fase === 'vozes') return vRcVozes(c);
    if (l.fase === 'estags') return vRcEstags(c);
    if (l.fase === 'premios') return `<div class="rc-board"><div class="cn-top"><div>${head(c, 'Live ceremony')}<h1 class="cn-h1">${fire(c.premiosTitulo)}</h1></div><div class="tcbox" style="--c:var(--yellow)"><b>${done} / ${n}</b><span>AWARDS REVEALED</span></div></div>
        <div class="rc-env n${n}">${c.premios.map((p, i) => { const ws = p.feito ? winnersOf(p) : [], w = ws[0]; return w ? `<div class="env done${ws.length > 1 ? ' duo' : ''}" style="--i:${i}"><div class="k">${esc(p.n.toUpperCase())}</div><div class="ws">${ws.map(w => `<div class="w1"><div class="fx">${faces(w)}</div><b>${esc(w.nome)}</b>${w.projeto ? `<small>${esc(w.projeto)}</small>` : ''}</div>`).join('')}</div><span class="tag">REVEALED</span></div>`
          : `<div class="env" style="--i:${i}"><div class="seal"><svg viewBox="0 0 24 24">${ICO[p.ic] || ICO.i}</svg></div><div class="k">${esc(p.k)}</div><b>${esc(p.n)}</b><small>SEALED</small></div>`; }).join('')}</div>
        ${c.exemplo ? '<div class="rc-dummy">EXAMPLE NAMES · NOT FINAL NOMINATIONS</div>' : ''}</div>`;
    if (l.fase === 'hall') return `<div class="rc-hall">${head(c, `${c.kicker} · Grand finale`)}<div class="hof-t"><span class="bttf">${esc(c.hallTitulo)}</span></div><p class="cn-sub">${esc(c.hallSub)}</p>
        <div class="rc-hof n${n}">${c.premios.map((p, i) => { const ws = p.feito ? winnersOf(p) : []; return `<div class="hc ${ws.length ? '' : 'pending'}${ws.length > 1 ? ' duo' : ''}" style="--i:${i}"><div class="k">${esc(p.k)}</div><h4>${esc(p.n)}</h4>${ws.length ? `<div class="ws">${ws.map(w => `<div class="w1"><div class="fx">${faces(w)}</div><b>${esc(w.nome)}</b>${w.projeto ? `<small>${esc(w.projeto)}</small>` : ''}</div>`).join('')}</div>` : '<div class="av">?</div><b>To be revealed</b><small>&nbsp;</small>'}</div>`; }).join('')}</div></div>`;
    const p = c.premios[l.premio] || c.premios[0]; // cerimônia de um prêmio
    // como o Flux Capacitor carrega: pelos aplausos (o microfone do Painel do Doc ouve a sala), pelos toques nos celulares, ou pelos dois
    const mic = c.carga !== 'toques', tap = c.carga !== 'mic';
    const how = mic && tap ? 'Applause and taps on <b>⚡ CHARGE</b> on your phone: everything charges the flux capacitor!' : mic ? 'The louder the <b>applause</b>, the faster the flux capacitor charges. <b>Everyone together!</b>' : 'Your applause charges the flux capacitor. Tap <b>⚡ CHARGE</b> on your phone!';
    return `<div class="rc-cer" id="rcCer" data-passo="${l.passo}">
        <div class="rc-cerh"><div class="tcbox led" style="--c:var(--red)"><b id="rcLed">— — —</b><span>DESTINATION · WINNER</span></div><div class="rc-steps">${[0, 1, 2, 3, 4].map(() => '<i></i>').join('')}</div></div>
        <div class="rc-cat"><div class="ck">THE 2026 AWARD FOR ${esc(p.k)}</div><div class="cn2"><span class="bttf">${esc(p.n)}</span></div><p class="cw">${esc(p.porque)}</p><div class="cc">${p.criterios.map((x, i) => `<span style="--i:${i}">${esc(x)}</span>`).join('')}</div></div>
        <div class="rc-noms n${p.indicados.length}" id="rcNoms">${p.indicados.map((x, j) => `<div class="nom" data-j="${j}" style="--rt:${[-4, 3, -2, 4, -3, 2][j % 6]}deg"><div class="nom-in">
          <div class="back"><div class="seal"><svg viewBox="0 0 24 24">${ICO[p.ic] || ICO.i}</svg></div><b>?</b><small>NOMINEE ${j + 1}</small></div>
          <div class="front"><div class="ph"></div><b></b><small></small></div></div></div>`).join('')}</div>
        <div class="rc-gw ${mic ? 'mic' : ''}"><div class="gwl">${FLUX}<div class="gwx"><div class="gwt">MAKE SOME NOISE!</div><div class="gws">${how}</div></div>
            ${mic ? `<div class="vu" id="rcVu" title="Room sound"><span>👏 APPLAUSE</span><div class="bars">${Array.from({ length: 18 }, () => '<i></i>').join('')}</div></div>` : ''}</div>
          <div class="gbar"><i id="rcFill"></i><span>1.21 GW</span></div><div class="gnum"><b id="rcNum">0.00</b> GIGAWATTS</div></div>
        <svg class="rc-bolt" id="rcBolt"></svg>
        <div class="ia-theater rc-th" id="rcVidTh"><div class="tv"><video playsinline preload="auto"></video><div class="cap"><b></b><span></span></div><div class="wtag"><small></small><div class="wtn"></div></div><button type="button" class="skip">Skip →</button></div></div><div class="rc-win" id="rcWin"><div class="wk" id="rcWk"></div><div class="wav" id="rcWav"></div><div class="wn"><span class="bttf" id="rcWn"></span></div><div class="wp" id="rcWp"></div><div class="wc" id="rcWc"></div></div>
      </div>`;
  }
  // o fim do bloco: o recado em vídeo dos stakeholders. Cada um é uma carta; abrir a carta toca o vídeo em tela cheia
  // (como os casos do How AI Helped Us) e, quando ele acaba, a carta fica marcada como vista
  // ===== 5ª categoria (só neste arquivo): The Hoverboard Award, para os estagiários. Vem depois dos stakeholders.
  // A capa do prêmio (raio) → o vídeo da turma → cada estagiário chega grande, de corpo inteiro, e desce para o hoverboard dele na foto da turma.
  const HOVER = '<svg class="est-hb" viewBox="0 0 420 110" aria-hidden="true"><defs><linearGradient id="hbG" x1="0" x2="1"><stop offset="0" stop-color="#ff3fa4"/><stop offset=".55" stop-color="#ff6fc0"/><stop offset="1" stop-color="#ff3fa4"/></linearGradient><radialGradient id="hbP"><stop offset="0" stop-color="#9ffcff"/><stop offset=".45" stop-color="#22e3ff" stop-opacity=".85"/><stop offset="1" stop-color="#22e3ff" stop-opacity="0"/></radialGradient></defs>'
    + '<ellipse class="pad" cx="105" cy="86" rx="62" ry="16" fill="url(#hbP)"/><ellipse class="pad" cx="315" cy="86" rx="62" ry="16" fill="url(#hbP)"/>'
    + '<rect x="10" y="30" width="400" height="42" rx="21" fill="url(#hbG)" stroke="#2a0b3d" stroke-width="5"/><rect x="38" y="38" width="344" height="9" rx="4.5" fill="#fff" opacity=".35"/>'
    + '<path d="M150 66 L190 36 L206 52 L240 30" fill="none" stroke="#ffd21f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<rect x="66" y="72" width="78" height="10" rx="5" fill="#2a0b3d"/><rect x="276" y="72" width="78" height="10" rx="5" fill="#2a0b3d"/></svg>';
  function vRcEstags(c) {
    const e = c.estagiarios || {}, g = e.pessoas || [];
    return `<div class="rc-est" id="rcEst" data-est="${esc(c.live.est || 'titulo')}">
      <div class="est-cover">${head(c, e.kicker)}${e.pre ? `<div class="est-pre">${esc(e.pre)}</div>` : ''}${HOVER}
        <div class="hof-t est-t"><span class="bttf">${esc(e.titulo)}</span></div><p class="rc-sub est-sub">${fire(e.sub)}</p></div>
      <div class="est-turma"><div class="est-top">${head(c, `${e.kicker} · ${e.titulo}`)}<h1 class="cn-h1">${fire(e.turmaTitulo)}</h1><p class="cn-sub">${fire(e.turmaSub)}</p></div>
        <div class="est-stage"><div class="est-line n${g.length}" id="estLine">${g.map((x, j) => `<div class="est-p" data-j="${j}" style="--j:${j}"><div class="est-fig"><img src="${esc(x.foto)}" alt=""></div><div class="est-board"></div><div class="est-name">${esc(x.nome)}</div></div>`).join('')}</div>
          <div class="est-spot" id="estSpot"><div class="est-glow"></div><div class="est-trail"><i></i><i></i></div><div class="est-big"><img alt=""></div><div class="est-who"><div class="est-n"></div><div class="est-nm"><span class="bttf"></span></div><div class="est-k">${esc(e.cargo || 'INTERN · CLASS OF 2026')}</div></div></div></div></div>
      <div class="ia-theater rc-th est-th" id="estTh"><div class="tv"><video playsinline preload="auto"></video><div class="cap"><b>${esc(e.videoTitulo || e.titulo)}</b><span>${esc(e.videoTag || 'INTERNS 2026')}</span></div>${e.videoNome ? `<div class="est-tag"><span class="bttf">${esc(e.videoNome)}</span></div>` : ''}<button type="button" class="skip">Skip →</button></div></div></div>`;
  }
  function rcEstags(c, first) {
    const box = $('#rcEst'); if (!box) return;
    const e = c.estagiarios || {}, est = c.live.est || 'titulo', th = $('#estTh'), tv = th.querySelector('video');
    const go = to => hooks.emit && hooks.emit('cena:cmd', { kind: 'reconhecimento', action: 'estags', est: to });
    if (first) {
      L.est = null;
      if (e.video) tv.src = e.video;
      tv.addEventListener('play', () => hooks.duck && hooks.duck(true));
      ['pause', 'ended'].forEach(t => tv.addEventListener(t, () => hooks.duck && hooks.duck(false)));
      tv.addEventListener('ended', () => { if ((cena()?.live || {}).est === 'video') go('turma'); });
      th.querySelector('.skip').addEventListener('click', () => go('turma'));
    }
    if (L.est === est) return;
    L.est = est; box.dataset.est = est;
    const tag = th.querySelector('.est-tag'); if (tag) tag.classList.remove('on');
    if (est !== 'video') { th.classList.remove('on'); tv.pause(); }
    if (est === 'titulo') { L.estTok = (L.estTok || 0) + 1; flash(); sfx('thunder'); later(900, () => sfx('hum', 3)); }
    if (est === 'video') {
      th.classList.add('on'); tv.currentTime = 0; tv.muted = false;
      later(2600, () => { if (L.est === 'video' && tag) tag.classList.add('on'); }); // o nome entra quando a câmera já abriu, em cima, longe dos rostos
      tv.play().catch(() => { tv.muted = true; tv.play().catch(() => {}); });
    }
    if (est !== 'turma' && est !== 'grupo') return;
    const ps = $$('#estLine .est-p'), spot = $('#estSpot'), tok = (L.estTok = (L.estTok || 0) + 1), ok = () => L.estTok === tok && box.isConnected;
    const dropFlyers = () => document.querySelectorAll('.est-fly').forEach(n => n.parentNode && n.parentNode.removeChild(n));
    const land = (el, quiet) => {
      el.classList.add('in'); if (quiet) return;
      const r = el.querySelector('.est-board').getBoundingClientRect(); confetti(70, (r.left + r.width / 2) / innerWidth, r.top / innerHeight);
    };
    if (est === 'grupo') { // → durante as chegadas: todo mundo já no lugar
      spot.classList.remove('on'); dropFlyers(); ps.forEach(el => land(el, true)); box.classList.add('done'); return;
    }
    ps.forEach(el => el.classList.remove('in')); box.classList.remove('done'); spot.classList.remove('on'); dropFlyers();
    flash(); sfx('thunder');
    const D = 2400, T0 = 1400;
    ps.forEach((el, j) => {
      const x = (e.pessoas || [])[j] || {}, t0 = T0 + j * D;
      later(t0, () => { // chega grande no centro, com o nome
        if (!ok()) return;
        spot.querySelector('.est-big img').src = x.foto;
        spot.querySelector('.est-nm .bttf').textContent = x.nome;
        spot.querySelector('.est-n').textContent = `${String(j + 1).padStart(2, '0')} / ${String(ps.length).padStart(2, '0')}`;
        spot.classList.remove('on'); void spot.offsetWidth; spot.classList.add('on'); flash(); sfx('blip');
      });
      later(t0 + 1650, () => { // desce para o hoverboard dele na foto da turma
        if (!ok()) return;
        const from = spot.querySelector('.est-big img').getBoundingClientRect(), to = el.querySelector('.est-fig img').getBoundingClientRect();
        const fly = document.createElement('img'); fly.className = 'est-fly'; fly.src = x.foto;
        Object.assign(fly.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
        document.body.appendChild(fly); spot.classList.remove('on');
        const dx = to.left - from.left, dy = to.top - from.top, s = to.height / from.height;
        const done = () => { if (fly.parentNode) fly.parentNode.removeChild(fly); };
        fly.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${s})` }], { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' })
          .finished.then(() => { done(); if (ok()) land(el); }, done);
      });
    });
    later(T0 + ps.length * D + 400, () => {
      if (!ok()) return;
      box.classList.add('done'); flash(); sfx('thunder');
      [.15, .5, .85].forEach((q, i) => later(i * 260, () => confetti(180, q, .5)));
    });
  }
  const vozKey = i => 'voz-' + i;
  function vRcVozes(c) {
    const v = c.vozes || [];
    return `<div class="rc-vz">${head(c, `${c.kicker} · Stakeholder voices`)}<h1 class="cn-h1">${fire(c.vozesTitulo)}</h1>${c.vozesSub ? `<p class="cn-sub">${esc(c.vozesSub)}</p>` : ''}
      <div class="rc-vzc n${v.length}" id="rcVz">${v.map((x, i) => `<article class="vz" data-i="${i}" style="--i:${i}">
        <div class="vz-in"><div class="vz-q">“</div>${faces(x)}<b class="vz-n">${esc(x.nome)}</b>
          <div class="vz-r"><span>${esc(x.cargo)}</span>${x.area ? `<i></i><em>${esc(x.area)}</em>` : ''}</div>
          <button type="button" class="vz-play" data-rv="voz" data-n="${i}">▶ PLAY MESSAGE</button><div class="vz-ok">✓ WATCHED</div>
          <div class="vz-drop"><b>No video yet</b><small>Drop the video file on this card</small></div></div></article>`).join('')}</div>
      <div class="ia-theater rc-th" id="rcTh"><div class="tv"><video playsinline preload="auto"></video><div class="cap"><b></b><span>STAKEHOLDER VOICE</span></div><button type="button" class="skip" data-rv="vozVisto">Skip →</button></div></div></div>`;
  }
  function rcVozStop(th) {
    L.rvPlaying = null;
    releaseVideo(th?.querySelector('video'));
    if (L.rvUrl) { URL.revokeObjectURL(L.rvUrl); L.rvUrl = null; }
  }
  function rcVozPlayback(video, live) {
    if (live.vozPaused) { video.pause(); return; }
    if (!video.paused || video.ended) return;
    video.play().catch(err => {
      const cur = cena()?.live;
      if (err.name !== 'NotAllowedError' || !video.isConnected || cur?.voz !== live.voz || cur.vozPaused) return;
      video.muted = true; video.play().catch(() => {});
    });
  }
  function rcVozPlay(c) {
    const th = $('#rcTh'); if (!th) return;
    const i = c.live.voz, x = (c.vozes || [])[i], tv = th.querySelector('video');
    if (!x) { th.classList.remove('on'); rcVozStop(th); return; }
    if (L.rvPlaying?.i === i) { if (th.classList.contains('on')) rcVozPlayback(tv, c.live); return; }
    rcVozStop(th); th.classList.remove('on');
    const playing = { i }; L.rvPlaying = playing;
    th.querySelector('.cap b').textContent = x.nome;
    Promise.resolve(Vid.get(vozKey(i))).then(f => f || x.video).then(source => {
      if (L.rvPlaying !== playing || !th.isConnected) return;
      if (!source) { L.rvPlaying = null; return; }
      const u = typeof source === 'string' ? source : (L.rvUrl = URL.createObjectURL(source));
      if (tv.getAttribute('src') !== u) tv.src = u;
      th.classList.add('on');
      rcVozPlayback(tv, cena()?.live || c.live);
    });
  }
  function rcVozes(c) {
    const l = c.live, box = $('#rcVz'); if (!box) return;
    const seen = new Set(l.vozVistas || []);
    $$('#rcVz .vz').forEach((el, k) => { el.classList.toggle('selected', l.voz === k); el.classList.toggle('seen', seen.has(k)); });
    box.classList.toggle('playing', l.voz >= 0);
    rcVozPlay(c);
  }
  function rcWireVozes(c) {
    const cmd = (action, extra) => hooks.emit && hooks.emit('cena:cmd', { kind: 'reconhecimento', action, ...extra });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-rv]'), card = e.target.closest('.vz'), cc = cena();
      if (!cc || cc.kind !== 'reconhecimento' || cc.live.fase !== 'vozes') return;
      if (b && root.contains(b)) {
        e.preventDefault(); e.stopPropagation();
        return cmd(b.dataset.rv, { n: +b.dataset.n });
      }
      if (card && cc.live.voz !== +card.dataset.i) cmd('voz', { n: +card.dataset.i });
    });
    $$('#rcVz .vz').forEach(card => {
      const i = +card.dataset.i, x = c.vozes[i];
      const set = f => { if (!isVideo(f)) return; card.classList.add('has'); Vid.set(vozKey(i), f).then(() => hooks.report && hooks.report()); const cc = cena(); if (cc?.live.voz === i) { L.rvPlaying = null; rcVozPlay(cc); } };
      card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('drop'); });
      card.addEventListener('dragleave', () => card.classList.remove('drop'));
      card.addEventListener('drop', e => { e.preventDefault(); card.classList.remove('drop'); set(e.dataTransfer.files[0]); });
      if (x.video) card.classList.add('has');
      else Vid.available(vozKey(i)).then(has => { if (has && card.isConnected) card.classList.add('has'); });
    });
    const tv = $('#rcTh video'); if (!tv) return;
    tv.addEventListener('loadedmetadata', () => { if (tv.videoWidth && tv.videoHeight) tv.parentNode.style.aspectRatio = `${tv.videoWidth} / ${tv.videoHeight}`; }); // o vídeo em pé (celular) não fica com faixas pretas enormes
    tv.addEventListener('play', () => { L.rcDuck = true; hooks.duck && hooks.duck(true); });
    ['pause', 'ended'].forEach(t => tv.addEventListener(t, () => { L.rcDuck = false; hooks.duck && hooks.duck(false); }));
    tv.addEventListener('click', () => { const cc = cena(); if (cc?.live.voz >= 0) cmd('vozVideo', { on: tv.paused }); });
    tv.addEventListener('ended', () => {
      const cc = cena();
      if (cc?.kind === 'reconhecimento' && tv.isConnected && L.rvPlaying && L.rvPlaying.i === cc.live.voz && !cc.live.vozPaused) hooks.emit && hooks.emit('cena:fim', { kind: 'reconhecimento', voz: cc.live.voz });
    });
  }
  const PASSOS = ['categoria', 'indicados', 'carga', 'sorteio', 'vencedor'];
  // os indicados entram como cartas viradas (anônimas): ninguém vê os nomes antes da revelação
  function rcShowNom(el, x, type) { if (!el || el.classList.contains('in')) return; el.classList.add('in'); if (type) sfx('blip'); }
  // a carta vira e mostra quem foi reconhecido
  function rcFlip(el, w) {
    if (!el || !w || el.classList.contains('flip')) return;
    const f = el.querySelector('.front'), ph = f.querySelector('.ph'); ph.innerHTML = faces(w); if (w.boneco) { ph.classList.add('boneco'); ph.innerHTML = `<img src="${esc(w.boneco)}" alt="">`; } else if (w.caric) { const cv = document.createElement('video'); cv.muted = true; cv.loop = true; cv.playsInline = true; cv.preload = 'auto'; cv.addEventListener('loadeddata', () => { ph.classList.add('caric'); ph.replaceChildren(cv); cv.play().catch(() => {}); }, { once: true }); cv.src = w.caric; } f.querySelector('b').textContent = w.nome; f.querySelector('small').textContent = w.projeto;
    el.classList.add('in', 'flip');
  }
  function rcCharge(v, nivel) {
    const f = $('#rcFill'); if (!f) return; v = Math.max(0, Math.min(1, v));
    const vu = $('#rcVu'); // medidor do som da sala: acende conforme o barulho; sem notícias do microfone por 1 s, apaga
    if (vu) {
      const n = Math.max(0, Math.min(1, Number(nivel) || 0)), bars = vu.querySelectorAll('.bars i'), on = Math.round(n * bars.length);
      bars.forEach((b, i) => b.classList.toggle('on', i < on)); vu.classList.toggle('loud', n > .6);
      const gw = vu.closest('.rc-gw'); if (gw) gw.style.setProperty('--n', n.toFixed(2));
      clearTimeout(L.vuT); if (n > 0) L.vuT = later(1000, () => rcCharge(v, 0));
    }
    f.style.width = v * 100 + '%'; $('#rcNum').textContent = (v * 1.21).toFixed(2);
    const cer = $('#rcCer'); if (cer && cer.dataset.passo === 'carga') { $('#rcLed').textContent = `CHARGING… ${Math.round(v * 100)}%`; cer.style.setProperty('--e', v); }
  }
  function rcStrike(card) { // o raio cai no vencedor
    const svg = $('#rcBolt'), cer = $('#rcCer'); if (!svg || !card || !cer) return;
    const W = innerWidth, H = innerHeight, r = card.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * .3;
    let px = x + (Math.random() - .5) * W * .18, py = 0, d = `M${px} ${py}`;
    for (let i = 1; i <= 7; i++) { py = y * i / 7; px = i === 7 ? x : x + (Math.random() - .5) * W * .1 * (1 - i / 7); d += ` L${px} ${py}`; }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = `<path d="${d}"/><path d="M${x + (Math.random() - .5) * 60} ${y * .35} L${x + W * .11} ${y * .55} L${x + W * .09} ${y * .7}" style="stroke-width:3"/>`;
    svg.style.opacity = 1; let f = 0; const fl = every(70, () => { svg.style.opacity = f % 2 ? 0 : 1; if (++f > 7) { clearInterval(fl); svg.style.opacity = 0; } });
    sfx('thunder'); later(120, () => sfx('thunder')); flash(); cer.classList.add('shake'); later(600, () => cer.classList.remove('shake'));
    $$('#rcNoms .nom').forEach(el => { el.classList.remove('hot'); el.classList.add(el === card ? 'win' : el.classList.contains('prev') ? 'prev' : 'out'); });
    const c = cena(), p = c && c.premios[c.live.premio]; if (p && !(winnerOf(p) || {}).video) later(180, () => { rcFlip(card, winnerOf(p)); sfx('reveal'); });
  }
  // (só neste arquivo) o vencedor com bonequinho e vídeo: o raio cai → o vídeo dele → a carta vira com o bonequinho → o cartaz com ele de corpo inteiro
  function rcWinner(c, p, fresh) {
    const w = winnerOf(p), o = $('#rcWin'); if (!w || !o) return;
    $('#rcWk').textContent = `AND THE ${p.n.replace(/^the\s+/i, '').toUpperCase()} AWARD ${(p.ja || []).length ? 'ALSO ' : ''}GOES TO…`;
    $('#rcWav').innerHTML = w.boneco ? `<img class="wb" src="${esc(w.boneco)}" alt="">` : faces(w); o.classList.toggle('boneco', !!w.boneco);
    if (w.boneco) { const ws = String(w.nome).trim().split(/\s+/), cut = Math.max(1, Math.floor(ws.length / 2)); o.querySelector('.wn').innerHTML = [ws.slice(0, cut), ws.slice(cut)].filter(x => x.length).map((x, k) => `<span class="bttf"${k ? '' : ' id="rcWn"'}>${esc(x.join(' '))}</span>`).join(''); } else o.querySelector('.wn').innerHTML = `<span class="bttf" id="rcWn">${esc(w.nome)}</span>`; // o nome bem grande, em 2 linhas $('#rcWp').textContent = w.projeto.toUpperCase();
    const cards = $$('#rcNoms .nom'), card = cards[p.vencedor];
    cards.forEach((el, j) => { el.classList.remove('hot'); el.classList.add(j === p.vencedor ? 'win' : el.classList.contains('prev') ? 'prev' : 'out'); });
    $('#rcCer').classList.remove('dim');
    if (!fresh) { rcFlip(card, w); o.classList.add('on'); $('#rcLed').textContent = w.nome.toUpperCase(); $('#rcWc').textContent = p.citacao ? `“${p.citacao}”` : ''; return; }
    const here = () => $('#rcCer') && $('#rcCer').dataset.passo === 'vencedor';
    const th = $('#rcVidTh'), v = th && th.querySelector('video'), withVideo = !!(w.video && th);
    const poster = () => { // o cartaz grande, com a citação
      if (!here() || o.classList.contains('on')) return;
      L.rcStage = 'poster';
      o.classList.add('on'); sfx('reveal'); confetti(160, .19, .78); later(500, () => confetti(160, .81, .78));
      if (p.citacao) later(900, () => typeTo($('#rcWc'), `“${p.citacao}”`, 35));
    };
    const flip = () => { // a carta vira: aqui aparece quem ganhou
      if (!here() || L.rcStage === 'flip' || L.rcStage === 'poster') return;
      L.rcStage = 'flip';
      if (th) { th.classList.remove('on'); v.pause(); }
      rcFlip(card, w); sfx('reveal'); flash();
      scramble($('#rcLed'), w.nome.toUpperCase(), 900);
      later(300, () => confetti(200, .5, .45));
      later(2600, poster);
    };
    L.rcPoster = poster; L.rcFlipNow = flip; L.rcStage = withVideo ? 'video' : null;
    if (!withVideo) return flip();
    // o vídeo primeiro: a carta continua virada até ele acabar
    if (v.getAttribute('src') !== w.video) v.src = w.video;
    th.querySelector('.cap b').textContent = p.n; th.querySelector('.cap span').textContent = `THE 2026 AWARD FOR ${p.k}`;
    const tag = th.querySelector('.wtag'); // o nome dele no canto, durante o vídeo
    if (tag) { tag.classList.remove('on'); tag.classList.toggle('left', w.lado === 'esq'); tag.querySelector('small').textContent = `${p.n.toUpperCase()} · WINNER`; const ws = String(w.nome).trim().split(/\s+/), cut = Math.max(1, Math.floor(ws.length / 2)); tag.querySelector('.wtn').innerHTML = [ws.slice(0, cut), ws.slice(cut)].filter(x => x.length).map(x => `<span class="bttf">${esc(x.join(' '))}</span>`).join(''); }
    v.onended = flip; th.querySelector('.skip').onclick = flip;
    v.onplay = () => hooks.duck && hooks.duck(true); v.onpause = () => hooks.duck && hooks.duck(false);
    later(700, () => {
      if (!here() || L.rcStage !== 'video') return;
      v.currentTime = 0; v.muted = false; th.classList.add('on');
      later(1500, () => { if (L.rcStage === 'video' && tag) tag.classList.add('on'); });
      v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    });
  }
  // → no passador durante a revelação de um vencedor com vídeo: vídeo → carta → cartaz, um passo por vez
  window.__rcSkip = () => {
    const cer = $('#rcCer'), cc = cena(); if (!cer || cer.dataset.passo !== 'vencedor' || !cc) return false;
    const p = cc.premios[cc.live.premio], w = p && winnerOf(p);
    if (!w || !w.video || $('#rcWin').classList.contains('on')) return false;
    if (L.rcStage === 'video' && L.rcFlipNow) L.rcFlipNow(); else if (L.rcPoster) L.rcPoster();
    return true;
  };
  // → no passador durante o sorteio: o holofote para na carta do vencedor e o raio cai na hora
  window.__rcStrikeNow = () => {
    const cer = $('#rcCer'), cc = cena(); if (!cer || cer.dataset.passo !== 'sorteio' || !cc) return false;
    const p = cc.premios[cc.live.premio], el = $$('#rcNoms .nom'); if (!p || p.vencedor === undefined || !el[p.vencedor]) return false;
    cer.dataset.passo = 'strike'; // os passos do holofote e o raio agendado conferem isso e param
    el.forEach(x => x.classList.remove('hot')); el[p.vencedor].classList.add('hot'); if ($('#rcLed')) $('#rcLed').textContent = `NOMINEE ${p.vencedor + 1} ?`;
    rcStrike(el[p.vencedor]); return true;
  };
  function rcPasso(c) {
    const l = c.live, p = c.premios[l.premio], cer = $('#rcCer'); if (!p || !cer) return;
    const el = $$('#rcNoms .nom'), since = now() - l.at, idx = PASSOS.indexOf(l.passo);
    cer.dataset.passo = l.passo; $$('.rc-steps i').forEach((x, i) => x.classList.toggle('on', i <= idx));
    cer.classList.toggle('dim', l.passo === 'sorteio');
    if (l.passo === 'categoria') { $('#rcLed').textContent = '— — —'; if (since < 1500) { sfx('thunder'); flash(); } return; }
    if (l.passo === 'indicados') { // um por um, com suspense
      const ledN = `${el.length} NOMINEES · SEALED`;
      if (since < 600) { scramble($('#rcLed'), ledN); sfx('roll', el.length + 1); } else $('#rcLed').textContent = ledN;
      p.indicados.forEach((x, j) => { const d = 500 + j * 650 - since; if (d <= 0) rcShowNom(el[j], x, false); else later(d, () => rcShowNom(el[j], x, true)); });
      return;
    }
    p.indicados.forEach((x, j) => rcShowNom(el[j], x, false));
    (p.ja || []).forEach(j => { if (el[j]) { rcFlip(el[j], p.indicados[j]); el[j].classList.add('prev'); } }); // o 1º vencedor do prêmio continua à mostra
    if (l.passo === 'carga') { if (since < 800) sfx('hum', 6); return rcCharge(l.carga, l.nivel); }
    rcCharge(1);
    if (l.passo === 'sorteio') { // o holofote passa pelas cartas viradas cada vez mais devagar até parar na do vencedor; pausa; raio; a carta vira
      const n = el.length, win = p.vencedor, total = l.sorteioMs || 8600, strikeAt = total - 900, limit = strikeAt - 1300, seq = [];
      let t = 0, d = 55, k = Math.floor(l.at / 7) % n;
      for (;;) { if ((p.ja || []).includes(k % n)) { k++; continue; } seq.push([t, k % n]); if (t >= limit * .78 && k % n === win) break; k++; d = Math.min(560, d * 1.075); t += d; }
      const scale = Math.min(1, limit / Math.max(1, t));
      if (since < 400) { sfx('thunder'); flash(); sfx('roll', limit / 1000); }
      for (const [at, j] of seq) later(at * scale - since, () => { if (cer.dataset.passo !== 'sorteio') return; el.forEach(x => x.classList.remove('hot')); el[j].classList.add('hot'); $('#rcLed').textContent = `NOMINEE ${j + 1} ?`; sfx('key', j); });
      later(strikeAt - since, () => { if (cer.dataset.passo === 'sorteio') rcStrike(el[win]); });
      return;
    }
    rcWinner(c, p, since < 1500);
  }
  function mReconhecimento(c, first) {
    const l = c.live, p = L.rc || {};
    if (l.fase === 'estags') rcEstags(c, first);
    if (l.fase === 'vozes') { // o recado dos stakeholders: as cartas entram uma a uma; a carta aberta toca o vídeo
      if (first) { rcWireVozes(c); later(300, () => sfx('reveal')); rcVozes(c); }
      else if (p.voz !== l.voz || p.vozVistas !== (l.vozVistas || []).join()) { rcVozes(c); if (l.voz >= 0 && p.voz !== l.voz) sfx('blip'); }
      else if (p.vozPaused !== l.vozPaused) rcVozPlay(c);
    }
    if (l.fase === 'hall' && first) { sfx('reveal'); c.premios.forEach((x, i) => later(500 + i * 350, () => confetti(90, .12 + i * (.76 / Math.max(1, c.premios.length - 1)), .62))); }
    if (l.fase === 'intro' && first) later(700, () => sfx('hum', 3));
    if (l.fase === 'cerimonia' && (first || p.passo !== l.passo || p.at !== l.at)) rcPasso(c);
    else if (l.fase === 'cerimonia' && l.passo === 'carga') rcCharge(l.carga, l.nivel);
    // o Painel do Doc pediu "pular" (no HTML, a seta →): no sorteio o raio cai já; com o vídeo do vencedor tocando, vídeo → carta → cartaz
    if (!first && l.pular && p.pular !== undefined && l.pular !== p.pular && l.fase === 'cerimonia') {
      if (l.passo === 'sorteio') window.__rcStrikeNow && window.__rcStrikeNow(); else if (l.passo === 'vencedor') window.__rcSkip && window.__rcSkip();
    }
    L.rc = { passo: l.passo, at: l.at, voz: l.voz, vozVistas: (l.vozVistas || []).join(), vozPaused: l.vozPaused, pular: l.pular || 0 };
  }

  /* ================= INTERVALO ================= */
  const IV_ST = { idle: 'THE BREAK IS ABOUT TO START', run: '● REFUELING…', paused: '❚❚ PAUSED', done: '⚡ 1.21 GW · FULL TANK · BACK TO YOUR SEATS' };
  const vIntervalo = c => `${head(c)}<h1 class="cn-h1">${fire(c.titulo)}</h1>
    <div class="iv-row"><div class="iv-ring"><svg viewBox="0 0 200 200"><circle class="bg" cx="100" cy="100" r="90"/><circle class="fg" id="ivRing" cx="100" cy="100" r="90" stroke-dasharray="565.5" stroke-dashoffset="0"/></svg><div class="cd" id="ivCd">--:--</div></div>
      <div class="iv-side"><p>${esc(c.texto)}</p><div class="iv-st" id="ivSt"></div></div></div>
    <div class="iv-alert" id="ivAlert" role="alert" aria-hidden="true"><i class="ia-stripes"></i>
      <div class="ia-box"><div class="ia-ico">⚠</div><div class="ia-k">${esc(c.alertaTitulo || 'Emergency alert')}</div><h2>BACK TO YOUR SEATS</h2><p>${esc(c.alertaTexto || '')}</p><small>${esc(c.alertaOrigem || '')}</small></div>
      <i class="ia-stripes"></i></div>`;
  function tIntervalo(c, first) {
    const l = c.live, cd = $('#ivCd'); if (!cd) return;
    if (first) sfx('whoosh');
    const ph = l.phase === 'run' && l.endsAt && l.endsAt <= now() ? 'done' : l.phase, left = ph === 'run' ? Math.max(0, Math.ceil((l.endsAt - now()) / 1000)) : ph === 'done' ? 0 : l.remaining;
    cd.textContent = fmt(left); $('#ivRing').style.strokeDashoffset = 565.5 * (1 - left / Math.max(1, l.duration));
    root.dataset.phase = ph; root.classList.toggle('last', ph === 'run' && left <= 60);
    $('#ivSt').textContent = IV_ST[ph] || '';
    if (ph === 'done' && L.ivPhase === 'run') flash();
    if (ph === 'run' && L.ivPhase && L.ivPhase !== 'run' && L.ivPhase !== 'paused') sfx('reveal'); // o cronômetro começou
    L.ivPhase = ph;
    // Alerta de volta do intervalo (o cronômetro zerou ou o Doc disparou): tela cheia, no estilo de um alerta de emergência, com a sirene.
    const al = l.alerta || 0, box = $('#ivAlert');
    if (box && al !== (L.ivAlert || 0)) {
      L.ivAlert = al; clearInterval(L.ivSiren);
      if (!al && window.Trilha && Trilha.hush) Trilha.hush(); // "Silenciar o alerta": a sirene que está tocando para na hora
      box.classList.toggle('on', !!al); box.setAttribute('aria-hidden', String(!al)); document.body.classList.toggle('iv-alerting', !!al);
      if (al && now() - al < 20000) { let n = 0; flash(); sfx('alarm'); L.ivSiren = every(8000, () => { if (++n > 3) return clearInterval(L.ivSiren); sfx('alarm'); }); } // insiste mais três vezes
    }
  }

  /* ================= VISÃO 2027 =================
   * Primeiro a capa do bloco (o nome e quem conduz). Quando o Doc abre a estratégia, o arquivo original (sem alterações)
   * ocupa a tela inteira, por cima de tudo: sem moldura, sem o relógio do telão e sem as linhas de TV. */
  const vVisao = c => `${cover(c, { title: c.titulo, sub: c.nota })}
    <div class="vs-full" id="vsFull" aria-hidden="true"><iframe id="vsFrame" title="CDIO LATAM 2027 Strategy"></iframe></div>`;
  function mVisao(c, first) {
    const fr = $('#vsFrame'), full = $('#vsFull'), intro = !!c.live.intro, open = !!c.live.aberta; if (!fr) return;
    coverLive(first);
    // Sem a abertura em vídeo, a página vai direto para o mapa da estratégia (igual ao deck): o arquivo não é alterado,
    // só se clica no botão "Go to 2027 Strategy" dele depois de carregar.
    const skip = () => { try { const d = fr.contentDocument, w = fr.contentWindow; if (!d || !d.head || L.vsIntro) return; const s = d.createElement('style'); s.textContent = '#intro,#replay{display:none!important}'; d.head.appendChild(s); const k = d.getElementById('intro-skip'); if (k) k.click(); d.documentElement.classList.remove('intro-on'); setTimeout(() => { try { if (typeof w.fit === 'function') w.fit(); } catch { /* segue */ } }, 1000); } catch { /* outra origem: fica como está */ } };
    // Sem a abertura, a página já carrega atrás da capa (abre na hora). Com a abertura em vídeo, só carrega quando o Doc abre.
    const playback = () => {
      const active = cena();
      if (active?.kind !== 'visao' || !active.live.aberta || !active.live.intro || !active.live.video) return;
      const doc = fr.contentDocument, video = doc?.getElementById('intro-video');
      if (!video?.getAttribute('src') || !doc.documentElement.classList.contains('intro-on')) return;
      if (active.live.video.play) video.play().catch(() => {});
      else video.pause();
    };
    if (first) {
      L.vsIntro = intro; L.vsOpen = false;
      fr.addEventListener('load', () => { skip(); playback(); });
      if (!intro) fr.src = c.src;
    }
    else if (L.vsIntro !== intro) { L.vsIntro = intro; if (!intro || open) fr.src = c.src; } // o Doc ligou/desligou a abertura: carrega de novo
    if (open !== L.vsOpen) {
      L.vsOpen = open;
      if (open && intro) fr.src = c.src;
      if (!open) fr.contentDocument?.getElementById('intro-video')?.pause();
      full.classList.toggle('on', open); full.setAttribute('aria-hidden', String(!open)); document.body.classList.toggle('vs-open', open);
      if (open && !first) { flash(); sfx('whoosh'); later(300, () => sfx('reveal')); }
      if (open) later(700, () => { try { const w = fr.contentWindow; if (w && typeof w.fit === 'function') w.fit(); } catch { /* segue */ } });
    }
    if (L.vsVideoAt !== c.live.video?.at) {
      L.vsVideoAt = c.live.video?.at;
      playback();
    }
  }

  /* ================= ENCERRAMENTO =================
   * Depois da Visão 2027: só a capa do capítulo que fecha o townhall, com quem conduz (Claudia, Fermín e Resck) e a frase final
   * embaixo do título (o trecho entre *asteriscos* vem no estilo do logo do filme). */
  function vEncerramento(c) {
    const [a = '', hi = '', b = ''] = String(c.frase || '').split('*');
    const frase = `${esc(a)}${hi ? `<span class="bttf">${esc(hi.trim())}</span>` : ''}${esc(b)}`;
    return cover(c, { title: c.titulo, subHtml: c.frase ? `<p class="cv-sub en-frase">${frase}</p>` : '' });
  }

  /* ================= CAPA DO BLOCO JORNADA 2026 =================
   * O bloco começa pela capa (o nome e quem conduz); depois vêm a Estratégia 2026 e o almanaque de dezembro a janeiro. */
  const vCapaJornada = c => cover(c, { title: c.titulo, sub: c.sub });

  /* ================= CAPA DO BLOCO SUCESSO =================
   * Só o título e quem apresenta, com a transição do filme na entrada; o roteiro da viagem vem logo depois. */
  const vSucessoCapa = c => cover(c, { title: c.titulo });

  /* ================= O ROTEIRO DA VIAGEM (abre o bloco Sucesso: o slide 2 do PPT) =================
   * A linha do tempo com as 5 paradas (ícone no círculo colorido e o cartão com o mostrador de LED), em inglês. A linha se desenha da esquerda para a direita e as paradas acendem uma a uma; quem conduz fica embaixo. */
  const RV_C = ['var(--cyan)', 'var(--yellow)', 'var(--magenta)', 'var(--orange)', 'var(--yellow)', 'var(--green)'];
  const vCapaSucesso = c => {
    const ps = c.paradas || [];
    return `<div class="rv">${head(c)}<h1 class="rv-title"><span class="bttf">${esc(plain(c.titulo))}</span></h1>${c.sub ? `<p class="rv-sub">${esc(c.sub)}</p>` : ''}
      <div class="rv-road" style="--n:${ps.length}"><div class="rv-line"><i></i><i></i></div>
        ${ps.map((p, i) => `<div class="rv-stop" style="--i:${i};--c:${RV_C[i % RV_C.length]}"><div class="rv-ic"><img src="../public/img/sucesso/${esc(p.ic)}.png" alt=""></div>
          <div class="rv-card"><div class="rv-led">${esc(p.quando)}</div><b>${pad(i + 1)} · ${esc(p.tag)}</b><span>${esc(p.txt)}</span></div></div>`).join('')}</div>
      ${hostsRow(c, 'sm rv-hosts', 'WITH')}</div>`;
  };

  function mCapaSucesso(c, first) { // a linha se desenha (.4 s) e as paradas acendem (.6 s + .32 s cada, como no CSS)
    if (!first) return;
    const n = (c.paradas || []).length;
    later(400, () => sfx('whoosh'));
    for (let i = 0; i < n; i++) later(600 + i * 320, () => sfx('blip'));
    later(600 + n * 320 + 300, () => sfx('reveal'));
  }

  /* ================= ENCERRAMENTO DO SUCESSO (depois da dinâmica 4) =================
   * slide 7 → slide 8 → vídeo de abertura (tela cheia) → a nuvem com as respostas da dinâmica 4 (Look Ahead) até o apresentador avançar →
   * vídeo de encerramento → "Obrigado(a)! Destino: 2027" por cima da nuvem. Cada fase prepara somente o próximo filme. A fase vem do servidor. Quando um vídeo acaba, o telão do Doc avisa e a próxima fase entra
   * sozinha. O painel avança da nuvem para o segundo vídeo. As respostas só chegam ao telão logado no Painel do Doc. */
  const SF_C = ['var(--yellow)', 'var(--magenta)', 'var(--orange)', 'var(--cyan)'];
  function vSucFim(c) {
    return `<div class="sf" id="sf" data-fase="${esc((c.live || {}).fase || 'slide7')}">
      <div class="sf-l sf-s7"><div class="sf-tag">${esc(String(c.tag || '').toUpperCase())}</div><h1 class="sf-h1">${esc(c.titulo)}</h1>
        <div class="sf-cards">${(c.cards || []).map((x, i) => `<div class="sf-card" style="--c:${SF_C[i % SF_C.length]};--i:${i}"><div class="sf-led">${esc(x.k)}</div><div><b>${esc(x.t)}</b><small>${esc(x.d)}</small></div></div>`).join('')}</div>
        <p class="sf-txt"><b class="o">${esc(c.destaque)}</b> <b>${esc(c.destaque2)}</b> ${esc(c.texto)}</p>
        <p class="sf-q"><i>${esc(c.pergunta)}</i> <b>${esc(c.pergunta2)}</b></p></div>
      <div class="sf-l sf-s8"><div class="sf-bolt"><img src="../public/img/sucesso/refletir.png" alt=""></div>
        <p class="sf-f1">${esc(c.frase)}</p><p class="sf-f2">${esc(c.frase2)}</p><div class="sf-thanks">${esc(c.obrigado)}</div></div>
      <div class="sf-l sf-cloud"><div class="sf-ctop"><div><div class="cn-head"><span class="cn-kick">${esc(String(c.nuvemFaixa || '').toUpperCase())}</span></div><h1 class="cn-h1">${fire(c.nuvemTitulo)}</h1></div>
          <div class="nv-n"><b id="sfCount">0</b><small>ANSWERS</small></div></div>
        <div class="nv-box solo sf-cv"><canvas id="sfCloud"></canvas>
          <div class="sf-doc" id="sfDoc" data-pose="right" role="img" aria-label="Doc pointing at the words">
            <img data-pose="right" src="../public/img/sucesso/doc-look-ahead-right.webp" alt="">
            <img data-pose="left" src="../public/img/sucesso/doc-look-ahead-left.webp" alt="">
            <img data-pose="up" src="../public/img/sucesso/doc-look-ahead-up.webp" alt="">
          </div>
        </div>
        </div>
      ${c.videoAbertura ? `<video class="sf-video" id="sfV1" data-fase="video1" playsinline preload="auto" data-src="${esc(c.videoAbertura)}"></video>` : ''}
      ${c.videoFinal ? `<video class="sf-video" id="sfV2" data-fase="video2" playsinline preload="auto" data-src="${esc(c.videoFinal)}"></video>` : ''}
      <div class="sf-hint" id="sfHint"></div></div>`;
  }
  function mSucFim(c, first) {
    const box = $('#sf'), l = c.live || {}, f = l.fase || 'slide7'; if (!box) return;
    const hint = $('#sfHint'), vids = [$('#sfV1'), $('#sfV2')].filter(Boolean);
    const want = vids.find(v => v.dataset.fase === f) || null, video = f === 'video1' || f === 'video2';
    // Só o filme em exibição ou o imediatamente seguinte reserva rede e decodificador.
    const next = video ? f : f === 'nuvem' ? 'video2' : f === 'fim' ? null : 'video1';
    for (const v of vids) {
      if (v.dataset.fase !== next) releaseVideo(v);
      else if (!v.hasAttribute('src')) {
        const prep = v.dataset.fase === 'video1' && opening?.url === v.dataset.src ? opening : null;
        if (prep?.pending && !video) continue;
        v.src = prep?.local || v.dataset.src;
      }
    }
    const say = html => { hint.innerHTML = html || ''; hint.classList.toggle('on', !!html); };
    if (first) {
      L.sfFase = f;
      const frame = $('#sfDoc');
      if (window.NuvemDePalavras && $('#sfCloud')) L.sfCloud = new NuvemDePalavras($('#sfCloud'), { ...soloCloud, doc: frame, scale: 1.2, empty: 'AGUARDANDO AS RESPOSTAS DO LOOK AHEAD…' });
      const cloud = L.sfCloud;
      Promise.all([...frame.querySelectorAll('img')].map(img => img.decode())).then(() => {
        if (!frame.isConnected) return;
        frame.dataset.ready = 'true';
        if (cloud) cloud.dirty = true;
      }).catch(() => { /* a nuvem continua quando os arquivos das poses não estão disponíveis */ });
      let previous = new Map(), polled = false, pending = false;
      const poll = async () => {
        if (pending || !['nuvem', 'fim'].includes(box.dataset.fase)) return;
        pending = true;
        try {
          const response = await fetch('/api/cena/sucfim/nuvem', { credentials: 'same-origin', cache: 'no-store' });
          if (!response.ok) return;
          const d = await response.json();
          if (!box.isConnected || L.sfCloud !== cloud) return;
          box.querySelector('#sfCount').textContent = d.count;
          if (!cloud) return;
          const empty = d.authenticated ? 'WAITING FOR THE LOOK AHEAD ANSWERS…' : 'OPEN THE SCREEN IN THE BROWSER LOGGED IN TO DOC\'S PANEL TO SEE THE ANSWERS';
          if (cloud.o.empty !== empty) { cloud.o.empty = empty; cloud.dirty = true; }
          const answers = new Map(d.answers.map(r => [r.id, r.answer]));
          const added = [...answers.keys()].some(id => !previous.has(id));
          if ([...previous].some(([id, answer]) => answers.get(id) !== answer)) {
            cloud.reset();
            previous.clear();
          }
          for (const [id, answer] of answers) if (!previous.has(id)) cloud.add(answer);
          previous = answers;
          if (added && polled && box.dataset.fase === 'nuvem') sfx('blip');
          polled = true;
        } catch { /* tenta de novo no próximo ciclo */ }
        finally { pending = false; }
      };
      L.sfPoll = poll; every(3000, poll);
      for (const v of vids) {
        v.addEventListener('ended', () => { const cc = cena(); if (cc && cc.kind === 'sucfim' && cc.live.fase === v.dataset.fase && !cc.live.paused && v.isConnected && hooks.emit) hooks.emit('cena:fim', { kind: 'sucfim', fase: v.dataset.fase, at: L.sfAt }); });
        v.addEventListener('error', () => { const cc = cena(); if (cc && cc.kind === 'sucfim') mSucFim(cc, false); });
        v.addEventListener('playing', () => { L.sfBlocked = false; say(''); });
      }
      root.addEventListener('click', () => { const cc = cena(); if (L.sfBlocked && cc) { L.sfBlocked = false; mSucFim(cc, false); } }); // sem um clique na tela, o navegador não deixa tocar com som
    }
    box.dataset.fase = f;
    if (first || L.sfFase !== f) L.sfPoll();
    if (L.sfCloud && (first || L.sfFase !== f)) {
      L.sfCloud.suspended = f !== 'nuvem' && f !== 'fim';
      L.sfCloud.dim = f === 'fim';
      L.sfCloud.dirty = true;
      L.sfCloud.docGesture = null;
    }
    if (L.sfFase !== f) { // entrou numa fase nova: o clarão e o som de revelação (a nuvem e o final)
      if (['nuvem', 'fim'].includes(f)) { flash(); sfx('reveal'); } else if (!video) sfx('blip');
      L.sfFase = f;
    }
    for (const v of vids) if (v !== want && !v.paused) v.pause();
    document.body.classList.toggle('ab-playing', video);                                      // em tela cheia: sem o relógio e as linhas de TV por cima
    const duck = !!want && !l.paused && !want.error;
    if (hooks.duck && !!L.sfDuck !== duck) { L.sfDuck = duck; hooks.duck(duck); }
    if (!video) { say(''); return; }
    if (!want) { say(`<b>NO VIDEO SET</b><small>Painel do Doc → Preparar → Agenda e cenas → Sucesso · encerramento</small>`); return; }
    if (l.paused) { want.pause(); say(''); return; }
    if (want.error) { // o arquivo não abriu: avisa e segue o roteiro (a nuvem ou o final) em vez de ficar na tela preta
      say(`<b>COULD NOT OPEN THE VIDEO</b><small>${esc(want.getAttribute('src'))} · moving on shortly</small>`);
      if (L.sfErr !== l.at) { L.sfErr = l.at; later(2500, () => { L.sfErr = null; const cc = cena(); if (cc?.kind === 'sucfim' && cc.live.fase === f && cc.live.at === l.at && !cc.live.paused && hooks.emit) hooks.emit('cena:fim', { kind: 'sucfim', fase: f, at: l.at }); }); }
      return;
    }
    if (L.sfAt !== l.at) { L.sfAt = l.at; try { want.currentTime = 0; } catch { /* ainda carregando */ } }
    if (want.paused && !want.ended) {
      want.volume = 1; const p = want.play();
      if (p && p.catch) p.catch(err => { if (err.name === 'NotAllowedError' && want.isConnected && cena()?.live.at === l.at && !cena().live.paused) { L.sfBlocked = true; say('<em>CLICK THE SCREEN TO PLAY THE VIDEO</em>'); } });
    }
  }

  /* ================= 88 MPH ================= */
  const MPH_MS = 6000; // do zero aos 88
  const vMph = c => `${head(c)}<div class="mp-row"><div class="mp-gauge"><svg viewBox="0 0 200 120"><defs><linearGradient id="mpG"><stop offset="0" stop-color="#2ee6d6"/><stop offset=".6" stop-color="#ff6a00"/><stop offset="1" stop-color="#ff2d55"/></linearGradient></defs>
        <path d="M20 110 A80 80 0 0 1 180 110" fill="none" stroke="#2a1d55" stroke-width="12" stroke-linecap="round"/><path id="mpArc" d="M20 110 A80 80 0 0 1 180 110" fill="none" stroke="url(#mpG)" stroke-width="12" stroke-linecap="round" stroke-dasharray="251.3" stroke-dashoffset="251.3"/></svg>
        <div class="mp-num"><b id="mpV">0</b><small>MPH</small></div></div>
      <div class="carbox warp"><canvas class="car3d" data-car></canvas></div></div>
    <div class="mp-msg" id="mpMsg"></div>`;
  function mpSet(v) { const el = $('#mpV'); if (!el) return; el.textContent = Math.round(v); $('#mpArc').style.strokeDashoffset = 251.3 * (1 - v / 88); }
  function mpArrive(c, fresh) {
    mpSet(88); root.classList.add('arrived');
    $('#mpMsg').innerHTML = `<span class="bttf">${esc(c.chegada)}</span><p>${esc(c.depois)}</p>`;
    if (fresh) { flash(); sfx('reveal'); confetti(260, .5, .45); later(600, () => confetti(160, .2, .7)); later(1100, () => confetti(160, .8, .7)); }
  }
  function mMph(c, first) {
    const at = c.live.at;
    if (!first && L.mpAt === at) return;
    L.mpAt = at; cancelAnimationFrame(L.mpRaf); root.classList.remove('arrived', 'go');
    const car = hooks.car && hooks.car();
    if (!at) { mpSet(0); $('#mpMsg').textContent = c.antes; if (car && car.reset) car.reset(0); return; }
    const since = now() - at;
    if (since >= MPH_MS) return mpArrive(c, false);
    root.classList.add('go'); $('#mpMsg').textContent = c.antes; sfx('warp', (MPH_MS - since) / 1000);
    let warped = false;
    (function f() {
      const k = Math.min(1, (now() - at) / MPH_MS), e = Math.pow(k, 1.6);
      mpSet(88 * e); if (car && car.setEnergy) car.setEnergy(Math.min(1, e * 1.1));
      if (!warped && MPH_MS * (1 - k) <= 2300 && car && car.doWarp) { warped = true; car.doWarp(); } // o carro entra no portal bem na hora dos 88
      if (k >= 1) return mpArrive(c, true);
      if (root && root.isConnected) L.mpRaf = requestAnimationFrame(f);
    })();
  }

  /* ---------- montagem ---------- */
  function vUniVoice(c) {
    if (!c.live.resultados) return cover(c, { title: 'UniVoice', sub: '2026 CDIO++ LATAM' });
    const panel = (title, items, tone) => `<section class="uv-panel uv-${tone}">
      <h2>${esc(title)}</h2>
      ${items.map(item => `<div class="uv-point"><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p></div>`).join('')}
    </section>`;
    const comparison = text => esc(text).replace(/([+−]\d+ pp)/g, value =>
      `<span class="${value.startsWith('+') ? 'uv-up' : 'uv-down'}">${value}</span>`);
    return `<header class="uv-heading">
        ${head(c)}
        <h1 class="uv-title"><span class="bttf">UniVoice</span> <span class="uv-edition">2026 CDIO++ LATAM</span></h1>
      </header>
      <div class="uv-metrics">${c.metrics.map(m => `<div class="uv-metric">
        <div class="uv-value">${esc(m.value)}</div>
        <div class="uv-label">${esc(m.label)}</div>
        <p>${comparison(m.comparison)}</p>
      </div>`).join('')}</div>
      <div class="uv-panels">${panel('Momentum to build on', c.momentum, 'momentum')}${panel('Priorities to unlock', c.priorities, 'priorities')}</div>
      <section class="uv-tools">
        <div><h2>Tools &amp; Technology</h2><p>${esc(c.tools)}</p></div>
        <div class="uv-gains"><div><strong>+14 pp</strong>BR</div><div><strong>+10 pp</strong>RP</div></div>
      </section>`;
  }
  const VIEW = { abertura: vAbertura, agenda: vAgenda, boasvindas: vBoasvindas, encerramento: vEncerramento, nuvem: vNuvem, plano26: vPlano26, capajornada: vCapaJornada, sucessocapa: vSucessoCapa, capasucesso: vCapaSucesso, sucfim: vSucFim, almanaque: vAlmanaque, ia26: vIa26, univoice: vUniVoice, reconhecimento: vReconhecimento, intervalo: vIntervalo, visao: vVisao, mph: vMph };
  const LIVE = { abertura: mAbertura, agenda: mAgenda, boasvindas: mBoasvindas, encerramento: (c, first) => coverLive(first), capasucesso: mCapaSucesso, nuvem: mNuvem, plano26: mPlano26, capajornada: (c, first) => coverLive(first), sucessocapa: (c, first) => coverLive(first), univoice: (c, first) => { coverLive(first && !c.live.resultados); if (first && c.live.resultados) { sfx('whoosh'); later(350, () => sfx('reveal')); } }, sucfim: mSucFim, almanaque: mAlmanaque, ia26: mIa26, reconhecimento: mReconhecimento, visao: mVisao, mph: mMph, intervalo: tIntervalo };
  // o que obriga a desenhar a cena de novo (o conteúdo, ou a fase do reconhecimento); o resto é atualização por cima
  function signature(c) {
    const { live, ...content } = c;
    const sig = JSON.stringify(content);
    if (c.kind === 'reconhecimento') return `${sig}|${live.fase}|${live.premio}|${(live.feitos || []).join()}`;
    if (c.kind === 'univoice') return `${sig}|${live.resultados}`;
    return sig;
  }
  function html(state) { const c = state && state.cena; return c && VIEW[c.kind] ? `<section class="cn cn-${c.kind}" id="cn">${VIEW[c.kind](c)}</section>` : ''; }
  function clear() {
    if (L.ivAlert && window.Trilha && Trilha.hush) Trilha.hush(); // saiu do intervalo com o alerta tocando: a sirene não invade a próxima tela
    timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; cancelAnimationFrame(L.mpRaf); if (L.vurl) URL.revokeObjectURL(L.vurl);
    if (L.car) { cancelAnimationFrame(L.car.raf); if (L.car.view) L.car.view.dispose(); } // o carro 3D da linha do tempo
    root?.querySelectorAll('video[src]').forEach(releaseVideo);
    if (L.iaUrl) URL.revokeObjectURL(L.iaUrl);                 // os vídeos dos casos (How AI Helped Us)
    if (L.rvUrl) URL.revokeObjectURL(L.rvUrl);                 // o recado dos stakeholders (Reconhecimento)
    if (L.iaPlaying && hooks.duck) hooks.duck(false);
    if (L.rcDuck && hooks.duck) hooks.duck(false);
    if (L.sfDuck && hooks.duck) hooks.duck(false);                                              // (o vídeo do encerramento do Sucesso)
    L = {};
  }
  function start(first) {
    const c = cena(); if (!c) return;
    if (first) document.body.classList.remove('vs-open', 'iv-alerting'); // a cena foi (re)desenhada: o que estava por cima de tudo sai
    if (LIVE[c.kind]) LIVE[c.kind](c, first);
  }
  function mount(el, state, h) {
    clear(); st = state; hooks = h || {}; offset = state.now - Date.now();
    root = el.querySelector('#cn'); const c = cena(); if (!root || !c) return;
    kind = c.kind; sig = signature(c); start(true);
  }
  function update(state) {
    st = state; offset = state.now - Date.now();
    const c = cena(); if (!c || !root || !root.isConnected) return;
    const s = signature(c);
    if (s !== sig) { // o conteúdo ou a fase mudou: redesenha por dentro (sem a transição do telão)
      const keepCar = c.kind === 'mph'; if (keepCar) return (sig = s, LIVE.mph(c, false));
      const hadCar = !!root.querySelector('[data-car]');
      clear(); sig = s; root.className = `cn cn-${c.kind}`; root.innerHTML = VIEW[c.kind](c);
      if (hooks.remount && (hadCar || root.querySelector('[data-car]'))) hooks.remount();
      start(true); return;
    }
    if (LIVE[c.kind]) LIVE[c.kind](c, false);
  }
  function unmount() { clear(); confetti.run++; const cv = $('#cnConfetti'); if (cv) cv.remove(); document.body.classList.remove('vs-open', 'iv-alerting', 'ab-playing'); root = null; kind = null; sig = ''; }
  function tick() { const c = cena(); if (c && root && c.kind === 'intervalo') tIntervalo(c); }
  function pulse(p) { if (p && p.kind === 'reconhecimento' && kind === 'reconhecimento') { const c = cena(); if (c && c.live.passo === 'carga') { c.live.carga = p.carga; c.live.nivel = p.nivel || 0; rcCharge(p.carga, p.nivel); } } }
  // O céu e a estrada continuam rodando no fundo em todas as cenas (parado, parecia que o telão tinha travado).
  // No vídeo de abertura o fundo fica bem escuro e sem raios (calm); nas cenas com texto, um pouco mais escuro (dim);
  // no intervalo, nas capas dos blocos e nos 88 MPH, com o céu vivo.
  const calm = state => { const c = state && state.cena; return !!c && c.kind === 'abertura'; };
  const dim = state => { const c = state && state.cena; return !!c && !['intervalo', 'mph', 'abertura', 'visao', 'encerramento', 'capajornada', 'sucessocapa'].includes(c.kind); };
  // nome para os circuitos de tempo da transição e a frase do deck
  const TR = { abertura: ['circuits', 'Roads? Where we\'re going, we don\'t need roads.'], agenda: ['circuits', 'Set the time circuits.'], boasvindas: ['clock', 'Doc gathers the crew.'], nuvem: ['circuits', 'The crew has something to say.'], plano26: ['clock', 'First, where we said we would go.'], capajornada: ['speed', 'Our year, month by month.'], ia26: ['fuel', 'Fasten your seatbelts.'], sucessocapa: ['speed', 'Your future is whatever you make it.'], capasucesso: ['speed', 'Set the time machine.'], sucfim: ['speed', 'Your future hasn\'t been written yet.'], almanaque: ['speed', 'Our year, month by month.'], reconhecimento: ['clock', 'The lightning is coming.'],
    intervalo: ['fuel', 'Mr. Fusion recharging.'], visao: ['speed', 'Where we\'re going…'], encerramento: ['clock', 'To be continued…'], mph: ['speed', 'Hold on…'] };
  const info = state => { const c = state && state.cena; if (!c) return null; const t = TR[c.kind] || TR.agenda; return { id: 'cena:' + c.kind, type: 'cena', name: plain(c.name), tr: { kind: t[0], ms: 3600, quote: [t[1], `${c.ato ? c.ato.n + ' · ' + c.ato.nome : 'CDIO HC + BPC · 2026 Townhall'}`] } }; };
  return { html, mount, update, unmount, tick, pulse, calm, dim, info, confetti, prepareOpening,
    videos: () => ({ ...Vid.has, 'suc-abertura': !!opening?.local }) };
})();
