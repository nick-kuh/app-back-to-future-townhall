// Cenários do dia do evento nas Conexões: quem falta, quem vai para o online, quem não participa, gente que chega depois.
// Em cada cenário o sorteio é feito e TODAS as garantias abaixo são conferidas (o teste para no primeiro erro):
//  1. A Argentina nunca faz dupla entre si.
//  2. Cada pessoa da Argentina só conversa com quem está no grupo Online (os 5 do Brasil ou quem mais estiver online),
//     nunca com alguém do presencial.
//  3. Quem não participa (Nicolas, Douglas, Mayara) e quem faltou (sem check-in) não aparecem em nenhuma dupla.
//  4. Cada pessoa aparece no máximo uma vez por viagem e quem fez check-in tem dupla em TODAS as viagens. A Argentina nunca
//     fica sem dupla: se faltar gente do Brasil no online, o app puxa gente do presencial para o online (o reforço), na
//     medida certa (nem mais, nem menos), primeiro as reservas, na ordem.
//  5. Ninguém repete dupla nas 3 viagens.
//  6. As duplas definidas pela organização continuam iguais sempre que as duas pessoas estão presentes.
//  7. Quem está a mais online conversa com alguém da Argentina, uma pessoa diferente a cada viagem (quando há gente da
//     Argentina para isso).
//  8. No presencial: área ≠, WL ≠, nunca com o próprio gestor (só se for impossível, o WL é liberado, como no sorteio livre).
//  9. As salinhas: cada pessoa da Argentina presente fica sempre na mesma sala nas 3 viagens.
process.env.DB_PATH = ':memory:';
const assert = require('assert');
const { db } = require('../server/db');
const { Engine } = require('../server/engine');
const { LEVELS, pairKey } = require('../server/matching');

const e = new Engine();
const P = e.listPeople(), byName = n => { const p = P.find(x => x.name === n); assert(p, 'pessoa não encontrada: ' + n); return p.id; };
const nameOf = id => (P.find(p => p.id === id) || {}).name || '?';
const byId = Object.fromEntries(P.map(p => [p.id, p]));
const BASE = JSON.parse(JSON.stringify({ connGroups: e.settings.connGroups, skip: e.settings.skip }));
const OG = BASE.connGroups.find(g => g.online), AR = new Set(OG.sideA), BR = OG.ids.filter(id => !AR.has(id)), PLAN = OG.plan;
const FORA = new Set(BASE.skip.connections);
// quem já vem online de fora do grupo (o Alex Gonçalves e a Claudia Sawada): entra em todos os cenários, além do "online" de cada um
const ONLINE_BASE = e.settings.online.filter(id => !BASE.connGroups.some(g => g.ids.includes(id)));
assert.deepStrictEqual(ONLINE_BASE.map(id => (P.find(p => p.id === id) || {}).name), ['Alex Gonçalves', 'Claudia Sawada'], 'o Alex e a Claudia já vêm online');
const AUSENTES = P.filter(p => !p.active).map(p => p.id);
// se faltar alguém da Argentina, o Alexandre volta para o presencial (para a Argentina seguir em duplas)
const VOLTA = e.settings.onlineToPresencial.slice();
assert.deepStrictEqual(VOLTA.map(id => nameOf(id)), ['Alexandre Soares'], 'o Alexandre é quem volta para o presencial'); // quem já se sabe que falta (Jesus): ausente desde o início
assert.deepStrictEqual(AUSENTES.map(id => nameOf(id)).sort(), ['Jesus Regajo', 'Mayara Tavares', 'Vinicius Santos'], 'o Jesus, a Mayara Tavares e o Vini já vêm marcados como falta');
const PRESENCIAL = P.filter(p => p.active && !OG.ids.includes(p.id) && !FORA.has(p.id)).map(p => p.id);
const short = id => nameOf(id).split(' ')[0];

let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; // sorteio repetível
const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

