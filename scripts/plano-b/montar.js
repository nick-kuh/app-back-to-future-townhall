#!/usr/bin/env node
/* Plano B · montador
 *
 * Lê a gravação (plano-b/fonte/gravacao.json, feita pelo gravar.js) e monta a pasta plano-b/:
 *   ABRIR-AQUI.html                 a lista dos blocos, a chave das fotos e as instruções
 *   01-….html … 23-….html           o telão começando em cada passo do roteiro (todas as telas seguem até o fim)
 *   telao/                          os arquivos do telão (cópias do public/, só com os endereços trocados) + o player
 *   dados/                          os estados gravados, a Estratégia 2027 e o pacote criptografado das fotos
 * Os vídeos e as imagens vêm direto de ../public e a foto da raiz de ../server/seed (a pasta plano-b fica dentro do projeto).
 *
 *   node scripts/plano-b/montar.js
 *
 * Precisa de internet só para baixar as fontes do Google (ficam guardadas em plano-b/fonte/fontes) e o esbuild
 * (para o carro 3D); sem internet, reaproveita o que já estiver em plano-b/telao. */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const PUB = path.join(REPO, 'public');
const OUT = path.resolve(process.env.PASTA || path.join(REPO, 'plano-b'));
const REC = path.resolve(process.env.ENTRADA || path.join(OUT, 'fonte', 'gravacao.json'));
const ORIGEM = process.env.ORIGEM || 'https://townhall-de-volta-ao-futuro.onrender.com';
const log = (...a) => console.log(...a);
const read = p => fs.readFileSync(p, 'utf8');
const write = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };

const rec = JSON.parse(read(REC));
const events = rec.events.slice().sort((a, b) => a.t - b.t);

/* ---------- títulos do roteiro (o mesmo texto do Painel do Doc) ---------- */
const SUC_NAME = { d1: 'Antes de Partir', d2: 'Look Back', d3: 'Uso de IA', d4: 'Look Ahead' };
const meta = (rec.roteiro && rec.roteiro.meta) || {};
const steps = (rec.roteiro && rec.roteiro.steps) || [];
const stepTitle = x => (x.type === 'checkin' ? 'Chegada · Check-in' : x.type === 'stage' ? x.title : x.type === 'connections' ? 'Conexões'
  : x.type === 'sucesso' ? `Sucesso ${x.activity.slice(1).padStart(2, '0')} · ${SUC_NAME[x.activity]}` : x.type === 'message' ? x.title
    : x.type === 'standby' ? 'Olhos no telão' : x.type === 'doc' ? 'Vídeo do Doc · 2027' : x.type === 'cena' ? ((meta[x.cena] && meta[x.cena].label) || x.cena)
      : x.type === 'hidden' ? 'um bloco do townhall' : 'Encerramento · créditos e feedback');
const passos = steps.map((x, i) => ({ id: x.id || `p${i + 1}`, n: i + 1, titulo: stepTitle(x), tipo: x.type, cena: x.cena || null }));
if (!passos.length) throw new Error('A gravação não tem o roteiro (grave de novo com o gravar.js atual).');

/* ---------- endereços: o que era do servidor passa a vir de ../public ---------- */
const RAIZ = '../server/seed/foto-raiz.jpeg';
function fixUrls(x) {
  if (typeof x === 'string') {
    if (/^\/(videos|img|fonts|vendor)\//.test(x)) return '../public' + x;
    if (x.startsWith('/api/cena/raiz-photo')) return RAIZ;
    return x;
  }
  if (Array.isArray(x)) return x.map(fixUrls);
  if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = fixUrls(x[k]); return o; }
  return x;
}

