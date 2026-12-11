// Algoritmo de pareamento.
// Regras: área diferente + WL diferente + nunca com o próprio gestor; nunca repetir a mesma dupla entre as rodadas.
// Número ímpar de pessoas → forma-se um trio (compatível entre os três).
// Se não houver solução, relaxa as regras por rodada, nesta ordem:
//   1) libera WL (mantém área ≠)  2) libera área (mantém WL ≠)  3) sem restrição.
// Dentro das regras, o app escolhe as duplas com mais afinidade pelas respostas do questionário (affinity): primeiro
// as regras, depois os interesses em comum. Quem não respondeu entra com uma afinidade neutra.
// Grupos com duplas definidas pela organização (ex.: o grupo de 10 da Argentina) usam planRounds: as duplas fixas
// ficam como estão e quem sobrar (a dupla faltou, ou a pessoa entrou no grupo por estar online) é encaixado sem repetir ninguém.

const WL_ORDER = { Estag: 0, WL1: 1, WL2: 2, WL3: 3 };

// Ninguém faz dupla com o próprio gestor (a ideia é conhecer quem você ainda não conhece): vale em todos os níveis com regra.
const notBoss = (a, b) => !(a.manager && a.manager === b.name) && !(b.manager && b.manager === a.name);
const LEVELS = [
  { id: 'strict', label: 'área ≠ e WL ≠', needs: ['area', 'wl'], ok: (a, b) => a.area !== b.area && a.wl !== b.wl && notBoss(a, b) },
  { id: 'wl', label: 'área ≠ (WL liberado)', needs: ['area'], ok: (a, b) => a.area !== b.area && notBoss(a, b) },
  { id: 'area', label: 'WL ≠ (área liberada)', needs: ['wl'], ok: (a, b) => a.wl !== b.wl && notBoss(a, b) },
  { id: 'all', label: 'sem restrição', needs: [], ok: () => true },
];

// Condição necessária para um pareamento perfeito com "atributo ≠": nenhuma classe
// pode ter mais que floor(n/2) pessoas (cada dupla/trio leva no máximo uma delas).
// Evita buscas longas em níveis que não têm solução (ex.: 20 WL2 entre 38 presentes).
function maxClass(people, key) {
  const m = new Map(); let max = 0;
  for (const p of people) { const v = (m.get(p[key]) || 0) + 1; m.set(p[key], v); if (v > max) max = v; }
  return max;
}
function feasible(people, L) {
  const half = Math.floor(people.length / 2);
  return L.needs.every(k => maxClass(people, k) <= half);
}

// sorteio repetível (mulberry32): a mesma entrada dá sempre o mesmo resultado
function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- afinidade pelas respostas do questionário ---------- */
// Cada pessoa pode ter as respostas do forms (p.form: { pergunta: resposta }). Respostas de múltipla escolha vêm
// separadas por ";" ("Comida…;Esportes…;"). Por pergunta respondida pelos dois: opções em comum ÷ opções dos dois
// (Jaccard). Respostas flexíveis ("Gosto de variar", "Depende…", "Não tenho preferência") combinam pela metade com
// qualquer outra. A afinidade é a média das perguntas (0 a 1); sem respostas de um dos dois, null.
const FLEX = /depende|variar|n[aã]o tenho (uma )?prefer|tanto faz|indiferente|me da igual|me da lo mismo|no tengo (una )?prefer/i;
const NEUTRAL = 0.38; // afinidade de quem não respondeu: a mediana entre todos os pares do questionário de 2026
const optsCache = new WeakMap();
function formOpts(p) {
  if (!p || !p.form || typeof p.form !== 'object') return null;
  if (optsCache.has(p.form)) return optsCache.get(p.form);
  const out = new Map();
  for (const [q, v] of Object.entries(p.form)) {
    const set = new Set(String(v || '').split(';').map(x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()).filter(Boolean));
    if (set.size) out.set(q, set);
  }
  const res = out.size ? out : null;
  optsCache.set(p.form, res);
  return res;
}
function affinity(a, b) {
  const A = formOpts(a), B = formOpts(b);
  if (!A || !B) return null;
  let sum = 0, n = 0;
  for (const [q, sa] of A) {
    const sb = B.get(q); if (!sb) continue;
    const flex = [...sa].some(x => FLEX.test(x)) || [...sb].some(x => FLEX.test(x));
    let inter = 0; for (const x of sa) if (sb.has(x)) inter++;
    const j = inter / (sa.size + sb.size - inter);
    sum += flex ? Math.max(j, 0.5) : j; n++;
  }
  return n ? sum / n : null;
}
const aff = (a, b) => { const v = affinity(a, b); return v === null ? NEUTRAL : v; };