function setup({ faltam = [], online: online0 = [], checkinFora = false, plan = false, reservas = [], volta = VOLTA }) {
  const online = [...new Set([...ONLINE_BASE, ...online0])];
  e.resetConnections();
  db.prepare('UPDATE people SET checked_in_at = NULL, token = NULL, active = 1').run();
  for (const id of AUSENTES) db.prepare('UPDATE people SET active = 0 WHERE id = ?').run(id);
  e.updateSettings({ connGroups: BASE.connGroups, skip: BASE.skip, online, connPlan: null, onlineReserves: reservas, onlineToPresencial: volta });
  if (plan) e.setConnPlan(e.previewRounds().rounds.map(r => r.groups.map(g => g.ids)));
  const out = new Set(faltam);
  for (const p of P) if (!out.has(p.id) && !AUSENTES.includes(p.id) && (checkinFora || !FORA.has(p.id))) e.checkin(p.id);
}

function check(label, { faltam = [], online: online0 = [], onlineFrom = 1, reservas = [], refFrom = 1, refAntes = [] }) {
  const online = [...new Set([...ONLINE_BASE, ...online0])];
  const present = new Set(e.listPeople().filter(p => p.active && p.checkedInAt && !FORA.has(p.id)).map(p => p.id)); // lido agora (depois dos check-ins)
  const absent = new Set([...faltam, ...P.filter(p => !present.has(p.id)).map(p => p.id)]), extras = online.filter(id => !absent.has(id) && !FORA.has(id) && !OG.ids.includes(id)); // a mais: fora do grupo dos 10
  const presentAR = [...AR].filter(id => !absent.has(id));
  // reforço: quem do presencial foi para o online cobrir quem faltou (refAntes: puxado num sorteio anterior, vale desde a viagem 1)
  const ref = e.state.conn.reforco || [], voltou = e.state.conn.voltou || [];
  const onlineIn = r => new Set([...OG.ids.filter(id => !voltou.includes(id)), ...(r >= onlineFrom ? online : []), ...ref.filter(id => refAntes.includes(id) || r >= refFrom)]); // quem foi para o online no meio do evento conta a partir daquela viagem
  // volta para o presencial na medida certa: sobra do Brasil do grupo (sem contar quem está a mais online) menos a Argentina a bordo
  const lista = e.settings.onlineToPresencial.filter(id => present.has(id) && OG.ids.includes(id) && !online.includes(id));
  const sobra = OG.ids.filter(id => !AR.has(id) && present.has(id)).length - presentAR.length;
  assert.deepStrictEqual(voltou, lista.slice(0, Math.max(0, sobra)), `${label}: volta para o presencial errada (${voltou.map(nameOf).join(', ') || 'ninguém'})`);
  // o reforço na medida certa: cobre exatamente quem falta do Brasil no online (nem mais, nem menos), com gente do presencial presente
  const bOnline = [...OG.ids, ...extras].filter(id => !AR.has(id) && present.has(id) && !voltou.includes(id)).length;
  assert.strictEqual(new Set(ref).size, ref.length, `${label}: reforço repetido`);
  const novos = ref.filter(id => !refAntes.includes(id));
  assert.strictEqual(ref.length, Math.max(0, presentAR.length - bOnline), `${label}: reforço de ${ref.length} pessoa(s), mas faltavam ${Math.max(0, presentAR.length - bOnline)} do Brasil no online`);
  for (const id of ref) assert(present.has(id) && PRESENCIAL.includes(id) && !online.includes(id), `${label}: ${nameOf(id)} não podia ir para o online como reforço`);
  // as reservas primeiro, na ordem da lista
  const resPresent = reservas.filter(id => present.has(id) && PRESENCIAL.includes(id) && !online.includes(id));
  assert.deepStrictEqual(novos.slice(0, resPresent.length), resPresent.slice(0, novos.length), `${label}: as reservas não foram as primeiras do reforço`);
  assert(present.size >= 2, `${label}: ninguém presente?`);
  const seenPairs = new Set(), metAR = {}, roomOf = {}, brokenHere = [];
  const lines = [];
  for (let r = 1; r <= 3; r++) {
    const groups = e.groupsOfRound(r).map(g => g.members), inRound = new Set(), onlineSet = onlineIn(r);
    const alone = (e.state.conn.aloneBy || {})[r] || [];
    for (const g of groups) {
      assert(g.length >= 2 && g.length <= 4, `${label} · viagem ${r}: grupo com ${g.length} pessoas`);
      for (const id of g) {
        assert(!inRound.has(id), `${label} · viagem ${r}: ${nameOf(id)} em dois grupos`); inRound.add(id);
        assert(!FORA.has(id), `${label} · viagem ${r}: ${nameOf(id)} não participa e está numa dupla`);
        assert(!absent.has(id), `${label} · viagem ${r}: ${nameOf(id)} faltou e está numa dupla`);
      }
      const ars = g.filter(id => AR.has(id));
      assert(ars.length <= 1, `${label} · viagem ${r}: Argentina junta (${ars.map(nameOf).join(' + ')})`);
      if (ars.length) for (const id of g) assert(onlineSet.has(id), `${label} · viagem ${r}: ${nameOf(ars[0])} com alguém do presencial (${nameOf(id)})`);
      const inOnline = g.filter(id => onlineSet.has(id)).length;
      assert(inOnline === 0 || inOnline === g.length, `${label} · viagem ${r}: grupo misturando online e presencial`);
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const k = pairKey(g[i], g[j]);
        assert(!seenPairs.has(k), `${label}: dupla repetida ${nameOf(g[i])} + ${nameOf(g[j])}`); seenPairs.add(k);
        // presencial: a regra da viagem (área ≠ e WL ≠; só se for impossível, o app libera o WL, e o painel avisa) e nunca com o gestor
        const L = LEVELS.find(x => x.id === ((e.state.conn.levels || {})[r] || 'strict'));
        if (!inOnline) { assert(L.ok(byId[g[i]], byId[g[j]]), `${label} · viagem ${r}: presencial fora da regra ${L.id} (${nameOf(g[i])} + ${nameOf(g[j])})`); assert(L.id !== 'all', `${label}: regra toda liberada`); }
      }
      for (const x of extras) if (g.includes(x) && ars.length) (metAR[x] = metAR[x] || new Set()).add(ars[0]);
    }
    // duplas definidas com as duas pessoas presentes continuam iguais
    // grupo online completo: exatamente as duplas definidas; com alguém do grupo faltando, o app pode trocar uma dupla definida
    // para ninguém ficar sem dupla nem repetir (conferido abaixo: nesses casos, zero repetições e o mínimo de gente sem dupla)
    for (const pair of PLAN[r - 1]) if (pair.every(id => present.has(id) && !voltou.includes(id)) && !groups.some(g => pair.every(id => g.includes(id)))) {
      assert(OG.ids.some(id => !present.has(id)), `${label} · viagem ${r}: com o grupo online completo, a dupla definida ${pair.map(nameOf).join(' + ')} foi quebrada`);
      brokenHere.push(`V${r} ${pair.map(short).join('+')}`);
    }
    // todos os presentes têm dupla em todas as viagens: ninguém (e nunca a Argentina) fica sem dupla
    assert.deepStrictEqual(alone.map(nameOf), [], `${label} · viagem ${r}: ficou sem dupla`);
    for (const id of present) assert(inRound.has(id), `${label} · viagem ${r}: ${nameOf(id)} ficou sem dupla`);
    for (const id of presentAR) assert(groups.some(g => g.includes(id)), `${label} · viagem ${r}: ${nameOf(id)} (Argentina) sem dupla`);
    // salinhas: cada pessoa da Argentina na mesma sala nas 3 viagens
    const R = e.onlineRooms().rounds.find(x => x.round === r);
    for (const room of R.rooms) for (const h of room.host) { roomOf[h] = roomOf[h] || room.n; assert.strictEqual(roomOf[h], room.n, `${label}: ${h} trocou de sala`); }
    const tag = id => short(id) + (ref.includes(id) && onlineSet.has(id) ? '🔁' : online.includes(id) ? '🌐' : '');
    lines.push(`V${r}: ` + groups.filter(g => g.some(id => onlineSet.has(id))).map(g => g.map(tag).join('+')).join(' · '));
  }
  // quem está a mais online conversa com uma pessoa diferente da Argentina a cada viagem (havendo gente da Argentina suficiente)
  // (dá para garantir quando cabe todo mundo em salas de até 3: no máximo 2 pessoas do Brasil por pessoa da Argentina)
  const presentB = [...OG.ids, ...extras, ...ref].filter(id => !AR.has(id) && present.has(id) && !voltou.includes(id)).length;
  for (const x of extras) if ((metAR[x] || new Set()).size < Math.min(3, presentAR.length)) fewer++;
  if (onlineFrom === 1) for (const x of extras) if (presentAR.length >= 3 && presentB <= 2 * presentAR.length) assert.strictEqual((metAR[x] || new Set()).size, 3, `${label}: ${nameOf(x)} (online) não conversou com 3 pessoas da Argentina`);
  if (ref.length) lines.push(`(🔁 reforço do presencial no online: ${ref.map(nameOf).join(', ')})`);
  if (voltou.length) lines.push(`(↩ voltou para o presencial: ${voltou.map(nameOf).join(', ')})`);
  if (brokenHere.length) { lines.push(`(dupla definida trocada para ninguém ficar sem dupla nem repetir: ${brokenHere.join(', ')})`); brokenTotal += brokenHere.length; }
  return lines;
}

