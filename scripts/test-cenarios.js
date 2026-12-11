// Cenários do dia do evento nas Conexões: quem falta, quem vai para o online, quem não participa, gente que chega depois.
// Em cada cenário o sorteio é feito e TODAS as garantias abaixo são conferidas (o teste para no primeiro erro):
//  1. A Argentina nunca faz dupla entre si.
//  2. Cada pessoa da Argentina só conversa com quem está no grupo Online (os 5 do Brasil ou quem mais estiver online),
//     nunca com alguém do presencial.
//  3. Quem não participa (Nicolas, Douglas, Mayara) e quem faltou (sem check-in) não aparecem em nenhuma dupla.
//  4. Cada pessoa aparece no máximo uma vez por viagem; quem fez check-in tem dupla em todas as viagens, menos alguém da
//     Argentina cuja dupla faltou quando não sobrou ninguém online para cobrir (e só quando não havia mesmo ninguém).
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
const PRESENCIAL = P.filter(p => !OG.ids.includes(p.id) && !FORA.has(p.id)).map(p => p.id);
const short = id => nameOf(id).split(' ')[0];

let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; // sorteio repetível
const pick = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

function setup({ faltam = [], online = [], checkinFora = false, plan = false }) {
  e.resetConnections();
  db.prepare('UPDATE people SET checked_in_at = NULL, token = NULL').run();
  e.updateSettings({ connGroups: BASE.connGroups, skip: BASE.skip, online, connPlan: null });
  if (plan) e.setConnPlan(e.previewRounds().rounds.map(r => r.groups.map(g => g.ids)));
  const out = new Set(faltam);
  for (const p of P) if (!out.has(p.id) && (checkinFora || !FORA.has(p.id))) e.checkin(p.id);
}

function check(label, { faltam = [], online = [], onlineFrom = 1 }) {
  const absent = new Set(faltam), extras = online.filter(id => !absent.has(id) && !FORA.has(id));
  const presentAR = [...AR].filter(id => !absent.has(id));
  const onlineIn = r => new Set([...OG.ids, ...(r >= onlineFrom ? online : [])]); // quem foi para o online no meio do evento conta a partir daquela viagem
  const present = new Set(e.listPeople().filter(p => p.active && p.checkedInAt && !FORA.has(p.id)).map(p => p.id)); // lido agora (depois dos check-ins)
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
    for (const pair of PLAN[r - 1]) if (pair.every(id => present.has(id)) && !groups.some(g => pair.every(id => g.includes(id)))) {
      assert(OG.ids.some(id => !present.has(id)), `${label} · viagem ${r}: com o grupo online completo, a dupla definida ${pair.map(nameOf).join(' + ')} foi quebrada`);
      brokenHere.push(`V${r} ${pair.map(short).join('+')}`);
    }
    // todos os presentes têm dupla, menos quem ficou sem dupla por falta de alguém para cobrir
    for (const id of present) if (!inRound.has(id)) assert(alone.includes(id), `${label} · viagem ${r}: ${nameOf(id)} ficou sem dupla sem aviso`);
    for (const id of alone) {
      assert(AR.has(id) || present.size - alone.length < 2, `${label} · viagem ${r}: ${nameOf(id)} (não é da Argentina) ficou sem dupla`);
      // ficou sem dupla só porque não havia ninguém do lado do Brasil sobrando
      const br = groups.filter(g => g.some(id2 => onlineSet.has(id2))).flatMap(g => g.filter(x => !AR.has(x)));
      const spare = groups.filter(g => g.some(x => AR.has(x)) && g.filter(x => !AR.has(x)).length >= 2);
      assert(!spare.length || br.length < presentAR.length, `${label} · viagem ${r}: ${nameOf(id)} sem dupla, mas sobrava gente online em outra sala`);
    }
    // salinhas: cada pessoa da Argentina na mesma sala nas 3 viagens
    const R = e.onlineRooms().rounds.find(x => x.round === r);
    for (const room of R.rooms) for (const h of room.host) { roomOf[h] = roomOf[h] || room.n; assert.strictEqual(roomOf[h], room.n, `${label}: ${h} trocou de sala`); }
    // ninguém da Argentina sem dupla além do inevitável (mais gente da Argentina do que do Brasil naquela viagem)
    const bPresent = [...present].filter(id => onlineSet.has(id) && !AR.has(id)).length;
    assert(alone.length <= Math.max(0, presentAR.length - bPresent), `${label} · viagem ${r}: ${alone.length} sem dupla, mas dava para ${Math.max(0, presentAR.length - bPresent)}`);
    lines.push(`V${r}: ` + groups.filter(g => g.some(id => onlineSet.has(id))).map(g => g.map(short).join('+')).join(' · ') + (alone.length ? `  ⏳ sem dupla: ${alone.map(short).join(', ')}` : ''));
  }
  // quem está a mais online conversa com uma pessoa diferente da Argentina a cada viagem (havendo gente da Argentina suficiente)
  // (dá para garantir quando cabe todo mundo em salas de até 3: no máximo 2 pessoas do Brasil por pessoa da Argentina)
  const presentB = [...OG.ids, ...extras].filter(id => !AR.has(id) && present.has(id)).length;
  for (const x of extras) if ((metAR[x] || new Set()).size < Math.min(3, presentAR.length)) fewer++;
  if (onlineFrom === 1) for (const x of extras) if (presentAR.length >= 3 && presentB <= 2 * presentAR.length) assert.strictEqual((metAR[x] || new Set()).size, 3, `${label}: ${nameOf(x)} (online) não conversou com 3 pessoas da Argentina`);
  if (brokenHere.length) { lines.push(`(dupla definida trocada para ninguém ficar sem dupla nem repetir: ${brokenHere.join(', ')})`); brokenTotal += brokenHere.length; }
  return lines;
}

