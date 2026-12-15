#!/usr/bin/env node
/* Plano B · gravador
 *
 * Liga o servidor do townhall aqui mesmo (banco novo, numa pasta temporária), abre o Painel do Doc e o telão num Chromium
 * sem tela e passa o roteiro inteiro com o passador: a seta → no telão, exatamente como no evento (o telão manda a tecla,
 * o painel faz o mesmo que o botão principal do bloco). Guarda cada estado que o telão recebe, o que o telão manda de volta
 * (fim de vídeo, comandos das cenas, teclas) e as respostas das APIs que ele consulta. O montar.js transforma isso na pasta
 * plano-b/, que roda sem internet e sem servidor.
 *
 *   node scripts/plano-b/gravar.js            → plano-b/fonte/gravacao.json
 *
 * CELULAR=pasta: além disso, um participante (CELULAR_PESSOA, em CELULAR_IDIOMA pt|es) entra pelo celular e faz o check-in
 * pela tela; a cada tela nova o gravador fotografa o celular e o telão (pasta/NNN-cel.png, NNN-tel.jpg e pasta/fotos.json).
 *
 * Variáveis: PORTA (3555), SAIDA (arquivo), VIDEOS_REAIS=1 (toca os vídeos inteiros; sem isso, com ffmpeg instalado, cada
 * vídeo vira um clipe de 3 s só durante a gravação, porque a reprodução espera o fim do vídeo de verdade de qualquer jeito).
 *
 * Sem plateia: ninguém responde nada (a nuvem, os votos e as respostas do Sucesso ficam vazios, como num telão offline).
 * As Conexões precisam de gente com check-in para as rodadas existirem, então todo mundo da lista faz check-in quando o
 * roteiro chega nelas (os números do check-in ficam escondidos no plano B). Os cronômetros das Conexões e do intervalo não
 * são esperados: o gravador marca quando cada um acabaria e a reprodução segue sozinha nessa hora. */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { spawn, execFileSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  try { ({ chromium } = require(require.resolve('playwright', { paths: [process.cwd(), '/usr/lib/node_modules', '/usr/local/lib/node_modules'] }))); } catch {
    console.error('Precisa do Playwright: npm i --no-save playwright && npx playwright install chromium'); process.exit(1);
  }
}

const PORT = +process.env.PORTA || 3555;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = `gravador-plano-b-${process.pid}`;
const OUT = path.resolve(process.env.SAIDA || path.join(REPO, 'plano-b', 'fonte', 'gravacao.json'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'plano-b-'));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- clipe curto (só para gravar depressa) ---------- */
let CLIP = null;
if (process.env.VIDEOS_REAIS !== '1') {
  try {
    CLIP = path.join(TMP, 'clipe.mp4');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=30', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', '3',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', CLIP], { stdio: 'ignore' });
  } catch { CLIP = null; log('ffmpeg não encontrado: a gravação toca os vídeos inteiros (demora mais)'); }
}

/* ---------- foto de mentira para cada pessoa (8×8, uma cor): o estado gravado sai com o endereço da foto onde o telão
 * mostraria uma; no plano B esse endereço vira a foto de verdade (aberta com a chave) ou some (o telão usa as iniciais) ---------- */
