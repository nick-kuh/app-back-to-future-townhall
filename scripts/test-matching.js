// Teste do algoritmo de pareamento com a lista real do townhall.
const { generateRounds, checkGroups, pairKey } = require('../server/matching');
const seed = require('../server/seed/people');

function run(people, label) {
  const byId = Object.fromEntries(people.map(p => [p.id, p]));
  const t0 = Date.now();
  const res = generateRounds({ people, totalRounds: 3 });
  const ms = Date.now() - t0;
  if (!res) { console.log(`${label}: SEM SOLUÇÃO (${ms} ms)`); return false; }
  const used = new Set();
  let okAll = true;
  for (const r of res.rounds) {
    const seen = new Set();
    for (const g of r.groups) {
      for (const id of g) { if (seen.has(id)) okAll = false; seen.add(id); }
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const k = pairKey(g[i], g[j]);
        if (used.has(k)) { okAll = false; console.log('  dupla repetida', k); }
        used.add(k);
      }
    }
    if (seen.size !== people.length) { okAll = false; console.log('  pessoas faltando na rodada', r.round); }
    const chk = checkGroups(r.groups, byId);
    const trios = r.groups.filter(g => g.length === 3).length;
    console.log(`${label} · rodada ${r.round}: ${r.groups.length} grupos (${trios} trio) · nível ${r.level} · ${chk.ok}/${chk.total} pares com área≠ e WL≠`);
  }
  console.log(`${label}: pior nível = ${res.worstLevel} · ${ms} ms · consistência ${okAll ? 'OK' : 'FALHOU'}`);
  return okAll && res.worstLevel === 'strict';
}

const all = seed.map((p, i) => ({ ...p, id: i + 1 }));
let strictCount = 0;
const N = 10;
for (let i = 0; i < N; i++) if (run(all, `${all.length} pessoas #${i + 1}`)) strictCount++;
console.log(`\nSoluções estritas: ${strictCount}/${N}`);

// Subconjuntos (quem aparece no dia varia)
for (const n of [12, 23, 30, 40]) {
  const sub = all.slice().sort(() => Math.random() - 0.5).slice(0, n);
  run(sub, `${n} pessoas`);
}
if (strictCount < N) { console.error(`FALHA: nem todas as execuções com ${all.length} pessoas foram estritas`); process.exit(1); }

