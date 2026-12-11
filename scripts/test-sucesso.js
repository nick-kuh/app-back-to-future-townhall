// Teste de integração: townhall + "De Volta para o Sucesso" no mesmo servidor.
// Sobe o servidor numa porta livre com banco temporário e percorre o fluxo do Doc.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert/strict');
const crypto = require('crypto');

const PORT = 3900 + Math.floor(Math.random() * 90);
const B = `http://localhost:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'th-sucesso-'));
const srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.js')], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, ADMIN_PASSWORD: 'teste' }, stdio: ['ignore', 'pipe', 'inherit'],
});
let cookie = '';
async function call(method, url, body, { auth = true, origin = true, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && cookie) headers.cookie = cookie;
  if (origin) headers.Origin = B;
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(B + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const set = r.headers.get('set-cookie'); if (set && set.startsWith('bttf_admin=')) cookie = set.split(';')[0];
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, json, headers: r.headers };
}
const waitUp = async () => { for (let i = 0; i < 50; i++) { try { await fetch(B + '/health'); return; } catch { await new Promise(r => setTimeout(r, 100)); } } throw new Error('servidor não subiu'); };

(async () => {
  try {
    await waitUp();
    // a API do Sucesso exige o login do Doc; o painel 3D original (/painel, /participar) saiu do app
    let r = await call('GET', '/api/rooms', undefined, { auth: false }); assert.equal(r.status, 401);
    r = await call('POST', '/api/admin/login', { password: 'errada' }); assert.equal(r.json.ok, false); assert.equal(cookie, '');
    r = await call('POST', '/api/admin/login', { password: 'teste' }); assert.equal(r.json.ok, true); assert.ok(cookie);
    r = await call('GET', '/painel'); assert.equal(r.status, 404);
    // identidade forjada pelo navegador é ignorada
    r = await fetch(B + '/api/rooms', { headers: { 'oai-authenticated-user-id': 'painel-do-doc' } }); assert.equal(r.status, 401);

    // viagem em andamento (timer correndo)
    const people = (await call('GET', '/api/people')).json, tokens = [];
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { online: [], connGroups: [], skip: { connections: [] } } }); assert.equal(r.status, 200); // aqui, todos juntos nas duplas (sem o grupo da Argentina e sem ninguém de fora)
    for (const p of people.slice(0, 8)) tokens.push((await call('POST', '/api/checkin', { personId: p.id, answer: 'Expectativa' })).json.token);
    r = await call('POST', '/api/admin/action', { type: 'startJourney' }); assert.equal(r.status, 200, JSON.stringify(r.json));
    let st = (await call('GET', '/api/state')).json; assert.equal(st.conn.phase, 'matching'); assert.equal(st.conn.timer.paused, false);

    // sala + dinâmica no telão: a viagem pausa
    const room = (await call('POST', '/api/rooms', { name: 'Ensaio' })).json; assert.ok(room.id);
    r = await call('POST', '/api/admin/presentation', { roomId: room.id, activityId: 'd3' });
    assert.equal(r.status, 200); assert.equal(r.json.presentation.activityId, 'd3');
    st = (await call('GET', '/api/state')).json;
    assert.equal(st.presentation.title, 'Uso de IA'); assert.equal(st.conn.timer.paused, true);
    assert.equal(st.presentation.live.phase, 'idle'); assert.equal(st.presentation.live.talkSeconds, 60, '1 minuto de fala'); assert.equal(st.presentation.live.drawRounds, 2, 'duas rodadas de sorteio'); assert.deepEqual(st.presentation.live.guide, ['DESAFIO', 'COMO USOU IA', 'IMPACTO']);
    r = await call('POST', '/api/admin/action', { type: 'skip' }); assert.equal(r.status, 409);
    r = await call('POST', '/api/admin/presentation', { roomId: room.id, activityId: 'd9' }); assert.equal(r.status, 400);

    // resposta pelo app: o nome vem do check-in (não de um formulário)
    const answer = (token, text, extra = {}) => call('POST', '/api/sucesso/answer', { token, answer: text, clientRequestId: crypto.randomUUID(), ...extra }, { auth: false });
    r = await answer(tokens[0], 'cedo demais'); assert.equal(r.status, 409);                       // recebimento ainda fechado
    r = await call('POST', `/api/rooms/${room.id}/activities/d3/command`, { action: 'start' }); assert.equal(r.json.phase, 'run');
    r = await answer('token-invalido', 'x'); assert.equal(r.status, 401);
    r = await answer(tokens[0], 'a'.repeat(51)); assert.equal(r.status, 400);
    r = await answer(tokens[0], 'Agente de TPRM'); assert.equal(r.status, 200);
    assert.equal(r.json.me.person.name, people[0].name); assert.equal(r.json.me.sucesso.answers[0].answer, 'Agente de TPRM');
    const retry = { token: tokens[1], answer: 'Relatórios com IA', clientRequestId: crypto.randomUUID() };  // reenvio com o mesmo identificador não duplica
    r = await call('POST', '/api/sucesso/answer', retry, { auth: false }); assert.equal(r.json.duplicate, false);
    r = await call('POST', '/api/sucesso/answer', retry, { auth: false }); assert.equal(r.json.duplicate, true);
    r = await answer(tokens[0], 'Segunda resposta'); assert.equal(r.status, 409); assert.match(r.json.error, /já enviou/);
    // a API de respostas do Sucesso (usada antes pelo formulário do QR) continua exigindo o check-in e entra na mesma contagem
    const status = (await call('GET', `/api/rooms/${room.id}/status`, undefined, { auth: false })).json;
    const roundId = status.activities.find(a => a.id === 'd3').roundId;
    assert.equal(status.presentation.activityId, 'd3');
    const legacy = { activityId: 'd3', roundId, clientRequestId: crypto.randomUUID(), participantId: crypto.randomUUID(), name: 'Visitante', answer: 'Pelo formulário' };
    r = await call('POST', `/api/rooms/${room.id}/responses`, legacy, { auth: false }); assert.equal(r.status, 401);
    r = await call('POST', `/api/rooms/${room.id}/responses`, legacy, { auth: false, token: tokens[0] }); assert.equal(r.status, 409);
    r = await call('POST', `/api/rooms/${room.id}/responses`, legacy, { auth: false, token: tokens[2] }); assert.equal(r.status, 201);
    r = await call('GET', `/api/rooms/${room.id}/status`, undefined, { auth: false, token: tokens[2] }); assert.deepEqual(r.json.answeredRounds, [roundId]);
    r = await call('GET', `/participar/${room.id}?d=d3`, undefined, { auth: false }); assert.equal(r.status, 404);
    // estado público: fase e contagem, sem textos; os textos só para o telão logado
    st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.live.phase, 'run'); assert.equal(st.presentation.live.responseCount, 3);
    r = await call('GET', '/api/sucesso/screen', undefined, { auth: false });
    assert.equal(r.json.authenticated, false); assert.equal(r.json.responses, undefined); assert.equal(r.json.presentation.live.responseCount, 3);
    r = await call('GET', '/api/sucesso/screen');
    assert.deepEqual(r.json.responses.map(x => x.name), [people[0].name, people[1].name, people[2].name]);

    // sorteio: só depois de encerrar; avisa o celular do sorteado; tempo de fala; não repete ninguém
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'draw' }); assert.equal(r.status, 409);
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'reveal' }); assert.equal(r.status, 409);     // o comando antigo permanece disponível para integrações
    r = await call('POST', `/api/rooms/${room.id}/activities/d3/command`, { action: 'end' }); assert.equal(r.json.phase, 'done');
    st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.revealed, false);               // estado do comando antigo de revelação
    const winners = [];
    for (let i = 0; i < 3; i++) {
      r = await call('POST', '/api/admin/sucesso/draw', { action: 'draw' }); assert.equal(r.status, 200, JSON.stringify(r.json));
      st = (await call('GET', '/api/state')).json; winners.push(st.presentation.draw.name);
      assert.equal(st.presentation.draw.answer, undefined); assert.equal(st.presentation.draw.talk.duration, 60); assert.equal(st.presentation.draw.of, 2); assert.ok(st.presentation.draw.n >= 1);
    }
    assert.deepEqual(winners.slice().sort(), [people[0].name, people[1].name, people[2].name].sort());
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'draw' }); assert.equal(r.status, 409);        // todos já foram sorteados
    const last = winners[2], lastToken = last === people[0].name ? tokens[0] : last === people[1].name ? tokens[1] : tokens[2];
    if (lastToken) { const me = (await call('GET', '/api/me?token=' + lastToken, undefined, { auth: false })).json.me; assert.equal(me.sucesso.drawn, true); assert.ok(me.sucesso.drawnAnswer); }
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'talkStart' }); assert.equal(r.status, 200);
    st = (await call('GET', '/api/state')).json; assert.ok(st.presentation.draw.talk.endsAt > Date.now());
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'talkPause' }); st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.draw.talk.endsAt, null);
    r = await call('GET', '/api/sucesso/screen'); assert.ok(r.json.drawAnswer);
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'close' }); st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.draw, null);
    // compatibilidade com os comandos antigos de revelação
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'reveal' }); assert.equal(r.status, 200);
    st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.revealed, true);
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'hide' }); st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.revealed, false);
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'reveal' }); assert.equal(r.status, 200);
    r = await call('POST', `/api/rooms/${room.id}/activities/d3/command`, { action: 'reset' }); assert.equal(r.status, 200);
    await new Promise(done => setTimeout(done, 400));
    st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.revealed, false); assert.equal(st.presentation.live.phase, 'idle');
    r = await call('POST', `/api/rooms/${room.id}/activities/d3/command`, { action: 'end' }); assert.equal(r.json.phase, 'done');

    // dinâmica 4: a resposta vai sempre com o nome do check-in (não há mais a opção de enviar sem nome)
    r = await call('POST', '/api/admin/presentation', { roomId: room.id, activityId: 'd4' });
    await call('POST', `/api/rooms/${room.id}/activities/d4/command`, { action: 'start' });
    st = (await call('GET', '/api/state')).json; assert.equal(st.presentation.live.nameRequired, true); assert.equal(st.presentation.question, 'O que aconteceu para você dizer: “2027 foi um sucesso”?');
    r = await answer(tokens[2], 'IA em todos os processos', { anonymous: true }); assert.equal(r.status, 200); assert.equal(r.json.me.sucesso.answers[0].anonymous, undefined);
    assert.equal(r.json.me.person.name, people[2].name);
    r = await call('POST', `/api/rooms/${room.id}/activities/d4/command`, { action: 'end' }); assert.equal(r.json.phase, 'done');
    r = await call('POST', '/api/admin/sucesso/draw', { action: 'reveal' }); assert.equal(r.status, 409);
    r = await call('GET', '/api/sucesso/screen');
    assert.equal(r.json.presentation.live.responseCount, 1);
    assert.equal(r.json.presentation.revealed, false);
    assert.equal(r.json.responses, undefined, 'o telão da pergunta 4 recebe a contagem; os textos ficam para a nuvem do encerramento');

    // voltar ao townhall: a viagem retoma
    r = await call('POST', '/api/admin/presentation', { roomId: null }); assert.equal(r.json.presentation, null);
    st = (await call('GET', '/api/state')).json;
    assert.equal(st.presentation, null); assert.equal(st.conn.timer.paused, false);
    r = await call('POST', '/api/admin/action', { type: 'skip' }); assert.equal(r.status, 200);

    // ---------- roteiro do evento ----------
    const step = id => call('POST', '/api/admin/step', { id });
    const state = async () => (await call('GET', '/api/state')).json;
    let ov = (await call('GET', '/api/admin/overview')).json; let steps = ov.settings.steps;
    // roteiro padrão: a agenda do townhall em 4 atos (cenas do deck + Conexões e Sucesso)
    assert.deepEqual(steps.map(x => (x.type === 'cena' ? 'cena:' + x.cena : x.type === 'sucesso' ? x.activity : x.type)),
      ['checkin', 'cena:abertura', 'cena:nuvem', 'cena:boasvindas', 'cena:agenda', 'connections', 'cena:capajornada', 'cena:plano26', 'cena:almanaque', 'cena:ia26', 'cena:univoice', 'cena:reconhecimento', 'cena:intervalo', 'cena:sucessocapa', 'cena:capasucesso', 'd1', 'd2', 'd3', 'd4', 'cena:sucfim', 'cena:visao', 'cena:encerramento', 'closing']);
    const of = (type, activity) => steps.find(x => x.type === type && (!activity || x.activity === activity)).id;
    assert.equal(ov.state.step, of('connections'));                 // as viagens levaram o cursor para o passo Conexões
    assert.ok(ov.sucesso.roomId); assert.equal(ov.sucesso.acts.d3.responseCount, 3);
    // bloco de fala (continua disponível para adicionar ao roteiro): sair do passo Conexões segura a viagem; voltar solta
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { steps: [...steps, { type: 'stage', title: 'Abertura', theme: 'O ano que passou', speaker: 'Diretoria' }] } }); assert.equal(r.status, 200);
    ov = (await call('GET', '/api/admin/overview')).json; steps = ov.settings.steps; assert.equal(ov.state.step, of('connections'));
    const stage1 = steps.find(x => x.type === 'stage'); assert.ok(stage1);
    st = await state(); assert.equal(st.audio.sfx, 100, 'os efeitos sonoros começam no volume máximo');
    r = await call('POST', '/api/admin/action', { type: 'setAudio', mode: 'music' }); assert.equal(r.status, 400, 'a música gerada pelo app saiu: só o Spotify');
    r = await call('POST', '/api/admin/action', { type: 'setAudio', mode: 'spotify', volume: 70, sfx: 85 }); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.audio.mode, 'spotify'); assert.equal(st.audio.volume, 70); assert.equal(st.audio.sfx, 85, 'o volume dos efeitos é separado do da música');
    r = await step(stage1.id); assert.equal(r.status, 200);
    st = await state();
    assert.equal(st.block, 'stage'); assert.deepEqual(st.stage, { title: 'Abertura', theme: 'O ano que passou', speaker: 'Diretoria' });
    assert.equal(st.audio.mode, 'off');                             // bloco de fala desliga o som
    assert.equal(st.conn.timer.paused, true);                       // a viagem espera
    r = await step(of('connections')); st = await state(); assert.equal(st.block, 'connections'); assert.equal(st.conn.timer.paused, false);

    // extração de dados: conexões (duplas, perguntas, ranking, match) e sucesso (respostas por pergunta)
    r = await call('GET', '/api/admin/export', undefined, { auth: false }); assert.equal(r.status, 401);
    const ex = (await call('GET', '/api/admin/export')).json;
    assert.equal(ex.conexoes.rounds.length, 3); assert.ok(ex.conexoes.rounds[0].groups.length >= 4);
    const g0 = ex.conexoes.rounds[0].groups[0]; assert.ok(g0.code && g0.members.length >= 2 && g0.members[0].name && g0.questions.length > 0 && typeof g0.questions[0].text === 'string');
    assert.ok(ex.conexoes.rounds[0].talked ? g0.questions[0].shown : !g0.questions[0].shown);     // a dupla só "teve" perguntas se a conversa aconteceu
    const d3 = ex.sucesso.acts.find(a => a.id === 'd3'); assert.equal(d3.question.length > 10, true); assert.deepEqual(d3.responses.map(x => x.name).sort(), [people[0].name, people[1].name, people[2].name].sort()); assert.ok(d3.responses[0].answer && d3.responses[0].at);
    // quem coordena um bloco fica de fora dele: não responde no Sucesso e não entra no sorteio das duplas
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { skip: { sucesso: [people[6].id, 999999, 'x'] } } }); assert.equal(r.status, 200);
    ov = (await call('GET', '/api/admin/overview')).json; assert.deepEqual(ov.settings.skip, { connections: [], sucesso: [people[6].id, 999999] });
    let me = (await call('GET', '/api/me?token=' + tokens[6], undefined, { auth: false })).json.me; assert.deepEqual(me.skip, { connections: false, sucesso: true });
    r = await step(of('sucesso', 'd1'));
    r = await call('POST', `/api/rooms/${room.id}/activities/d1/command`, { action: 'start' }); assert.equal(r.json.remainingSeconds, 60);
    r = await answer(tokens[6], 'não entra'); assert.equal(r.status, 403); r = await answer(tokens[5], 'Entregar valor'); assert.equal(r.status, 200);
    r = await step(steps.find(x => x.cena === 'sucfim').id); assert.equal(r.status, 200);
    const cloud = (await call('GET', '/api/cena/sucfim/nuvem')).json;
    assert.equal(cloud.count, 1);
    assert.deepEqual(cloud.answers.map(x => x.answer), ['IA em todos os processos'], 'a nuvem só usa as respostas da pergunta 4, mesmo com respostas nas perguntas 1 e 3');
    r = await step(of('connections'));
    // o modo "relógio" do telão não existe mais
    r = await call('POST', '/api/admin/action', { type: 'setScene', scene: 'clock' }); st = await state(); assert.equal(st.screen.scene, 'auto');
    r = await call('POST', '/api/admin/action', { type: 'setScene', scene: 'logo' }); st = await state(); assert.equal(st.screen.scene, 'logo');
    r = await call('POST', '/api/admin/action', { type: 'setScene', scene: 'auto' });
    // bipes do cronômetro e transições: ligados por padrão, o Doc pode desligar
    st = await state(); assert.equal(st.audio.beeps, true); assert.equal(st.settings.transitions, true);
    assert.equal(st.settings.transitionSeconds, 1.5);               // salto relâmpago por padrão; o Doc ajusta entre 1 e 30 s, de meio em meio segundo
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { transitionSeconds: 0.2 } }); st = await state(); assert.equal(st.settings.transitionSeconds, 1);
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { transitionSeconds: 2.3 } }); st = await state(); assert.equal(st.settings.transitionSeconds, 2.5);
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { transitionSeconds: 99 } }); st = await state(); assert.equal(st.settings.transitionSeconds, 30);
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { transitionSeconds: 15 } }); st = await state(); assert.equal(st.settings.transitionSeconds, 15);
    r = await call('POST', '/api/admin/action', { type: 'setAudio', beeps: false }); r = await call('POST', '/api/admin/action', { type: 'settings', settings: { transitions: false } });
    st = await state(); assert.equal(st.audio.beeps, false); assert.equal(st.settings.transitions, false);
    r = await call('POST', '/api/admin/action', { type: 'setAudio', beeps: true }); r = await call('POST', '/api/admin/action', { type: 'settings', settings: { transitions: true } });
    r = await step(of('connections')); st = await state(); assert.equal(st.block, 'connections');
    // passo do Sucesso: a dinâmica entra no ar na sala do evento; tela avulsa tira; voltar ao roteiro recoloca
    r = await step(of('sucesso', 'd1')); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.presentation.activityId, 'd1'); assert.equal(st.conn.timer.paused, true);
    ov = (await call('GET', '/api/admin/overview')).json; assert.equal(ov.sucesso.roomId, st.presentation.roomId);
    r = await call('POST', '/api/admin/action', { type: 'setMessage', message: { title: 'Intervalo', body: '10 min', emoji: '☕' }, show: true }); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.presentation, null); assert.equal(st.block, 'message');
    ov = (await call('GET', '/api/admin/overview')).json; assert.equal(ov.state.detour, 'message'); assert.equal(ov.state.step, of('sucesso', 'd1'));
    r = await step(of('sucesso', 'd1')); st = await state(); assert.equal(st.presentation.activityId, 'd1');
    ov = (await call('GET', '/api/admin/overview')).json; assert.equal(ov.state.detour, null);
    r = await step('nao-existe'); assert.equal(r.status, 404);
    r = await step(of('closing')); st = await state(); assert.equal(st.block, 'closing'); assert.equal(st.presentation, null);
    // roteiro editado: tipos desconhecidos e repetidos saem; o passo no ar removido volta o cursor para o começo
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { steps: [{ type: 'checkin' }, { type: 'connections' }, { type: 'connections' }, { type: 'reflexao' }, { type: 'aura' }, { type: 'sucesso', activity: 'd9' }, { type: 'message', title: 'Intervalo' }, { type: 'xyz' }] } });
    ov = (await call('GET', '/api/admin/overview')).json; assert.deepEqual(ov.settings.steps.map(x => x.type), ['checkin', 'connections', 'message']); assert.equal(ov.state.step, ov.settings.steps[0].id);
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { steps: [] } }); assert.equal(r.status, 400);
    r = await call('POST', '/api/admin/action', { type: 'setAudio', mode: 'rock' }); assert.equal(r.status, 400);
    // resetar o evento: check-ins, roteiro e respostas do Sucesso voltam ao zero
    r = await call('POST', '/api/admin/action', { type: 'resetEvent' }); assert.equal(r.status, 200);
    await new Promise(done => setTimeout(done, 400));
    ov = (await call('GET', '/api/admin/overview')).json;
    assert.equal(ov.counts.checkedIn, 0); assert.equal(ov.state.block, 'welcome'); assert.equal(ov.sucesso.acts.d3.responseCount, 0); assert.equal(ov.sucesso.acts.d4.responseCount, 0);
    const again = [];
    for (const p of people.slice(0, 7)) again.push((await call('POST', '/api/checkin', { personId: p.id, answer: 'Expectativa' })).json.token);
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { skip: { connections: [people[0].id] } } });
    r = await call('POST', '/api/admin/action', { type: 'generate' }); assert.equal(r.status, 200, JSON.stringify(r.json));
    ov = (await call('GET', '/api/admin/overview')).json;
    const paired = ov.rounds[0].groups.flatMap(g => g.members.map(m => m.id));
    assert.equal(paired.length, 6); assert.ok(!paired.includes(people[0].id)); assert.equal(ov.people.find(p => p.id === people[0].id).late, false);
    me = (await call('GET', '/api/me?token=' + again[0], undefined, { auth: false })).json.me; assert.equal(me.skip.connections, true); assert.equal(me.person.name, people[0].name);
    console.log('OK · townhall + De Volta para o Sucesso integrados');
  } catch (e) {
    console.error('FALHOU:', e); process.exitCode = 1;
  } finally {
    srv.kill(); fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
})();