/* ---------- estados → telas ---------- */
const frames = [];
let lastFrameT = null, trig = null, armMsg = null, dropping = null, dropBuf = null, auto = null, lastKeyFrame = null, lastKeyAt = 0;
const sigOf = s => { const c = { ...s }; delete c.now; return JSON.stringify(c); };
function push(state, tr, t) {
  const s = fixUrls(state);
  if (s.settings) s.settings = { ...s.settings, checkinCounts: false }; // sem check-in no plano B: os números ficam escondidos
  // o "pular" do Reconhecimento é um contador (o telão age quando ele muda): no plano B o player conta ao vivo (plano-b.js)
  if (s.cena && s.cena.live && 'pular' in s.cena.live) s.cena.live = { ...s.cena.live, pular: 0 };
  const idx = s.step && Number.isInteger(s.step.index) ? s.step.index : 0;
  const step = (passos[idx] || passos[0]).id;
  const sig = sigOf(s);
  const prev = frames[frames.length - 1];
  if (prev && prev.sig === sig) return null;          // nada mudou na tela
  const f = { t, step, tr, s, sig };
  frames.push(f); lastFrameT = t;
  return f;
}
for (const e of events) {
  if (e.k === 'mark') {
    if (e.what === 'dropStart') { dropping = e; dropBuf = null; }
    else if (e.what === 'dropEnd') {
      if (e.keepLast && dropBuf) {
        const s = dropBuf.s;
        if (e.duration && s.cena && s.cena.live) s.cena.live = { ...s.cena.live, duration: e.duration }; // o intervalo gravado encurtado volta a ter 15 min
        push(s, e.autoAt ? { k: 'auto', at: e.autoAt } : { k: 'timer', dt: dropBuf.t - lastFrameT }, dropBuf.t);
      }
      dropping = null; dropBuf = null; trig = null;
    } else if (e.what === 'timerSkip') auto = e.at;
    else if (e.what === 'forceStep') trig = { k: 'key', t: e.t };
    continue;
  }
  if (e.k === 'out') {
    if (e.ev === 'telao:key') trig = { k: 'key', t: e.t, dir: e.data && e.data.k };
    else if (e.ev === 'cena:fim' || e.ev === 'cena:cmd') trig = { k: 'emit', t: e.t, ev: e.ev, kind: (e.data && e.data.kind) || '', action: (e.data && e.data.action) || '' };
    continue;
  }
  if (e.k === 'in' && e.ev === 'remote:ack') {
    // (a gravação foi feita no modo confidencial: o aviso "só no seu telão (ensaio)" não aparece no evento)
    const msg = e.data && e.data.msg && e.data.msg.replace(/\s*·\s*🔒 só no seu telão \(ensaio\)/, ''); if (!msg) continue;
    if (/^Aperte /.test(msg)) armMsg = msg;
    else if (lastKeyFrame && e.t - lastKeyAt < 2500 && !lastKeyFrame.tr.hud) lastKeyFrame.tr.hud = msg;
    continue;
  }
  if (e.k === 'in' && (e.ev === 'state' || e.ev === 'hello:ack')) {
    const state = e.ev === 'state' ? e.data : e.data && e.data.state; if (!state) continue;
    const t = state.now || e.t;
    if (dropping) { dropBuf = { s: state, t }; continue; }
    let tr;
    if (!frames.length) tr = { k: 'key' };
    else if (auto) { tr = { k: 'auto', at: auto }; auto = null; }
    else if (trig && e.t - trig.t < 4000) {
      tr = trig.k === 'key' ? { k: 'key' } : { k: 'emit', ev: trig.ev, kind: trig.kind, action: trig.action };
      if (trig.k === 'key' && armMsg) tr.arm = armMsg;
    } else tr = { k: 'timer', dt: Math.max(0, t - lastFrameT) };
    const f = push(state, tr, t);
    if (f && f.tr.k === 'key') { lastKeyFrame = f; lastKeyAt = e.t; }
    trig = null; armMsg = null;
  }
}
// Uma tela que veio sozinha bem depois da anterior: se a anterior tinha um cronômetro acabando nessa hora (o tempo do
// Sucesso, por exemplo), ela entra no fim do cronômetro, como no evento; sem cronômetro por trás, é a gravação esperando: vira tecla.
function endsAtNear(x, t, d = 0) {
  if (!x || typeof x !== 'object' || d > 6) return null;
  for (const k in x) {
    const v = x[k];
    if (k === 'endsAt' && Number.isInteger(v) && Math.abs(v - t) < 3000) return v;
    const r = endsAtNear(v, t, d + 1); if (r) return r;
  }
  return null;
}
frames.forEach((f, i) => {
  if (f.tr.k !== 'timer' || f.tr.dt <= 20000) return;
  const at = i > 0 && endsAtNear(frames[i - 1].s, f.t);
  f.tr = at ? { k: 'auto', at } : { k: 'key' };
});
// Sem internet não há votos: o telão não mostra conexões mútuas inventadas pela gravação (feita sem celulares).
// O intervalo gravado foi encurtado (dropEnd.duration): todas as telas dele voltam a ter a duração de verdade.
let ivDur = null;
for (const f of frames) {
  const c = f.s.conn; if (c) Object.assign(c, { mutualCount: 0, mutualPairs: [], rankingDone: 0 });
  const live = f.s.cena && f.s.cena.kind === 'intervalo' && f.s.cena.live;
  if (live && live.duration >= 60) ivDur = live.duration;
  else if (live && ivDur && live.duration < ivDur) f.s.cena.live = { ...live, duration: ivDur };
}
for (const f of frames) delete f.sig;