// Preferência "suave" (só ordena candidatos, não é regra):
// distância de WL maior (ex.: Estag ↔ WL2/WL3, WL1 ↔ WL3) e times diferentes.
function preference(a, b) {
  let s = 0;
  const wa = WL_ORDER[a.wl], wb = WL_ORDER[b.wl];
  if (wa !== undefined && wb !== undefined) {
    const d = Math.abs(wa - wb);
    if (d >= 2) s += 0.6; else if (d === 1) s += 0.2;
  }
  if (a.team && b.team && a.team !== b.team) s += 0.3;
  return s;
}

function perfectMatching(ids, byId, can, budget) {
  if (ids.length === 0) return [];
  if (--budget.n < 0 || Date.now() > budget.deadline) return null;
  let pick = null, pickOpts = null;
  for (const x of ids) {
    const opts = [];
    for (const y of ids) if (y !== x && can(x, y)) opts.push(y);
    if (opts.length === 0) return null;
    if (!pickOpts || opts.length < pickOpts.length) { pick = x; pickOpts = opts; }
  }
  const ordered = pickOpts
    .map(y => ({ y, s: Math.random() + preference(byId[pick], byId[y]) + aff(byId[pick], byId[y]) }))
    .sort((p, q) => q.s - p.s)
    .map(o => o.y);
  for (const y of ordered) {
    const rest = ids.filter(z => z !== pick && z !== y);
    const r = perfectMatching(rest, byId, can, budget);
    if (r) return [[pick, y], ...r];
  }
  return null;
}

function matchRound(people, used, ok, trioHistory, deadline, allowRepeats) {
  const byId = Object.fromEntries(people.map(p => [p.id, p]));
  const ids = shuffle(people.map(p => p.id));
  const can = (a, b) => (allowRepeats || !used.has(pairKey(a, b))) && ok(byId[a], byId[b]);
  if (ids.length < 2) return ids.length ? null : [];
  if (ids.length % 2 === 0) return perfectMatching(ids, byId, can, { n: 6000, deadline });
  // ímpar: escolhe quem entra no trio (preferindo quem ainda não esteve em trio)
  const solos = shuffle(ids).sort((a, b) => (trioHistory.has(a) ? 1 : 0) - (trioHistory.has(b) ? 1 : 0));
  for (const solo of solos.slice(0, 12)) {
    if (Date.now() > deadline) return null;
    const pairs = perfectMatching(ids.filter(x => x !== solo), byId, can, { n: 6000, deadline });
    if (!pairs) continue;
    const hosts = shuffle(pairs.filter(([x, y]) => can(solo, x) && can(solo, y)));
    if (hosts.length) { hosts[0].push(solo); return pairs; }
  }
  return null;
}

// Todas as formas de dividir poucas pessoas em duplas (e um trio, se o número for ímpar): 2 → 1, 3 → 1, 4 → 3, 5 → 10.
function partitions(ids) {
  if (ids.length <= 3) return ids.length >= 2 ? [[ids.slice()]] : [];
  const out = [], [a, ...rest] = ids;
  if (ids.length % 2) { // ímpar: a primeira pessoa vai para o trio ou para uma dupla
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) for (const p of partitions(rest.filter((_, k) => k !== i && k !== j))) out.push([[a, rest[i], rest[j]], ...p]);
  }
  for (let i = 0; i < rest.length; i++) {
    const others = rest.filter((_, k) => k !== i);
    if (others.length % 2 && ids.length % 2 === 0) continue;
    for (const p of partitions(others)) out.push([[a, rest[i]], ...p]);
  }
  return out;
}