// Caso patológico: um WL com mais da metade dos presentes (20 WL2 entre 38) → nível estrito impossível.
// Precisa responder rápido (antes travava o servidor por dezenas de segundos) e devolver duplas válidas.
{
  const wl2 = all.filter(p => p.wl === 'WL2');
  const others = all.filter(p => p.wl !== 'WL2');
  for (const n of [38, 39]) {
    const subset = [...wl2, ...others.slice(0, n - wl2.length)];
    const t0 = Date.now();
    const res = generateRounds({ people: subset, totalRounds: 3 });
    const ms = Date.now() - t0;
    if (!res) { console.error('FALHA: sem solução para o caso patológico', n); process.exit(1); }
    const sizes = res.rounds.map(r => r.groups.flat().length);
    console.log(`patológico · ${n} presentes (20 WL2): ${ms} ms · nível ${res.worstLevel} · pessoas por rodada ${sizes.join('/')}`);
    if (ms > 3500) { console.error('FALHA: demorou demais'); process.exit(1); }
    if (res.worstLevel !== 'wl') { console.error('FALHA: nível inesperado', res.worstLevel); process.exit(1); }
    if (sizes.some(s => s !== n)) { console.error('FALHA: pessoas faltando'); process.exit(1); }
  }
}
// Grupos minúsculos (ensaio): 2, 3 e 5 pessoas funcionam repetindo duplas; 6 não repete.
for (const n of [2, 3, 4, 5, 6]) {
  const res = generateRounds({ people: all.slice(0, n), totalRounds: 3 });
  if (!res || res.rounds.length !== 3) { console.error('FALHA: grupo pequeno sem solução', n); process.exit(1); }
  // com 4 pessoas as 3 viagens cabem sem repetir ninguém; com 2, 3 e 5 alguma dupla se repete
  if ([2, 3, 5].includes(n) !== !!res.repeats) { console.error('FALHA: flag de repetição errada para', n); process.exit(1); }
  // poucas pessoas (ex.: o grupo da Argentina): todo mundo conversa com todo mundo
  if (n < 6) {
    const meets = {}; for (const r of res.rounds) for (const g of r.groups) for (const a of g) for (const b of g) if (a !== b) (meets[a] = meets[a] || new Set()).add(b);
    if (!Object.values(meets).every(m => m.size === n - 1)) { console.error('FALHA: alguém não conversou com todos no grupo de', n); process.exit(1); }
  }
  console.log(`${n} pessoas: ok · repete duplas: ${res.repeats}`);
}
// votação por pessoa (o exemplo do pedido): conversei com Fulano (1), Ciclano (2) e, no trio, com Ana (3) e João (4)
{
  const assert = require('node:assert');
  const { computeResults } = require('../server/results');
  const groups = [{ round: 1, members: [9, 1] }, { round: 2, members: [9, 2] }, { round: 3, members: [9, 3, 4] }, { round: 1, members: [3, 4] }];
  const rankings = { 9: { 3: 1, 1: 2, 2: 3, 4: 4 }, 3: { 9: 1, 4: 2 }, 1: { 9: 1 }, 2: { 9: 1 }, 4: { 3: 1, 9: 2 } };
  const r = computeResults({ groups, rankings, personIds: [9, 1, 2, 3, 4] });
  assert.deepStrictEqual(r[9].detail.map(d => d.id).sort(), [1, 2, 3, 4], 'as quatro pessoas entram na votação, cada uma separada');
  assert.deepStrictEqual(r[9].detail.find(d => d.id === 4), { id: 4, round: 3, mine: 0, theirs: 2, score: 2, aff: null }, '4º lugar vale 0 ponto');
  assert.strictEqual(r[9].match, 3, 'Ana: 3 + 3 = 6 pontos');
  assert.strictEqual(r[9].score, 6);
  assert.strictEqual(r[9].mutual, 1); assert.strictEqual(r[3].mutual, 1, 'Ana também escolheu: conexão mútua');
  assert.strictEqual(r[1].match, 9, 'Fulano: 3 + 2 = 5');
  assert.strictEqual(r[1].mutual, 0);
  console.log('votação por pessoa (trio conta separado, 3/2/1/0 pontos): ok');
}
// afinidade pelo questionário: interesses em comum, respostas flexíveis, sem respostas = null
{
  const assert = require('node:assert');
  const { affinity, planRounds, LEVELS } = require('../server/matching');
  const { computeResults } = require('../server/results');
  const Q = 'Temas?', F = 'Formato?';
  const a = { form: { [Q]: 'Comida;Esportes;Tecnologia;', [F]: 'Conversa leve' } }, b = { form: { [Q]: 'Comida;Esportes;Livros', [F]: 'Gosto de variar conforme o momento' } };
  const c = { form: { [Q]: 'Arte' , [F]: 'Conversa tranquila' } };
  assert.strictEqual(affinity(a, b), (2 / 4 + 0.5) / 2, 'Jaccard por pergunta; resposta flexível vale ao menos 0,5');
  assert.strictEqual(affinity(a, c), 0);
  assert.strictEqual(affinity(a, { form: null }), null, 'sem respostas: null');
  // nunca com o próprio gestor
  const boss = { name: 'Chefe', area: 'X', wl: 'WL3' }, rep = { name: 'Time', area: 'Y', wl: 'WL1', manager: 'Chefe' };
  assert(!LEVELS[0].ok(boss, rep) && !LEVELS[0].ok(rep, boss), 'gestor e liderado não fazem dupla');
  // com respostas, o sorteio escolhe (dentro das regras) duplas com mais afinidade que sem otimizar
  const forms = ['Comida;Esportes', 'Tecnologia;Livros', 'Arte;Música', 'Natureza;Viagens'];
  const ppl = all.map((p, i) => ({ ...p, form: { [Q]: forms[i % 4] } }));
  const byIdF = Object.fromEntries(ppl.map(p => [p.id, p]));
  const sum = res => res.rounds.reduce((s, r) => s + r.groups.reduce((t, g) => t + (g.length === 2 ? affinity(byIdF[g[0]], byIdF[g[1]]) : 0), 0), 0);
  const withA = generateRounds({ people: ppl, totalRounds: 3 });
  const base = Array.from({ length: 6 }, () => sum(generateRounds({ people: ppl, totalRounds: 3, optimize: false }))).reduce((x, y) => x + y) / 6;
  assert.strictEqual(withA.worstLevel, 'strict', 'a afinidade não quebra as regras');
  for (const r of withA.rounds) for (const g of r.groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) assert(LEVELS[0].ok(byIdF[g[i]], byIdF[g[j]]), 'regras mantidas');
  assert(sum(withA) > base, `mais afinidade com o questionário (${sum(withA).toFixed(1)} > média sem otimizar ${base.toFixed(1)})`);
  console.log(`afinidade: ${base.toFixed(1)} (média sem otimizar) → ${sum(withA).toFixed(1)} (regras mantidas): ok`);
  // match: a afinidade só desempata (os pontos sempre decidem)
  const g2 = [{ round: 1, members: [1, 2] }, { round: 2, members: [1, 3] }, { round: 3, members: [1, 4] }];
  const aff = (x, y) => ({ '1|2': 0.1, '1|3': 0.9, '1|4': 0.95 })[[x, y].sort().join('|')] ?? null;
  let r = computeResults({ groups: g2, rankings: { 1: { 2: 1, 3: 2, 4: 3 }, 2: { 1: 1 }, 3: { 1: 1 }, 4: { 1: 1 } }, personIds: [1, 2, 3, 4], affinity: aff });
  assert.strictEqual(r[1].match, 2, 'mais pontos vence, mesmo com menos afinidade');
  r = computeResults({ groups: g2, rankings: {}, personIds: [1, 2, 3, 4], affinity: aff });
  assert.strictEqual(r[1].match, 4, 'empate total (ninguém votou): vence a maior afinidade, não a sorte');
  console.log('match: afinidade só no desempate: ok');
  // duplas definidas: ficam como estão; quem sobra (dupla faltou / entrou online) é encaixado sem repetir ninguém
  const P = id => ({ id, name: 'P' + id, area: 'A' + id, wl: 'WL' + (id % 3) });
  const plan = [[[1, 6], [2, 7], [3, 8], [4, 9], [5, 10]], [[1, 7], [2, 9], [3, 6], [4, 10], [5, 8]], [[1, 9], [2, 6], [3, 10], [4, 8], [5, 7]]];
  let pr = planRounds({ people: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(P), plan });
  assert.deepStrictEqual(pr.rounds.map(x => x.groups), plan, 'todos presentes: exatamente as duplas definidas');
  assert.strictEqual(pr.repeats, false);
  pr = planRounds({ people: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(P), plan }); // 11 = alguém online
  const met = new Set();
  for (const x of pr.rounds) {
    const ids = x.groups.flat(); assert.strictEqual(ids.length, 11); assert.strictEqual(new Set(ids).size, 11, 'cada um uma vez por viagem');
    // as duplas definidas continuam; só se não houver como encaixar o 11 dentro da regra (área ≠, WL ≠, gente nova), o mínimo
    // do plano é refeito (aqui, na viagem 3: o 11 já conheceu 1, 4, 6 e 10 e tem o mesmo WL do 5)
    const kept = plan[x.round - 1].filter(pairs => x.groups.some(g => pairs.every(id => g.includes(id)))).length;
    assert(kept >= plan[x.round - 1].length - 2, `as duplas definidas continuam (viagem ${x.round}: ${kept})`);
    if (x.round < 3) assert.strictEqual(kept, plan[x.round - 1].length, 'dá para encaixar sem mexer no plano: o plano fica');
    assert.strictEqual(x.level, 'strict', 'regras mantidas');
    const host = x.groups.find(g => g.includes(11)); assert(host.length >= 2, 'quem está online tem dupla');
    for (const id of host) if (id !== 11) { assert(!met.has(id), 'quem está online conhece gente nova a cada viagem'); met.add(id); }
  }
  pr = planRounds({ people: [1, 2, 3, 4, 5, 7, 8, 9, 10].map(P), plan }); // 6 faltou: o 1 (viagem 1), o 3 (2) e o 2 (3) ficam sem a dupla
  for (const x of pr.rounds) { const ids = x.groups.flat(); assert.strictEqual(new Set(ids).size, 9); assert(x.groups.every(g => g.length >= 2), 'ninguém sozinho'); }
  assert.strictEqual(pr.repeats, false, 'quem perdeu a dupla é encaixado sem repetir ninguém');
  console.log('duplas definidas (todos, +1 online, 1 faltou): ok');
}
console.log('\nOK');
