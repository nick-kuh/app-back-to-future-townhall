// Teste do AURA (voz no telão): fala montada a partir do .txt (IA falsa local e resumo automático), voz pelo Gemini TTS
// (API falsa local que confere o pedido; WAV pronto ou PCM cru → WAV), e o fluxo no servidor: enviar o arquivo,
// montar, editar, gerar a voz, falar no telão, celulares, apagar. Nenhuma chamada sai para a internet.
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');
const aura = require('../server/aura');

const TXT = `Relatório do trimestre — CDIO
- A automação de relatórios economizou horas da equipe toda semana.
- Os dados ficaram centralizados num painel único para todas as áreas.
- A colaboração entre os times de tecnologia e negócio cresceu bastante.
Contato: fulano@empresa.com · Maria Silva
Próximo passo: levar o agente para mais países da região.`;
const wait = ms => new Promise(r => setTimeout(r, ms));
const PROIBIDA = new RegExp(['agente de', 'relatórios do', 'CDIO LATAM'].join(' '), 'i'); // frase que saiu da fala do AURA

function units() {
  const t = aura.autoSpeech(TXT);
  assert.match(t, /^Olá, pessoal\. Eu sou o AURA\./);
  assert.match(t, /automação de relatórios economizou horas/); assert.ok(t.split(/\s+/).length <= 230, 'resumo curto');
  assert.ok(!PROIBIDA.test(t));
  assert.match(aura.autoSpeech('   '), /não encontrei frases/);
  // WAV: PCM cru ganha cabeçalho; WAV pronto fica como está
  const pcm = Buffer.alloc(4800, 1), wav = aura.wavFromPcm(pcm, 24000);
  assert.equal(wav.slice(0, 4).toString(), 'RIFF'); assert.equal(wav.slice(8, 12).toString(), 'WAVE'); assert.equal(wav.readUInt32LE(24), 24000); assert.equal(wav.readUInt32LE(40), 4800); assert.equal(wav.length, 44 + 4800);
  assert.equal(aura.toWav(wav, 'audio/wav'), wav);
  assert.equal(aura.toWav(pcm, 'audio/L16;codec=pcm;rate=16000').readUInt32LE(24), 16000);
  assert.ok(aura.VOICES.some(v => v.name === 'Charon') && aura.VOICES.length >= 8);
  assert.ok(!PROIBIDA.test(aura.SYSTEM));
  console.log('OK · resumo automático, WAV e lista de vozes');
}