// Grupos com menos de 6 pessoas (ex.: as 5 pessoas da Argentina): não existem 3 viagens sem repetir alguém, então o app
// testa todas as combinações e escolhe a que mais espalha as conversas (cada um conhece o máximo de pessoas; a mesma
// dupla se repete o mínimo). Desempate: área e WL diferentes e, depois, sorte.
function smallRounds({ people, totalRounds, fromRound, usedPairs }) {
  const byId = Object.fromEntries(people.map(p => [p.id, p]));
  const options = shuffle(partitions(shuffle(people.map(p => p.id)))).map(groups => {
    const pairs = groups.flatMap(g => g.flatMap((x, i) => g.slice(i + 1).map(y => [x, y])));
    const li = Math.max(0, ...pairs.map(([x, y]) => LEVELS.findIndex(L => L.ok(byId[x], byId[y]))));
    return { groups, keys: pairs.map(([x, y]) => pairKey(x, y)), li };
  });
  const n = totalRounds - fromRound + 1;
  const count = new Map(); for (const k of usedPairs) count.set(k, 1);
  let best = null;
  // custo: dupla nova = −2 (conhecer gente nova vem primeiro); dupla que se repete = +(2c + 1), ou seja, soma de c², para
  // espalhar as repetições; o nível (área e WL) só desempata. São no máximo 10³ combinações: dá para testar todas.
  const walk = (depth, chosen, cost) => {
    if (depth === n) { if (!best || cost < best.cost) best = { cost, chosen: chosen.slice() }; return; }
    for (const o of options) {
      let add = o.li * 0.01;
      for (const k of o.keys) { const c = count.get(k) || 0; add += c ? 2 * c + 1 : -2; count.set(k, c + 1); }
      chosen.push(o); walk(depth + 1, chosen, cost + add); chosen.pop();
      for (const k of o.keys) count.set(k, count.get(k) - 1);
    }
  };
  walk(0, [], 0);
  if (!best) return null;
  const rounds = best.chosen.map((o, i) => ({ round: fromRound + i, level: LEVELS[o.li].id, groups: o.groups.map(g => g.slice()) }));
  const seen = new Set(usedPairs); let repeats = false;
  for (const o of best.chosen) for (const k of o.keys) { if (seen.has(k)) repeats = true; seen.add(k); }
  return { rounds, repeats };
}

/* ---------- melhorar a afinidade sem quebrar as regras ---------- */
// Troca pessoas entre duplas da mesma viagem (A–B e C–D viram A–C e B–D, ou A–D e B–C) enquanto a soma das afinidades
// sobe. Cada troca respeita o nível da viagem (área/WL) e nunca cria uma dupla que já existe em outra viagem.
// O trio (se houver) fica como está, para ninguém ir para um trio duas vezes.
const pairValue = (a, b) => aff(a, b) + 0.2 * preference(a, b);
function improveAffinity(rounds, byId, usedPairs, deadline) {
  const used = new Map();
  const bump = (k, d) => used.set(k, (used.get(k) || 0) + d);
  for (const k of usedPairs) bump(k, 1);
  for (const r of rounds) for (const g of r.groups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) bump(pairKey(g[i], g[j]), 1);
  const val = (x, y) => pairValue(byId[x], byId[y]);
  let changed = true, sweeps = 0;
  while (changed && sweeps++ < 30 && Date.now() < deadline) {
    changed = false;
    for (const r of rounds) {
      const L = LEVELS.find(x => x.id === r.level) || LEVELS[LEVELS.length - 1];
      const ok = (x, y) => L.ok(byId[x], byId[y]) && !used.get(pairKey(x, y));
      const gs = r.groups;
      for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
        const g1 = gs[i], g2 = gs[j];
        if (g1.length !== 2 || g2.length !== 2) continue;
        const [a, b] = g1, [c, d] = g2, now = val(a, b) + val(c, d);
        for (const [p1, p2] of [[[a, c], [b, d]], [[a, d], [b, c]]]) {
          if (val(p1[0], p1[1]) + val(p2[0], p2[1]) <= now + 1e-9) continue;
          if (!ok(p1[0], p1[1]) || !ok(p2[0], p2[1])) continue;
          bump(pairKey(a, b), -1); bump(pairKey(c, d), -1); bump(pairKey(p1[0], p1[1]), 1); bump(pairKey(p2[0], p2[1]), 1);
          gs[i] = p1.slice(); gs[j] = p2.slice(); changed = true;
          break;
        }
      }
    }
  }
  return rounds;
}
const roundsAffinity = (rounds, byId) => rounds.reduce((s, r) => s + r.groups.reduce((t, g) => {
  let v = 0; for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) v += aff(byId[g[i]], byId[g[j]]);
  return t + v;
}, 0), 0);

