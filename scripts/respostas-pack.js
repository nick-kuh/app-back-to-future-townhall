// Cria o pacote criptografado com as respostas do questionário das Conexões (server/seed/respostas.enc).
//   RESPOSTAS_KEY="a chave" node scripts/respostas-pack.js <respostas.json | respostas.tsv>
// - .json: [{ "email": "...", "name": "Sobrenome, Nome", "answers": { "pergunta": "resposta" } }]
// - .tsv : a planilha do Forms copiada do Excel e colada num arquivo de texto (cabeçalho na 1ª linha; colunas Id, Email,
//          Nome e uma coluna por pergunta; respostas de múltipla escolha separadas por ";", como o Forms exporta).
// O pacote só abre no servidor que tiver a mesma RESPOSTAS_KEY (ou FOTOS_KEY) nas variáveis de ambiente.
process.env.DB_PATH = process.env.DB_PATH || ':memory:';
const fs = require('fs');
const path = require('path');
const { packRespostas, unpackRespostas, PACK } = require('../server/respostas');

const file = process.argv[2], secret = process.env.RESPOSTAS_KEY || process.env.FOTOS_KEY;
if (!file || !secret) { console.error('Uso: RESPOSTAS_KEY="a chave" node scripts/respostas-pack.js <respostas.json | respostas.tsv>'); process.exit(1); }
const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
let list;
if (/\.json$/i.test(file)) list = JSON.parse(text);
else {
  const rows = text.split(/\r?\n/).filter(l => l.trim()).map(l => l.split('\t').map(c => c.trim().replace(/^"(.*)"$/s, '$1')));
  const head = rows.shift(), col = re => head.findIndex(h => re.test(h));
  const cEmail = col(/mail/i), cName = col(/^(nome|name)$/i), skip = new Set([cEmail, cName, col(/^id$/i)]);
  list = rows.map(r => ({ email: r[cEmail] || '', name: r[cName] || '', answers: Object.fromEntries(head.map((h, i) => [h, r[i] || '']).filter(([h, v], i) => !skip.has(i) && v)) }));
}
list = list.filter(r => r && r.answers && Object.keys(r.answers).length);
const out = packRespostas(list, secret);
if (unpackRespostas(out, secret).length !== list.length) throw new Error('O pacote não abriu de volta: nada foi gravado.');
fs.writeFileSync(PACK, out);
console.log(`Pacote gravado em ${path.relative(process.cwd(), PACK)}: ${list.length} respostas, ${Math.round(out.length / 1024)} KB.`);
