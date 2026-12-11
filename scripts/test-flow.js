// Teste de fluxo completo do motor (sem rede): check-in → duplas → 3 viagens → avaliação → resultados.
process.env.DB_PATH = ':memory:';
const assert = require('assert');
const { Engine } = require('../server/engine');

const e = new Engine();
// quem já se sabe que falta: o Jesus Regajo vem como ausente (não faz check-in, fica fora de tudo); "reativar" desfaz
assert.deepStrictEqual(e.listPeople().filter(p => !p.active).map(p => p.name).sort(), ['Jesus Regajo', 'Mayara Tavares', 'Vinicius Santos'], 'o Jesus, a Mayara Tavares e o Vini já vêm como falta');
assert.throws(() => e.checkin(e.listPeople().find(p => p.name === 'Jesus Regajo').id), /ausente/, 'falta: não faz check-in');
require('../server/db').db.prepare('UPDATE people SET active = 1').run(); // o resto deste teste usa a lista toda
e.updateSettings({ autoFlow: false }); // primeira parte: fluxo manual (o painel no modo manual)
const people = e.listPeople();
// Conexões: a organização pediu o grupo Online de 10 (5 da Argentina × 5 do Brasil) com as duplas das 3 viagens já
// definidas; a Argentina nunca faz dupla entre si; quem mais estiver online entra nesse grupo; Nicolas Kuhnast, Douglas
// Hamasaki e Mayara Gomes ficam fora das duplas. Já vêm como online (de fora) a Argentina, o Francisco, o Alex Gonçalves e a Claudia Sawada; o resto, presencial.
// A Monserrat saiu do grupo Online (o Bruno não vai): o grupo fica com 9 e as duplas definidas sem ela.
const nameOf = id => e.personById(id).name;
assert.deepStrictEqual(e.settings.online.map(nameOf).sort(), ['Alex Gonçalves', 'Claudia Sawada', 'Estela Tiscornia', 'Fermin Grandas', 'Francisco Navarrete', 'Horacio Mendez', 'Liliana Marchueta', 'Maximiliano Lalla'], 'online por padrão: a Argentina, o Francisco, o Alex e a Claudia (o resto é presencial)');
assert.deepStrictEqual(e.settings.connGroups.map(g => [g.name, g.online, g.ids.map(nameOf)]), [['Online', true, ['Fermin Grandas', 'Alexandre Soares', 'Estela Tiscornia', 'Liliana Marchueta', 'Carolina Pasqualin', 'Horacio Mendez', 'Fabio Mariani', 'Maximiliano Lalla', 'Francisco Navarrete']]], 'grupo Online de 9, que recebe quem mais estiver online');
assert.deepStrictEqual([e.settings.connGroups[0].sideAName, e.settings.connGroups[0].sideA.map(nameOf)], ['Argentina', ['Fermin Grandas', 'Estela Tiscornia', 'Liliana Marchueta', 'Horacio Mendez', 'Maximiliano Lalla']], 'a Argentina é o lado que nunca conversa entre si');
assert.deepStrictEqual(e.settings.connGroups[0].plan.map(r => r.map(g => g.map(id => nameOf(id).split(' ')[0]).join(' x '))), [
  ['Fermin x Alexandre', 'Liliana x Carolina', 'Horacio x Fabio', 'Maximiliano x Francisco'],
  ['Estela x Fabio', 'Liliana x Alexandre', 'Horacio x Francisco', 'Maximiliano x Carolina'],
  ['Fermin x Fabio', 'Estela x Alexandre', 'Liliana x Francisco', 'Horacio x Carolina']], 'as 3 rodadas definidas pela organização');