/* ---------- grupos com duplas definidas (plano) ---------- */
// plan[r - 1] = os grupos da viagem r (ids). Ficam os grupos do plano com pelo menos 2 pessoas presentes e sem dupla repetida.
// Quem sobrar (a dupla faltou, não estava no plano ou entrou no grupo por estar online) é encaixado em cada viagem:
// com outra pessoa que sobrou (melhor) ou como terceira pessoa de uma dupla, sempre com gente nova; área/WL diferentes
// e a afinidade pesam na escolha. Só se não houver outro jeito, alguém repete.
// sideA (opcional): um "lado" do grupo que nunca conversa entre si (ex.: a Argentina no grupo online: cada pessoa da
// Argentina só faz dupla com quem está online do Brasil). Com lado, quem sobra do outro lado entra numa sala com alguém do
// lado A; quem sobra do lado A faz dupla com alguém do outro lado que sobrou e, se não houver ninguém, fica sem dupla
// naquela viagem (nunca com outra pessoa do lado A).
function placeFloaters(floaters, groups, used, trios, byId, sideA = null, reserved = new Set()) {
  const A = sideA && sideA.size ? sideA : null, isA = id => !!A && A.has(id);
  const okPair = (x, y) => LEVELS[0].ok(byId[x], byId[y]);
  // reserved: duplas definidas para as próximas viagens (juntar essas pessoas agora quebraria a dupla definida depois)
  const pen = (f, members) => members.reduce((c, m) => c + (isA(f) && isA(m) ? 1000 : 0) + (used.has(pairKey(f, m)) ? 50 : 0) + (reserved.has(pairKey(f, m)) ? 40 : 0)
    + (A || okPair(f, m) ? 0 : 30) - 0.3 * aff(byId[f], byId[m]), 0);
  let best = null, budget = 30000;
  const out = groups.map(g => g.slice()), extra = [], out1 = [];
  const walk = (left, cost) => {
    if (best && cost >= best.cost) return;
    if (!left.length) { best = { cost, groups: out.map(g => g.slice()), extra: extra.map(g => g.slice()), alone: out1.slice() }; return; }
    if (--budget < 0 && best) return;
    const [f, ...rest] = left, opts = [];
    for (const g of rest) {
      // dupla entre quem sobrou: com lado, A+B é o ideal; B+B só se não houver lugar com alguém do lado A (antes disso, sala de 4 com
      // alguém do lado A: todo mundo conversa com a Argentina)
      const base = A ? (isA(f) !== isA(g) ? 0 : 4) : 0;
      opts.push({ c: base + pen(f, [g]), apply: () => { extra.push([f, g]); return () => extra.pop(); }, rest: rest.filter(x => x !== g) });
    }
    for (const h of [...out, ...extra]) {
      const size = h.length; if (size > 3) continue;
      const hasA = A && h.some(isA);
      const base = A ? (size === 2 ? (hasA ? 1 : 5) : hasA ? 3 : 8) : (size === 2 ? 1 : 20) + (trios.has(f) ? 0.5 : 0);
      opts.push({ c: base + pen(f, h), apply: () => { h.push(f); return () => h.pop(); }, rest });
    }
    opts.push({ c: 500, apply: () => { out1.push(f); return () => out1.pop(); }, rest }); // sem dupla nesta viagem (último recurso)
    opts.sort((x, y) => x.c - y.c);
    for (const o of opts) { const undo = o.apply(); walk(o.rest, cost + o.c); undo(); if (budget < 0 && best) return; }
  };
  walk(floaters.slice(), 0);
  return best ? { groups: [...best.groups, ...best.extra], alone: best.alone } : { groups: [...groups, floaters], alone: [] };
}
/* ---------- grupo com um lado que nunca conversa entre si (o grupo Online: Argentina × Brasil) ---------- */
// Pensa nas 3 viagens juntas: tenta muitas combinações e fica com a melhor, nesta ordem de importância:
//  1. ninguém do lado A junto (regra absoluta);  2. o mínimo de gente sem dupla;  3. ninguém repete dupla;
//  4. todo mundo do outro lado numa sala com alguém do lado A;  5. o máximo das duplas definidas;  6. mais afinidade.
// Em cada viagem: cada pessoa do lado A recebe uma pessoa do outro lado (melhor combinação: as duplas definidas primeiro,
// depois gente nova, guardando as duplas definidas das próximas viagens) e quem sobra do outro lado entra nas salas
// (placeFloaters). Com todo mundo presente, a primeira tentativa já é perfeita: são exatamente as duplas definidas.
// Repetível: com as mesmas pessoas a bordo, o resultado é sempre o mesmo (a colinha das salinhas, vista antes, é o sorteio).
function sideRounds({ people, plan, sideA, totalRounds = 3, fromRound = 1, usedPairs = new Set(), trioHistory = new Set(), timeLimitMs = 5000, maxTries = 400 }) {
  const t0 = Date.now(), byId = Object.fromEntries(people.map(p => [p.id, p]));
  const side = new Set([...sideA].map(Number)), As = people.map(p => p.id).filter(id => side.has(id)), Bs = people.map(p => p.id).filter(id => !side.has(id));
  const pairsOf = g => g.flatMap((x, i) => g.slice(i + 1).map(y => pairKey(x, y)));
  const present = new Set(people.map(p => p.id));
  const plannedOf = r => new Set(((Array.isArray(plan) && plan[r - 1]) || []).map(g => (g || []).map(Number).filter(id => present.has(id))).filter(g => g.length >= 2).flatMap(pairsOf));
  const planned = {}; for (let r = fromRound; r <= totalRounds; r++) planned[r] = plannedOf(r);
  const lbAlone = Math.max(0, As.length - Bs.length) * (totalRounds - fromRound + 1);
  const rnd = seeded(JSON.stringify([people.map(p => p.id).sort((a, b) => a - b), [...side].sort((a, b) => a - b), plan || [], fromRound, totalRounds, [...usedPairs].sort(), [...trioHistory].sort()]));
  let best = null, tries = 0;
  while (tries < maxTries && (tries < 3 || Date.now() - t0 < timeLimitMs)) { // o limite de tempo é só uma trava de segurança
    const noise = tries === 0 ? 0 : 1.5; // a 1ª tentativa é a "certinha"; as outras exploram
    const used = new Set(usedPairs), trios = new Set(trioHistory), rounds = [];
    let alone = 0, repeats = 0, broken = 0, affSum = 0, noA = 0;
    for (let r = fromRound; r <= totalRounds; r++) {
      const reserved = new Set(); for (let q = r + 1; q <= totalRounds; q++) planned[q].forEach(k => reserved.add(k));
      const cost = (a, b) => { const k = pairKey(a, b); return planned[r].has(k) && !used.has(k) ? 0 : used.has(k) ? 100 : 2 + (reserved.has(k) ? 1.5 : 0) - 0.5 * aff(byId[a], byId[b]) + noise * rnd(); };
      // melhor combinação lado A × outro lado (busca completa com corte; são poucas pessoas)
      const order = shuffle(As, rnd).sort((a, b) => [...planned[r]].some(k => k.split('|').includes(String(b))) - [...planned[r]].some(k => k.split('|').includes(String(a))));
      let bm = null, budget = 60000;
      const takenB = new Set(), m = [];
      const walk = (i, c) => {
        if (bm && c >= bm.c) return;
        if (i === order.length) { bm = { c, m: m.slice() }; return; }
        if (--budget < 0 && bm) return;
        const a = order[i], opts = Bs.filter(b => !takenB.has(b)).map(b => ({ b, c: cost(a, b) })).sort((x, y) => x.c - y.c);
        opts.push({ b: null, c: 1000 });
        for (const o of opts) { if (o.b !== null) takenB.add(o.b); m.push([a, o.b]); walk(i + 1, c + o.c); m.pop(); if (o.b !== null) takenB.delete(o.b); if (budget < 0 && bm) return; }
      };
      walk(0, 0);
      const groups = bm.m.filter(([, b]) => b !== null && cost(...[bm.m.find(x => x[1] === b)[0], b]) < 100).map(([a, b]) => [a, b]);
      const inG = new Set(groups.flat()), floaters = [...As, ...Bs].filter(id => !inG.has(id));
      const placed = floaters.length ? placeFloaters(shuffle(floaters, rnd).sort((a, b) => side.has(b) - side.has(a)), groups, used, trios, byId, side, reserved) : { groups, alone: [] };
      for (const g of placed.groups) {
        for (const k of pairsOf(g)) { if (used.has(k)) repeats++; used.add(k); }
        if (g.length >= 3) g.forEach(id => trios.add(id));
        for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) affSum += aff(byId[g[i]], byId[g[j]]);
      }
      // sala sem ninguém do lado A (quando há alguém do lado A presente): quem está ali não conversa com a Argentina
      if (As.length) for (const g of placed.groups) if (!g.some(id => side.has(id))) noA += g.length;
      const together = new Set(placed.groups.flatMap(pairsOf));
      planned[r].forEach(k => { if (!together.has(k)) broken++; });
      alone += placed.alone.length;
      rounds.push({ round: r, level: 'strict', groups: placed.groups, alone: placed.alone });
    }
    const aSame = rounds.some(r => r.groups.some(g => g.filter(id => side.has(id)).length > 1)) ? 1e6 : 0;
    const score = aSame + alone * 1000 + repeats * 100 + noA * 50 + broken * 10 - affSum * 0.01;
    if (!best || score < best.score) best = { score, rounds, repeats, alone, broken, noA };
    tries++;
    if (!aSame && best.alone === lbAlone && !best.repeats && !best.broken && !best.noA) break; // perfeito: não dá para melhorar
  }
  // Busca completa (poucas pessoas: até 2 do outro lado por pessoa do lado A): se a busca acima não achou um jeito sem repetir
  // ninguém ou sem trocar duplas definidas, testa todas as combinações das viagens e fica com a que mantém mais duplas definidas
  // (e depois mais afinidade), sem repetir ninguém e com todo mundo do outro lado numa sala com alguém do lado A.
  if ((best.repeats || best.broken) && As.length && Bs.length >= As.length && Bs.length <= 2 * As.length && Math.pow(As.length, Bs.length) <= 60000) {
    const ex = exactSide({ As, Bs, byId, planned, usedPairs, fromRound, totalRounds, rnd });
    if (ex && (best.repeats || ex.broken < best.broken)) best = { rounds: ex.rounds, repeats: 0, alone: 0, broken: ex.broken, noA: 0 };
  }
  return { rounds: best.rounds, worstLevel: 'strict', worstLabel: LEVELS[0].label, repeats: best.repeats > 0, ms: Date.now() - t0, planned: true, broken: best.broken, tries };
}
// cada viagem: cada pessoa do outro lado vai para a sala de uma pessoa do lado A (todas as salas com 1 ou 2 pessoas do outro lado)
function exactSide({ As, Bs, byId, planned, usedPairs, fromRound, totalRounds, rnd, maxNodes = 300000 }) {
  const nA = As.length, nB = Bs.length, opts = [];
  for (let x = 0; x < Math.pow(nA, nB); x++) {
    const a = []; let y = x; for (let i = 0; i < nB; i++) { a.push(y % nA); y = Math.floor(y / nA); }
    const cnt = new Array(nA).fill(0); a.forEach(k => cnt[k]++);
    if (cnt.every(c => c >= 1 && c <= 2)) opts.push(a);
  }
  const groupsOf = a => As.map((id, k) => [id, ...Bs.filter((_, i) => a[i] === k)]);
  const pairsOf = g => g.flatMap((x, i) => g.slice(i + 1).map(y => pairKey(x, y)));
  const rounds = [];
  for (let r = fromRound; r <= totalRounds; r++) {
    const list = opts.map(a => { const gs = groupsOf(a), ks = gs.flatMap(pairsOf); return { gs, ks, kept: ks.filter(k => planned[r].has(k)).length, aff: gs.reduce((t, g) => t + g.slice(1).reduce((u, b) => u + aff(byId[g[0]], byId[b]), 0), 0), tie: rnd() }; });
    list.sort((p, q) => q.kept - p.kept || q.aff - p.aff || p.tie - q.tie);
    rounds.push({ r, list, maxKept: list.length ? list[0].kept : 0, total: planned[r].size });
  }
  const maxRest = rounds.map((_, i) => rounds.slice(i).reduce((t, x) => t + x.maxKept, 0));
  const used = new Set(usedPairs), pick = [];
  let best = null, nodes = 0;
  const walk = (i, kept, affSum) => {
    if (++nodes > maxNodes) return;
    if (i === rounds.length) { if (!best || kept > best.kept || (kept === best.kept && affSum > best.aff + 1e-9)) best = { kept, aff: affSum, pick: pick.slice() }; return; }
    if (best && kept + maxRest[i] < best.kept) return;
    for (const o of rounds[i].list) {
      if (best && kept + o.kept + (maxRest[i + 1] || 0) < best.kept) break; // a lista está em ordem: nada adiante é melhor
      if (o.ks.some(k => used.has(k))) continue;
      o.ks.forEach(k => used.add(k)); pick.push(o);
      walk(i + 1, kept + o.kept, affSum + o.aff);
      pick.pop(); o.ks.forEach(k => used.delete(k));
      if (nodes > maxNodes) return;
    }
  };
  walk(0, 0, 0);
  if (!best) return null;
  const totalPlanned = rounds.reduce((t, x) => t + x.total, 0);
  return { broken: totalPlanned - best.kept, rounds: rounds.map((x, i) => ({ round: x.r, level: 'strict', groups: best.pick[i].gs.map(g => g.slice()), alone: [] })) };
}
function planRounds({ people, plan, sideA = null, totalRounds = 3, fromRound = 1, usedPairs = new Set(), trioHistory = new Set() }) {
  if (people.length < 2) return null;
  if (sideA && [...sideA].length) return sideRounds({ people, plan, sideA, totalRounds, fromRound, usedPairs, trioHistory });
  const t0 = Date.now(), byId = Object.fromEntries(people.map(p => [p.id, p]));
  const side = sideA ? new Set([...sideA].map(Number)) : null;
  const used = new Set(usedPairs), trios = new Set(trioHistory), rounds = [];
  let repeats = false;
  const pairsOf = g => g.flatMap((x, i) => g.slice(i + 1).map(y => pairKey(x, y)));
  for (let r = fromRound; r <= totalRounds; r++) {
    const present = new Set(people.map(p => p.id)), groups = [];
    for (const g of (Array.isArray(plan) && plan[r - 1]) || []) {
      const m = (g || []).map(Number).filter(id => present.has(id));
      if (m.length < 2 || pairsOf(m).some(k => used.has(k))) continue;
      m.forEach(id => present.delete(id)); groups.push(m);
    }
    // quem sobrou: primeiro quem tem menos opções (do lado A), depois quem ainda não esteve em trio
    const floaters = shuffle([...present]).sort((a, b) => ((side && side.has(b) ? 1 : 0) - (side && side.has(a) ? 1 : 0)) || ((trios.has(a) ? 1 : 0) - (trios.has(b) ? 1 : 0)));
    const reserved = new Set();
    for (let q = r + 1; q <= totalRounds; q++) for (const g of (Array.isArray(plan) && plan[q - 1]) || []) {
      const m = (g || []).map(Number).filter(id => byId[id]);
      if (m.length >= 2) pairsOf(m).forEach(k => reserved.add(k));
    }
    // quem sobrou no presencial: primeiro dentro da regra (área ≠, WL ≠, sem o gestor, sem repetir), refazendo o mínimo de
    // grupos do plano (0, 1, 2… grupos desfeitos); só se não houver jeito, o encaixe mais próximo da regra (placeFloaters)
    // Se nem refazendo tudo cabe na regra (ex.: gente demais com o mesmo WL), relaxa como o sorteio livre: área ≠, depois WL ≠.
    let placed = null, level = 'strict';
    if (floaters.length && !side) { // 1º: quem sobrou entra numa dupla do plano (ou faz dupla entre si) sem quebrar regra nem repetir
      const fl = new Set(floaters), pf = placeFloaters(floaters, groups, used, trios, byId, null, reserved);
      const clean = !pf.alone.length && pf.groups.every(g => g.every((x, i) => g.slice(i + 1).every(y => !(fl.has(x) || fl.has(y))
        || (LEVELS[0].ok(byId[x], byId[y]) && !used.has(pairKey(x, y)) && !reserved.has(pairKey(x, y))))));
      if (clean) placed = pf;
    }
    if (floaters.length && !side && !placed) {
      const presentPeople = [...floaters, ...groups.flat()].map(id => byId[id]);
      for (let li = Math.max(0, LEVELS.findIndex(L => feasible(presentPeople, L))); li < LEVELS.length && !placed; li++) {
        const L = LEVELS[li], deadline = Date.now() + 250, blocked = new Set([...used, ...reserved]);
        for (let k = floaters.length === 1 ? 1 : 0; k <= groups.length && !placed && Date.now() < deadline; k += k < 4 ? 1 : 2) {
          // desfazendo 1 grupo, testa todos (um por vez); com mais, 6 combinações ao acaso
          const order = shuffle(groups.map((_, i) => i));
          for (let t = 0; t < (k === 1 ? groups.length : k ? 6 : 1) && !placed; t++) {
            const dis = new Set(k >= groups.length ? order : k === 1 ? [order[t]] : shuffle(order).slice(0, k));
            const S = [...floaters, ...groups.filter((_, i) => dis.has(i)).flat()];
            const res = matchRound(S.map(id => byId[id]), blocked, L.ok, trios, deadline, false)
              || (reserved.size ? matchRound(S.map(id => byId[id]), used, L.ok, trios, deadline, false) : null);
            if (res) { placed = { groups: [...groups.filter((_, i) => !dis.has(i)), ...res], alone: [] }; level = L.id; }
          }
        }
      }
    }
    if (!placed) placed = floaters.length ? placeFloaters(floaters, groups, used, trios, byId, side, reserved) : { groups, alone: [] };
    if (floaters.length === 1 && !groups.length) placed = { groups: [], alone: floaters.slice() }; // sozinho: sem dupla
    for (const g of placed.groups) {
      for (const k of pairsOf(g)) { if (used.has(k)) repeats = true; used.add(k); }
      if (g.length >= 3) g.forEach(id => trios.add(id));
    }
    rounds.push({ round: r, level, groups: placed.groups, alone: placed.alone });
  }
  const worst = rounds.reduce((w, r) => Math.max(w, LEVELS.findIndex(L => L.id === r.level)), 0);
  return { rounds, worstLevel: LEVELS[worst].id, worstLabel: LEVELS[worst].label, repeats, ms: Date.now() - t0, planned: true };
}