/* ---------- respostas das APIs ---------- */
const http = {};
for (const e of events) {
  if (e.k !== 'http' || e.status !== 200 || !e.body) continue;
  let b; try { b = JSON.parse(e.body); } catch { continue; }
  const key = e.path.split('?')[0];
  (http[key] = http[key] || []).push({ t: e.t, b: fixUrls(b) });
}
// o tempo das respostas na mesma escala dos estados (relógio do servidor): as duas máquinas são a mesma na gravação
const t0 = frames[0].t, t1 = frames[frames.length - 1].t;
const pessoas = (rec.pessoas || []).map(p => ({ id: p.id, name: p.name }));
const dados = { versao: 1, origem: ORIGEM, gravacao: { inicio: t0, fim: t1, em: rec.gravadoEm }, passos: passos.filter(p => frames.some(f => f.step === p.id)), pessoas, http, frames };
write(path.join(OUT, 'dados', 'gravacao.js'), `/* Plano B: o evento gravado (gerado por scripts/plano-b/montar.js; não edite à mão) */\nwindow.PLANO_B=${JSON.stringify(dados)};\n`);
write(path.join(OUT, 'dados', 'estrategia.js'), `/* Plano B: a Estratégia 2027 (cópia de public/estrategia-2027.html) */\nwindow.PLANO_B_ESTRATEGIA=${JSON.stringify(read(path.join(PUB, 'estrategia-2027.html')))};\n`);
const pack = path.join(REPO, 'server', 'seed', 'fotos.enc');
write(path.join(OUT, 'dados', 'fotos.js'), `/* Plano B: o pacote criptografado das fotos (o mesmo server/seed/fotos.enc; só abre com a chave FOTOS_KEY) */\nwindow.PLANO_B_FOTOS=${fs.existsSync(pack) ? JSON.stringify(fs.readFileSync(pack).toString('base64')) : 'null'};\n`);
log(`telas: ${frames.length} · passos: ${dados.passos.length}/${passos.length} · APIs: ${Object.keys(http).join(', ')}`);