assert.deepStrictEqual(e.settings.skip.connections.map(nameOf), ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes'], 'quem não participa fica fora das duplas');
const CONN_LOCAIS = { online: e.settings.online.slice(), connGroups: e.settings.connGroups.map(g => ({ ...g, ids: g.ids.slice() })), skip: { connections: e.settings.skip.connections.slice() } };
e.updateSettings({ online: [], connGroups: [], skip: { connections: [] } }); // o fluxo geral abaixo: todo mundo junto
assert.strictEqual(people.length, 48, '48 pessoas na lista inicial');
assert(!people.some(p => p.name === 'Jonathan Toledo'), 'Jonathan Toledo saiu da lista');
assert.deepStrictEqual(people.filter(p => ['Evelyn Aguiar', 'Renato Malvino'].includes(p.name)).map(p => [p.name, p.wl, p.area, p.team, p.manager]),
  [['Evelyn Aguiar', 'WL1', 'Consumer', 'CDIO BPC', 'Felipe Resck'], ['Renato Malvino', 'WL2', 'Tech Foundation', 'Tech Found', 'Claudia Meira']]);
// banco do "Speed Dating": 30 perguntas em três categorias de 10
assert.strictEqual(e.listQuestions().length, 30, '30 perguntas no banco');
for (const c of ['quebragelo', 'conexao', 'alem']) assert.strictEqual(e.listQuestions().filter(q => q.cat === c).length, 10, `10 perguntas em ${c}`);
// tempos das Conexões: 2 minutos de conversa por viagem e 40 segundos para a dupla se encontrar
assert.strictEqual(e.settings.roundSeconds, 120); assert.strictEqual(e.settings.findSeconds, 40);
assert.strictEqual(e.publicState().settings.roundSeconds, 120); assert.strictEqual(e.publicState().settings.findSeconds, 40);
{ // sorteio das perguntas (server/queues.js)
  const { buildQueues, catKey } = require('../server/queues');
  const questions = e.listQuestions(), byId = Object.fromEntries(questions.map(q => [q.id, q]));
  const groups = Array.from({ length: 23 }, (_, i) => [i * 2 + 1, i * 2 + 2]);
  const rodada = buildQueues({ groups, round: 2, questions, seenByPerson: {} });
  assert(rodada.every(q => q.length === 30 && new Set(q).size === 30), 'cada dupla recebe o banco inteiro, sem repetir');
  assert(rodada.every(q => q.slice(0, 10).every(id => byId[id].cat === 'conexao')), 'viagem 2: as 10 de Conexão primeiro');
  assert.strictEqual(new Set(rodada.map(q => q[0])).size, 10, 'as primeiras perguntas se espalham por toda a categoria');
  assert(new Set(rodada.map(q => q.join())).size > 20, 'a ordem é sorteada para cada dupla');
  const mix = buildQueues({ groups, round: 1, questions, seenByPerson: {}, mode: 'mix' });
  for (const q of mix) for (let i = 0; i < 30; i += 3) assert.strictEqual(new Set(q.slice(i, i + 3).map(id => byId[id].cat)).size, 3, 'modo mix: uma pergunta de cada categoria a cada três');
  const seen = buildQueues({ groups: [[1, 2]], round: 1, questions, seenByPerson: { 1: questions.slice(0, 9).map(q => q.id), 2: [questions[10].id] } });
  assert.strictEqual(seen[0].length, 20, 'perguntas já vistas por alguém da dupla ficam de fora');
  assert.strictEqual(seen[0][0], questions[9].id, 'sobrou uma de Quebra-gelo: ela vem primeiro');
  assert.strictEqual(catKey('[Além do Óbvio]'), 'alem'); assert.strictEqual(catKey('Quebra-gelo'), 'quebragelo'); assert.strictEqual(catKey('conexão'), 'conexao'); assert.strictEqual(catKey('passado'), 'conexao'); assert.strictEqual(catKey('xyz'), null);
}

// check-in de 40 pessoas via token (simula celulares)
const tokens = {};
for (const p of people.slice(0, 40)) tokens[p.id] = e.checkin(p.id).token;
assert.strictEqual(e.publicState().counts.checkedIn, 40);
assert.strictEqual(e.personByToken(tokens[1]).id, 1, 'token identifica a pessoa');
assert.strictEqual(e.personByToken({ toString: 1 }), null, 'token malformado não quebra');
assert.strictEqual(e.personByToken(['x']), null);

// re-check-in no mesmo aparelho mantém o token; outro aparelho troca
assert.strictEqual(e.checkin(1, tokens[1]).token, tokens[1]);
assert.notStrictEqual(e.checkin(1, 'outro').token, tokens[1]);
tokens[1] = e.personById(1).token;

// escolheu o nome errado: checkout libera o nome de novo
{
  const t = e.checkin(41).token;
  assert.strictEqual(e.publicState().counts.checkedIn, 41);
  e.setWords(41, ['Resposta de outra pessoa']);
  e.checkout(t);
  assert.strictEqual(e.publicState().counts.checkedIn, 40, 'checkout desfaz o check-in');
  assert.strictEqual(e.personById(41).checkedInAt, null);
  assert.strictEqual(e.personByToken(t), null);
  assert.strictEqual(e.wordsOf(41), null, 'a resposta da nuvem dada com o nome errado sai junto');
}

// geração
const gen = e.generate();
assert.strictEqual(gen.rounds, 3);
assert.strictEqual(e.state.conn.phase, 'ready');
assert.strictEqual(gen.repeats, false);
assert.throws(() => e.checkout(tokens[1]), /já foram sorteadas/, 'checkout bloqueado depois do sorteio');
const seenPairs = new Set();
for (let r = 1; r <= 3; r++) {
  const groups = e.groupsOfRound(r);
  const ids = groups.flatMap(g => g.members);
  assert.strictEqual(new Set(ids).size, 40, `rodada ${r}: todos pareados uma vez`);
  for (const g of groups) for (let i = 0; i < g.members.length; i++) for (let j = i + 1; j < g.members.length; j++) {
    const k = [g.members[i], g.members[j]].sort().join('|');
    assert(!seenPairs.has(k), 'dupla não se repete'); seenPairs.add(k);
  }
}

// viagens (manual)
e.updateSettings({ roundSeconds: 10 });
for (let r = 1; r <= 3; r++) {
  e.reveal(r);
  assert.strictEqual(e.state.conn.phase, 'matching');
  assert.strictEqual(e.state.conn.timer, null, 'modo manual: sem timer de encontro');
  const me = e.meState(1);
  assert(me.group && !me.group.missing && me.group.queue.length > 5, 'fila de perguntas montada');
  assert.strictEqual(me.group.partners.length >= 1, true);
  assert.strictEqual(me.group.partners[0].area, undefined, 'viajante não vê a área da dupla');
  assert.strictEqual(me.group.partners[0].wl, undefined, 'viajante não vê o WL da dupla');
  const firsts = e.groupsOfRound(r).map(g => g.queue[0]);
  assert(new Set(firsts).size >= Math.min(firsts.length, 10), 'duplas começam em perguntas diferentes');
  // perguntas sorteadas, uma categoria por viagem: 1 · Quebra-gelo, 2 · Conexão, 3 · Além do óbvio
  const cat = ['quebragelo', 'conexao', 'alem'][r - 1];
  const qs = Object.fromEntries(e.listQuestions().map(q => [q.id, q]));
  for (const g of e.groupsOfRound(r)) {
    assert.strictEqual(qs[g.queue[0]].cat, cat, `rodada ${r} começa com pergunta da categoria ${cat}`);
    assert.strictEqual(new Set(g.queue).size, g.queue.length, 'a fila não repete pergunta');
    const mainLen = g.queue.findIndex(id => qs[id].cat !== cat);
    assert(g.queue.slice(mainLen < 0 ? g.queue.length : mainLen).every(id => qs[id].cat !== cat), 'a categoria da viagem vem inteira antes das outras');
  }
  assert.strictEqual(me.group.queue[0].cat, cat, 'o celular recebe a categoria da pergunta');
  assert.strictEqual(e.publicState().conn.cats[cat].key, cat, 'as categorias vão no estado público');
  { // sorteio: as duplas não recebem todas a mesma ordem
    const orders = new Set(e.groupsOfRound(r).map(g => g.queue.slice(0, 6).join()));
    assert(orders.size > 1, 'cada dupla tem a sua própria ordem de perguntas');
  }
  e.startTalk();
  assert.strictEqual(e.state.conn.phase, 'talk');
  assert.strictEqual(e.state.conn.timer.kind, 'talk');
  assert(e.state.conn.timer.endsAt > Date.now());
  const step = e.groupStep(1, 1);
  assert.strictEqual(step.position, 1);
  const partnerId = step.members.find(id => id !== 1);
  assert.strictEqual(e.meState(partnerId).group.position, 1, 'parceiro vê a mesma posição');
  assert.strictEqual(e.groupStep(partnerId, -1).position, 0);
  e.groupStep(1, 1); e.groupStep(1, 1);
  e.pause(); assert(e.state.conn.timer.paused); e.addTime(30); assert.strictEqual(e.state.conn.timer.remaining >= 30, true); e.resume(); assert(!e.state.conn.timer.paused);
  e.endTalk();
  assert.strictEqual(e.state.conn.phase, 'roundEnd');
  assert.strictEqual(e.state.conn.timer, null, 'modo manual: sem intervalo automático');
}
// ninguém repete pergunta entre rodadas
for (let r = 2; r <= 3; r++) {
  const before = {};
  for (let rr = 1; rr < r; rr++) for (const g of e.groupsOfRound(rr)) for (const m of g.members) for (let i = 0; i <= g.position; i++) (before[m] = before[m] || new Set()).add(g.queue[i]);
  for (const g of e.groupsOfRound(r)) for (const m of g.members) for (const q of g.queue) assert(!(before[m] || new Set()).has(q), `pessoa ${m} não repete pergunta na rodada ${r}`);
}

// votação por pessoa: cada um ordena todas as pessoas com quem conversou (no trio, cada uma conta separado)
const ranksOf = (pid, order = x => x) => Object.fromEntries(order(e.partnersOf(pid)).map((p, i) => [p.id, i + 1]));
const partners1 = e.partnersOf(1);
assert(partners1.length >= 3, 'quem participou das 3 viagens tem ao menos 3 pessoas para votar');
assert.strictEqual(new Set(partners1.map(p => p.id)).size, partners1.length, 'cada pessoa aparece uma vez só');
assert(!partners1.some(p => p.id === 1), 'ninguém vota em si mesmo');
const trioRound = [1, 2, 3].find(r => e.groupsOfRound(r).some(g => g.members.length === 3));
if (trioRound) { const g = e.groupsOfRound(trioRound).find(x => x.members.length === 3), m = g.members[0];
  assert(g.members.filter(id => id !== m).every(id => e.partnersOf(m).some(p => p.id === id)), 'no trio, as duas pessoas entram na votação'); }
assert.throws(() => e.submitRanking(1, ranksOf(1)), /não está aberta/);
e.openHowto();
assert.strictEqual(e.state.conn.phase, 'howto', 'antes da votação: como funciona o match');
assert.deepStrictEqual(e.meState(1).toRank.map(p => p.id), partners1.map(p => p.id), 'o celular já mostra quem entra na votação');
assert.throws(() => e.submitRanking(1, ranksOf(1)), /não está aberta/);
e.openRanking();
assert.strictEqual(e.state.conn.phase, 'ranking');
assert.strictEqual(e.state.conn.timer, null, 'modo manual: votação sem timer');
assert.throws(() => e.submitRanking(1, { ...ranksOf(1), [partners1[1].id]: 1 }), /sem repetir/);
const partial = ranksOf(1); delete partial[partners1[0].id];
assert.throws(() => e.submitRanking(1, partial), /sem repetir/, 'precisa ordenar todas as pessoas');
const mine1 = ranksOf(1, a => a.slice().reverse());
e.submitRanking(1, mine1);
assert.deepStrictEqual(e.meState(1).ranking, Object.fromEntries(Object.entries(mine1).map(([k, v]) => [k, v])));
e.testRandomRankings();
assert.strictEqual(e.publicState().conn.rankingDone, 40);
{ // quem é marcado como ausente depois das viagens sai do placar dos votos (senão ele nunca fecha: "39 de 40")
  const before = e.publicState().conn, out = e.listPeople().find(p => p.active && p.checkedInAt && e.meState(p.id).ranking && Object.keys(e.meState(p.id).ranking).length);
  e.updatePerson(out.id, { active: false });
  const after = e.publicState().conn;
  assert.strictEqual(after.rankingTotal, before.rankingTotal - 1, 'ausente sai do total');
  assert.strictEqual(after.rankingDone, before.rankingDone - 1, 'e do placar de quem votou');
  e.updatePerson(out.id, { active: true });
  assert.strictEqual(e.publicState().conn.rankingDone, 40);
}
assert.strictEqual(e.state.conn.phase, 'ranking', 'todos votaram, mas o match só sai quando o Doc liberar');
e.lockRanking();
assert.strictEqual(e.publicState().conn.locked, true, 'votação encerrada');
assert.throws(() => e.submitRanking(1, mine1), /encerrada/);
e.openRanking(60);
assert.strictEqual(e.publicState().conn.locked, false, 'reabrir a votação');
assert.strictEqual(e.state.conn.timer.kind, 'ranking'); assert.strictEqual(e.state.conn.timer.duration, 60);
e.expireTimer();
assert.strictEqual(e.state.conn.phase, 'ranking'); assert.strictEqual(e.publicState().conn.locked, true, 'o tempo acabou: a votação fecha, o match espera o Doc');

// resultados
e.computeResults();
assert.strictEqual(e.state.conn.phase, 'results');
const res = e.meState(1).result;
assert(res && res.match && res.match.id, 'conexão calculada');
assert.strictEqual(res.match.area, undefined, 'resultado sem área');
assert(res.detail.length >= 3, 'detalhe com todas as conversas');
assert(res.detail.every(d => d.theirs === undefined && d.score === undefined && d.aff === undefined) && res.score === undefined, 'o celular não recebe o voto do outro nem a pontuação');
const raw = JSON.parse(require('../server/db').db.prepare('SELECT detail FROM results WHERE person_id = 1').get().detail);
assert(raw.every((d, i, a) => i === 0 || a[i - 1].score >= d.score), 'detalhe ordenado por pontuação');
assert.deepStrictEqual(res.detail.map(d => d.id), raw.map(d => d.id).filter(id => res.detail.some(d => d.id === id)), 'o celular recebe o detalhe na mesma ordem');
const ov = e.adminOverview();
assert.strictEqual(ov.results.length, 40);
assert(ov.results.some(r => r.mutual), 'existe ao menos uma conexão mútua');
assert(ov.rounds[0].groups[0].members[0].area !== undefined, 'painel continua vendo a área');
assert(e.publicState().conn.mutualCount >= 1);
assert.deepStrictEqual(e.publicState().conn.mutualPairs, [], 'nomes das conexões mútuas só vão ao telão se ligado');
e.updateSettings({ showMutualOnScreen: true });
assert(e.publicState().conn.mutualPairs.length >= 1);

// guardas: rodadas já realizadas não podem ser refeitas
assert.throws(() => e.generate({ fromRound: 4 }), /Não há rodadas restantes/, 'fromRound 4 é recusado');
assert.throws(() => e.generate({ fromRound: 1 }), /já aconteceu/, 'rodada jogada não é regenerada');
assert.throws(() => e.deletePerson(1), /duplas já geradas/, 'não exclui quem está em duplas');
assert.throws(() => e.updatePerson(1, { name: '   ' }), /Nome obrigatório/, 'nome vazio é recusado');

// avanço com posição esperada (toque simultâneo não pula pergunta)
e.resetConnections(); e.generate(); e.reveal(1); e.startTalk();
{
  const st = e.groupStep(1, 1, 0); assert.strictEqual(st.position, 1);
  const partnerId = st.members.find(id => id !== 1);
  const dup = e.groupStep(partnerId, 1, 0);
  assert.strictEqual(dup.ignored, true); assert.strictEqual(dup.position, 1, 'segundo toque simultâneo não avança duas vezes');
  assert.strictEqual(e.groupStep(partnerId, 1, 1).position, 2, 'toque com posição atual avança');
}
// banco de perguntas: recusado durante a conversa, preserva ids ao substituir
assert.throws(() => e.replaceQuestions([{ cat: 'quebragelo', text: 'x' }]), /conversa em andamento/);
e.endTalk();
{
  const before = e.listQuestions();
  const list = before.map(q => ({ cat: q.cat, text: q.text, active: q.id !== before[0].id }));
  list.push({ era: 'futuro', text: 'Pergunta nova de teste?' }); // o prefixo antigo (era) ainda é aceito: futuro = Além do óbvio
  list.splice(1, 1);
  e.replaceQuestions(list);
  const after = e.listQuestions();
  assert.strictEqual(after.find(q => q.id === before[0].id).active, false, 'id preservado e inativa respeitada');
  assert(!after.some(q => q.id === before[1].id), 'pergunta removida some');
  assert.strictEqual(after.filter(q => q.text === 'Pergunta nova de teste?').length, 1, 'nova pergunta inserida');
  assert.strictEqual(after.find(q => q.text === 'Pergunta nova de teste?').cat, 'alem', 'era antiga vira categoria');
  e.resetQuestions();
  assert.strictEqual(e.listQuestions().length, 30, 'banco padrão restaurado');
}
// ids inexistentes em duplas não quebram resultados
e.reveal(2); e.startTalk(); e.endTalk(); e.reveal(3); e.startTalk(); e.endTalk();
{
  const { db } = require('../server/db');
  const g = e.groupsOfRound(1)[0];
  db.prepare('UPDATE groups SET members = ? WHERE id = ?').run(JSON.stringify([...g.members, 99999]), g.id);
  e.openRanking(); e.testRandomRankings(); e.computeResults();
  for (const id of g.members) { const r = e.meState(id).result; assert(r && r.match && r.match.id !== 99999, 'fantasma não vira conexão'); }
  assert.strictEqual(e.publicState().conn.rankingTotal, e.participants().length, 'fantasma não conta no total');
}

// pessoa que chegou depois aparece como "fora da rota" e o recálculo da rodada seguinte a inclui
e.resetConnections(); e.generate(); e.reveal(1); e.startTalk(); e.endTalk();
e.checkin(45);
assert(e.adminOverview().people.find(p => p.id === 45).late, 'check-in tardio sinalizado');
e.generate({ fromRound: 2 });
assert(e.groupsOfRound(1).flatMap(g => g.members).includes(45) === false, 'rodada 1 preservada');
assert(e.groupsOfRound(2).flatMap(g => g.members).includes(45), 'rodada 2 inclui a pessoa nova');

// ===== fluxo automático: encontro → conversa → 88 MPH → próxima → avaliação → resultados =====
e.resetConnections();
e.updateSettings({ autoFlow: true, findSeconds: 45, breakSeconds: 5, rankingSeconds: 90, roundSeconds: 240 });
e.startJourney();
assert.strictEqual(e.state.conn.phase, 'matching'); assert.strictEqual(e.state.conn.round, 1);
assert.strictEqual(e.state.conn.timer.kind, 'matching'); assert.strictEqual(e.state.conn.timer.duration, 45);
assert.throws(() => e.startJourney(), /já começaram|já aconteceu/, 'não recomeça viagens em andamento');
e.expireTimer(); assert.strictEqual(e.state.conn.phase, 'talk'); assert.strictEqual(e.state.conn.timer.kind, 'talk'); assert.strictEqual(e.state.conn.timer.duration, 240);
e.pause(); e.expireTimer(); // expirar com timer pausado não deve acontecer na prática; garante que não quebra
assert.strictEqual(e.state.conn.phase, 'roundEnd'); assert.strictEqual(e.state.conn.timer.kind, 'break');
e.expireTimer(); assert.strictEqual(e.state.conn.phase, 'matching'); assert.strictEqual(e.state.conn.round, 2);
e.skip(); assert.strictEqual(e.state.conn.phase, 'talk');
e.skip(); assert.strictEqual(e.state.conn.phase, 'roundEnd');
e.skip(); assert.strictEqual(e.state.conn.round, 3); assert.strictEqual(e.state.conn.phase, 'matching');
e.skip(); e.skip(); // conversa 3 e intervalo
assert.strictEqual(e.state.conn.phase, 'roundEnd');
e.skip(); assert.strictEqual(e.state.conn.phase, 'howto', 'depois da 3ª viagem: como funciona o match');
e.skip(); assert.strictEqual(e.state.conn.phase, 'ranking'); assert.strictEqual(e.state.conn.timer.kind, 'ranking'); assert.strictEqual(e.state.conn.timer.duration, 90);
e.testRandomRankings();
assert.strictEqual(e.state.conn.phase, 'ranking', 'todos votaram: o match continua esperando o Doc');
e.skip(); assert.strictEqual(e.publicState().conn.locked, true, 'passar: encerra a votação');
e.skip(); assert.strictEqual(e.state.conn.phase, 'results', 'passar de novo: libera o match');
assert.strictEqual(e.state.conn.timer, null);
// avaliação fecha pelo tempo mesmo sem todos avaliarem
e.resetConnections(); e.updateSettings({ findSeconds: 0, breakSeconds: 0 });
e.startJourney();
assert.strictEqual(e.state.conn.phase, 'matching'); assert.strictEqual(e.state.conn.timer, null, 'findSeconds 0 → sem timer de encontro');
e.skip(); assert.strictEqual(e.state.conn.phase, 'talk');
e.skip(); assert.strictEqual(e.state.conn.phase, 'matching', 'breakSeconds 0 → próxima viagem na hora'); assert.strictEqual(e.state.conn.round, 2);
e.skip(); e.skip(); e.skip(); e.skip();
assert.strictEqual(e.state.conn.phase, 'howto');
e.skip(); assert.strictEqual(e.state.conn.phase, 'ranking');
e.submitRanking(1, ranksOf(1));
assert.strictEqual(e.state.conn.phase, 'ranking');
e.expireTimer();
assert.strictEqual(e.publicState().conn.locked, true, 'timer da votação → votação encerrada');
e.computeResults();
assert.strictEqual(e.state.conn.phase, 'results', 'o Doc libera o match');

// blocos, telão e settings
e.setBlock('standby');
assert.strictEqual(e.publicState().block, 'standby', 'bloco de espera');
e.setScene('logo'); assert.strictEqual(e.publicState().screen.scene, 'logo');
e.setScene('clock'); assert.strictEqual(e.publicState().screen.scene, 'auto', 'o modo relógio saiu');
e.setScene('x'); assert.strictEqual(e.publicState().screen.scene, 'auto');
e.updateSettings({ standbyText: 'Já voltamos' });
assert.strictEqual(e.publicState().event.standbyText, 'Já voltamos');
e.setMessage({ title: 'Intervalo', body: '15 min', emoji: '☕' }, true);
assert.strictEqual(e.publicState().block, 'message');
e.updateSettings({ roundSeconds: 240, agenda: [{ time: '09:00', title: 'Abertura' }] });
assert.strictEqual(e.publicState().event.agenda[0].title, 'Abertura');

// importação de pessoas (mesclar) e de respostas do forms
const imp = e.importPeople([
  { name: 'Claudia Meira', email: 'claudia.meira@unilever.com', wl: 'wl3', team: 'CDIO BPC', manager: 'Meenakshi Burra', area: 'Diretora' },
  { name: 'Pessoa Nova', email: 'pessoa.nova@unilever.com', wl: 'Estagiário', team: 'CDIO HC', manager: 'Alguém', area: 'Consumer' },
], 'merge');
assert.deepStrictEqual([imp.inserted, imp.updated], [1, 1], 'mescla atualiza existente e insere nova');
const nova = e.listPeople().find(p => p.name === 'Pessoa Nova');
assert.strictEqual(nova.wl, 'Estag', 'WL normalizado');
const frm = e.importForm([
  { 'ID': '1', 'Start time': 'x', 'Email': 'Pedro.Teixeira2@unilever.com', 'Name': 'Pedro', 'Qual seu hobby?': 'Surf', 'Lugar favorito': 'Ubatuba' },
  { 'ID': '2', 'Start time': 'x', 'Email': 'ninguem@unilever.com', 'Name': 'X', 'Qual seu hobby?': '—', 'Lugar favorito': '' },
  { 'ID': '3', 'Start time': 'x', 'Email': '', 'Name': 'Ana Cardoso', 'Qual seu hobby?': 'Corrida', 'Lugar favorito': 'Chapada' },
], 'Email');
assert.strictEqual(frm.matched, 1, 'uma pessoa casada por e-mail');
assert.deepStrictEqual(frm.unmatched, ['ninguem@unilever.com']);
const frm2 = e.importForm([{ 'Nome': 'ana cardoso', 'Qual seu hobby?': 'Corrida' }], 'Nome');
assert.strictEqual(frm2.matched, 1, 'casamento por nome (sem acento/caixa)');
const pedro = e.listPeople().find(p => p.name === 'Pedro Teixeira');
assert.deepStrictEqual(pedro.form, { 'Qual seu hobby?': 'Surf', 'Lugar favorito': 'Ubatuba' }, 'colunas de sistema ignoradas');
const hinted = e.publicPerson(pedro, true);
assert.strictEqual(hinted.hints.length, 2, 'dicas aparecem para a dupla');
assert.strictEqual(hinted.area, undefined, 'dicas sem área');
e.updateSettings({ showFormHints: false });
assert.strictEqual(e.publicPerson(pedro, true).hints, undefined, 'dicas podem ser desligadas');

// Conexões com o grupo da Argentina (duplas definidas), quem participa online (entra no grupo) e quem fica de fora
{
  e.resetConnections();
  const idOf = n => e.listPeople().find(p => p.name === n).id;
  // o grupo de 9 + o Alex Gonçalves (online, no lugar da Monserrat) = 10; a Thaiz, a mais online, vira trio
  const alex = idOf('Alex Gonçalves'), ar = new Set([...CONN_LOCAIS.connGroups[0].ids, alex]), plan = CONN_LOCAIS.connGroups[0].plan, nick = idOf('Nicolas Kuhnast');
  const fran = idOf('Thaiz Cabral'); // alguém de fora da Argentina que precisou participar online
  e.updateSettings({ ...CONN_LOCAIS, online: [fran, alex] });
  for (const p of e.listPeople()) if (!p.checkedInAt) e.checkin(p.id);
  const gen2 = e.generate();
  assert.strictEqual(gen2.rounds, 3);
  assert.deepStrictEqual(e.state.conn.repeatsIn, [], 'ninguém repete dupla');
  const meets = {};
  for (let r = 1; r <= 3; r++) {
    const groups = e.groupsOfRound(r), ids = groups.flatMap(g => g.members);
    assert(!ids.includes(nick), `viagem ${r}: o Nicolas fica fora das duplas`);
    assert(ids.includes(fran), `viagem ${r}: quem está online faz dupla`);
    assert.strictEqual(new Set(ids).size, e.listPeople().filter(p => p.checkedInAt).length - 3, `viagem ${r}: todos os outros têm dupla (menos os 3 que não participam)`);
    for (const pair of plan[r - 1]) assert(groups.some(g => pair.every(id => g.members.includes(id))), `viagem ${r}: a dupla definida ${pair.map(nameOf).join(' x ')} continua`);
    const host = groups.find(g => g.members.includes(fran));
    assert(host.members.every(id => id === fran || ar.has(id)), `viagem ${r}: quem está online conversa com o grupo da Argentina`);
    for (const g of groups) {
      const inAr = id => ar.has(id) || id === fran;
      assert(g.members.every(inAr) || g.members.every(id => !inAr(id)), `viagem ${r}: ninguém do grupo da Argentina faz dupla com quem está fora dele`);
      for (const a of g.members) for (const b of g.members) if (a !== b) (meets[a] = meets[a] || new Set()).add(b);
    }
  }
  for (const id of ar) assert(meets[id].size >= 3, `${nameOf(id)} conversa com 3 pessoas diferentes`);
  assert.strictEqual(meets[fran].size + meets[alex].size, 9, 'os dois a mais no online: uma pessoa vira trio em cada viagem (3 + 6 conversas)');
  const mf = e.meState(fran);
  assert.deepStrictEqual([mf.online, mf.connGroup], [true, 'Online'], 'o celular sabe que a pessoa está online, no grupo Online');
  assert.strictEqual(e.meState([...ar][0]).connGroup, 'Online', 'o celular sabe o grupo à parte');
  assert.deepStrictEqual([e.meState([...ar][0]).connSide, e.meState(fran).connSide], [{ side: 'A', name: 'Argentina' }, { side: 'B', name: 'Argentina' }], 'o celular sabe o lado');
  assert.strictEqual(e.meState(1).connGroup, null);
  assert(e.meState(nick).skip.connections, 'o celular do Nicolas sabe que ele está fora das duplas');
  const ov = e.adminOverview(), pf = ov.people.find(p => p.id === fran);
  assert.deepStrictEqual([pf.online, pf.late, pf.inRounds], [true, false, true], 'online entra nas duplas');
  assert.strictEqual(ov.rounds[0].groups.filter(g => g.pool === 'Online').length, 5, 'o painel marca as duplas do grupo Online');
  { // salinhas: cada pessoa da Argentina tem a sua sala fixa; quem está online do Brasil troca de sala
    const R = e.onlineRooms(), side = CONN_LOCAIS.connGroups[0].sideA.map(nameOf);
    assert.strictEqual(R.source, 'sorteio');
    for (const r of R.rounds) {
      assert.deepStrictEqual(r.rooms.map(x => [x.n, x.host]), side.map((n, i) => [i + 1, [n]]), `viagem ${r.round}: Sala 1 = ${side[0]}, …`);
      assert.strictEqual(r.rooms.filter(x => x.guests.some(g => g.name === 'Thaiz Cabral')).length, 1, 'quem está online numa sala só');
    }
    assert.strictEqual(e.adminOverview().rooms.rounds.length, 3);
    const g1 = e.meState([...ar][0]); assert.strictEqual(g1.group, null); // fora da viagem: sem dupla na tela
  }
  assert.strictEqual(ov.rounds[0].groups.filter(g => g.fixed).length, 4, 'e as duplas definidas (4: a da Monserrat saiu)');
  assert(ov.rounds[0].groups.some(g => g.pool === null && !g.fixed));
  // a dupla do Brasil faltou e não há ninguém a mais online: o app puxa alguém do presencial para o online (reforço; primeiro as
  // reservas) e a Argentina nunca fica sem dupla (nem com outra pessoa da Argentina); com gente a mais online, essa pessoa cobre
  {
    const side = new Set(CONN_LOCAIS.connGroups[0].sideA), bruno = alex /* o Alex (online, no lugar da Monserrat) não veio */, caio = idOf('Caio Sousa');
    const noArgPair = () => { for (let r = 1; r <= 3; r++) for (const g of e.groupsOfRound(r)) assert(g.members.filter(id => side.has(id)).length <= 1, `viagem ${r}: a Argentina nunca faz dupla entre si`); };
    e.resetConnections(); e.updateSettings({ online: [] }); e.updatePerson(bruno, { active: false });
    e.generate(); noArgPair();
    assert.deepStrictEqual([1, 2, 3].map(r => e.state.conn.aloneBy[r]), [[], [], []], 'a Argentina nunca fica sem dupla');
    assert.strictEqual(e.state.conn.reforco.length, 1, 'uma pessoa do presencial vai para o online');
    const rf = e.state.conn.reforco[0];
    for (let r = 1; r <= 3; r++) { const g = e.groupsOfRound(r).find(x => x.members.includes(rf)); assert(g.members.some(id => side.has(id)) && g.members.length === 2, `viagem ${r}: o reforço conversa com alguém da Argentina`); }
    assert.deepStrictEqual(e.meState(rf).connSide, { side: 'B', name: 'Argentina', reforco: true }, 'o celular de quem foi puxado sabe que é reforço');
    assert.strictEqual(e.meState(rf).connGroup, 'Online');
    assert.deepStrictEqual(e.onlineRooms().reforco, [nameOf(rf)], 'o painel mostra o reforço nas salinhas');
    assert(e.onlineRooms().rounds[0].rooms.some(x => x.guests.some(g => g.reforco && g.name === nameOf(rf))));
    // reservas: na ordem da lista
    const liza = idOf('Liza Bornia');
    e.resetConnections(); e.updateSettings({ online: [], onlineReserves: [liza, caio] }); e.generate(); noArgPair();
    assert.deepStrictEqual(e.state.conn.reforco, [liza], 'a 1ª reserva cobre a falta');
    e.updateSettings({ onlineReserves: [] });
    e.resetConnections(); e.updateSettings({ online: [fran, caio] }); e.generate(); noArgPair();
    assert.deepStrictEqual([1, 2, 3].map(r => e.state.conn.aloneBy[r]), [[], [], []], 'com gente a mais online, ninguém fica sem dupla');
    const met = {}; for (let r = 1; r <= 3; r++) for (const g of e.groupsOfRound(r)) for (const x of [fran, caio]) if (g.members.includes(x)) { assert(g.members.some(id => side.has(id)), 'quem está online conversa com alguém da Argentina'); for (const id of g.members) if (side.has(id)) (met[x] = met[x] || new Set()).add(id); }
    assert.deepStrictEqual([met[fran].size, met[caio].size], [3, 3], 'quem está online conversa com 3 pessoas diferentes da Argentina');
    e.updatePerson(bruno, { active: true });
    e.resetConnections(); e.updateSettings({ online: [fran] });
  }
  // sem grupo que recebe online: quem está online fica fora (como antes)
  e.resetConnections();
  e.updateSettings({ connGroups: CONN_LOCAIS.connGroups.map(g => ({ ...g, online: false })) });
  e.generate();
  for (let r = 1; r <= 3; r++) assert(!e.groupsOfRound(r).some(g => g.members.includes(fran)), 'sem grupo online: fica fora');
  assert.deepStrictEqual(e.adminOverview().people.find(p => p.id === fran).late, false);
  // prévia (com ou sem check-in, não grava) e plano fixado do grupo geral
  e.resetConnections();
  e.updateSettings({ ...CONN_LOCAIS, online: [e.listPeople().find(p => p.name === 'Alex Gonçalves').id] }); // o Alex completa o grupo Online (5 × 5)
  const pv = e.previewRounds();
  assert.strictEqual(pv.people, e.listPeople().filter(p => p.active).length - 3, 'prévia: a lista toda menos quem não participa');
  assert.deepStrictEqual(pv.fora, ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes']);
  assert.strictEqual(e.onlineRooms().source, 'checkin', 'antes do sorteio, com o check-in começado, a colinha segue quem está a bordo');
  assert(pv.rounds[0].groups.filter(g => g.room).map(g => g.room).sort().join() === '1,2,3,4,5', 'a prévia mostra as salinhas');
  assert.strictEqual(e.allGroups().length, 0, 'a prévia não grava nada');
  const geral = pv.rounds.map(r => r.groups.filter(g => !g.pool).map(g => g.ids));
  e.setConnPlan(pv.rounds.map(r => r.groups.map(g => g.ids)));
  assert.deepStrictEqual(e.settings.connPlan.rounds, geral, 'o plano guarda só o grupo geral');
  e.generate();
  for (let r = 1; r <= 3; r++) {
    const groups = e.groupsOfRound(r).map(g => g.members.slice().sort((a, b) => a - b).join(','));
    for (const g of geral[r - 1]) assert(groups.includes(g.slice().sort((a, b) => a - b).join(',')), `viagem ${r}: o sorteio usa o plano fixado`);
  }
  { const alexId = e.listPeople().find(p => p.name === 'Alex Gonçalves').id; // o Alex entra encaixado (não é dupla definida)
    assert(e.adminOverview().rounds[1].groups.every(g => g.fixed || (g.members || g.ids || []).some(m => (m.id || m) === alexId)), 'tudo planejado'); }
  // alguém do plano faltou: quem ficou sem a dupla é encaixado, sem repetir
  e.resetConnections();
  const falta = geral[0][0][0];
  e.updatePerson(falta, { active: false });
  e.generate();
  assert.deepStrictEqual(e.state.conn.repeatsIn, [], 'faltou alguém do plano: ninguém repete');
  for (let r = 1; r <= 3; r++) assert(!e.groupsOfRound(r).some(g => g.members.includes(falta)) && e.groupsOfRound(r).every(g => g.members.length >= 2));
  e.updatePerson(falta, { active: true });
  e.setConnPlan(null);
  assert.strictEqual(e.settings.connPlan, null);
  // só uma pessoa do grupo a bordo: fica sem dupla (não vai para o grupo geral) e não conta como atrasada
  e.resetConnections();
  const [solo, ...resto] = [...ar];
  e.updateSettings({ connGroups: [{ name: 'Argentina', ids: [solo, ...resto] }, { name: 'Outro lugar', ids: [1] }] });
  e.generate();
  for (let r = 1; r <= 3; r++) assert(!e.groupsOfRound(r).some(g => g.members.includes(1)), 'sozinho no grupo: sem dupla');
  const p1 = e.adminOverview().people.find(p => p.id === 1);
  assert.deepStrictEqual([p1.alone, p1.late], [true, false], 'sozinho no grupo: o painel avisa, sem pedir para sortear de novo');
  // limpeza dos grupos: cada pessoa em um grupo só; grupo vazio sai; nome curto; só um grupo recebe online; plano só com gente do grupo
  e.updateSettings({ connGroups: [{ name: 'A', ids: [2, 3], online: true, plan: [[[2, 3], [3, 9]], 'x'] }, { name: 'B', ids: [3, 4], online: true }, { name: 'C', ids: [] }, { name: '', ids: [5, 6] }, { name: 'x'.repeat(80), ids: [7] }] });
  assert.deepStrictEqual(e.settings.connGroups.map(g => [g.name.length > 40 ? 'longo' : g.name, g.ids, !!g.online]), [['A', [2, 3], true], ['B', [4], false], ['Grupo à parte', [5, 6], false], ['x'.repeat(40), [7], false]]);
  assert.deepStrictEqual(e.settings.connGroups[0].plan, [[[2, 3]], []]);
  e.updateSettings({ online: ['8', 8, -1, 'x'] });
  assert.deepStrictEqual(e.settings.online, [8], 'lista online limpa');
  e.resetConnections();
}

// respostas do questionário que acompanham a instalação: pacote cifrado, entram só para quem ainda não tem respostas
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const { packRespostas, loadRespostas } = require('../server/respostas');
  const file = path.join(os.tmpdir(), `respostas-teste-${process.pid}.enc`), key = 'chave-de-teste-com-mais-de-16';
  fs.writeFileSync(file, packRespostas([
    { email: 'Giovana.Romao@unilever.com', name: 'Romao, Giovana', answers: { 'Temas?': 'Comida;Arte;' } },
    { email: '', name: 'Sawada, Claudia', answers: { 'Temas?': 'Arte' } },             // sem e-mail na lista: casa pelo nome
    { email: 'pedro.teixeira2@unilever.com', name: 'Teixeira2, Pedro', answers: { 'Temas?': 'Outra' } }, // já tem respostas (importadas)
    { email: 'x@y.com', name: 'Ninguém, Fulano', answers: { 'Temas?': 'Arte' } },
  ], key));
  assert.strictEqual(loadRespostas(e.listPeople(), true, { file, secret: 'chave-errada-com-mais-de-16' }).status, 'locked', 'chave errada não abre');
  const r = loadRespostas(e.listPeople(), true, { file, secret: key });
  fs.unlinkSync(file);
  assert.deepStrictEqual([r.matched, r.applied, r.unmatched], [3, 2, ['Ninguém, Fulano']]);
  const byName = n => e.listPeople().find(p => p.name === n);
  assert.deepStrictEqual(byName('Giovana Romão').form, { 'Temas?': 'Comida;Arte;' });
  assert.deepStrictEqual(byName('Claudia Sawada').form, { 'Temas?': 'Arte' });
  assert.deepStrictEqual(byName('Pedro Teixeira').form, { 'Qual seu hobby?': 'Surf', 'Lugar favorito': 'Ubatuba' }, 'o que foi importado pelo painel vale mais');
  assert.strictEqual(e.adminOverview().people.find(p => p.name === 'Giovana Romão').hasForm, true);
}

e.clearTimer();
console.log('OK · fluxo completo validado');