/**
 * Gera as rodadas `fromRound..totalRounds`.
 * - Níveis sem solução possível são pulados (ver feasible).
 * - timeLimitMs: depois desse tempo, devolve a melhor solução já encontrada; a busca é
 *   abortada de vez em 2,5x esse tempo (o servidor nunca fica travado por minutos).
 * - Com menos de 6 pessoas (ensaios, ou um grupo à parte como o da Argentina): busca exata, a que menos repete dupla (smallRounds).
 * @returns {{rounds:{round:number, level:string, groups:number[][]}[], worstLevel:string, worstLabel:string, repeats:boolean}|null}
 */
function generateRounds({ people, totalRounds = 3, fromRound = 1, usedPairs = new Set(), trioHistory = new Set(), attempts = 20, timeLimitMs = 2000, optimize = true, optimizeTries = 12 }) {
  if (people.length < 2) return null;
  const allowRepeats = people.length < 6;
  if (allowRepeats) { // poucas pessoas: a busca exata (ver smallRounds)
    const t0 = Date.now(), small = smallRounds({ people, totalRounds, fromRound, usedPairs });
    if (!small) return null;
    const worst = small.rounds.reduce((w, r) => Math.max(w, LEVELS.findIndex(L => L.id === r.level)), 0);
    return { rounds: small.rounds, worstLevel: LEVELS[worst].id, worstLabel: LEVELS[worst].label, repeats: small.repeats, ms: Date.now() - t0 };
  }
  const firstLevel = Math.max(0, LEVELS.findIndex(L => feasible(people, L)));
  const bestPossible = (totalRounds - fromRound + 1) * firstLevel;
  const start = Date.now();
  const softDeadline = start + timeLimitMs, hardDeadline = start + timeLimitMs * 2.5;
  const byId = Object.fromEntries(people.map(p => [p.id, p]));
  const useForms = optimize && people.filter(p => formOpts(p)).length >= 2, optimizeDeadline = start + Math.min(timeLimitMs, 1500);
  let best = null, optimized = 0;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (best && Date.now() > softDeadline) break;
    if (Date.now() > hardDeadline) break;
    const used = new Set(usedPairs);
    const trios = new Set(trioHistory);
    const rounds = [];
    let failed = false;
    for (let r = fromRound; r <= totalRounds; r++) {
      let found = null, level = null;
      for (let li = firstLevel; li < LEVELS.length && !found; li++) {
        const L = LEVELS[li];
        for (let t = 0; t < 6 && !found; t++) found = matchRound(people, used, L.ok, trios, hardDeadline, allowRepeats);
        if (found) level = L.id;
      }
      if (!found) { failed = true; break; }
      rounds.push({ round: r, level, groups: found });
      for (const g of found) {
        for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) used.add(pairKey(g[i], g[j]));
        if (g.length === 3) g.forEach(id => trios.add(id));
      }
    }
    if (failed) continue;
    const score = rounds.reduce((acc, r) => acc + LEVELS.findIndex(L => L.id === r.level), 0);
    // com respostas do questionário: dentro das regras, fica a solução com mais afinidade (várias tentativas, cada uma melhorada)
    let affSum = 0;
    if (useForms) { improveAffinity(rounds, byId, usedPairs, hardDeadline); affSum = roundsAffinity(rounds, byId); }
    if (!best || score < best.score || (score === best.score && affSum > best.affSum)) best = { rounds, score, affSum };
    if (score <= bestPossible && (!useForms || ++optimized >= optimizeTries || Date.now() > optimizeDeadline)) break;
  }
  if (!best) return null;
  const worst = best.rounds.reduce((w, r) => Math.max(w, LEVELS.findIndex(L => L.id === r.level)), 0);
  return { rounds: best.rounds, worstLevel: LEVELS[worst].id, worstLabel: LEVELS[worst].label, repeats: allowRepeats, ms: Date.now() - start, affinity: useForms ? best.affSum : null };
}

// Relatório de conformidade de um conjunto de grupos (para o painel do admin).
function checkGroups(groups, byId) {
  let ok = 0, total = 0;
  const detail = groups.map(g => {
    const flags = { area: true, wl: true };
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const a = byId[g[i]], b = byId[g[j]];
      total++;
      if (!a || !b) continue;
      if (a.area === b.area) flags.area = false;
      if (a.wl === b.wl) flags.wl = false;
      if (a.area !== b.area && a.wl !== b.wl) ok++;
    }
    return flags;
  });
  return { ok, total, detail };
}

module.exports = { generateRounds, planRounds, checkGroups, pairKey, LEVELS, shuffle, WL_ORDER, feasible, partitions, affinity, NEUTRAL };
