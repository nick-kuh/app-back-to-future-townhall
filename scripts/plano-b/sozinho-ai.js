/* Plano B · "How AI Helped Us" num HTML só, para mandar a quem apresenta.
 * Pega a página 10 do Plano B (plano-b/10-how-ai-helped-us.html) e põe tudo dentro de um arquivo: CSS, fontes, JS, imagens
 * e só a parte da gravação deste bloco. Os vídeos dos casos NÃO vão no arquivo: apontam para o app no ar (tocam se houver
 * internet). Uso: node scripts/plano-b/sozinho-ai.js  →  plano-b/AI-HELPED-SOZINHO.html */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..'), PB = path.join(ROOT, 'plano-b');
const SAIDA = process.env.SAIDA || path.join(PB, 'AI-HELPED-SOZINHO.html');
const ORIGEM = 'https://townhall-de-volta-ao-futuro.onrender.com';
const STEP = 'p10';

const read = p => fs.readFileSync(path.join(PB, p), 'utf8');
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif' };
function asset(rel) { // "../public/..." ou "../server/seed/..." → data: URI, endereço online (vídeos) ou nada
  if (/\.mp4$/i.test(rel)) {
    const m = rel.match(/^\.\.\/public(\/videos\/ai-in-action\/.+)$/);
    return m ? ORIGEM + m[1] : ''; // os vídeos do Doc não aparecem neste bloco
  }
  const file = path.join(PB, rel), mime = MIME[path.extname(rel).toLowerCase()];
  if (!mime || !fs.existsSync(file)) throw new Error('arquivo que falta: ' + rel);
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}
const fixAssets = txt => txt.replace(/\.\.\/(?:public|server\/seed)\/[A-Za-z0-9_\/.-]+/g, asset);

// a gravação, só com este bloco
const win = {}; new Function('window', read('dados/gravacao.js'))(win);
const G = win.PLANO_B;
const frames = G.frames.filter(f => f.step === STEP);
if (!frames.length) throw new Error('sem telas do bloco ' + STEP);
const dados = { ...G, passos: G.passos.filter(p => p.id === STEP), frames, inicio: STEP, origem: ORIGEM };
const dadosJs = 'window.PLANO_B=' + fixAssets(JSON.stringify(dados)) + ';';

const scriptTag = js => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
let html = read('10-how-ai-helped-us.html');
html = html.replace(/<link rel="stylesheet" href="(telao\/[^"]+)">/g, (_, f) => `<style>${read(f)}</style>`);
html = html.replace(/<script src="dados\/gravacao\.js"><\/script>/, () => scriptTag(dadosJs));
html = html.replace(/<script src="dados\/(estrategia|fotos)\.js"><\/script>\n?/g, '');
html = html.replace(/<script>window\.PLANO_B_ORIGEM=[^<]*<\/script>/, () => scriptTag(`window.PLANO_B_ORIGEM=${JSON.stringify(ORIGEM)};`));
html = html.replace(/<script src="telao\/plano-b-fotos\.js"><\/script>\n?/, '');
html = html.replace(/<script src="(telao\/[^"]+)"><\/script>/g, (_, f) => scriptTag(f === 'telao/cabine.js' ? fixAssets(read(f)) : read(f)));
html = html.replace(/<title>[^<]*<\/title>/, '<title>How AI Helped Us · Townhall 2026</title>');
if (/(?:src|href)="(?:telao|dados)\//.test(html)) throw new Error('ficou referência a arquivo de fora');
fs.writeFileSync(SAIDA, html);
console.log(`${path.relative(ROOT, SAIDA)}: ${(html.length / 1048576).toFixed(1)} MB, ${frames.length} telas`);