let fewer = 0, brokenTotal = 0; // quem estava a mais online e não conseguiu conversar com uma pessoa diferente da Argentina em cada viagem (salas cheias)
const T = [];
const cenario = (label, opts, extra) => T.push({ label, opts, extra });
const N = byName;
// 1-20: os casos do dia
cenario('01 · todos presentes, ninguém a mais online', {});
cenario('02 · +1 online (Thaiz)', { online: [N('Thaiz Cabral')] });
cenario('03 · +2 online', { online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('04 · +3 online', { online: [N('Thaiz Cabral'), N('Caio Sousa'), N('Ana Cardoso')] });
cenario('05 · +5 online (um por sala)', { online: ['Thaiz Cabral', 'Caio Sousa', 'Ana Cardoso', 'Rafael Silotto', 'Liza Bornia'].map(N) });
cenario('06 · +7 online (mais gente que salas)', { online: ['Thaiz Cabral', 'Caio Sousa', 'Ana Cardoso', 'Rafael Silotto', 'Liza Bornia', 'Kaique Oliveira', 'Giovana Romão'].map(N) });
cenario('07 · Bruno faltou, ninguém a mais online', { faltam: [N('Bruno Theodoro')] });
cenario('08 · Bruno faltou, +1 online cobre', { faltam: [N('Bruno Theodoro')], online: [N('Thaiz Cabral')] });
cenario('09 · Bruno e Carol faltaram', { faltam: [N('Bruno Theodoro'), N('Carolina Pasqualin')] });
cenario('10 · Bruno e Carol faltaram, +2 online', { faltam: [N('Bruno Theodoro'), N('Carolina Pasqualin')], online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('11 · Fermin faltou (Argentina)', { faltam: [N('Fermin Grandas')] });
cenario('12 · Fermin faltou, +2 online', { faltam: [N('Fermin Grandas')], online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('13 · Fermin e Max faltaram', { faltam: [N('Fermin Grandas'), N('Maximiliano Lalla')] });
cenario('14 · os 5 do Brasil faltaram, +3 online', { faltam: BR, online: ['Thaiz Cabral', 'Caio Sousa', 'Ana Cardoso'].map(N) });
cenario('15 · Fermin e Bruno faltaram (um de cada lado)', { faltam: [N('Fermin Grandas'), N('Bruno Theodoro')] });
cenario('16 · alguém marcado online também faltou', { faltam: [N('Thaiz Cabral'), N('Fabio Mariani')], online: [N('Thaiz Cabral'), N('Caio Sousa')] });
cenario('17 · Nicolas, Douglas e Mayara fizeram check-in (continuam fora)', { checkinFora: true });
cenario('18 · Douglas marcado como online (continua fora)', { online: [N('Douglas Hamasaki'), N('Thaiz Cabral')], checkinFora: true });
cenario('19 · 8 do presencial faltaram + 2 online', { faltam: pick(PRESENCIAL, 8), online: [N('Caio Sousa'), N('Rafael Silotto')] });
cenario('20 · plano fixado no presencial, 5 faltaram + 1 online', { plan: true, faltam: pick(PRESENCIAL, 5), online: [N('Ana Cardoso')] });

const report = [];
for (const t of T) {
  setup(t.opts);
  const fails = t.opts.faltam && t.opts.faltam.length;
  e.generate();
  const lines = check(t.label, t.opts);
  report.push(`✔ ${t.label}${fails ? ` (faltaram: ${t.opts.faltam.map(short).join(', ')})` : ''}\n    ${lines.join('\n    ')}`);
}

// 21 · alguém ficou online no meio do evento: a viagem 1 já foi, as viagens 2 e 3 são recalculadas
{
  const label = '21 · Bruno faltou; na viagem 1 a Estela ficou sem dupla; Thaiz foi para o online antes da viagem 2';
  setup({ faltam: [N('Bruno Theodoro')] });
  e.generate();
  const v1 = e.groupsOfRound(1).map(g => g.members.slice());
  e.state.conn.played = 1; e.state.conn.round = 1; e.state.conn.phase = 'roundEnd';
  e.updateSettings({ online: [N('Thaiz Cabral')] });
  e.generate({ fromRound: 2 });
  assert.deepStrictEqual(e.groupsOfRound(1).map(g => g.members), v1, `${label}: a viagem 1 não muda`);
  assert.deepStrictEqual([2, 3].map(r => e.state.conn.aloneBy[r]), [[], []], `${label}: com a Thaiz online, ninguém mais fica sem dupla`);
  const lines = check(label, { faltam: [N('Bruno Theodoro')], online: [N('Thaiz Cabral')], onlineFrom: 2 });
  assert.deepStrictEqual(e.state.conn.aloneBy[1].map(nameOf), ['Estela Tiscornia'], `${label}: na viagem 1 a Estela ficou sem dupla`);
  report.push(`✔ ${label}\n    ${lines.join('\n    ')}`);
}

// 22-71 · 50 sorteios aleatórios: faltas no online e no presencial, gente indo para o online
let randomOk = 0, aloneTotal = 0, relaxed = 0;
for (let k = 0; k < 50; k++) {
  const faltam = [...pick([...AR], Math.floor(rnd() * 3)), ...pick(BR, Math.floor(rnd() * 4)), ...pick(PRESENCIAL, Math.floor(rnd() * 10))];
  const online = pick(PRESENCIAL.filter(id => !faltam.includes(id)), Math.floor(rnd() * 6));
  const opts = { faltam, online, plan: rnd() < 0.3 };
  setup(opts); e.generate();
  check(`aleatório ${k + 1} (faltam ${faltam.map(short).join(', ') || 'ninguém'}; online ${online.map(short).join(', ') || 'ninguém'})`, opts);
  aloneTotal += Object.values(e.state.conn.aloneBy).flat().length;
  relaxed += Object.values(e.state.conn.levels || {}).filter(l => l !== 'strict').length;
  randomOk++;
}
report.push(`✔ 50 sorteios aleatórios (faltas de 0 a 2 na Argentina, 0 a 3 do Brasil, 0 a 9 no presencial; 0 a 5 a mais online; 30% com plano fixado): todas as garantias ok (${aloneTotal} vezes alguém da Argentina ficou uma viagem sem dupla, sempre por falta de alguém do Brasil; ${relaxed} viagens do presencial precisaram liberar o WL, por falta de gente de outros WL; ${brokenTotal} duplas definidas trocadas no total, sempre com alguém do grupo online faltando; ${fewer} vezes alguém a mais online repetiu uma pessoa da Argentina porque as salas estavam cheias, com mais de 2 pessoas do Brasil por pessoa da Argentina)`);

e.clearTimer();
if (process.argv.includes('--relatorio')) console.log(report.join('\n'));
console.log(`OK · ${T.length + 1 + randomOk} cenários das Conexões: a Argentina nunca entre si e sempre com o grupo online, faltas, online a mais e quem não participa`);
