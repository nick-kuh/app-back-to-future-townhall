// AURA · voz no telão. O administrador envia um .txt pelo painel; aqui a fala é montada (IA ou resumo automático)
// e a voz é gerada no servidor pela API de voz do Gemini (TTS), num pedido só para a fala inteira.
//   compose(txt, { useAI }) → { text, fonte: 'ia' | 'auto', aviso? }
//   tts(text, { voice }) → Buffer com um WAV válido (o Gemini devolve WAV pronto ou PCM cru de 16 bits)
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = 'claude-opus-5-5';
const TTS_MODEL = () => process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
const MAX_SOURCE = 300 * 1024; // .txt de até 300 KB
const VOICES = [
  ['Charon', 'informativa e segura'], ['Orus', 'firme e grave'], ['Algieba', 'suave e elegante'], ['Iapetus', 'clara e direta'],
  ['Sadaltager', 'de especialista'], ['Gacrux', 'madura'], ['Kore', 'firme e confiante'], ['Zephyr', 'brilhante e animada'],
  ['Sulafat', 'calorosa'], ['Despina', 'suave e próxima'],
].map(([name, desc]) => ({ name, desc }));

const SYSTEM = `Você é o AURA, um assistente de inteligência artificial que fala no telão de um evento corporativo, em português do Brasil.
Você recebe um arquivo de texto (respostas, anotações ou um relatório) e escreve a fala que o AURA vai ler em voz alta.

Regras:
- Comece exatamente com "Olá, pessoal. Eu sou o AURA."
- Tom calmo, confiante e acolhedor, como um assistente de IA sofisticado. Nada de exageros.
- Entre 120 e 220 palavras. Frases curtas e fáceis de ouvir; nada de listas, títulos, emojis ou markdown.
- Resuma o que importa no arquivo: os temas principais, o que mais se repete e uma conclusão positiva e concreta.
- Nunca cite nomes de pessoas, e-mails ou dados pessoais, mesmo que apareçam no arquivo.
- Escreva números por extenso quando isso ajudar a pronúncia (por exemplo, "dois mil e vinte e sete").
- Não invente fatos que não estejam no arquivo.`;
const SCHEMA = { type: 'object', additionalProperties: false, required: ['fala'], properties: { fala: { type: 'string' } } };

let clientOverride = null; // testes trocam o cliente por um falso
const hasAI = () => !!(clientOverride || process.env.ANTHROPIC_API_KEY);
const hasTTS = () => !!process.env.GEMINI_API_KEY;
function client() { return clientOverride || new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 120000, maxRetries: 1 }); }

const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const OPEN = 'Olá, pessoal. Eu sou o AURA.';

// Sem IA: as primeiras frases com conteúdo do arquivo, até ~170 palavras, depois da abertura
function autoSpeech(txt) {
  const lines = String(txt || '').replace(/\r\n?/g, '\n').split('\n').map(l => clean(l.replace(/^[-*•#>\d.)\s]+/, ''))).filter(l => l.split(' ').length >= 3);
  const sents = lines.join('. ').replace(/\.\s*\./g, '.').match(/[^.!?…]+[.!?…]*/g) || [];
  const out = []; let n = 0;
  for (const s0 of sents) {
    const s = clean(s0); if (!s || s.split(' ').length < 3) continue;
    const w = s.split(' ').length; if (n + w > 170 && out.length) break;
    out.push(/[.!?…]$/.test(s) ? s : s + '.'); n += w;
  }
  const body = out.join(' ') || 'O arquivo chegou, mas não encontrei frases para ler.';
  return `${OPEN} Recebi o arquivo pelo painel e separei os pontos principais. ${body} Esse foi o meu resumo.`;
}

function finish(text) {
  let t = clean(text).replace(/[*_#`]/g, '');
  if (!/^ol[áa],? pessoal/i.test(t)) t = `${OPEN} ${t}`;
  return t.slice(0, 4000);
}

async function aiSpeech(txt) {
  const response = await client().beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Este é o arquivo enviado pelo painel:\n\n<arquivo>\n${txt.slice(0, 60000)}\n</arquivo>\n\nEscreva a fala do AURA seguindo as regras.` }],
  });
  if (response.stop_reason === 'refusal') throw new Error('A IA não quis escrever a fala com esse arquivo.');
  if (response.stop_reason === 'max_tokens') throw new Error('A resposta da IA veio cortada.');
  const raw = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let data; try { data = JSON.parse(raw); } catch { throw new Error('A IA respondeu num formato inesperado.'); }
  if (!data || !clean(data.fala)) throw new Error('A IA não devolveu a fala.');
  return finish(data.fala);
}

async function compose(txt, { useAI = true } = {}) {
  const source = String(txt || '');
  if (!clean(source)) throw Object.assign(new Error('Envie o arquivo .txt antes.'), { status: 409 });
  if (useAI && hasAI()) {
    try { return { text: await aiSpeech(source), fonte: 'ia' }; }
    catch (e) { console.error('[aura] IA:', e.message); return { text: autoSpeech(source), fonte: 'auto', aviso: `A IA não respondeu (${e.message}). Montei um resumo automático.` }; }
  }
  return { text: autoSpeech(source), fonte: 'auto' };
}

/* ---------- voz (Gemini TTS) ---------- */
// PCM cru de 16 bits (mono) → WAV com cabeçalho
function wavFromPcm(pcm, rate = 24000, channels = 1) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
function toWav(buf, mime) {
  if (buf.slice(0, 4).toString() === 'RIFF') return buf;
  const m = /rate=(\d+)/.exec(mime || ''), ch = /channels=(\d+)/.exec(mime || '');
  return wavFromPcm(buf, m ? Number(m[1]) : 24000, ch ? Number(ch[1]) : 1);
}

// Manda só o texto da fala: este modelo lê em voz alta qualquer instrução de estilo junto do texto
// e recusa instrução de sistema. Um pedido só para a fala inteira (a cota grátis tem poucos pedidos por minuto).
async function tts(text, { voice = 'Charon', signal } = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error('Falta a chave da API do Gemini (GEMINI_API_KEY) no servidor. Configure no Render ou use a voz do navegador.'), { status: 409 });
  const base = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  const res = await fetch(`${base}/v1beta/models/${TTS_MODEL()}:generateContent`, {
    method: 'POST', signal: signal || AbortSignal.timeout(3 * 60 * 1000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: clean(text) }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body.error && body.error.message) || `a API respondeu ${res.status}`;
    if (res.status === 429) throw Object.assign(new Error('Limite por minuto da cota grátis do Gemini. Tente de novo em 1 minuto.'), { status: 429 });
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error(`A chave da API do Gemini foi recusada (${msg}).`), { status: res.status });
    throw Object.assign(new Error(`A voz do Gemini falhou: ${msg}`), { status: 502 });
  }
  const part = ((((body.candidates || [])[0] || {}).content || {}).parts || []).find(p => p && p.inlineData && p.inlineData.data);
  if (!part) throw Object.assign(new Error('A API do Gemini não devolveu o áudio.'), { status: 502 });
  return toWav(Buffer.from(part.inlineData.data, 'base64'), part.inlineData.mimeType);
}

module.exports = { compose, autoSpeech, tts, toWav, wavFromPcm, hasAI, hasTTS, VOICES, MODEL, TTS_MODEL, MAX_SOURCE, SYSTEM, _setClient: c => { clientOverride = c; } };