/* ---------- arquivos do telão (cópias com os endereços trocados) ---------- */
const TEL = path.join(OUT, 'telao');
fs.mkdirSync(TEL, { recursive: true });
const JS = ['delorean3d.js', 'nuvem.js', 'trilha.js', 'doc-retrato.js', 'doc-cena.js', 'match-demo.js', 'cenas.js', 'cabine.js', 'telao.js'];
const CSS = ['telao.css', 'doc-cena.css', 'cenas.css', 'cabine.css'];
const patched = [];
function patchJs(name, src) {
  let s = src;
  s = s.replace(/(["'`(])\/(img|videos|fonts|vendor)\//g, '$1../public/$2/');
  s = s.replace(/import\(\s*['"]\/delorean-model\.js['"]\s*\)/g, 'Promise.resolve(window.DeloreanModelIIFE)');
  s = s.replace(/location\.origin \+ '\/'/g, "(window.PLANO_B_ORIGEM || location.origin) + '/'");
  if (s !== src) patched.push(name);
  return `/* Plano B: cópia de public/${name} (endereços ajustados pelo scripts/plano-b/montar.js) */\n${s}`;
}
for (const f of JS) write(path.join(TEL, f), patchJs(f, read(path.join(PUB, f))));
for (const f of CSS) {
  const s = read(path.join(PUB, f));
  if (/url\(\s*['"]?\//.test(s)) log(`⚠ ${f} tem url() absoluto`);
  write(path.join(TEL, f), s);
}
write(path.join(TEL, 'qrcode.js'), read(path.join(PUB, 'vendor', 'qrcode.js')));
for (const f of ['plano-b.js', 'fotos.js']) write(path.join(TEL, f === 'fotos.js' ? 'plano-b-fotos.js' : f), read(path.join(__dirname, 'runtime', f)));
log('copiados com ajustes:', patched.join(', '));

/* ---------- o carro 3D (módulo ES) vira um script comum: file:// não carrega módulos ---------- */
const bundle = path.join(TEL, 'delorean-model.js');
try {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-esb-'));
  const three = path.join(REPO, 'node_modules', 'three', 'build', 'three.module.min.js');
  write(path.join(tmp, 'entry.js'), read(path.join(PUB, 'delorean-model.js')).replace(/(['"])\/vendor\/three\/three\.module\.min\.js\1/g, JSON.stringify(three)));
  const args = ['--yes', 'esbuild@0.24.2', path.join(tmp, 'entry.js'), '--bundle', '--format=iife', '--global-name=DeloreanModelIIFE', '--minify', `--outfile=${bundle}`, '--log-level=warning'];
  execFileSync('npx', args, { stdio: 'inherit', cwd: tmp });
  fs.rmSync(tmp, { recursive: true, force: true });
  log('carro 3D:', (fs.statSync(bundle).size / 1024).toFixed(0), 'KB');
} catch (e) {
  if (fs.existsSync(bundle)) log('⚠ esbuild indisponível: mantive o telao/delorean-model.js que já existia'); else throw e;
}

/* ---------- fontes do Google, guardadas dentro do CSS (offline) ---------- */
const FONTS_URL = [
  'https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Michroma&family=Press+Start+2P&family=Share+Tech+Mono&family=Permanent+Marker&family=Inter:wght@400;600;700;800&display=swap',
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap',
];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
async function fonts() {
  const cache = path.join(OUT, 'fonte', 'fontes'); fs.mkdirSync(cache, { recursive: true });
  let css = '';
  for (const u of FONTS_URL) {
    const r = await fetch(u, { headers: { 'user-agent': UA } }); if (!r.ok) throw new Error(`fontes ${r.status}`);
    const txt = await r.text();
    // só os blocos latin e latin-ext (português e espanhol)
    for (const m of txt.matchAll(/\/\*\s*([a-z-]+)\s*\*\/\s*(@font-face\s*{[^}]+})/g)) if (m[1] === 'latin' || m[1] === 'latin-ext') css += m[2] + '\n';
  }
  let out = css;
  for (const m of [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+\.woff2)\)/g)]) {
    const url = m[1], file = path.join(cache, url.replace(/[^a-z0-9.]+/gi, '_').slice(-120));
    if (!fs.existsSync(file)) { const r = await fetch(url, { headers: { 'user-agent': UA } }); if (!r.ok) throw new Error(`fonte ${r.status}`); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); }
    out = out.split(url).join(`data:font/woff2;base64,${fs.readFileSync(file).toString('base64')}`);
  }
  write(path.join(TEL, 'fonts.css'), `/* Plano B: as fontes do Google do telão, guardadas aqui (latin e latin-ext) */\n${out}`);
  log('fontes:', (out.length / 1024).toFixed(0), 'KB');
}
const russo = fs.readFileSync(path.join(PUB, 'fonts', 'vendor', 'russo-one', 'RussoOne-Regular.ttf')).toString('base64');
write(path.join(TEL, 'logo.css'), `@font-face{font-family:"Russo One";src:url(data:font/ttf;base64,${russo}) format("truetype");font-display:swap}\n`);

/* ---------- as páginas ---------- */
const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const pageOf = p => `${String(p.n).padStart(2, '0')}-${slug(p.titulo)}.html`;
function telaoPage(inicio, titulo) {
  let h = read(path.join(PUB, 'telao.html'));
  h = h.replace(/<link rel="preconnect"[^>]*>\s*/g, '');
  h = h.replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>\s*/g, '');
  h = h.replace('<link rel="stylesheet" href="/fonts/logo.css">', '<link rel="stylesheet" href="telao/fonts.css">\n<link rel="stylesheet" href="telao/logo.css">');
  for (const f of CSS) h = h.replace(`href="${f}"`, `href="telao/${f}"`);
  h = h.replace('<script src="/socket.io/socket.io.js"></script>',
    `<script src="dados/gravacao.js"></script>\n<script src="dados/estrategia.js"></script>\n<script src="dados/fotos.js"></script>\n<script>window.PLANO_B_ORIGEM=${JSON.stringify(ORIGEM)};window.PLANO_B.inicio=${JSON.stringify(inicio)};</script>\n<script src="telao/plano-b-fotos.js"></script>\n<script src="telao/plano-b.js"></script>`);
  h = h.replace('<script src="/vendor/qrcode.js"></script>', '<script src="telao/qrcode.js"></script>\n<script src="telao/delorean-model.js"></script>');
  for (const f of JS) h = h.replace(`<script src="${f}"></script>`, `<script src="telao/${f}"></script>`);
  h = h.replace(/<title>[^<]*<\/title>/, `<title>Plano B · ${titulo.replace(/[<&]/g, '')}</title>`);
  const left = h.match(/(src|href)="\/[^"]*"/g); if (left) log('⚠ endereços absolutos no telão:', left.join(' '));
  return h;
}
const pages = [];
for (const p of dados.passos) { const file = pageOf(p); write(path.join(OUT, file), telaoPage(p.id, `${p.n}. ${p.titulo}`)); pages.push({ ...p, file }); }

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
write(path.join(OUT, 'ABRIR-AQUI.html'), `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Plano B · telão offline</title>
<link rel="stylesheet" href="telao/fonts.css">
<style>
  :root{color-scheme:dark}
  body{margin:0;background:#07040f;color:#e9e4ff;font:16px/1.5 Inter,system-ui,sans-serif}
  main{max-width:980px;margin:0 auto;padding:36px 24px 60px}
  h1{font:900 38px Orbitron,Inter,sans-serif;color:#ffd21f;margin:0 0 4px;letter-spacing:.04em}
  h2{font:800 18px Orbitron,Inter,sans-serif;color:#7fe7ff;margin:30px 0 10px;letter-spacing:.04em}
  p,li{color:#cdc5ee} small{color:#8d83b8}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:8px}
  .grid a{display:block;padding:11px 14px;border:1px solid #2c2452;border-radius:11px;background:#120c2a;color:#fff;text-decoration:none;font-weight:600}
  .grid a:hover{border-color:#ffd21f;background:#1c1440}
  .grid a b{color:#ffd21f;margin-right:6px}
  .start{display:inline-block;margin:14px 0 4px;padding:14px 26px;border-radius:999px;background:#ffd21f;color:#150e00;font:800 18px Inter,sans-serif;text-decoration:none}
  kbd{display:inline-block;min-width:20px;padding:1px 7px;border:1px solid #5b4d97;border-bottom-width:3px;border-radius:6px;background:#1a1438;font:700 13px 'Share Tech Mono',monospace;color:#fff}
  .box{border:1px solid #2c2452;background:#0e0a22;border-radius:14px;padding:16px 18px}
  input{width:min(420px,100%);padding:10px 12px;border-radius:9px;border:1px solid #4a3d85;background:#120c2a;color:#fff;font:15px Inter,sans-serif}
  button{padding:10px 18px;border-radius:9px;border:0;background:#7fe7ff;color:#03131a;font:800 15px Inter,sans-serif;cursor:pointer}
  button.sec{background:#2c2452;color:#e9e4ff}
  #fmsg{margin-top:8px;font-weight:600}
  .ok{color:#7dffa8}.err{color:#ff8f8f}
</style></head><body><main>
<h1>PLANO B · TELÃO OFFLINE</h1>
<p>O mesmo telão do evento, sem internet e sem servidor: as telas foram gravadas do sistema de verdade e passam com o passador (ou o teclado). Abra no <b>Google Chrome</b> ou no <b>Microsoft Edge</b>.</p>
<a class="start" href="${esc(pages[0].file)}">▶ Começar do início (${esc(pages[0].titulo)})</a>
<h2>TECLAS</h2>
<div class="box">
<p><kbd>→</kbd> <kbd>PgDn</kbd> <kbd>espaço</kbd> próximo &nbsp;·&nbsp; <kbd>←</kbd> <kbd>PgUp</kbd> voltar (trocar de bloco pede dois toques, como no evento) &nbsp;·&nbsp; <kbd>End</kbd> próximo bloco &nbsp;·&nbsp; <kbd>Home</kbd> começo do bloco &nbsp;·&nbsp; <kbd>M</kbd> lista dos blocos</p>
<p><kbd>F</kbd> tela cheia &nbsp;·&nbsp; <kbd>B</kbd> tela preta &nbsp;·&nbsp; <kbd>Esc</kbd> pula a transição. Vídeos, cronômetros (Conexões e intervalo) e o almanaque andam sozinhos, como no evento; ▶ duas vezes pula um vídeo.</p>
<p><small>Ao abrir cada página, o primeiro clique ou tecla só libera o som e os vídeos (não avança). Sem internet não há check-in, nuvem de palavras, votos nem respostas do Sucesso: essas telas aparecem como no telão, vazias.</small></p>
</div>
<h2>FOTOS DAS PESSOAS (OPCIONAL)</h2>
<div class="box">
<p>As fotos vão criptografadas (o mesmo pacote do servidor). Com a chave <b>FOTOS_KEY</b> (a mesma das variáveis do Render), elas aparecem como no telão; sem a chave, o telão usa as iniciais. A chave fica guardada só neste navegador.</p>
<input id="fkey" type="password" placeholder="FOTOS_KEY" autocomplete="off"> <button id="fbtn">Abrir as fotos</button> <button class="sec" id="fdel">Esquecer a chave</button>
<div id="fmsg"></div>
</div>
<h2>COMEÇAR EM UM BLOCO</h2>
<div class="grid">${pages.map(p => `<a href="${esc(p.file)}"><b>${p.n}.</b>${esc(p.titulo)}</a>`).join('')}</div>
<p style="margin-top:26px"><small>A pasta <b>plano-b</b> precisa ficar dentro do projeto, ao lado das pastas <b>public</b> e <b>server</b> (os vídeos, as imagens e a foto da raiz vêm de lá): baixe o projeto inteiro e abra <b>plano-b/ABRIR-AQUI.html</b>. Teste antes no computador do telão. Gravado em ${esc(new Date(t0).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))} a partir do código deste repositório.</small></p>
</main>
<script src="dados/gravacao.js"></script>
<script src="dados/fotos.js"></script>
<script src="telao/plano-b-fotos.js"></script>
<script>
(function(){
  var msg=document.getElementById('fmsg'), key=document.getElementById('fkey');
  function say(t,ok){msg.textContent=t;msg.className=ok===true?'ok':ok===false?'err':'';}
  var saved=null; try{saved=localStorage.getItem('planoB.fotosKey');}catch(e){}
  if(saved){say('Chave guardada neste navegador: as fotos abrem em cada página.',true);}
  document.getElementById('fbtn').onclick=async function(){
    var k=key.value.trim(); if(!k){say('Cole a chave FOTOS_KEY.',false);return;}
    say('Abrindo… (leva uns segundos)');
    try{ var m=await PlanoBFotos.abrir(k,window.PLANO_B.pessoas,window.PLANO_B_FOTOS);
      try{localStorage.setItem('planoB.fotosKey',k);}catch(e){}
      say('✔ '+m.size+' fotos abertas de '+m.arquivos+' no pacote. A chave ficou guardada neste navegador.',true);
    }catch(e){say('✖ '+e.message,false);}
  };
  document.getElementById('fdel').onclick=function(){try{localStorage.removeItem('planoB.fotosKey');}catch(e){} key.value=''; say('Chave apagada deste navegador.');};
})();
</script>
</body></html>
`);

write(path.join(OUT, 'LEIA-ME.txt'), `PLANO B · TELÃO OFFLINE
=======================

Se a internet cair (ou o servidor), abra ABRIR-AQUI.html no Google Chrome ou no Microsoft Edge.
É o mesmo telão do evento: as telas foram gravadas do sistema de verdade e passam com o passador.

  → / PageDown / espaço   próximo           ← / PageUp   voltar (trocar de bloco: dois toques)
  End   próximo bloco     Home   começo do bloco     M   lista dos blocos
  F     tela cheia        B      tela preta          Esc  pula a transição

- Cada arquivo NN-….html começa num passo do roteiro e segue até o fim.
- Ao abrir uma página, o primeiro clique/tecla só libera som e vídeo (não avança).
- Vídeos, cronômetros das Conexões e do intervalo e o almanaque andam sozinhos; ▶ duas vezes pula um vídeo.
- Sem internet não há check-in, nuvem, votos nem respostas do Sucesso: essas telas aparecem vazias.
- Fotos: opcional, com a chave FOTOS_KEY (ABRIR-AQUI.html). Sem a chave, o telão usa as iniciais.
- A pasta plano-b precisa ficar dentro do projeto, ao lado das pastas public e server (vídeos, imagens e a foto da raiz
  vêm de lá): baixe o projeto inteiro e abra plano-b/ABRIR-AQUI.html. Teste antes no computador do telão.

Para gravar de novo (depois de mudar o conteúdo):
  node scripts/plano-b/gravar.js     (precisa do Playwright)
  node scripts/plano-b/montar.js
`);

(async () => {
  try { await fonts(); } catch (e) { if (fs.existsSync(path.join(TEL, 'fonts.css'))) log('⚠ sem as fontes do Google agora: mantive o telao/fonts.css que já existia'); else log('⚠ fontes:', e.message); }
  const size = d => { let n = 0; for (const f of fs.readdirSync(d, { withFileTypes: true })) n += f.isDirectory() ? size(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size; return n; };
  log(`pronto: ${OUT} (${(size(OUT) / 1048576).toFixed(1)} MB) · ${pages.length} páginas`);
})();
