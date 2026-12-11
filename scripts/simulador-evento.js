#!/usr/bin/env node
/* Simulador do evento inteiro, pela rede, como no dia: celulares de verdade (Socket.IO + HTTP), o telão e o Painel do Doc.
 *
 * Passa pelo roteiro todo: check-in (com a pergunta da nuvem), nuvem de palavras, cenas do deck, Conexões (3 viagens, perguntas,
 * votação e match), Sucesso 01 a 04 (respostas, reenvio repetido, encerrar, revelar, sorteio em 2 rodadas), o encerramento com o
 * feedback e, no fim, confere na extração de dados (/api/admin/export, a mesma da página 📊 Dados) se TUDO o que os celulares
 * mandaram está lá, com o nome certo. Mede o tempo de resposta, o atraso até o telão e os celulares receberem cada mudança,
 * o tamanho do estado e, no modo local, a CPU do servidor.
 *
 * Uso (o cliente Socket.IO não faz parte do app; instale sem mexer no package.json):
 *   npm i --no-save socket.io-client@4
 *   node scripts/simulador-evento.js                                   # servidor local novo, banco temporário, todo mundo
 *   CENARIO=parcial node scripts/simulador-evento.js                   # 70% da lista, faltas no grupo online, nem todos votam
 *   CENARIO=poucos  node scripts/simulador-evento.js                   # só 8 pessoas
 *   CENARIO=atrasados node scripts/simulador-evento.js                 # 5 pessoas chegam depois do sorteio das duplas
 *   CENARIO=reconexao node scripts/simulador-evento.js                 # metade dos celulares cai e volta no meio das viagens
 *   ALVO=https://SEU-APP.onrender.com ADMIN_KEY='senha mestra' node scripts/simulador-evento.js   # contra um servidor de verdade
 *     (no fim ele reinicia tudo pelo próprio app: POST /api/admin/reset scope=all; use LIMPAR=0 para não limpar)
 *   ALVO=https://SEU-APP.onrender.com MODO=participante node scripts/simulador-evento.js           # sem senha: só check-in,
 *     nuvem e conexões dos celulares; desfaz os check-ins no fim (as respostas da nuvem ficam até o "Reiniciar tudo").
 *
 * Saída: um relatório no terminal e, com RELATORIO=arquivo.json, os números em JSON. Sai com código 1 se algo falhou.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

let ioClient;
try { ioClient = require(process.env.SOCKET_IO_CLIENT || 'socket.io-client').io; }
catch { console.error('Falta o cliente Socket.IO. Rode antes: npm i --no-save socket.io-client@4'); process.exit(2); }

const ROOT = path.join(__dirname, '..');
const ALVO = (process.env.ALVO || '').replace(/\/+$/, '');
const LOCAL = !ALVO;
const MODO = process.env.MODO || 'completo';                    // completo | participante
const CENARIO = process.env.CENARIO || 'todos';
const ADMIN_KEY = process.env.ADMIN_KEY || (LOCAL ? 'simulador-senha-mestra' : '');
const LIMPAR = process.env.LIMPAR !== '0';
const VERBOSE = process.env.VERBOSE === '1';
if (MODO === 'completo' && !ADMIN_KEY) { console.error('Para o modo completo contra um servidor de verdade, informe ADMIN_KEY (a senha mestra).'); process.exit(2); }

const CEN = {
  todos: { presenca: 1, nuvem: 1, vota: 1, sucesso: 1, feedback: 1 },
  parcial: { presenca: 0.7, nuvem: 0.8, vota: 0.75, sucesso: 0.8, feedback: 0.6, faltaOnline: ['Liliana Marchueta', 'Bruno Theodoro'] },
  poucos: { presenca: 8, nuvem: 1, vota: 1, sucesso: 1, feedback: 1 },
  atrasados: { presenca: 1, atrasados: 5, nuvem: 1, vota: 0.9, sucesso: 0.9, feedback: 0.9 },
  reconexao: { presenca: 1, nuvem: 1, vota: 1, sucesso: 1, feedback: 1, reconexao: 0.5 },
}[CENARIO];
if (!CEN) { console.error('Cenário desconhecido: ' + CENARIO); process.exit(2); }

/* ---------- utilitários ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`, ...a);
const falhas = [], avisos = [], numeros = {};
const ok = (cond, msg) => { if (!cond) { falhas.push(msg); log('❌ ' + msg); } else if (VERBOSE) log('✔ ' + msg); return !!cond; };
const aviso = msg => { avisos.push(msg); log('⚠️  ' + msg); };
const pct = (arr, p) => { if (!arr.length) return 0; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const stats = arr => ({ n: arr.length, p50: Math.round(pct(arr, 0.5)), p95: Math.round(pct(arr, 0.95)), max: Math.round(Math.max(0, ...arr)) });
const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const PALAVRAS = ['animado', 'curioso', 'com energia', 'cansado mas feliz', 'pronto para 2027', 'ansioso', 'grato', 'inspirado', 'focado', 'feliz', 'de volta ao futuro', 'acelerado a 88 mph'];
const SUC = { d1: ['Entregar com o time', 'Aprender algo novo', 'Cliente feliz'], d2: ['O lançamento do AURA', 'Bater a meta de março', 'A migração sem parar'], d3: ['Um agente que lê contratos', 'Resumo de reuniões com IA', 'Radar de OMO'], d4: ['Time crescendo junto', 'Dados em tempo real', 'Zero retrabalho'] };

let BASE = ALVO, server = null, serverLog = '', dataDir = null;
const adminH = () => ({ 'Content-Type': 'application/json', 'x-admin-key': ADMIN_KEY });
async function http(method, url, body, headers = {}) {
  const t = Date.now();
  const res = await fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const ms = Date.now() - t, text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, ms, headers: res.headers };
}
const httpTimes = {};
async function timed(label, method, url, body, headers) { const r = await http(method, url, body, headers); (httpTimes[label] = httpTimes[label] || []).push(r.ms); return r; }
const admin = async (url, body) => { const r = await timed('admin', 'POST', url, body, adminH()); if (r.status >= 400) throw new Error(`${url} ${JSON.stringify(body)} → ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
const action = (type, extra = {}) => admin('/api/admin/action', { type, ...extra });

/* ---------- servidor local ---------- */
async function startLocal() {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'townhall-sim-'));
  const port = 3400 + crypto.randomInt(400);
  BASE = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['--no-warnings', path.join(ROOT, 'server', 'index.js')], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, ADMIN_PASSWORD: ADMIN_KEY, NODE_ENV: 'production', FOTOS_KEY: '', RESPOSTAS_KEY: process.env.RESPOSTAS_KEY || '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', d => { serverLog += d; });
  server.stderr.on('data', d => { serverLog += d; });
  for (let i = 0; i < 100; i++) { try { const r = await fetch(BASE + '/health'); if (r.ok) return; } catch { /* subindo */ } await sleep(200); }
  throw new Error('O servidor local não subiu:\n' + serverLog);
}
function cpuMs() { // CPU do processo do servidor local (usuário + sistema), em ms
  if (!server) return null;
  try { const f = fs.readFileSync(`/proc/${server.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (Number(f[11]) + Number(f[12])) * 1000 / 100; } catch { return null; }
}
function rssMb() { if (!server) return null; try { const m = fs.readFileSync(`/proc/${server.pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/); return m ? Math.round(Number(m[1]) / 1024) : null; } catch { return null; } }

/* ---------- sonda do "travamento": o servidor responde rápido enquanto trabalha? ---------- */
const sonda = { on: false, phase: 'início', lat: {} };
async function sondaLoop() {
  while (sonda.on) {
    const t = Date.now();
    try { await fetch(BASE + '/health', { cache: 'no-store' }); } catch { /* conta como lento */ }
    (sonda.lat[sonda.phase] = sonda.lat[sonda.phase] || []).push(Date.now() - t);
    await sleep(250);
  }
}
const fase = name => { sonda.phase = name; log(`── ${name}`); };

/* ---------- celulares, telão e painel ---------- */
const sockOpts = extra => ({ transports: ['websocket'], forceNew: true, reconnection: true, reconnectionDelay: 300, timeout: 20000, ...extra });
class Phone {
  constructor(person) { this.p = person; this.token = null; this.me = null; this.state = null; this.events = 0; this.bytes = 0; this.notified = []; this.errors = []; }
  get id() { return this.p.id; }
  async checkin(answer) {
    const body = { personId: this.p.id }; if (answer !== undefined) body.answer = answer;
    const r = await timed('checkin', 'POST', '/api/checkin', body);
    if (r.status !== 200) { this.errors.push(`checkin ${r.status} ${JSON.stringify(r.data)}`); return r; }
    this.token = r.data.token; this.words = r.data.words; return r;
  }
  connect() {
    return new Promise(resolve => {
      this.socket = ioClient(BASE, sockOpts());
      const hello = () => this.socket.emit('hello', { token: this.token }, res => { if (res) { this.state = res.state; this.me = res.me; } resolve(res); });
      this.socket.on('connect', hello);
      this.socket.on('state', st => { this.state = st; this.events++; this.lastStateAt = Date.now(); });
      this.socket.on('me', me => { this.me = me; this.meAt = Date.now(); });
      this.socket.on('notify', n => this.notified.push(n));
      this.socket.on('group:update', u => { if (this.me && this.me.group && this.me.group.id === u.groupId) this.me.group.position = u.position; });
      this.socket.io.engine && this.socket.io.engine.on && this.socket.io.engine.on('packet', p => { if (p && p.data) this.bytes += typeof p.data === 'string' ? p.data.length : 0; });
    });
  }
  emit(ev, payload) { return new Promise(resolve => { const t = setTimeout(() => resolve({ ok: false, error: 'timeout' }), 15000); this.socket.emit(ev, { token: this.token, ...payload }, r => { clearTimeout(t); resolve(r || {}); }); }); }
  close() { if (this.socket) this.socket.close(); }
}

/* espera até todos (celulares + telão) verem uma condição no estado; devolve o tempo até o último ver */
async function waitAll(clients, pred, label, timeout = 20000) {
  const t = Date.now();
  while (Date.now() - t < timeout) {
    if (clients.every(c => { try { return pred(c); } catch { return false; } })) { const ms = Date.now() - t; (numeros.propagacao = numeros.propagacao || {})[label] = ms; return ms; }
    await sleep(25);
  }
  const faltam = clients.filter(c => { try { return !pred(c); } catch { return true; } }).length;
  ok(false, `${label}: ${faltam} de ${clients.length} aparelhos não viram a mudança em ${timeout / 1000}s`);
  return null;
}

async function main() {
  log(`Simulador do evento · cenário "${CENARIO}" · modo ${MODO} · ${LOCAL ? 'servidor LOCAL novo' : 'ALVO ' + ALVO}`);
  if (LOCAL) await startLocal();
  sonda.on = true; sondaLoop();
  const cpu0 = cpuMs();

  /* ---------- quem está na lista ---------- */
  fase('lista de pessoas');
  const people = (await timed('people', 'GET', '/api/people')).data;
  ok(Array.isArray(people) && people.length > 0, 'GET /api/people devolve a lista');
  log(`${people.length} pessoas ativas na lista`);
  const st0 = (await http('GET', '/api/state')).data;
  numeros.estadoBytes = { publico: JSON.stringify(st0).length };
  if (!LOCAL && st0.counts.checkedIn > 0) aviso(`O servidor já tinha ${st0.counts.checkedIn} check-ins antes do teste.`);

  /* ---------- painel e telão ---------- */
  let telao = null, panel = null, cookie = '';
  if (MODO === 'completo') {
    const login = await http('POST', '/api/admin/login', { password: ADMIN_KEY });
    ok(login.data && login.data.ok && login.data.role === 'master', 'login da senha mestra');
    cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    panel = ioClient(BASE, sockOpts());
    panel.overviews = 0; panel.on('admin:overview', () => { panel.overviews++; });
    await new Promise(res => panel.on('connect', () => panel.emit('admin:hello', { key: ADMIN_KEY }, r => { ok(r && r.ok, 'painel conectado (admin:hello)'); res(); })));
    telao = { state: null, events: 0 };
    telao.socket = ioClient(BASE, sockOpts({ extraHeaders: { cookie } }));
    await new Promise(res => telao.socket.on('connect', () => telao.socket.emit('hello', {}, r => { telao.state = r.state; ok(r.master, 'telão logado na senha mestra (recebe as cenas)'); res(); })));
    telao.socket.on('state', st => { telao.state = st; telao.events++; });
    if (LOCAL) { // ponto de partida igual ao do dia: tudo zerado, check-in no ar
      await admin('/api/admin/reset', { scope: 'all' });
    }
    const ov = (await timed('admin', 'GET', '/api/admin/overview', undefined, adminH())).data;
    numeros.estadoBytes.overviewPainel = JSON.stringify(ov).length;
    if (ov.state.step !== ov.settings.steps[0].id) await admin('/api/admin/step', { id: ov.settings.steps[0].id });
  }
  const steps = MODO === 'completo' ? (await http('GET', '/api/admin/overview', undefined, adminH())).data.settings.steps : null;
  const stepOf = (type, extra) => steps.find(s => s.type === type && Object.entries(extra || {}).every(([k, v]) => s[k] === v));
  const go = async (s, label) => { const t = Date.now(); await admin('/api/admin/step', { id: s.id }); (httpTimes.passo = httpTimes.passo || []).push(Date.now() - t); if (label) log(`   ▶ ${label}`); };

  /* ---------- quem vem ---------- */
  const faltaOnline = new Set(CEN.faltaOnline || []);
  const pool = people.filter(p => !faltaOnline.has(p.name));
  const nVem = typeof CEN.presenca === 'number' && CEN.presenca > 1 ? CEN.presenca : Math.round(pool.length * CEN.presenca);
  let vem = pick(pool, Math.min(pool.length, nVem));
  const atrasados = CEN.atrasados ? vem.splice(0, CEN.atrasados) : [];
  const phones = vem.map(p => new Phone(p));
  log(`${phones.length} celulares vão fazer check-in${atrasados.length ? ` (+${atrasados.length} atrasados depois do sorteio)` : ''}${faltaOnline.size ? ` · faltam do grupo online: ${[...faltaOnline].join(', ')}` : ''}`);

  /* ---------- check-in em rajada (todo mundo escaneando o QR ao mesmo tempo) ---------- */
  fase('check-in em rajada');
  const cpuCk = cpuMs(), respondeu = new Map();
  await Promise.all(phones.map(async (ph, i) => {
    await sleep(crypto.randomInt(4000)); // 4 s de chegada
    const responde = Math.random() < CEN.nuvem, w = PALAVRAS[i % PALAVRAS.length];
    const r = await ph.checkin(responde ? w : undefined);
    if (r.status !== 200 && !responde && /resposta|answer|Escreva/i.test(JSON.stringify(r.data))) { // o check-in pede a resposta da nuvem
      const r2 = await ph.checkin(w); ok(r2.status === 200, `check-in de ${ph.p.name} com a resposta`); respondeu.set(ph.id, w);
    } else if (ok(r.status === 200, `check-in de ${ph.p.name} (${r.status} ${r.status !== 200 ? JSON.stringify(r.data) : ''})`) && responde) respondeu.set(ph.id, w);
    await ph.connect();
  }));
  numeros.cpuCheckinMs = cpuCk !== null ? Math.round(cpuMs() - cpuCk) : null;
  const vistos = [...phones, ...(telao ? [telao] : [])];
  await waitAll(vistos, c => c.state.counts.checkedIn >= phones.length, 'todos veem a contagem de check-in completa');
  ok(phones.every(ph => ph.token && ph.me && ph.me.person && ph.me.person.id === ph.id), 'cada celular recebeu o próprio estado (me) depois do check-in');
  ok(phones.every(ph => !respondeu.has(ph.id) || (ph.me && ph.me.words && ph.me.words[0] === respondeu.get(ph.id))), 'a resposta da nuvem está ligada à pessoa (me.words)');
  if (MODO === 'completo') ok(telao.state.words.count === respondeu.size, `telão: ${telao.state.words.count} respostas da nuvem (esperado ${respondeu.size})`);

  /* um segundo celular da mesma pessoa (trocou de aparelho): o antigo deixa de valer */
  {
    const ph = phones[0], dup = new Phone(ph.p);
    const r = await dup.checkin(); ok(r.status === 200, 'check-in da mesma pessoa em outro celular');
    ok(r.data && r.data.words && r.data.words[0] === respondeu.get(ph.id) || !respondeu.has(ph.id), 'outro celular da mesma pessoa não pede a nuvem de novo (a resposta segue ligada à pessoa)');
    const old = await http('GET', '/api/me?token=' + encodeURIComponent(ph.token));
    ok(old.data && old.data.ok === false, 'o token do celular antigo deixa de valer');
    ph.token = dup.token; await ph.emit('hello', {}); // o "dono" passa a ser o novo token (o celular antigo refaria o login)
    ph.socket.emit('hello', { token: ph.token }, () => {});
  }

  /* respostas da nuvem para quem deixou para depois */
  if (MODO === 'completo') {
    fase('nuvem de palavras');
    await go(stepOf('cena', { cena: 'abertura' }), 'Vídeo de abertura');
    await go(stepOf('cena', { cena: 'nuvem' }), 'Nuvem de palavras');
    await waitAll(vistos, c => c.state.words && c.state.words.live, 'a nuvem entra no ar em todos');
    const faltam = phones.filter(ph => !respondeu.has(ph.id)).slice(0, 3);
    for (const ph of faltam) { const r = await timed('words', 'POST', '/api/words', { token: ph.token, words: 'chegando agora' }); if (ok(r.status === 200, `resposta da nuvem durante o passo da nuvem (${ph.p.name})`)) respondeu.set(ph.id, 'chegando agora'); }
    await waitAll([telao], c => c.state.words.count === respondeu.size, 'telão recebe as respostas novas da nuvem ao vivo');
    const termos = (telao.state.words.clouds[0] || []).reduce((n, t) => n + t[1], 0);
    ok(termos > 0, `a nuvem do telão tem termos (${(telao.state.words.clouds[0] || []).length} termos)`);
    await go(stepOf('cena', { cena: 'boasvindas' }), 'Boas-vindas');
    const late = await http('POST', '/api/words', { token: phones[1].token, words: 'depois da nuvem' });
    ok(late.status === 409, 'depois do passo da nuvem, as respostas fecham (409)');
    await go(stepOf('cena', { cena: 'agenda' }), 'Plano de voo');
  }

  /* ---------- Conexões ---------- */
  let conn = null;
  if (MODO === 'completo') {
    fase('conexões: sorteio');
    await go(stepOf('connections'), 'Conexões');
    const ov = (await http('GET', '/api/admin/overview', undefined, adminH())).data;
    const skip = new Set(ov.settings.skip.connections || []);
    const cpuGen = cpuMs(), tg = Date.now();
    const g = await action('generate', { fromRound: 1 });
    numeros.sorteioMs = { total: Date.now() - tg, algoritmo: g.ms, cpu: cpuGen !== null ? Math.round(cpuMs() - cpuGen) : null };
    log(`   sorteio: ${numeros.sorteioMs.total} ms (algoritmo ${g.ms} ms) · pior nível ${g.worstLevel} · reforço ${g.reforco}`);
    ok(g.worstLevel === 'strict' || CENARIO !== 'todos', `com todo mundo, as 3 viagens saem sem relaxar a regra (${g.worstLevel})`);
    // atrasados: chegam depois do sorteio (aparecem como "sem dupla"; o Doc recalcula as viagens que faltam)
    let late = [];
    if (atrasados.length) {
      fase('atrasados chegam depois do sorteio');
      late = atrasados.map(p => new Phone(p));
      for (const ph of late) { await ph.checkin('atrasado'); await ph.connect(); }
      const ov2 = (await http('GET', '/api/admin/overview', undefined, adminH())).data;
      const skipC = new Set(ov2.settings.skip.connections || []);
      const devia = late.filter(ph => !skipC.has(ph.id) && !ov2.people.find(p => p.id === ph.id).online);
      const naoMarcados = devia.filter(ph => !ov2.people.find(p => p.id === ph.id).late);
      ok(naoMarcados.length === 0, `o painel mostra os atrasados como "sem dupla" (${naoMarcados.map(ph => ph.p.name + JSON.stringify(ov2.people.find(p => p.id === ph.id), ['inRounds', 'online', 'connGroup', 'alone', 'late'])).join(', ') || 'ok'})`);
      await action('generate', { fromRound: 1 });
      phones.push(...late);
    }
    fase('conexões: 3 viagens');
    await action('startJourney');
    const pares = new Map(); // par → viagens
    for (let r = 1; r <= 3; r++) {
      await waitAll(vistos, c => c.state.conn.round === r && ['matching', 'talk'].includes(c.state.conn.phase), `viagem ${r}: todos veem a revelação das duplas`);
      await sleep(300);
      const part = phones.filter(ph => !skip.has(ph.id));
      const semDupla = part.filter(ph => !ph.me || !ph.me.group || ph.me.group.missing);
      ok(semDupla.length === 0 || semDupla.every(ph => ph.me && ph.me.group && ph.me.group.sitOut), `viagem ${r}: todo mundo que participa tem dupla (${semDupla.map(ph => ph.p.name).join(', ') || 'ok'})`);
      ok(phones.filter(ph => skip.has(ph.id)).every(ph => !ph.me.group || ph.me.group.missing), `viagem ${r}: quem está fora das Conexões não recebe dupla`);
      for (const ph of part) if (ph.me && ph.me.group && ph.me.group.partners) {
        for (const q of ph.me.group.partners) { const k = [ph.id, q.id].sort((a, b) => a - b).join('-'); const s = pares.get(k) || new Set(); s.add(r); pares.set(k, s); }
        ok(ph.me.group.queue && ph.me.group.queue.length > 0, `viagem ${r}: ${ph.p.name} recebeu perguntas`);
      }
      // simétrico: se A vê B como dupla, B vê A
      for (const ph of part) if (ph.me && ph.me.group && ph.me.group.partners) for (const q of ph.me.group.partners) {
        const other = phones.find(x => x.id === q.id); if (other) ok(other.me.group && other.me.group.partners && other.me.group.partners.some(x => x.id === ph.id), `viagem ${r}: ${ph.p.name} e ${q.name} se veem como dupla`);
      }
      await action('skip'); // fim do encontro → conversa
      await waitAll(vistos, c => c.state.conn.phase === 'talk', `viagem ${r}: conversa começa em todos`);
      // as duplas andam pelas perguntas (o "próxima pergunta" sincroniza os dois celulares)
      const lideres = new Set();
      for (const ph of part) { const gr = ph.me.group; if (gr && gr.id && !lideres.has(gr.id)) { lideres.add(gr.id); const res = await ph.emit('group:step', { dir: 1, from: gr.position }); ok(res.ok, `viagem ${r}: próxima pergunta (${ph.p.name}) ${res.error || ''}`); } }
      await sleep(400);
      const desinc = part.filter(ph => ph.me.group && ph.me.group.partners && ph.me.group.partners.some(q => { const o = phones.find(x => x.id === q.id); return o && o.me.group && o.me.group.position !== ph.me.group.position; }));
      ok(desinc.length === 0, `viagem ${r}: a pergunta da dupla está igual nos dois celulares (${desinc.length} fora de sincronia)`);
      if (CEN.reconexao && r === 2) { // metade dos celulares cai no meio da conversa e volta
        fase('reconexão no meio da viagem 2');
        const caem = pick(part, Math.round(part.length * CEN.reconexao));
        caem.forEach(ph => ph.socket.disconnect());
        await sleep(1500);
        await Promise.all(caem.map(ph => new Promise(res => { ph.socket.once('connect', () => setTimeout(res, 300)); ph.socket.connect(); })));
        ok(caem.every(ph => ph.me && ph.me.group && ph.me.group.round === 2), 'quem caiu e voltou recebe de novo a dupla e a pergunta da viagem 2');
        fase('conexões: 3 viagens');
      }
      await action('skip'); // fim da conversa → 88 MPH
      await waitAll(vistos, c => c.state.conn.phase === 'roundEnd' || (r < 3 && c.state.conn.round === r + 1) || c.state.conn.phase === 'howto', `viagem ${r}: fim da conversa em todos`);
      if (r < 3 || telao.state.conn.phase === 'roundEnd') { if (telao.state.conn.phase === 'roundEnd') await action('skip'); }
    }
    const repetidos = [...pares].filter(([, s]) => s.size > 1);
    const ovR = (await http('GET', '/api/admin/overview', undefined, adminH())).data, nomeDe = id => (ovR.people.find(p => p.id === Number(id)) || {}).name;
    if (repetidos.length && ovR.state.conn.repeats) aviso(`dupla repetida porque não havia outra combinação possível (o painel avisa: repeats=${JSON.stringify(ovR.state.conn.repeatsIn)}): ${repetidos.map(([k]) => k.split('-').map(nomeDe).join(' + ')).join('; ')}`);
    else ok(repetidos.length === 0, `ninguém repete dupla nas 3 viagens (${repetidos.length} pares repetidos: ${repetidos.map(([k]) => k.split('-').map(nomeDe).join(' + ')).join('; ')})`);
    await waitAll(vistos, c => c.state.conn.phase === 'howto', 'como funciona o match: todos');
    fase('conexões: votação');
    await action('openRanking', { seconds: 120 });
    await waitAll(vistos, c => c.state.conn.phase === 'ranking', 'votação aberta em todos');
    await sleep(300);
    const votantes = phones.filter(ph => !skip.has(ph.id) && ph.me.toRank && ph.me.toRank.length);
    const quemVota = pick(votantes, Math.round(votantes.length * CEN.vota)), votos = new Map();
    const cpuV = cpuMs();
    await Promise.all(quemVota.map(async ph => {
      await sleep(crypto.randomInt(3000));
      const ordem = pick(ph.me.toRank, ph.me.toRank.length), ranks = Object.fromEntries(ordem.map((q, i) => [q.id, i + 1]));
      const res = await ph.emit('ranking:submit', { ranks });
      if (ok(res.ok, `voto de ${ph.p.name} ${res.error || ''}`)) votos.set(ph.id, ranks);
    }));
    numeros.cpuVotacaoMs = cpuV !== null ? Math.round(cpuMs() - cpuV) : null;
    // voto incompleto é recusado
    { const ph = quemVota[0]; if (ph && ph.me.toRank.length > 1) { const res = await ph.emit('ranking:submit', { ranks: { [ph.me.toRank[0].id]: 1 } }); ok(!res.ok, 'voto incompleto é recusado'); } }
    await waitAll([telao], c => c.state.conn.rankingDone === votos.size, `telão mostra ${votos.size} votos`);
    await action('lockRanking');
    { const ph = votantes.find(x => !votos.has(x.id)); if (ph) { const res = await ph.emit('ranking:submit', { ranks: Object.fromEntries(ph.me.toRank.map((q, i) => [q.id, i + 1])) }); ok(!res.ok, 'voto depois de encerrar a votação é recusado'); } }
    await action('computeResults');
    await waitAll(vistos, c => c.state.conn.phase === 'results', 'match liberado em todos');
    await sleep(500);
    const semMatch = votantes.filter(ph => !ph.me.result || !ph.me.result.match);
    ok(semMatch.length === 0, `cada pessoa que conversou recebeu o match (${semMatch.length} sem match)`);
    const matchFora = votantes.filter(ph => ph.me.result && ph.me.result.match && !ph.me.toRank.some(q => q.id === ph.me.result.match.id));
    ok(matchFora.length === 0, `o match é sempre alguém com quem a pessoa conversou (${matchFora.length} fora)`);
    const mutuos = votantes.filter(ph => ph.me.result && ph.me.result.mutual);
    ok(mutuos.every(ph => { const o = phones.find(x => x.id === ph.me.result.match.id); return o && o.me.result && o.me.result.match && o.me.result.match.id === ph.id && o.me.result.mutual; }), 'conexão mútua: os dois lados se veem como match mútuo');
    ok(telao.state.conn.mutualCount === mutuos.length / 2, `telão: ${telao.state.conn.mutualCount} conexões mútuas (celulares: ${mutuos.length / 2})`);
    conn = { pares, votos, skip };
  }

  /* ---------- cenas do deck, uma a uma ---------- */
  if (MODO === 'completo') {
    fase('cenas do deck (passo a passo)');
    const cenasSeq = steps.filter(s => s.type === 'cena' && !['abertura', 'nuvem', 'boasvindas', 'agenda', 'sucfim', 'visao', 'encerramento'].includes(s.cena) && steps.indexOf(s) < steps.indexOf(stepOf('sucesso', { activity: 'd1' })));
    for (const s of cenasSeq) {
      await go(s, s.cena);
      await waitAll([telao], c => c.state.cena && c.state.cena.kind === s.cena, `telão mostra a cena ${s.cena}`);
      if (CENARIO === 'todos') await waitAll(phones.slice(0, 5), c => c.state.step.index === steps.indexOf(s), `celulares acompanham o passo ${s.cena}`);
    }
    // intervalo: cronômetro e o alerta de volta
    const iv = stepOf('cena', { cena: 'intervalo' });
    if (iv) {
      await go(iv);
      await admin('/api/admin/cena', { kind: 'intervalo', action: 'start' }).catch(e => aviso('intervalo start: ' + e.message));
      await waitAll(vistos, c => c.state.cena && c.state.cena.kind === 'intervalo' && c.state.cena.live && c.state.cena.live.phase === 'run', 'intervalo: cronômetro rodando em todos', 8000);
    }
  }

  /* ---------- Sucesso 01 a 04 ---------- */
  const sucessoEnviado = {};
  if (MODO === 'completo') {
    await go(stepOf('cena', { cena: 'sucessocapa' }), 'capa do Sucesso');
    await go(stepOf('cena', { cena: 'capasucesso' }), 'roteiro da viagem');
    const ov = (await http('GET', '/api/admin/overview', undefined, adminH())).data;
    const coord = new Set(ov.settings.skip.sucesso || []);
    for (const act of ['d1', 'd2', 'd3', 'd4']) {
      fase(`sucesso ${act}`);
      await go(stepOf('sucesso', { activity: act }), `Sucesso ${act}`);
      await waitAll(vistos, c => c.state.presentation && c.state.presentation.activityId === act, `${act}: a pergunta entra em todos`);
      const room = telao.state.presentation.roomId;
      await admin(`/api/rooms/${room}/activities/${act}/command`, { action: 'start' });
      await waitAll(vistos, c => c.state.presentation.live && c.state.presentation.live.phase === 'run', `${act}: recebimento aberto em todos`);
      const roundId = telao.state.presentation.live.roundId;
      const quem = pick(phones.filter(ph => !coord.has(ph.id)), Math.round(phones.filter(ph => !coord.has(ph.id)).length * CEN.sucesso));
      const enviados = new Map(), cpuS = cpuMs();
      await Promise.all(quem.map(async (ph, i) => {
        await sleep(crypto.randomInt(5000));
        const answer = `${SUC[act][i % 3]} ${i}`.slice(0, 50), clientRequestId = crypto.randomUUID();
        const r = await timed('sucesso', 'POST', '/api/sucesso/answer', { token: ph.token, answer, roundId, clientRequestId });
        if (ok(r.status === 200, `${act}: resposta de ${ph.p.name} (${r.status} ${r.status !== 200 ? JSON.stringify(r.data) : ''})`)) enviados.set(ph.id, answer);
        if (i % 4 === 0) { // o celular reenvia a mesma resposta (rede caiu no meio): não duplica
          const again = await http('POST', '/api/sucesso/answer', { token: ph.token, answer, roundId, clientRequestId });
          ok(again.status === 200 && again.data.duplicate, `${act}: reenvio da mesma resposta não duplica (${ph.p.name})`);
        }
      }));
      numeros[`cpuSucesso_${act}`] = cpuS !== null ? Math.round(cpuMs() - cpuS) : null;
      { const ph = quem[0]; if (ph) { const r = await http('POST', '/api/sucesso/answer', { token: ph.token, answer: 'segunda resposta', roundId, clientRequestId: crypto.randomUUID() }); ok(r.status === 409, `${act}: uma resposta por pessoa (a segunda é recusada: ${r.status})`); } }
      { const r = await http('POST', '/api/sucesso/answer', { token: quem[0] ? quem[0].token : phones[0].token, answer: 'x'.repeat(51), roundId, clientRequestId: crypto.randomUUID() }); ok(r.status >= 400, `${act}: resposta com mais de 50 letras é recusada (${r.status})`); }
      for (const id of coord) { const ph = phones.find(x => x.id === id); if (ph) { const r = await http('POST', '/api/sucesso/answer', { token: ph.token, answer: 'coordenação', roundId, clientRequestId: crypto.randomUUID() }); ok(r.status === 403, `${act}: quem coordena não responde (${r.status})`); } }
      await waitAll([telao], c => c.state.presentation.live.responseCount === enviados.size, `${act}: telão conta ${enviados.size} respostas`);
      const scr = await http('GET', '/api/sucesso/screen', undefined, { cookie });
      if (act !== 'd4') ok(scr.data.responses && scr.data.responses.length === enviados.size, `${act}: o telão logado recebe os textos (${scr.data.responses ? scr.data.responses.length : 0})`);
      const pub = await http('GET', '/api/sucesso/screen');
      ok(!pub.data.responses, `${act}: um telão sem login NÃO recebe os textos das respostas`);
      await admin(`/api/rooms/${room}/activities/${act}/command`, { action: 'end' });
      await waitAll(vistos, c => c.state.presentation.live.phase === 'done', `${act}: recebimento encerrado em todos`);
      { const ph = phones.find(x => !enviados.has(x.id) && !coord.has(x.id)); if (ph) { const r = await http('POST', '/api/sucesso/answer', { token: ph.token, answer: 'atrasada', roundId, clientRequestId: crypto.randomUUID() }); ok(r.status === 409, `${act}: resposta depois de encerrar é recusada (${r.status})`); } }
      if (act !== 'd4') {
        await admin('/api/admin/sucesso/draw', { action: 'reveal' });
        await waitAll([telao], c => c.state.presentation.revealed, `${act}: respostas reveladas no telão`);
      }
      if (['d2', 'd3'].includes(act) && enviados.size) {
        const sorteados = new Set();
        for (let rodada = 1; rodada <= 2 && rodada <= enviados.size; rodada++) {
          await admin('/api/admin/sucesso/draw', { action: 'draw' });
          await waitAll([telao], c => c.state.presentation.draw && c.state.presentation.draw.n === rodada, `${act}: sorteio rodada ${rodada}`);
          const d = telao.state.presentation.draw; ok(!sorteados.has(d.name), `${act}: rodada ${rodada} não repete o sorteado (${d.name})`); sorteados.add(d.name);
          ok(!('personId' in d) && !('answer' in d), `${act}: o estado público do sorteio não leva o id nem o texto da resposta`);
          const ph = phones.find(x => x.p.name === d.name);
          if (ok(ph, `${act}: o sorteado (${d.name}) é alguém que respondeu`)) {
            await waitAll([ph], c => c.me && c.me.sucesso && c.me.sucesso.drawn && c.me.sucesso.drawnAnswer === enviados.get(ph.id), `${act}: o celular do sorteado mostra "É você!" com a resposta dele`);
            ok(phones.filter(x => x !== ph).every(x => !(x.me && x.me.sucesso && x.me.sucesso.drawn)), `${act}: só o sorteado vê "É você!"`);
          }
          await admin('/api/admin/sucesso/draw', { action: 'talkStart' });
          await waitAll([telao], c => c.state.presentation.draw.talk && c.state.presentation.draw.talk.endsAt, `${act}: tempo de fala rodando`);
          await admin('/api/admin/sucesso/draw', { action: 'close' });
        }
      }
      sucessoEnviado[act] = enviados;
    }
  }

  /* ---------- encerramento do Sucesso, Visão 2027 e o fim ---------- */
  const fbEnviado = new Map();
  if (MODO === 'completo') {
    fase('encerramento');
    for (const k of ['sucfim', 'visao', 'encerramento']) { const s = stepOf('cena', { cena: k }); if (s) { await go(s, k); await waitAll([telao], c => c.state.cena && c.state.cena.kind === k, `telão mostra ${k}`); } }
    const cl = stepOf('closing'); await go(cl, 'Créditos + feedback');
    await waitAll(vistos, c => c.state.feedback && c.state.feedback.open, 'feedback aberto em todos');
    const quem = pick(phones, Math.round(phones.length * CEN.feedback));
    await Promise.all(quem.map(async (ph, i) => {
      await sleep(crypto.randomInt(3000));
      const f = { rating: 1 + (i % 5), liked: `Gostei da parte ${i}`, improve: `Melhorar o item ${i}` };
      const r = await timed('feedback', 'POST', '/api/feedback', { token: ph.token, ...f });
      if (ok(r.status === 200, `feedback de ${ph.p.name} (${r.status})`)) fbEnviado.set(ph.id, f);
    }));
    { const r = await http('POST', '/api/feedback', { token: phones[0].token, rating: 6, liked: 'a', improve: 'b' }); ok(r.status === 400, 'nota fora de 1 a 5 é recusada'); }
    { const r = await http('POST', '/api/feedback', { token: phones[0].token, rating: 5, liked: '', improve: '' }); ok(r.status === 400, 'feedback sem os textos é recusado'); }
    await waitAll([telao], c => c.state.feedback.count === fbEnviado.size, `telão conta ${fbEnviado.size} feedbacks`);
  }

  /* ---------- extração de dados: tudo tem de estar lá ---------- */
  if (MODO === 'completo') {
    fase('extração de dados (📊 Dados)');
    const ex = (await timed('admin', 'GET', '/api/admin/export', undefined, adminH())).data;
    numeros.exportBytes = JSON.stringify(ex).length;
    const byName = Object.fromEntries(phones.map(ph => [ph.p.name, ph]));
    // nuvem
    ok(ex.nuvem.respostas.length === respondeu.size, `export: nuvem com ${ex.nuvem.respostas.length} respostas (esperado ${respondeu.size})`);
    ok(ex.nuvem.respostas.every(r => byName[r.name] && respondeu.get(byName[r.name].id) === r.words[0]), 'export: cada resposta da nuvem com o nome e o texto certos');
    // conexões
    const ec = ex.conexoes; ok(ec.played === 3, `export: 3 viagens registradas (${ec.played})`);
    const parExport = new Set(); for (const r of ec.rounds) for (const g of r.groups) for (let i = 0; i < g.members.length; i++) for (let j = i + 1; j < g.members.length; j++) parExport.add([g.members[i].id, g.members[j].id].sort((a, b) => a - b).join('-'));
    ok([...conn.pares.keys()].every(k => parExport.has(k)), 'export: todas as duplas vistas nos celulares estão nas Duplas');
    let votosOk = 0;
    for (const [pid, ranks] of conn.votos) { const pe = ec.people.find(p => p.id === pid); if (pe && pe.ranked && Object.entries(ranks).every(([q, pos]) => pe.conversations.some(cv => cv.partner.id === Number(q) && cv.gave === pos))) votosOk++; }
    ok(votosOk === conn.votos.size, `export: ranking de cada pessoa com as posições que ela deu (${votosOk}/${conn.votos.size})`);
    ok(ec.people.filter(p => p.hasResult).length >= conn.votos.size, 'export: matches calculados para quem conversou');
    ok(ec.rounds.every(r => r.groups.every(g => g.questions.length > 0)), 'export: perguntas de cada dupla registradas');
    // sucesso
    for (const act of ['d1', 'd2', 'd3', 'd4']) {
      const a = ex.sucesso.acts.find(x => x.id === act), env = sucessoEnviado[act];
      ok(a && a.responses.length === env.size, `export: Sucesso ${act} com ${a ? a.responses.length : 0} respostas (esperado ${env.size})`);
      ok(a && a.responses.every(r => byName[r.name] && env.get(byName[r.name].id) === r.answer), `export: Sucesso ${act}: nome e texto de cada resposta conferem`);
    }
    // feedback
    ok(ex.feedback.list.length === fbEnviado.size, `export: feedback com ${ex.feedback.list.length} respostas (esperado ${fbEnviado.size})`);
    ok(ex.feedback.list.every(f => byName[f.name] && fbEnviado.get(byName[f.name].id).rating === f.rating && fbEnviado.get(byName[f.name].id).liked === f.liked), 'export: feedback com nome, nota e textos certos');
    const avg = fbEnviado.size ? Math.round([...fbEnviado.values()].reduce((s, f) => s + f.rating, 0) / fbEnviado.size * 10) / 10 : 0;
    ok(ex.feedback.stats.avg === avg, `export: nota média ${ex.feedback.stats.avg} (esperado ${avg})`);
    // a página de dados abre
    const dados = await http('GET', '/dados.html'); ok(dados.status === 200, '/dados.html abre');
  }

  /* ---------- modo participante (servidor de verdade, sem senha): só desfaz os check-ins ---------- */
  sonda.on = false;
  numeros.cpuTotalMs = cpu0 !== null ? Math.round(cpuMs() - cpu0) : null;
  numeros.memoriaMb = rssMb();
  numeros.http = Object.fromEntries(Object.entries(httpTimes).map(([k, v]) => [k, stats(v)]));
  numeros.sonda = Object.fromEntries(Object.entries(sonda.lat).map(([k, v]) => [k, stats(v)]));
  const ph0 = phones.find(ph => ph.state);
  numeros.estadoBytes.ultimoPublico = ph0 ? JSON.stringify(ph0.state).length : null;
  numeros.estadoBytes.ultimoMe = ph0 && ph0.me ? JSON.stringify(ph0.me).length : null;
  numeros.eventosPorCelular = stats(phones.map(ph => ph.events));
  if (panel) numeros.overviewsDoPainel = panel.overviews;

  if (MODO === 'participante' && LIMPAR) {
    fase('limpeza: desfazendo os check-ins');
    let desfeitos = 0; for (const ph of phones) { if (!ph.token) continue; const r = await http('POST', '/api/checkout', { token: ph.token }); if (r.status === 200) desfeitos++; }
    log(`   ${desfeitos} check-ins desfeitos (as respostas da nuvem ficam até "Reiniciar tudo" no Painel do Doc)`);
  }
  phones.forEach(ph => ph.close());
  if (telao) telao.socket.close();
  if (MODO === 'completo' && !LOCAL && LIMPAR) {
    log('── limpeza: Reiniciar tudo (POST /api/admin/reset scope=all) e voltar ao primeiro passo');
    await admin('/api/admin/reset', { scope: 'all' });
    const st = (await http('GET', '/api/state')).data;
    ok(st.counts.checkedIn === 0 && st.words.count === 0 && st.feedback.count === 0, `depois do reinício: ${st.counts.checkedIn} check-ins, ${st.words.count} respostas da nuvem, ${st.feedback.count} feedbacks`);
  }
  if (panel) panel.close();

  /* ---------- relatório ---------- */
  if (server) {
    const erros = serverLog.split('\n').filter(l => /uncaught|unhandled|Error|TypeError|ReferenceError/.test(l));
    ok(erros.length === 0, `log do servidor sem erros (${erros.length})${erros.length ? '\n      ' + erros.slice(0, 8).join('\n      ') : ''}`);
    server.kill();
  }
  console.log('\n================ RESULTADO ================');
  console.log(`cenário: ${CENARIO} · modo: ${MODO} · alvo: ${LOCAL ? 'servidor local' : ALVO} · celulares: ${phones.length}`);
  console.log(JSON.stringify(numeros, null, 1));
  if (avisos.length) console.log(`\n⚠️  ${avisos.length} aviso(s):\n - ` + avisos.join('\n - '));
  console.log(falhas.length ? `\n❌ ${falhas.length} falha(s):\n - ${falhas.join('\n - ')}` : '\n✅ Tudo certo: nenhuma falha.');
  if (process.env.RELATORIO) fs.writeFileSync(process.env.RELATORIO, JSON.stringify({ cenario: CENARIO, modo: MODO, alvo: LOCAL ? 'local' : ALVO, celulares: phones.length, numeros, avisos, falhas }, null, 1));
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
  process.exit(falhas.length ? 1 : 0);
}
main().catch(e => { console.error('\n💥 O simulador parou:', e.stack || e); if (server) { console.error('\n--- log do servidor ---\n' + serverLog.slice(-3000)); server.kill(); } process.exit(1); });
