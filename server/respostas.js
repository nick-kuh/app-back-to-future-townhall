// Respostas do questionário das Conexões ("Conexões · CDIO HC & BPC LATAM") que acompanham a instalação.
// - Ficam em server/seed/respostas.enc, cifradas (AES-256-GCM, o mesmo formato do pacote de fotos): o repositório é
//   público e as respostas são das pessoas do time. Abre com a chave da variável de ambiente RESPOSTAS_KEY (ou, se ela
//   não existir, FOTOS_KEY).
// - Entram no banco (people.form_json) só para quem ainda não tem respostas: o que foi importado pelo painel
//   (Preparar → Pessoas → 📝 Importar forms) sempre vale mais. Casamento pelo e-mail e, sem ele, pelo nome.
// - Para que servem: o sorteio das duplas usa a afinidade (interesses em comum) para escolher, dentro das regras, as duplas
//   que mais combinam; no match, a afinidade só desempata quando os pontos da votação empatam (ver server/matching.js e
//   server/results.js).
// Para gerar o pacote de novo: RESPOSTAS_KEY="a chave" node scripts/respostas-pack.js <respostas.json ou .tsv>
const fs = require('fs');
const path = require('path');
const { db } = require('./db');
const { pack, unpack } = require('./fotos');

const PACK = process.env.RESPOSTAS_PACK || path.join(__dirname, 'seed', 'respostas.enc');
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function packRespostas(list, secret) { return pack([{ name: 'respostas.json', data: Buffer.from(JSON.stringify(list), 'utf8') }], secret); }
function unpackRespostas(buf, secret) {
  const f = unpack(buf, secret).find(x => x.name === 'respostas.json');
  if (!f) throw new Error('O pacote não tem as respostas.');
  return JSON.parse(f.data.toString('utf8'));
}

// list: [{ email, name, answers: { pergunta: resposta } }] → grava em quem ainda não tem respostas
function applyRespostas(list, people) {
  const byEmail = new Map(people.filter(p => p.email).map(p => [p.email.toLowerCase(), p])), byName = new Map(people.map(p => [norm(p.name), p]));
  // "Sobrenome, Nome" (como sai do Forms) → "Nome Sobrenome"
  const flip = n => { const m = String(n || '').match(/^\s*([^,]+),\s*(.+)$/); return m ? `${m[2]} ${m[1]}` : n; };
  const upd = db.prepare("UPDATE people SET form_json = ? WHERE id = ? AND COALESCE(form_json, '') IN ('', 'null', '{}')");
  let applied = 0, matched = 0;
  const unmatched = [];
  for (const r of Array.isArray(list) ? list : []) {
    const answers = r && r.answers && typeof r.answers === 'object' ? Object.fromEntries(Object.entries(r.answers).filter(([, v]) => String(v || '').trim()).map(([k, v]) => [String(k).slice(0, 300), String(v).trim().slice(0, 1000)])) : null;
    if (!answers || !Object.keys(answers).length) continue;
    const p = byEmail.get(String(r.email || '').trim().toLowerCase()) || byName.get(norm(flip(r.name))) || byName.get(norm(r.name));
    if (!p) { unmatched.push(r.name || r.email || '?'); continue; }
    matched++;
    if (upd.run(JSON.stringify(answers), p.id).changes) applied++;
  }
  return { total: (list || []).length, matched, applied, unmatched };
}

// Na partida do servidor. quiet: sem avisos (testes).
function loadRespostas(people, quiet = false, { file = PACK, secret = process.env.RESPOSTAS_KEY || process.env.FOTOS_KEY } = {}) {
  let buf; try { buf = fs.readFileSync(file); } catch { return { status: 'none' }; }
  if (!secret) { if (!quiet) console.warn('[respostas] o pacote com as respostas do questionário não foi aberto: falta a variável de ambiente RESPOSTAS_KEY. As duplas saem pelas regras, sem a afinidade.'); return { status: 'locked' }; }
  let list; try { list = unpackRespostas(buf, secret); } catch (e) { if (!quiet) console.warn(`[respostas] o pacote não abriu (${e.message.replace(/\.$/, '')}). As duplas saem pelas regras, sem a afinidade.`); return { status: 'locked' }; }
  const r = applyRespostas(list, people);
  if (!quiet) console.log(`[respostas] questionário: ${r.matched} pessoas com respostas${r.applied ? ` (${r.applied} carregadas agora)` : ''}.${r.unmatched.length ? ` Sem par na lista: ${r.unmatched.join(', ')}.` : ''}`);
  return { status: 'ok', ...r };
}

module.exports = { loadRespostas, applyRespostas, packRespostas, unpackRespostas, PACK };