let fewer = 0, brokenTotal = 0; // quem estava a mais online e não conseguiu conversar com uma pessoa diferente da Argentina em cada viagem (salas cheias)
const T = [];
const cenario = (label, opts, extra) => T.push({ label, opts, extra });
const N = byName;
// 1-20: os casos do dia
cenario('01 · todos presentes, ninguém a mais online', {});
cenario('01b · padrão do painel: a Argentina e o Francisco marcados como online (as duplas definidas não mudam)', { online: [...OG.sideA, N('Francisco Navarrete')] });
cenario('01c · padrão do painel, sem a Liliana', { online: [...OG.sideA, N('Francisco Navarrete')], faltam: [N('Liliana Marchueta')] });
cenario('02 · +1 online (Thaiz)', { online: [N('Thaiz Cabral')] });
cenario('03 · +2 online', { online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('04 · +3 online', { online: [N('Thaiz Cabral'), N('Caio Sousa'), N('Ana Cardoso')] });
cenario('05 · +5 online (um por sala)', { online: ['Thaiz Cabral', 'Caio Sousa', 'Ana Cardoso', 'Rafael Silotto', 'Liza Bornia'].map(N) });
cenario('06 · +7 online (mais gente que salas)', { online: ['Thaiz Cabral', 'Caio Sousa', 'Ana Cardoso', 'Rafael Silotto', 'Liza Bornia', 'Kaique Oliveira', 'Giovana Romão'].map(N) });
cenario('07 · Alex e Claudia faltaram, ninguém a mais online (o app puxa alguém do presencial)', { faltam: [N('Alex Gonçalves'), N('Claudia Sawada')] });
cenario('08 · Alex faltou, +1 online cobre', { faltam: [N('Alex Gonçalves')], online: [N('Thaiz Cabral')] });
cenario('09 · Alex e Carol faltaram', { faltam: [N('Alex Gonçalves'), N('Carolina Pasqualin')] });
cenario('10 · Alex e Carol faltaram, +2 online', { faltam: [N('Alex Gonçalves'), N('Carolina Pasqualin')], online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('11 · Fermin faltou (Argentina)', { faltam: [N('Fermin Grandas')] });
cenario('12 · Fermin faltou, +2 online', { faltam: [N('Fermin Grandas')], online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('13 · Fermin e Max faltaram', { faltam: [N('Fermin Grandas'), N('Maximiliano Lalla')] });
cenario('14 · os 5 do Brasil faltaram, +3 online', { faltam: BR, online: ['Thaiz Cabral', 'Caio Sousa', 'Ana Cardoso'].map(N) });
cenario('15 · Fermin e Alex faltaram (um de cada lado)', { faltam: [N('Fermin Grandas'), N('Alex Gonçalves')] });
cenario('16 · alguém marcado online também faltou', { faltam: [N('Thaiz Cabral'), N('Fabio Mariani')], online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('17 · Nicolas, Douglas e Mayara fizeram check-in (continuam fora)', { checkinFora: true });
cenario('18 · Douglas marcado como online (continua fora)', { online: [N('Douglas Hamasaki'), N('Thaiz Cabral')], checkinFora: true });
cenario('19 · 8 do presencial faltaram + 2 online', { faltam: pick(PRESENCIAL, 8), online: [N('Caio Sousa'), N('Rafael Silotto')] });
cenario('20 · plano fixado no presencial, 5 faltaram + 1 online', { plan: true, faltam: pick(PRESENCIAL, 5), online: [N('Ana Cardoso')] });
cenario('21 · o Brasil do grupo, o Alex e a Claudia faltaram, ninguém online (5 do presencial vão para o online)', { faltam: [...BR, ...ONLINE_BASE] });
cenario('22 · Alex faltou, com reservas (Liza, depois Caio)', { faltam: [N('Alex Gonçalves')], reservas: [N('Liza Bornia'), N('Caio Sousa')] });
cenario('23 · Alex e Carol faltaram e a 1ª reserva também', { faltam: [N('Alex Gonçalves'), N('Carolina Pasqualin'), N('Liza Bornia')], reservas: [N('Liza Bornia'), N('Caio Sousa'), N('Ana Cardoso')] });
cenario('24 · 3 do Brasil faltaram, plano fixado no presencial', { plan: true, faltam: [N('Alex Gonçalves'), N('Fabio Mariani'), N('Alexandre Soares')] });
cenario('25 · Alex faltou, mas Fermin também (sem reforço: 4 × 4)', { faltam: [N('Alex Gonçalves'), N('Fermin Grandas')] });
cenario('26 · Liliana não veio (e o Jesus é falta)', { faltam: [N('Liliana Marchueta')] });
cenario('26b · Liliana e Horacio não vieram, nem o Alex e a Claudia (o Alexandre volta para o presencial)', { faltam: [N('Liliana Marchueta'), N('Horacio Mendez'), ...ONLINE_BASE] });
cenario('27 · Liliana não veio e Alex também', { faltam: [N('Liliana Marchueta'), N('Alex Gonçalves')] });
cenario('28 · Liliana não veio, +1 online', { faltam: [N('Liliana Marchueta')], online: [N('Thaiz Cabral')] });
cenario('28b · Liliana e Alexandre não vieram (ninguém precisa voltar)', { faltam: [N('Liliana Marchueta'), N('Alexandre Soares')] });
cenario('28c · Liliana não veio, sem ninguém na lista de volta (vira trio)', { faltam: [N('Liliana Marchueta')], volta: [] });

const report = [];
for (const t of T) {
  setup(t.opts);
  const fails = t.opts.faltam && t.opts.faltam.length;

  const colinha = JSON.stringify(e.onlineRooms().rounds); // a colinha vista antes do sorteio (pelos check-ins)
  e.generate();
  assert.strictEqual(JSON.stringify(e.onlineRooms().rounds), colinha, `${t.label}: o sorteio saiu diferente da colinha`);
  for (let r = 1; r <= 3; r++) for (const g of e.groupsOfRound(r)) assert(!g.members.some(id => AUSENTES.includes(id)), `${t.label}: o Jesus (falta) numa dupla`);
  const lines = check(t.label, t.opts);
  if (t.label.startsWith('07') || t.label.startsWith('09') || t.label.startsWith('21')) assert(e.state.conn.reforco.length, `${t.label}: sem reforço`);
  if (t.label.startsWith('26 ')) { // sem a Liliana: 4 da Argentina × 4 do Brasil no grupo + o Alex e a Claudia online: ninguém volta, sem reforço
    assert.strictEqual(e.state.conn.reforco.length, 0, 'sem a Liliana, não precisa de reforço');
    assert.deepStrictEqual(e.state.conn.voltou, [], '26: ninguém volta para o presencial (o Alex e a Claudia estão online)');
    for (let r = 1; r <= 3; r++) for (const id of ONLINE_BASE) assert(e.groupsOfRound(r).find(g => g.members.includes(id)).members.some(x => AR.has(x)), `26 · viagem ${r}: ${nameOf(id)} conversa com a Argentina`);
    // sem a Liliana, as salas são renumeradas sem buraco: Sala 1 Fermin, 2 Estela, 3 Horacio, 4 Max
    for (const r of e.onlineRooms().rounds) assert.deepStrictEqual(r.rooms.map(x => [x.n, x.host.join()]), [[1, 'Fermin Grandas'], [2, 'Estela Tiscornia'], [3, 'Horacio Mendez'], [4, 'Maximiliano Lalla']], '26: salas 1 a 4, sem buraco');
  }
  if (t.label.startsWith('26b')) { // 3 da Argentina × 4 do Brasil: o Alexandre volta para o presencial e a Argentina segue em duplas (sem trio)
    assert.strictEqual(e.state.conn.reforco.length, 0, '26b: não precisa de reforço');
    assert.deepStrictEqual(e.state.conn.voltou.map(nameOf), ['Alexandre Soares'], '26b: o Alexandre volta para o presencial');
    for (let r = 1; r <= 3; r++) {
      for (const g of e.groupsOfRound(r)) if (g.members.some(id => AR.has(id))) assert.strictEqual(g.members.length, 2, `26b · viagem ${r}: sala com trio`);
      const ale = e.groupsOfRound(r).find(g => g.members.includes(N('Alexandre Soares'))); assert(ale && ale.members.every(id => !OG.ids.includes(id) || id === N('Alexandre Soares')), `26b · viagem ${r}: o Alexandre faz dupla no presencial`);
    }
    assert.strictEqual(e.meState(N('Alexandre Soares')).connGroup, null, '26b: no celular, o Alexandre está no presencial');
  }
  report.push(`✔ ${t.label}${fails ? ` (faltaram: ${t.opts.faltam.map(short).join(', ')})` : ''}\n    ${lines.join('\n    ')}`);
}

// 29 · alguém do grupo online sumiu no meio do evento: a viagem 1 já foi; marcado ausente, as viagens 2 e 3 são recalculadas
{
  const label = '29 · Fabio foi embora depois da viagem 1 (marcado ausente; a Claudia não veio): alguém do presencial cobre as viagens 2 e 3';
  setup({ faltam: [N('Claudia Sawada')] });
  e.generate();
  const v1 = e.groupsOfRound(1).map(g => g.members.slice());
  e.state.conn.played = 1; e.state.conn.round = 1; e.state.conn.phase = 'roundEnd';
  e.updatePerson(N('Fabio Mariani'), { active: false });
  e.generate({ fromRound: 2 });
  assert.deepStrictEqual(e.groupsOfRound(1).map(g => g.members), v1, `${label}: a viagem 1 não muda`);
  assert.strictEqual(e.state.conn.reforco.length, 1, `${label}: uma pessoa do presencial vai para o online`);
  const lines = checkMid(label, v1);
  report.push(`✔ ${label}\n    ${lines.join('\n    ')}`);
}
// 30 · o Alex e a Claudia faltaram desde o início (reforço na viagem 1) e a Carol foi embora depois da viagem 1: o reforço continua e chega mais um
{
  const label = '30 · Alex e Claudia faltaram (reforço desde a viagem 1) e a Carol foi embora depois da viagem 1';
  setup({ faltam: [N('Alex Gonçalves'), N('Claudia Sawada')] });
  e.generate();
  const antes = e.state.conn.reforco.slice(), v1 = e.groupsOfRound(1).map(g => g.members.slice());
  assert.strictEqual(antes.length, 1, `${label}: um reforço desde a viagem 1`);
  e.state.conn.played = 1; e.state.conn.round = 1; e.state.conn.phase = 'roundEnd';
  e.updatePerson(N('Carolina Pasqualin'), { active: false });
  e.generate({ fromRound: 2 });
  assert.deepStrictEqual(e.groupsOfRound(1).map(g => g.members), v1, `${label}: a viagem 1 não muda`);
  assert(antes.every(id => e.state.conn.reforco.includes(id)) && e.state.conn.reforco.length === 2, `${label}: quem já estava no online continua e chega mais um`);
  const lines = checkMid(label, v1, antes);
  report.push(`✔ ${label}\n    ${lines.join('\n    ')}`);
}
// 31 · a Liliana estava no sorteio e foi embora depois da viagem 1: as salas não mudam de número (a Sala 3 fica vazia)
{
  const label = '31 · Liliana foi embora depois da viagem 1 (as salas não mudam de número)';
  setup({});
  e.generate();
  const v1 = e.groupsOfRound(1).map(g => g.members.slice()), salas = () => e.onlineRooms().rounds.map(r => r.rooms.map(x => [x.n, x.host.join()]));
  e.state.conn.played = 1; e.state.conn.round = 1; e.state.conn.phase = 'roundEnd';
  e.updatePerson(N('Liliana Marchueta'), { active: false });
  e.generate({ fromRound: 2 });
  const R = salas();
  assert.deepStrictEqual(R[0].map(x => x[0]), [1, 2, 3, 4, 5], `${label}: viagem 1 com as 5 salas`);
  for (const r of [1, 2]) assert.deepStrictEqual(R[r], [[1, 'Fermin Grandas'], [2, 'Estela Tiscornia'], [4, 'Horacio Mendez'], [5, 'Maximiliano Lalla']], `${label}: cada um continua na sua sala`);
  assert.deepStrictEqual(e.state.conn.voltou, [], `${label}: ninguém volta para o presencial (o Alex e a Claudia estão online)`);
  const lines = checkMid(label, v1);
  report.push(`✔ ${label}\n    ${lines.join('\n    ')}`);
}
// no meio do evento, a viagem 1 é conferida com quem estava lá; as viagens 2 e 3, com quem ficou
function checkMid(label, v1, refAntes = []) {
  const ref = e.state.conn.reforco;
  for (const g of v1) if (g.some(id => AR.has(id))) for (const id of g) assert(OG.ids.includes(id) || ONLINE_BASE.includes(id) || refAntes.includes(id), `${label} · viagem 1: Argentina com o presencial`);
  for (const r of [2, 3]) {
    const groups = e.groupsOfRound(r).map(g => g.members), present = new Set(e.listPeople().filter(p => p.active && p.checkedInAt && !FORA.has(p.id)).map(p => p.id));
    const onlineSet = new Set([...OG.ids, ...ONLINE_BASE, ...ref].filter(id => !(e.state.conn.voltou || []).includes(id)));
    assert.deepStrictEqual(e.state.conn.aloneBy[r], [], `${label} · viagem ${r}: ficou sem dupla`);
    for (const id of present) assert(groups.some(g => g.includes(id)), `${label} · viagem ${r}: ${nameOf(id)} sem dupla`);
    for (const g of groups) {
      const ars = g.filter(id => AR.has(id));
      assert(ars.length <= 1, `${label} · viagem ${r}: Argentina junta`);
      if (ars.length) for (const id of g) assert(onlineSet.has(id), `${label} · viagem ${r}: ${nameOf(ars[0])} com alguém do presencial (${nameOf(id)})`);
      for (const id of g) assert(present.has(id), `${label} · viagem ${r}: ${nameOf(id)} saiu e está numa dupla`);
    }
  }
  const seen = new Set();
  for (const r of [1, 2, 3]) for (const g of e.groupsOfRound(r).map(x => x.members)) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const k = pairKey(g[i], g[j]); assert(!seen.has(k), `${label}: dupla repetida ${nameOf(g[i])} + ${nameOf(g[j])}`); seen.add(k);
  }
  const tag = id => short(id) + (ref.includes(id) ? '🔁' : '');
  return [1, 2, 3].map(r => `V${r}: ` + e.groupsOfRound(r).map(x => x.members).filter(g => g.some(id => AR.has(id))).map(g => g.map(tag).join('+')).join(' · '))
    .concat(ref.length ? [`(🔁 reforço do presencial no online: ${ref.map(nameOf).join(', ')})`] : []);
}

// 32-81 · 50 sorteios aleatórios: faltas no online e no presencial, gente indo para o online
let randomOk = 0, refTotal = 0, relaxed = 0;
for (let k = 0; k < 50; k++) {
  const faltam = [...pick([...AR], Math.floor(rnd() * 3)), ...pick(BR, Math.floor(rnd() * 6)), ...pick(PRESENCIAL, Math.floor(rnd() * 10))];
  const online = pick(PRESENCIAL.filter(id => !faltam.includes(id)), Math.floor(rnd() * 6));
  const opts = { faltam, online, plan: rnd() < 0.3, reservas: rnd() < 0.4 ? pick(PRESENCIAL, 3) : [] };
  setup(opts); e.generate();
  check(`aleatório ${k + 1} (faltam ${faltam.map(short).join(', ') || 'ninguém'}; online ${online.map(short).join(', ') || 'ninguém'})`, opts);
  refTotal += e.state.conn.reforco.length;
  relaxed += Object.values(e.state.conn.levels || {}).filter(l => l !== 'strict').length;
  randomOk++;
}
report.push(`✔ 50 sorteios aleatórios (faltas de 0 a 2 na Argentina, 0 a 5 do Brasil, 0 a 9 no presencial; 0 a 5 a mais online; 30% com plano fixado; 40% com reservas): todas as garantias ok (ninguém da Argentina ficou sem dupla em nenhuma viagem; ${refTotal} pessoas do presencial foram para o online como reforço, sempre na medida da falta; ${relaxed} viagens do presencial precisaram liberar o WL, por falta de gente de outros WL; ${brokenTotal} duplas definidas trocadas no total, sempre com alguém do grupo online faltando; ${fewer} vezes alguém a mais online repetiu uma pessoa da Argentina porque as salas estavam cheias, com mais de 2 pessoas do Brasil por pessoa da Argentina)`);

// Cenários de 5, 4 e 3 salas (a colinha antes do bloco, para montar as salas do Teams): cada cenário tem que dar exatamente o
// que o sorteio daria com aquelas pessoas; com gente a mais online, ela aparece no cenário (numa salinha da Argentina).
let scenOk = 0;
for (const sc0 of [{ faltam: [] }, { faltam: [N('Liliana Marchueta')] }, { faltam: [], online: [N('Thaiz Cabral')] }, { faltam: [N('Alex Gonçalves')], online: [N('Thaiz Cabral'), N('Caio Sousa')] }, { faltam: [N('Estela Tiscornia')] }]) {
  setup(sc0);
  const S = e.roomScenarios();
  assert.deepStrictEqual(S.map(x => x.k), [5, 4, 3], 'cenários de 5, 4 e 3 salas');
  if (sc0.faltam.includes(N('Liliana Marchueta'))) assert.deepStrictEqual(S.map(x => x.fora), [[], ['Liliana Marchueta'], ['Liliana Marchueta', 'Maximiliano Lalla']], 'quem não fez check-in sai primeiro');
  else assert.deepStrictEqual(S[1].fora, ['Liliana Marchueta'], 'a Liliana (talvez falte) sai primeiro no cenário de 4');
  if (sc0.faltam.includes(N('Estela Tiscornia'))) assert.deepStrictEqual(S.map(x => x.fora), [[], ['Liliana Marchueta'], ['Liliana Marchueta', 'Estela Tiscornia']], 'o de 4 é sempre sem a Liliana; o de 3 tira quem ainda não fez check-in');
  for (const x of S) {
    const sim = e.simulateRooms(x.present);
    for (const id of sc0.online || []) if (!(sc0.faltam || []).includes(id)) assert(sim.rounds.every(r => r.rooms.some(y => y.guests.some(g => g.name === nameOf(id) && g.online))), `${x.label}: quem está online a mais aparece nas salinhas`);
    const nRooms = Math.max(...sim.rounds.flatMap(r => r.rooms.map(y => y.n)));
    assert.strictEqual(nRooms, x.k, `${x.label}: ${x.k} salas`);
    assert(sim.rounds.every(r => !r.alone.length), `${x.label}: ninguém da Argentina sem dupla`);
    // o sorteio com exatamente essas pessoas do grupo online dá o mesmo
    { const mem = e.ogMembers(); setup({ ...sc0, faltam: [...(sc0.faltam || []).filter(id => !mem.includes(id)), ...mem.filter(id => !x.present.includes(id))] }); }
    e.generate();
    assert.strictEqual(JSON.stringify(e.onlineRooms().rounds), JSON.stringify(sim.rounds), `${x.label}: o cenário saiu diferente do sorteio`);
    setup(sc0); scenOk++;
  }
}
report.push(`✔ ${scenOk} cenários de 5, 4 e 3 salas (lista completa, sem a Liliana, +1 online, sem o Alex e +2 online): cada um igual ao sorteio com aquelas pessoas`);

e.clearTimer();
if (process.argv.includes('--relatorio')) console.log(report.join('\n'));
console.log(`OK · ${T.length + 3 + randomOk + scenOk} cenários das Conexões: a Argentina nunca entre si e sempre com o grupo online, faltas, online a mais e quem não participa`);