function png(id) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const w = 8, h = 8, ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = (id * 53) & 255; row[2 + x * 3] = (id * 97) & 255; row[3 + x * 3] = (id * 31) & 255; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------- servidor ---------- */
let srv = null, srvLog = '';
function startServer() {
  const env = { ...process.env, PORT: String(PORT), DATA_DIR: path.join(TMP, 'data'), ADMIN_PASSWORD: PASS, DINAMICAS_PASSWORD: `${PASS}-equipe` };
  delete env.FOTOS_KEY; delete env.RESPOSTAS_KEY;
  fs.mkdirSync(env.DATA_DIR, { recursive: true });
  srv = spawn(process.execPath, [path.join(REPO, 'server', 'index.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', d => { srvLog += d; });
  srv.stderr.on('data', d => { srvLog += d; });
  srv.on('exit', c => { if (c) log('servidor saiu com', c); });
}
async function waitHealth() {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(`${BASE}/health`); if (r.ok) return; } catch { /* ainda subindo */ } await sleep(250); }
  throw new Error('O servidor não subiu:\n' + srvLog.slice(-2000));
}
const api = async (method, p, body) => {
  const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', 'x-admin-key': PASS }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* texto */ }
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${t.slice(0, 200)}`);
  return j;
};

/* ---------- ganchos no telão: tudo que entra e sai pelo socket ---------- */
const HOOK = () => {
  const R = window.__REC = { log: [] };
  const clone = x => { try { return x === undefined ? null : JSON.parse(JSON.stringify(x)); } catch { return null; } };
  let real;
  Object.defineProperty(window, 'io', {
    configurable: true,
    get() { return real; },
    set(v) {
      real = function (...args) {
        const s = v.apply(this, args);
        s.onAny((ev, ...a) => R.log.push({ t: Date.now(), k: 'in', ev, data: clone(a[0]) }));
        const emit = s.emit.bind(s);
        s.emit = (ev, ...a) => {
          const cbAt = a.findIndex(x => typeof x === 'function'), data = a.find(x => typeof x !== 'function');
          R.log.push({ t: Date.now(), k: 'out', ev, data: clone(data) });
          if (ev === 'hello' && cbAt >= 0) { const cb = a[cbAt]; a[cbAt] = res => { R.log.push({ t: Date.now(), k: 'in', ev: 'hello:ack', data: clone(res) }); cb(res); }; }
          return emit(ev, ...a);
        };
        return s;
      };
      Object.assign(real, v);
    },
  });
};

/* ---------- o que o passador faria agora (a mesma escolha do kbPlan do Painel do Doc) ---------- */
const PLAN = () => {
  const box = document.querySelector('#main .stepbox:not(.preview)'); if (!box) return { none: 'sem bloco' };
  const ok = sel => box.querySelector(sel + ':not([disabled])');
  const holdish = el => !!el && /^(⏸|❚❚)/.test(el.textContent.trim());
  const lbl = el => (el ? el.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : null);
  const fwd = ok('[data-kb=next]'), prim = ok('.sb-actions > .big'), nxt = ok('[data-act=goStep].next');
  const hold = !!prim && (prim.dataset.kb === 'hold' || holdish(prim));
  if (fwd) return { kind: 'fwd', label: lbl(fwd), prim: lbl(prim), hold };
  if (prim && prim.dataset.kb === 'arm') return { kind: 'armPrim', label: lbl(prim), arm: true, hold };
  if (prim && !hold) return { kind: 'prim', label: lbl(prim), hold };
  const skip = ok('[data-kb=arm]');
  if (skip) return { kind: 'skip', label: lbl(skip), arm: true, prim: lbl(prim), hold };
  if (nxt) return { kind: 'nxt', label: lbl(nxt), arm: hold || !!nxt.dataset.guard, prim: lbl(prim), hold, next: nxt.dataset.id };
  return null;
};

(async () => {
  startServer(); await waitHealth(); log('servidor no ar', BASE, TMP);
  // fotos de mentira para todo mundo da lista (o nome do arquivo é o nome da pessoa)
  const people = await (await fetch(`${BASE}/api/people`)).json();
  const imp = await api('POST', '/api/admin/photos', { files: people.map(p => ({ name: `${p.name}.png`, data: png(p.id).toString('base64') })) });
  log('fotos de mentira:', JSON.stringify(imp).slice(0, 160));

  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const telCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const admCtx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  const lg = await telCtx.request.post(`${BASE}/api/admin/login`, { data: { password: PASS } });
  if (!(await lg.json()).ok) throw new Error('login do telão falhou');
  await admCtx.addInitScript(p => { try { localStorage.setItem('bttf.admin', p); } catch { /* sem armazenamento */ } }, PASS);

  const events = [];   // tudo que aconteceu, em ordem: { t, k: 'in'|'out'|'http'|'mark', … }
  const tel = await telCtx.newPage();
  await tel.addInitScript(HOOK);
  if (CLIP) await tel.route(/\/videos\/.*\.(mp4|webm|mov)(\?.*)?$/i, r => r.fulfill({ path: CLIP, contentType: 'video/mp4', headers: { 'accept-ranges': 'none' } }));
  tel.on('response', async r => {
    let u; try { u = new URL(r.url()); } catch { return; }
    if (!u.pathname.startsWith('/api/') || u.pathname.startsWith('/api/photo/')) return;
    let body = null; try { body = await r.text(); } catch { /* sem corpo */ }
    events.push({ t: Date.now(), k: 'http', path: u.pathname + u.search, method: r.request().method(), status: r.status(), body });
  });
  const consoleErr = [];
  tel.on('console', m => { if (m.type() === 'error') consoleErr.push(m.text().slice(0, 300)); });
  tel.on('pageerror', e => consoleErr.push('pageerror: ' + String(e && e.message || e).slice(0, 300)));

  const adm = await admCtx.newPage();
  await adm.goto(`${BASE}/admin.html`);
  await adm.waitForFunction(() => !!document.querySelector('#main .stepbox'), null, { timeout: 30000 });
  await tel.goto(`${BASE}/telao.html`);
  await tel.waitForFunction(() => window.__REC && window.__REC.log.some(e => e.ev === 'hello:ack'), null, { timeout: 30000 });
  await sleep(1500);
  // destrava o áudio do telão (como a primeira tecla do passador faz)
  await tel.mouse.click(5, 5);

  let last = null, lastAt = Date.now();
  const pull = async () => {
    const got = await tel.evaluate(() => window.__REC.log.splice(0));
    for (const e of got) {
      events.push(e);
      if (e.k === 'in' && (e.ev === 'state' || e.ev === 'hello:ack')) { last = e.ev === 'state' ? e.data : e.data.state; lastAt = e.t; }
    }
  };
  const mark = (what, extra = {}) => events.push({ t: Date.now(), k: 'mark', what, ...extra });
  const telBusy = () => tel.evaluate(() => {
    const v = [...document.querySelectorAll('video')].some(x => !x.paused && !x.ended && x.readyState > 1 && x.offsetParent !== null);
    return { video: v, tr: !!document.querySelector('#tr.on') };
  });
  const now = () => Date.now() + ((last && last.now) ? 0 : 0);
  async function settle(quiet = 2200, max = 120000) {
    const t0 = Date.now();
    for (;;) {
      await pull();
      const b = await telBusy();
      const c = last && last.block === 'cena' && last.cena, l = c && c.live;
      const drawing = c && c.kind === 'reconhecimento' && l && l.passo === 'sorteio';
      if (!b.video && !b.tr && !drawing && Date.now() - lastAt > quiet) return;
      if (Date.now() - t0 > max) { log('⚠ espera longa demais, seguindo', JSON.stringify(b)); return; }
      await sleep(200);
    }
  }
  const stepOf = s => (s && s.step ? `${s.step.index + 1}/${s.step.total} ${s.step.id}` : '?');
  const desc = s => {
    if (!s) return '-';
    const c = s.cena, l = c && c.live;
    return `${stepOf(s)} ${s.block}${c ? ':' + c.kind : ''}${s.conn && s.block === 'connections' ? ':' + s.conn.phase + (s.conn.round ? 'r' + s.conn.round : '') : ''}${s.presentation ? ':suc ' + JSON.stringify((s.presentation.live || {}).phase || '') : ''}${l ? ' ' + JSON.stringify(l).slice(0, 110) : ''}`;
  };
  async function press(plan, why) {
    mark('press', { why, plan });
    await tel.keyboard.press('ArrowRight');
    if (plan && plan.arm) { await sleep(500); await tel.keyboard.press('ArrowRight'); }
  }

  /* ---------- o celular de um participante (CELULAR=pasta) ---------- */
  const CEL = process.env.CELULAR ? path.resolve(process.env.CELULAR) : null;
  const fotos = []; let cel = null, celSig = '', celNome = null; // a pessoa do celular já fez check-in (outro check-in a desconectaria)
  async function foto(titulo, nota) {
    if (!cel) return;
    await sleep(1200);
    const n = String(fotos.length + 1).padStart(3, '0');
    await cel.screenshot({ path: path.join(CEL, `${n}-cel.png`) });
    await tel.screenshot({ path: path.join(CEL, `${n}-tel.jpg`), type: 'jpeg', quality: 70 });
    const st = last && last.step;
    fotos.push({ n, passo: st ? st.id : '', indice: st ? st.index : -1, titulo, nota });
    fs.writeFileSync(path.join(CEL, 'fotos.json'), JSON.stringify(fotos, null, 1));
  }
  if (CEL) {
    fs.mkdirSync(CEL, { recursive: true });
    const nome = celNome = process.env.CELULAR_PESSOA || 'Marianna Dellamea'; const idioma = process.env.CELULAR_IDIOMA || 'pt';
    const celCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' });
    cel = await celCtx.newPage();
    await cel.goto(`${BASE}/`); await sleep(1500); await pull();
    await foto('Abrir o app', 'O QR code do telão abre o app no celular');
    await cel.click(`[data-action=start][data-lang=${idioma}]`); await sleep(800);
    await foto('Idioma escolhido', 'A pessoa procura o próprio nome');
    await cel.fill('#q', nome.split(' ')[0]); await sleep(800);
    await foto('Procurar o nome', '');
    await cel.click(`[data-action=pick] >> text=${nome}`); await sleep(800);
    await foto('Confirmar quem é', 'Antes do check-in, a pergunta da nuvem de palavras');
    if (await cel.$('#w1')) { await cel.fill('#w1', idioma === 'es' ? 'Innovación' : 'Inovação'); await sleep(300); }
    await cel.click('[data-action=checkin]'); await sleep(2500); await pull();
    await foto('Check-in feito', 'A pessoa está a bordo: o resto acontece sozinho, seguindo o telão');
    celSig = 'checkin';
  }
  const celFoto = async s => {
    if (!cel || !s) return;
    const c = s.cena, l = c && c.live;
    const sig = [s.step && s.step.id, s.block, c && c.kind, l && JSON.stringify(l).slice(0, 300), s.conn && s.block === 'connections' && s.conn.phase + (s.conn.round || ''),
      s.presentation && JSON.stringify(s.presentation.live || {}).slice(0, 200)].join('|');
    if (sig === celSig) return; celSig = sig;
    await foto(desc(s), '');
  };

  let checkedIn = false, guard = 0, stuck = 0, lastSig = '';
  for (let iter = 0; iter < 700; iter++) {
    await settle();
    const s = last;
    const plan = await adm.evaluate(PLAN);
    if (!plan) { log('✔ fim do roteiro'); break; }
    if (plan.none) { log('⚠', plan.none); await sleep(1000); if (++guard > 20) break; continue; }
    const sig = desc(s);
    await celFoto(s);
    log(`#${iter} ${sig}  ▶ ${plan.kind}: ${plan.label}${plan.arm ? ' (2×)' : ''}${plan.hold ? ' [hold]' : ''}`);

    // Conexões: todo mundo faz check-in antes da viagem (sem resposta: a nuvem já fechou)
    if (s.block === 'connections' && !checkedIn) {
      mark('dropStart', { why: 'check-in de todos' });
      const list = await (await fetch(`${BASE}/api/people`)).json();
      for (const p of list) { if (celNome && p.name === celNome) continue; try { await fetch(`${BASE}/api/checkin`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ personId: p.id }) }); } catch { /* segue */ } }
      checkedIn = true; await sleep(1500); await pull(); mark('dropEnd'); log(`  check-in de ${list.length} pessoas`);
      continue;
    }
    // cronômetro das Conexões rodando: em vez de esperar, o passador pula; a reprodução segue sozinha na hora em que ele acabaria
    const t = s.block === 'connections' && s.conn && s.conn.timer;
    if (t && !t.paused && t.endsAt && t.endsAt > Date.now() + 1500) {
      // (no evento a viagem anda sozinha quando o cronômetro zera: aqui ele "zera" na hora, pelo mesmo caminho do servidor)
      mark('timerSkip', { at: t.endsAt, kind: t.kind });
      await api('POST', '/api/admin/action', { type: 'skip' });
      await sleep(600); continue;
    }
    // almanaque tocando sozinho (um mês a cada 3,2 s, depois o resumo em uma página): o apresentador espera
    if (s.block === 'cena' && s.cena && s.cena.kind === 'almanaque' && s.cena.live && (s.cena.live.tocando || (s.cena.live.fim && !s.cena.live.pagina && Date.now() - s.cena.live.fim < 4000))) {
      await sleep(1000); continue;
    }
    // intervalo: o cronômetro roda 15 min; o gravador tira o tempo e a reprodução dispara o alerta na hora certa
    const c = s.block === 'cena' && s.cena, l = c && c.live;
    if (c && c.kind === 'intervalo' && l.phase === 'run' && l.endsAt > Date.now() + 5000) {
      mark('dropStart', { why: 'intervalo encurtado', at: l.endsAt, duration: l.duration });
      await api('POST', '/api/admin/cena', { kind: 'intervalo', action: 'add', seconds: -600 });
      await api('POST', '/api/admin/cena', { kind: 'intervalo', action: 'add', seconds: -600 });
      for (let i = 0; i < 40 && !(last.cena && last.cena.live && last.cena.live.phase === 'done'); i++) { await sleep(250); await pull(); }
      mark('dropEnd', { keepLast: true, autoAt: l.endsAt, duration: l.duration });
      continue;
    }
    // Sucesso coletando respostas: o apresentador espera o minuto acabar
    const pl = s.presentation && s.presentation.live;
    if (pl && pl.phase === 'run' && pl.endsAt && pl.endsAt > Date.now() - 500) {
      log(`  esperando o tempo do Sucesso (${Math.round((pl.endsAt - Date.now()) / 1000)} s)`);
      await sleep(Math.max(0, pl.endsAt - Date.now()) + 2500); await pull(); mark('sucTempo', { at: pl.endsAt });
      const p3 = await adm.evaluate(PLAN); log(`  tempo acabou ▶ ${p3 && p3.kind}: ${p3 && p3.label}`);
      if (last.presentation && last.presentation.live && last.presentation.live.phase === 'run') { await press(p3, 'fim do tempo do Sucesso'); await sleep(1500); }
      continue;
    }
    // almanaque tocando sozinho etc.: espera o "pausar" sair (até 75 s)
    if (plan.hold && !(pl && pl.phase === 'run')) {
      let waited = 0; while (waited < 75000) { await sleep(1000); waited += 1000; await pull(); const p2 = await adm.evaluate(PLAN); if (!p2 || !p2.hold) break; }
      const p2 = await adm.evaluate(PLAN); if (p2 && p2.hold) log('  ⚠ continua em "pausar": segue com dois toques');
      if (!p2 || !p2.hold) continue;
    }
    // vídeo tocando: espera acabar (o fim do vídeo é o que leva adiante)
    if (plan.kind === 'armPrim') { await sleep(1500); if (++guard > 60) { log('⚠ vídeo não termina'); await press(plan, 'vídeo preso'); guard = 0; } continue; }
    guard = 0;

    const before = events.length;
    await press(plan, 'passador');
    await sleep(900); await pull();
    const changed = events.slice(before).some(e => e.k === 'in' && e.ev === 'state');
    if (!changed) {
      await sleep(2500); await pull();
      const changed2 = events.slice(before).some(e => e.k === 'in' && e.ev === 'state');
      if (!changed2) {
        const acks = events.slice(before).filter(e => e.k === 'in' && e.ev === 'remote:ack').map(e => e.data && e.data.msg);
        log('  ⚠ nada mudou', JSON.stringify(acks));
        if (++stuck >= 2) {
          // o botão principal não leva a lugar nenhum sem plateia (ex.: sortear sem respostas): o apresentador iria para o próximo passo
          const steps = s.roteiro || (s.settings && s.settings.steps) || [];
          const idx = s.step.index, nextId = plan.next || (steps[idx + 1] && steps[idx + 1].id);
          if (!nextId) { log('  sem próximo passo: fim'); break; }
          mark('forceStep', { id: nextId }); log('  → indo para o próximo passo:', nextId);
          await api('POST', '/api/admin/step', { id: nextId }); stuck = 0;
        }
        continue;
      }
    }
    stuck = 0;
    if (sig === lastSig && ++guard > 40) { log('⚠ preso no mesmo lugar'); break; }
    lastSig = sig;
  }
  await settle(1500, 15000); await pull();
  await celFoto(last);
  const hd = await tel.evaluate(() => ({ w: innerWidth, h: innerHeight, ua: navigator.userAgent }));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const people2 = await (await fetch(`${BASE}/api/people`)).json();
  const ov = await api('GET', '/api/admin/overview');
  const roteiro = { steps: (ov.settings && ov.settings.steps) || [], meta: (ov.cenas && ov.cenas.meta) || null };
  fs.writeFileSync(OUT, JSON.stringify({ gravadoEm: new Date().toISOString(), base: BASE, tela: hd, pessoas: people2, roteiro, events }, null, 0));
  log(`gravação: ${events.filter(e => e.k === 'in' && e.ev === 'state').length} estados, ${events.length} eventos → ${OUT}`);
  if (consoleErr.length) log('erros no console do telão:', consoleErr.length, '\n  ' + consoleErr.slice(0, 15).join('\n  '));
  const srvErr = srvLog.split('\n').filter(x => /error|erro|exception/i.test(x));
  if (srvErr.length) log('linhas de erro no servidor:', srvErr.length, '\n  ' + srvErr.slice(0, 10).join('\n  '));
  await browser.close();
  srv.kill(); fs.rmSync(TMP, { recursive: true, force: true });
})().catch(e => { console.error(e); try { srv && srv.kill(); } catch { /* já parou */ } process.exit(1); });