/* ---------- APIs falsas ---------- */
function fakeServer(handler) {
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', c => { body += c; });
    req.on('end', async () => { const json = body ? JSON.parse(body) : null; seen.push({ method: req.method, url: req.url, headers: req.headers, body: json }); await handler(req, res, json, seen); });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, seen, url: `http://127.0.0.1:${server.address().port}` })));
}
const claudeReply = text => ({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', stop_sequence: null, content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 10 } });
const send = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json', 'request-id': 'req_teste' }); res.end(JSON.stringify(obj)); };
const FALA = 'Olá, pessoal. Eu sou o AURA. Recebi o relatório e o recado é claro: a automação economizou horas, os dados estão num painel único e os times colaboram mais. Vamos levar isso para mais países.';

async function apiCalls() {
  const Anthropic = require('@anthropic-ai/sdk');
  let mode = 'ok';
  const claude = await fakeServer((req, res) => {
    if (mode === 'refusal') return send(res, 200, { ...claudeReply(''), stop_reason: 'refusal', content: [] });
    send(res, 200, claudeReply(JSON.stringify({ fala: mode === 'sem-abertura' ? 'A automação economizou horas da equipe.' : FALA })));
  });
  aura._setClient(new Anthropic({ apiKey: 'teste', baseURL: claude.url, maxRetries: 0 }));
  try {
    let r = await aura.compose(TXT);
    assert.equal(r.fonte, 'ia'); assert.equal(r.text, FALA);
    const req = claude.seen[0].body;
    assert.equal(req.model, 'claude-opus-5-5'); assert.match(req.system, /Olá, pessoal\. Eu sou o AURA\./); assert.match(req.messages[0].content, /automação de relatórios/);
    assert.equal(req.output_config.format.type, 'json_schema');
    mode = 'sem-abertura'; r = await aura.compose(TXT); assert.match(r.text, /^Olá, pessoal\. Eu sou o AURA\. A automação/);
    mode = 'refusal'; r = await aura.compose(TXT); assert.equal(r.fonte, 'auto'); assert.match(r.aviso, /resumo automático/);
    r = await aura.compose(TXT, { useAI: false }); assert.equal(r.fonte, 'auto');
    await assert.rejects(aura.compose('  '), /Envie o arquivo/);
  } finally { aura._setClient(null); claude.server.close(); }

  // Gemini TTS: só o texto da fala, a voz escolhida, um pedido; WAV pronto ou PCM cru
  const pcm = Buffer.alloc(9600, 7), wavReady = aura.wavFromPcm(Buffer.alloc(4800, 3), 24000);
  let ttsMode = 'wav';
  const gem = await fakeServer((req, res) => {
    if (ttsMode === '429') return send(res, 429, { error: { code: 429, message: 'You exceeded your current quota', status: 'RESOURCE_EXHAUSTED' } });
    const data = ttsMode === 'wav' ? { mimeType: 'audio/wav', data: wavReady.toString('base64') } : { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm.toString('base64') };
    send(res, 200, { candidates: [{ content: { parts: [{ inlineData: data }] } }] });
  });
  const old = { key: process.env.GEMINI_API_KEY, base: process.env.GEMINI_BASE_URL };
  try {
    delete process.env.GEMINI_API_KEY;
    await assert.rejects(aura.tts('Olá.'), /GEMINI_API_KEY/);
    process.env.GEMINI_API_KEY = 'chave-teste'; process.env.GEMINI_BASE_URL = gem.url;
    let w = await aura.tts('  Olá, pessoal.   Eu sou o AURA. ', { voice: 'Kore' });
    assert.deepEqual(w, wavReady);
    const q = gem.seen[0];
    assert.equal(q.url, '/v1beta/models/gemini-3.8-flash-tts:generateContent'); assert.equal(q.headers['x-goog-api-key'], 'chave-teste'); assert.ok(!q.url.includes('chave'));
    assert.deepEqual(q.body.contents, [{ parts: [{ text: 'Olá, pessoal. Eu sou o AURA.' }] }], 'só o texto da fala, sem instrução de estilo');
    assert.ok(!q.body.systemInstruction, 'este modelo recusa instrução de sistema');
    assert.deepEqual(q.body.generationConfig, { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } });
    ttsMode = 'pcm'; w = await aura.tts('Olá.');
    assert.equal(w.slice(0, 4).toString(), 'RIFF'); assert.equal(w.length, 44 + pcm.length); assert.equal(w.readUInt32LE(24), 24000);
    ttsMode = '429'; await assert.rejects(aura.tts('Olá.'), /1 minuto/);
    console.log('OK · fala pela IA (e quedas para o resumo) e voz pelo Gemini TTS (pedido, WAV, PCM, limite)');
  } finally {
    if (old.key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = old.key;
    if (old.base === undefined) delete process.env.GEMINI_BASE_URL; else process.env.GEMINI_BASE_URL = old.base;
    gem.server.close();
  }
}

/* ---------- servidor ---------- */
async function serverFlow() {
  let ttsMode = 'ok';
  const claude = await fakeServer((req, res) => send(res, 200, claudeReply(JSON.stringify({ fala: FALA }))));
  const gem = await fakeServer(async (req, res) => {
    await wait(80);
    if (ttsMode === '429') return send(res, 429, { error: { code: 429, message: 'quota' } });
    send(res, 200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.alloc(48000, 5).toString('base64') } }] } }] });
  });
  const PORT = 4030 + Math.floor(Math.random() * 9), B = `http://localhost:${PORT}`;
  const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'th-aura-'));
  const srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR, ADMIN_PASSWORD: 'teste', ANTHROPIC_API_KEY: 'teste', ANTHROPIC_BASE_URL: claude.url, GEMINI_API_KEY: 'chave-teste', GEMINI_BASE_URL: gem.url }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const H = { 'Content-Type': 'application/json', 'x-admin-key': 'teste', Origin: B };
  const call = async (method, url, body, headers = H) => { const r = await fetch(B + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); let json = null; try { json = JSON.parse(t); } catch { /* texto */ } return { status: r.status, json, text: t }; };
  const overview = async () => (await call('GET', '/api/admin/overview')).json;
  const state = async () => (await call('GET', '/api/state')).json;
  const until = async (fn, ms = 6000) => { const t0 = Date.now(); for (;;) { const o = await overview(); if (fn(o)) return o; if (Date.now() - t0 > ms) throw new Error('tempo esgotado: ' + JSON.stringify(o.state.aura)); await wait(60); } };
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(B + '/health'); break; } catch { await wait(100); } }
    let ov = await overview();
    const steps = ov.settings.steps, auraStep = steps.find(x => x.type === 'aura');
    assert.ok(auraStep, 'o roteiro padrão tem o AURA'); assert.equal(steps[steps.indexOf(auraStep) - 1].type, 'doc'); assert.equal(steps[steps.indexOf(auraStep) + 1].cena, 'visao'); // depois do vídeo do Doc, antes da Visão 2027
    assert.ok(steps.some(x => x.type === 'doc'), 'a Visão 2027 continua no roteiro');
    assert.equal(ov.aura.ai, true); assert.equal(ov.aura.tts, true); assert.equal(ov.aura.ttsModel, 'gemini-3.8-flash-tts'); assert.equal(ov.aura.source, null);
    assert.equal(ov.settings.auraEngine, 'gemini'); assert.equal(ov.settings.auraVoice, 'Charon');

    // sem arquivo, nada; arquivo grande demais, recusado
    let r = await call('POST', '/api/admin/aura', { action: 'compose' }); assert.equal(r.status, 409);
    r = await call('POST', '/api/admin/aura', { action: 'upload', name: 'grande.txt', content: 'x'.repeat(301 * 1024) }); assert.equal(r.status, 413);
    r = await call('POST', '/api/admin/aura', { action: 'upload', name: 'vazio.txt', content: '   ' }); assert.equal(r.status, 400);
    r = await call('POST', '/api/aura', {}); assert.notEqual(r.status, 200);
    r = await call('POST', '/api/admin/aura', { action: 'upload', name: 'relatorio.txt', content: TXT }, { 'Content-Type': 'application/json' }); assert.equal(r.status, 401, 'só com a senha');
    r = await call('POST', '/api/admin/aura', { action: 'upload', name: 'relatorio.txt', content: TXT }); assert.equal(r.status, 200); assert.equal(r.json.chars, TXT.length);
    ov = await overview(); assert.deepEqual([ov.aura.source.name, ov.aura.source.chars], ['relatorio.txt', TXT.length]); assert.match(ov.aura.source.preview, /Relatório do trimestre/);
    let st = await state(); assert.ok(!JSON.stringify(st).includes('fulano@empresa.com'), 'o arquivo cru não vai para todos');

    // montar a fala (IA) e editar
    r = await call('POST', '/api/admin/aura', { action: 'compose' }); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.fonte, 'ia');
    ov = await overview(); assert.equal(ov.state.aura.text, FALA); assert.equal(ov.state.aura.status, 'ready');
    st = await state(); assert.equal(st.aura.ready, true); assert.equal(st.aura.text, null, 'o texto só aparece quando o AURA fala');
    r = await call('POST', '/api/admin/aura', { action: 'compose', ai: false }); assert.equal(r.json.fonte, 'auto');
    r = await call('POST', '/api/admin/aura', { action: 'edit', text: '   ' }); assert.equal(r.status, 400);
    r = await call('POST', '/api/admin/aura', { action: 'edit', text: FALA + ' Até a próxima!' }); assert.equal(r.status, 200);
    ov = await overview(); assert.match(ov.state.aura.text, /Até a próxima!$/); assert.equal(ov.state.aura.fonte, 'editado');
    const rev = ov.state.aura.rev;

    // a voz (Gemini TTS) em segundo plano; o arquivo fica no servidor
    r = await call('POST', '/api/admin/aura', { action: 'voice' }); assert.equal(r.status, 200); assert.equal(r.json.voice, 'Charon');
    ov = await until(o => o.state.aura.audio.status !== 'generating');
    assert.equal(ov.state.aura.audio.status, 'ready'); assert.equal(ov.state.aura.audio.url, `/aura-audio/${rev}.wav`);
    assert.equal(gem.seen.length, 1, 'um pedido só para a fala inteira');
    assert.equal(gem.seen[0].body.contents[0].parts[0].text, ov.state.aura.text);
    const wav = Buffer.from(await (await fetch(B + ov.state.aura.audio.url)).arrayBuffer());
    assert.equal(wav.slice(0, 4).toString(), 'RIFF'); assert.equal(wav.length, 44 + 48000);
    assert.equal((await fetch(B + '/aura-audio/999.wav')).status, 404);

    // falar no telão: só com o AURA no ar
    r = await call('POST', '/api/admin/aura', { action: 'start' }); assert.equal(r.status, 409);
    await call('POST', '/api/admin/step', { id: auraStep.id });
    st = await state(); assert.equal(st.block, 'aura'); assert.equal(st.aura.text, null);
    r = await call('POST', '/api/admin/aura', { action: 'pause' }); assert.equal(r.status, 409);
    r = await call('POST', '/api/admin/aura', { action: 'start' }); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.aura.text, ov.state.aura.text); assert.deepEqual(st.aura.audio, { status: 'ready', url: `/aura-audio/${rev}.wav`, rev });
    const seq = st.aura.play.seq;
    await call('POST', '/api/admin/aura', { action: 'pause' }); st = await state(); assert.equal(st.aura.play.paused, true);
    await call('POST', '/api/admin/aura', { action: 'resume' }); st = await state(); assert.equal(st.aura.play.paused, false); assert.equal(st.aura.play.seq, seq, 'retomar não recomeça');
    await call('POST', '/api/admin/aura', { action: 'start' }); st = await state(); assert.ok(st.aura.play.seq > seq, 'repetir recomeça');
    // texto editado: a voz antiga não vale mais
    await call('POST', '/api/admin/aura', { action: 'edit', text: 'Olá, pessoal. Eu sou o AURA. Texto novo.' });
    st = await state(); assert.equal(st.aura.audio.status, 'idle'); assert.equal(st.aura.audio.url, undefined);
    // limite da cota grátis vira aviso no painel
    ttsMode = '429'; await call('POST', '/api/admin/aura', { action: 'voice' });
    ov = await until(o => o.state.aura.audio.status !== 'generating'); assert.equal(ov.state.aura.audio.status, 'error'); assert.match(ov.state.aura.audio.error, /1 minuto/);
    // celulares
    await call('POST', '/api/admin/aura', { action: 'stop' });
    r = await call('POST', '/api/admin/aura', { action: 'phones', on: true }); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.aura.play, null); assert.equal(st.aura.phones, true); assert.match(st.aura.text, /Texto novo/);

    // ajustes da voz (valores inválidos voltam ao padrão)
    await call('POST', '/api/admin/action', { type: 'settings', settings: { auraEngine: 'xpto', auraVoice: 'Kore<script>', auraBrowserPreset: 'nada', auraRate: 9, auraPitch: 0, auraLogo: false } });
    st = await state(); assert.deepEqual([st.settings.auraEngine, st.settings.auraVoice, st.settings.auraBrowserPreset, st.settings.auraRate, st.settings.auraLogo], ['gemini', 'Charon', 'jarvis', 1.4, false]);
    await call('POST', '/api/admin/action', { type: 'settings', settings: { auraEngine: 'browser', auraVoice: 'Kore', auraBrowserPreset: 'francisca' } });
    st = await state(); assert.deepEqual([st.settings.auraEngine, st.settings.auraVoice, st.settings.auraBrowserPreset], ['browser', 'Kore', 'francisca']);

    // apagar: arquivo, fala e voz
    r = await call('POST', '/api/admin/aura', { action: 'clear' }); assert.equal(r.status, 200);
    ov = await overview(); assert.equal(ov.state.aura.text, null); assert.equal(ov.state.aura.source, null); assert.equal(ov.aura.source, null);
    assert.equal((await fetch(B + `/aura-audio/${rev}.wav`)).status, 404);
    console.log('OK · AURA no servidor: arquivo, fala, edição, voz, telão, celulares, ajustes e apagar');
  } finally { srv.kill(); claude.server.close(); gem.server.close(); fs.rmSync(DATA_DIR, { recursive: true, force: true }); }
}

(async () => {
  try { units(); await apiCalls(); await serverFlow(); process.exit(0); }
  catch (e) { console.error('FALHOU:', e); process.exit(1); }
})();
