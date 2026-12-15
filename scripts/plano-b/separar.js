#!/usr/bin/env node
/* Plano B · páginas separadas: cada HTML num arquivo só, que abre sozinho (sem as pastas telao/ e dados/, sem o projeto).
 *
 * Usa a pasta plano-b/ já montada (gravar.js → montar.js) e escreve em plano-b/separados/:
 *   NN-….html            um bloco do roteiro por arquivo (começa e termina nele)
 *   JUNTOS (abaixo)       alguns blocos seguidos num arquivo só
 * Cada arquivo leva dentro o CSS, as fontes, o JS do telão, as imagens e só a parte da gravação dos seus blocos.
 * Os VÍDEOS não vão dentro: apontam para o app no ar e tocam se houver internet (sem internet, ▶ duas vezes pula o vídeo).
 * As fotos das pessoas também não vão (o telão usa as iniciais).
 *
 *   node scripts/plano-b/separar.js
 *
 * ARTEFATO=pasta: em vez disso, monta pasta/index.html com o townhall inteiro (todos os blocos) para publicar como página
 * na claude.ai. Lá a página só toca vídeos que vão junto com ela: os vídeos são lidos de videos/… (pasta/videos, feita à parte
 * com o ffmpeg em 720p) e não do app no ar. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..'), PB = path.join(ROOT, 'plano-b');
const OUT = path.resolve(process.env.SAIDA || path.join(PB, 'separados'));
const ORIGEM = process.env.ORIGEM || 'https://townhall-de-volta-ao-futuro.onrender.com';
const ARTEFATO = process.env.ARTEFATO ? path.resolve(process.env.ARTEFATO) : null;
// COM_VIDEO=pasta-dos-videos (os mesmos de ARTEFATO, em 720p) SAIDA_ARQUIVO=arquivo.html: o townhall inteiro num HTML só, com
// os vídeos DENTRO (abre sem internet nenhuma; o arquivo fica grande)
const COM_VIDEO = process.env.COM_VIDEO ? path.resolve(process.env.COM_VIDEO) : null;
const JUNTOS = [
  { arquivo: 'TOWNHALL-COMPLETO.html', titulo: 'Townhall 2026 · todos os blocos', passos: null },
  { arquivo: 'JORNADA-2026-completa.html', titulo: 'Jornada 2026 · capa, Estratégia 2026 e o ano', passos: ['p7', 'p8', 'p9'] },
];

const BUSCA = 'O telão do Townhall 2026 de volta ao futuro, gravado tela por tela: abertura, conexões, jornada, estratégia, How AI Helped Us, UniVoice, reconhecimento, Sucesso e encerramento. Passa com as setas ou o passador, como uma apresentação de slides em neon retrô com a DeLorean.';
const read = p => fs.readFileSync(path.join(PB, p), 'utf8');
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif' };
const cache = new Map();
function dataUri(rel) {
  if (cache.has(rel)) return cache.get(rel);
  const file = path.join(PB, rel), mime = MIME[path.extname(rel).toLowerCase()];
  if (!mime) throw new Error('tipo desconhecido: ' + rel);
  if (!fs.existsSync(file)) throw new Error('arquivo que falta: ' + rel);
  const u = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  cache.set(rel, u); return u;
}
function asset(rel) { // "../public/…" ou "../server/seed/…"
  if (/\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a)$/i.test(rel)) {
    const m = rel.match(/^\.\.\/public(\/.+)$/);
    if (!m) return '';
    return ARTEFATO || COM_VIDEO ? m[1].replace(/^\/videos\//, 'videos/') : ORIGEM + m[1];
  }
  return dataUri(rel);
}
const fixAssets = txt => txt.replace(/\.\.\/(?:public|server\/seed)\/[A-Za-z0-9_\/.-]+\.[A-Za-z0-9]+/g, asset);

// os ícones do Sucesso têm o nome montado na hora: vão num mapa
const SUC_DIR = path.join(ROOT, 'public', 'img', 'sucesso');
const sucIcons = () => Object.fromEntries(fs.readdirSync(SUC_DIR).filter(f => f.endsWith('.png')).map(f => [f.slice(0, -4), dataUri('../public/img/sucesso/' + f)]));
function fixCenas(js) {
  const dyn = '../public/img/sucesso/${esc(p.ic)}.png';
  if (!js.includes(dyn)) throw new Error('cenas.js mudou: o ícone do Sucesso não foi achado');
  js = js.replace(dyn, '${(window.PLANO_B_ICONES || {})[p.ic] || ""}');
  // os memes do AI spectrum (How AI Helped Us): meme-01.png … meme-06.png
  const meme = '../public/img/ia26/meme-${String(i + 1).padStart(2, \'0\')}.png';
  let memes = {};
  if (js.includes(meme)) {
    js = js.replace(meme, '${(window.PLANO_B_MEMES || [])[i] || ""}');
    memes = fs.readdirSync(path.join(ROOT, 'public', 'img', 'ia26')).filter(f => /^meme-\d\d\.png$/.test(f)).sort().map(f => dataUri('../public/img/ia26/' + f));
  }
  return `window.PLANO_B_ICONES=${JSON.stringify(sucIcons())};\nwindow.PLANO_B_MEMES=${JSON.stringify(memes)};\n` + fixAssets(js);
}

// a gravação inteira
const win = {}; new Function('window', read('dados/gravacao.js'))(win);
const G = win.PLANO_B;
const est = read('dados/estrategia.js');
const paginas = fs.readdirSync(PB).filter(f => /^\d\d-.+\.html$/.test(f)).sort();
const modelo = read(paginas[0]);
const scriptTag = js => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
const JS = {}; // o JS do telão, já com as imagens dentro (igual para todas as páginas)
for (const m of modelo.matchAll(/<script src="(telao\/[^"]+)"><\/script>/g)) {
  const f = m[1];
  JS[f] = f === 'telao/cenas.js' ? fixCenas(read(f)) : f === 'telao/plano-b-fotos.js' ? '' : fixAssets(read(f));
}
const CSS = {};
for (const m of modelo.matchAll(/<link rel="stylesheet" href="(telao\/[^"]+)">/g)) CSS[m[1]] = fixAssets(read(m[1]));

// a gravação repete as mesmas imagens em cada tela: cada imagem vai uma vez só, numa tabela, e volta para o lugar ao abrir
function dadosJs(dados) {
  const tab = [], idx = new Map();
  const json = JSON.stringify(dados).replace(/\.\.\/(?:public|server\/seed)\/[A-Za-z0-9_\/.-]+\.[A-Za-z0-9]+/g, rel => {
    const u = asset(rel); if (!u.startsWith('data:')) return u;
    if (!idx.has(u)) { idx.set(u, tab.length); tab.push(u); }
    return `@@PBA${idx.get(u)}@@`;
  });
  return `(function(){var A=${JSON.stringify(tab)};var D=${json};
function f(x){if(typeof x==='string'){if(window.PBV&&/^videos\\/.+\\.mp4$/.test(x))return PBV(x);}if(typeof x==='string')return x.indexOf('@@PBA')<0?x:x.replace(/@@PBA(\\d+)@@/g,function(_,i){return A[+i];});
if(Array.isArray(x)){for(var i=0;i<x.length;i++)x[i]=f(x[i]);return x;}
if(x&&typeof x==='object'){for(var k in x)x[k]=f(x[k]);return x;}return x;}
window.PLANO_B=f(D);})();`;
}

// os vídeos vão em base64 dentro de blocos <script type="application/octet-stream"> e viram blob: na hora de abrir
function videosJs(dados) {
  const usados = [...new Set(JSON.stringify(dados).match(/\.\.\/public\/videos\/[A-Za-z0-9_\/.-]+\.mp4/g) || [])].map(r => r.replace('../public/', ''));
  const blocos = usados.map((v, i) => {
    const file = path.join(COM_VIDEO, v.replace(/^videos\//, ''));
    if (!fs.existsSync(file)) throw new Error('vídeo que falta: ' + file);
    return `<script type="application/octet-stream" id="pbv${i}">${fs.readFileSync(file).toString('base64')}</script>`;
  });
  return blocos.join('\n') + scriptTag(`(function(){var N=${JSON.stringify(usados)},C={};
window.PBV=function(p){var i=N.indexOf(p);if(i<0)return p;if(C[p])return C[p];var el=document.getElementById('pbv'+i);if(!el)return p;
var b=atob(el.textContent),u=new Uint8Array(b.length);for(var k=0;k<b.length;k++)u[k]=b.charCodeAt(k);el.textContent='';
return C[p]=URL.createObjectURL(new Blob([u],{type:'video/mp4'}));};})();`) + '\n';
}

function montar(ids, titulo) {
  ids = ids || G.passos.map(p => p.id);
  const frames = G.frames.filter(f => ids.includes(f.step));
  if (!frames.length) throw new Error('sem telas: ' + ids.join(','));
  const dados = { ...G, passos: G.passos.filter(p => ids.includes(p.id)), frames, inicio: ids[0], origem: ORIGEM };
  if (ARTEFATO || COM_VIDEO) dados.capa = 'TOWNHALL 2026 · BACK TO THE FUTURE';
  let html = modelo;
  html = html.replace(/<link rel="stylesheet" href="(telao\/[^"]+)">/g, (_, f) => `<style>${CSS[f]}</style>`);
  html = html.replace(/<script src="dados\/gravacao\.js"><\/script>/, () => (COM_VIDEO ? videosJs(dados) : '') + scriptTag(dadosJs(dados)));
  html = html.replace(/<script src="dados\/estrategia\.js"><\/script>/, () => (frames.some(f => /estrategia-2027/.test(JSON.stringify(f.s))) ? scriptTag(est) : ''));
  html = html.replace(/<script src="dados\/fotos\.js"><\/script>\n?/, '');
  html = html.replace(/<script>window\.PLANO_B_ORIGEM=[^<]*<\/script>/, () => scriptTag(`window.PLANO_B_ORIGEM=${JSON.stringify(ORIGEM)};`));
  html = html.replace(/<script src="(telao\/[^"]+)"><\/script>\n?/g, (_, f) => (JS[f] ? scriptTag(JS[f]) + '\n' : ''));
  html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${titulo} · Townhall 2026</title>\n<meta name="claude:search" content="${BUSCA}">`);
  if (/(?:src|href)="(?:telao|dados)\//.test(html) || /\.\.\/(public|server)\//.test(html)) throw new Error('ficou referência a arquivo de fora: ' + titulo);
  return { html, telas: frames.length };
}

if (COM_VIDEO) {
  const { html, telas } = montar(null, 'Townhall 2026 · Back to the Future');
  const saida = path.resolve(process.env.SAIDA_ARQUIVO || path.join(PB, 'TOWNHALL-COMPLETO-COM-VIDEOS.html'));
  fs.writeFileSync(saida, html);
  console.log(`${saida}: ${(html.length / 1048576).toFixed(1)} MB, ${telas} telas`);
  process.exit(0);
}
if (ARTEFATO) {
  const { html, telas } = montar(null, 'Townhall 2026 · Back to the Future');
  fs.mkdirSync(ARTEFATO, { recursive: true });
  fs.writeFileSync(path.join(ARTEFATO, 'index.html'), html);
  const faltam = [...new Set(html.match(/videos\/[A-Za-z0-9_\/.-]+\.mp4/g) || [])].filter(v => !fs.existsSync(path.join(ARTEFATO, v)));
  console.log(`${path.join(ARTEFATO, 'index.html')}: ${(html.length / 1048576).toFixed(1)} MB, ${telas} telas, data: ${(html.match(/data:/g) || []).length}`);
  if (faltam.length) console.log('vídeos que faltam na pasta:', faltam.join(' '));
  process.exit(0);
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const feitos = [];
const salvar = (arquivo, ids, titulo) => {
  const { html, telas } = montar(ids, titulo);
  fs.writeFileSync(path.join(OUT, arquivo), html);
  feitos.push({ arquivo, titulo, telas, mb: html.length / 1048576 });
};
for (const p of G.passos) {
  const arquivo = paginas.find(f => f.startsWith(String(p.n).padStart(2, '0') + '-'));
  if (!arquivo || !G.frames.some(f => f.step === p.id)) { console.log('pulei', p.id, p.titulo); continue; }
  salvar(arquivo, [p.id], p.titulo);
}
for (const j of JUNTOS) salvar(j.arquivo, j.passos, j.titulo);
fs.writeFileSync(path.join(OUT, 'LEIA-ME.txt'), `PLANO B · PÁGINAS SEPARADAS
==============================

Cada arquivo .html daqui abre sozinho no Google Chrome ou no Microsoft Edge (dois cliques). Não precisa de pasta,
de projeto nem de servidor: pode mandar um arquivo só por e-mail, WhatsApp, pendrive.

  Clique uma vez na tela   libera o som (o primeiro clique não avança)
  → / PageDown / espaço    próximo          ← / PageUp   voltar
  F  tela cheia            B  tela preta    Esc  pula a transição

- Cada arquivo começa e termina no seu bloco; TOWNHALL-COMPLETO.html tem todos (M abre a lista dos blocos). ${JUNTOS.map(j => `${j.arquivo} junta: ${j.titulo}.`).join(' ')}
- Os vídeos não vão dentro dos arquivos: tocam do app no ar quando há internet. Sem internet, aperte → duas vezes para pular.
- Sem as fotos das pessoas (aparecem as iniciais). Sem check-in, nuvem, votos nem respostas (telas vazias, como no Plano B).

${feitos.map(f => `  ${f.arquivo.padEnd(48)} ${f.mb.toFixed(1).padStart(5)} MB  ${f.telas} telas`).join('\n')}
`);
for (const f of feitos) console.log(`${f.arquivo.padEnd(48)} ${f.mb.toFixed(1).padStart(5)} MB  ${String(f.telas).padStart(3)} telas  ${f.titulo}`);
