// Cenas do deck do townhall (server/cenas.js): conteúdo em inglês (como no deck), estado ao vivo e comandos do Doc.
// 1) o módulo direto, com banco em memória · 2) pelo servidor de verdade (roteiro, API do admin, estado público).
process.env.DB_PATH = ':memory:';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert/strict');
const { createCenas, KINDS, META, HOST_KEYS } = require('../server/cenas');
const { kvGet, kvSet } = require('../server/db');

// A estratégia 2027 entra no app exatamente como foi enviada: este é o SHA-256 do arquivo original.
const STRATEGY_SHA256 = '07d7a467caaec2b26381eab3be2d32ff5b8054262768b371868aafcaef45b30d';
const AI_VIDEOS = {
  aura: '/videos/ai-in-action/rafael-aura.mp4',
  raiz: '',
  comm: '/videos/ai-in-action/thaiz-community-ai.mp4',
  radar: '/videos/ai-in-action/jesus-radar-omo.mp4',
};

/* ---------------- 1) o módulo ---------------- */
const await0 = () => { const t = Date.now(); while (Date.now() === t) { /* espera o relógio andar 1 ms */ } };
{
  const c = createCenas();
  assert.deepEqual(KINDS, ['abertura', 'boasvindas', 'nuvem', 'agenda', 'capajornada', 'plano26', 'almanaque', 'ia26', 'univoice', 'reconhecimento', 'intervalo', 'visao', 'encerramento', 'sucessocapa', 'capasucesso', 'sucfim', 'mph']);
  for (const k of KINDS) { assert.ok(META[k].name); assert.ok(META[k].label, 'cada cena tem o nome em inglês (telas) e em português (painel)'); assert.equal(c.publicState(k).kind, k); assert.equal(c.publicState(k).name, META[k].name); }
  assert.equal(c.publicState('nao-existe'), null);
  assert.equal(c.evento().titulo, 'CDIO HC + BPC'); assert.equal(c.evento().destino, 'DEC 11 2027'); assert.equal(c.evento().sub, '2026 Townhall');

  // plano de voo: 14:00 às 16:30, 150 minutos em 4 atos (30 · 50 · 20 · 50)
  const steps = [{ type: 'checkin' }, { type: 'cena', cena: 'abertura' }, { type: 'cena', cena: 'boasvindas' }, { type: 'cena', cena: 'agenda' }, { type: 'connections' }, { type: 'cena', cena: 'almanaque' }, { type: 'cena', cena: 'ia26' }, { type: 'cena', cena: 'univoice' }, { type: 'cena', cena: 'reconhecimento' },
    { type: 'cena', cena: 'intervalo' }, { type: 'sucesso', activity: 'd1' }, { type: 'sucesso', activity: 'd2' }, { type: 'doc' }, { type: 'cena', cena: 'visao' }, { type: 'closing' }];
  let ag = c.publicState('agenda', { steps, index: 6 }); // o evento está no How AI Helped Us
  assert.deepEqual(ag.itens.map(x => x.t), ['Arrival & opening video', 'Welcome & journey', 'Connection', '2026 Journey', 'How AI Helped Us', 'UniVoice', 'Recognition 2026', 'Break', 'Success', '2027 transition & vision', 'Closing']);
  assert.deepEqual(ag.itens.map(x => x.fone), [false, false, true, false, false, false, false, false, true, false, true], 'Conexão, Sucesso e o encerramento são no celular (o How AI Helped Us é no telão)');
  assert.equal(ag.itens[4].d, 'From our 2026 AI portfolio to the AI-powered CDIO'); assert.match(ag.itens[8].d, /2027 Manifesto.*Look Ahead word cloud/);
  assert.equal(ag.inicio, '14:00'); assert.equal(ag.fim, '16:30'); assert.equal(ag.total, 150);
  assert.deepEqual(ag.atos.map(a => [a.n, a.nome, a.de, a.ate, a.min]), [['ACT I', 'Reconnect', '14:00', '14:30', 30], ['ACT II', 'Rewind 2026', '14:30', '15:20', 50], ['ACT III', 'Recognize', '15:20', '15:40', 20], ['ACT IV', 'Fast-forward 2027', '15:40', '16:30', 50]]);
  assert.deepEqual(ag.itens.map(x => x.hora), ['14:00', '14:05', '14:10', '14:30', '14:50', '15:10', '15:20', '15:30', '15:40', '16:00', '16:20']);
  assert.deepEqual(ag.itens.map(x => x.min), [5, 5, 20, 20, 20, 10, 10, 10, 20, 20, 10]);
  assert.deepEqual(ag.itens.map(x => x.estado), ['feito', 'feito', 'feito', 'feito', 'agora', '', '', '', '', '', ''], 'o item How AI Helped Us acompanha o bloco');
  assert.equal(c.publicState('agenda', { steps, index: 7 }).itens[5].estado, 'agora', 'UniVoice tem seu próprio passo na agenda');
  for (const i of [10, 11, 12]) assert.deepEqual(c.publicState('agenda', { steps, index: i }).itens.map(x => x.estado).slice(7), ['feito', 'agora', '', ''], 'as dinâmicas do Sucesso e o Doc contam para o item Sucesso');
  assert.deepEqual(c.publicState('agenda', { steps, index: 13 }).itens.map(x => x.estado).slice(7), ['feito', 'feito', 'agora', ''], 'depois do Sucesso, a Visão 2027');
  assert.ok(c.publicState('agenda').itens.every(x => x.estado === ''), 'sem roteiro, nada marcado');

  // almanaque: os números do bloco v5 (73 entregas · €51.0M; o risco evitado e o esperado não somam), por departamento
  const al = c.publicState('almanaque');
  assert.equal(al.itens.length, 93); assert.equal(al.stats.entregues, 73); assert.equal(al.stats.beneficios, 50989800); assert.equal(al.stats.beneficiosTxt, '€51.0M'); assert.match(al.itens[0].t, /^Automated Stock Rebalance/, 'os textos são os do bloco, em inglês');
  assert.deepEqual(al.stats.deptos.map(d => [d.d, d.n, d.txt]), [['CD', 3, '€120K'], ['DATA', 2, '€0'], ['SC', 34, '€8.9M'], ['CO', 16, '€42.0M'], ['CON', 18, '€0']]);
  assert.deepEqual(al.stats.porTipo, { E: 73, M: 18, R: 2, C: 0 }); assert.deepEqual(al.stats.porDepto, { CD: 6, DATA: 5, SC: 45, CO: 16, CON: 20 });
  assert.equal(al.itens.filter(x => x.m === 5).length, 16, 'junho tem 16 itens'); assert.equal(al.meses[5], 'JUN');
  const cae = al.itens.find(x => /^CAE Migration/.test(x.t)); assert.deepEqual([cae.v, cae.nb], [104000000, 'rv'], 'o risco evitado fica guardado, mas não soma');
  assert.ok(al.itens.filter(x => x.tbc).length >= 10, 'os itens do Consumer com data a confirmar'); assert.equal(al.itens.find(x => /^Purple Radar/.test(x.t)).s, 'INS');
  assert.equal(al.indicadores.length, 24); assert.deepEqual(Object.keys(al.subs), ['INS', 'MED', 'DCOM', 'COP', 'GEO', 'BT']); assert.equal(al.deptos.CON[0], 'Consumer');
  assert.equal(al.live.mes, 11, 'o almanaque abre em dezembro (a capa do bloco é um passo próprio do roteiro)');
  c.command('almanaque', { action: 'mes', mes: 5 }); assert.equal(c.publicState('almanaque').live.mes, 5);
  // a viagem é de trás para a frente (a DeLorean vai de ré): "próximo" volta um mês, "anterior" avança um
  c.command('almanaque', { action: 'prox' }); c.command('almanaque', { action: 'prox' }); assert.equal(c.publicState('almanaque').live.mes, 3);
  c.command('almanaque', { action: 'ant' }); assert.equal(c.publicState('almanaque').live.mes, 4);
  c.command('almanaque', { action: 'mes', mes: 0 }); c.command('almanaque', { action: 'prox' }); assert.equal(c.publicState('almanaque').live.mes, 0, 'não passa de janeiro');
  c.command('almanaque', { action: 'mes', mes: 11 }); c.command('almanaque', { action: 'ant' }); assert.equal(c.publicState('almanaque').live.mes, 11, 'nem de dezembro');
  c.command('almanaque', { action: 'mes', mes: -1 }); c.command('almanaque', { action: 'prox' }); assert.equal(c.publicState('almanaque').live.mes, 11, 'da capa, o primeiro passo é dezembro');
  c.command('almanaque', { action: 'filtro', key: 'SC' }); c.command('almanaque', { action: 'filtro', key: 'M' }); assert.deepEqual(c.publicState('almanaque').live.off, ['SC', 'M']);
  c.command('almanaque', { action: 'filtro', key: 'SC' }); assert.deepEqual(c.publicState('almanaque').live.off, ['M']);
  assert.throws(() => c.command('almanaque', { action: 'filtro', key: 'ZZ' }), /inválido/);
  c.command('almanaque', { action: 'pagina', on: true }); assert.equal(c.publicState('almanaque').live.pagina, true);
  c.command('almanaque', { action: 'tocar' }); let l = c.publicState('almanaque').live; assert.equal(l.tocando, true); assert.equal(l.mes, 11); assert.equal(l.pagina, false, 'a viagem pelo ano começa em dezembro');
  c.command('almanaque', { action: 'tocar' }); assert.equal(c.publicState('almanaque').live.tocando, false, 'tocar de novo pausa');
  c.command('almanaque', { action: 'tocar' }); c.sync('univoice'); assert.equal(c.publicState('almanaque').live.tocando, false, 'sair da cena para o ano');
  c.enter('almanaque'); assert.equal(c.publicState('almanaque').live.mes, 11, 'entrar na cena recomeça em dezembro');
  assert.equal(c.publicState('almanaque').live.tocando, true, 'a reprodução começa ao entrar');
  c.sync('univoice');

  // reconhecimento: cada vencedor só vai para os aparelhos quando o sorteio dele começa (dois vencedores por prêmio, um sorteio cada)
  let rc = c.publicState('reconhecimento');
  assert.equal(rc.premios.length, 4); assert.deepEqual(rc.premios.map(p => p.n), ['Flux Capacitor', 'Marty & Doc', 'The Garage', 'Great Scott!']);
  assert.deepEqual(rc.premios.map(p => p.k), ['IMPACT', 'COLLABORATION', 'CONTRIBUTION', 'VISION']);
  assert.ok(rc.premios.every(p => p.vencedor === undefined && p.citacao === undefined && !p.feito), 'envelopes lacrados');
  assert.equal(rc.exemplo, false); assert.ok(!/confirm/.test(rc.fala), 'o "(to confirm)" fica só no painel');
  assert.equal(rc.estagiarios.titulo, 'The Hoverboard Award'); assert.equal(rc.estagiarios.pessoas.length, 10); assert.equal(rc.estagiarios.video, '/videos/reconhecimento/estagiarios.mp4');
  assert.throws(() => c.command('reconhecimento', { action: 'indicados' }), /Abra a cerimônia/);
  c.command('reconhecimento', { action: 'fase', fase: 'premios' }); c.command('reconhecimento', { action: 'abrir', premio: 1 });
  rc = c.publicState('reconhecimento'); assert.equal(rc.live.fase, 'cerimonia'); assert.equal(rc.live.premio, 1); assert.equal(rc.live.passo, 'categoria'); assert.equal(rc.premios[1].vencedor, undefined);
  assert.equal(c.tap(1, 47), false, 'toque fora da hora da carga não conta'); assert.equal(c.mic(.1, .5), false, 'aplauso fora da hora da carga não conta');
  c.command('reconhecimento', { action: 'indicados' }); assert.throws(() => c.command('reconhecimento', { action: 'indicados' }), /já passou/);
  // os indicados são cartas viradas: os aparelhos só sabem quantos são (nem nome, nem projeto, nem foto)
  rc = c.publicState('reconhecimento'); assert.equal(rc.premios[1].indicados.length, 4); assert.ok(rc.premios.every(p => p.indicados.every(x => !x.nome && !x.projeto && !x.video)), 'cartas viradas: sem nomes');
  assert.ok(!JSON.stringify(rc).includes('William Manganeli'), 'nenhum nome de indicado sai do servidor antes da revelação');
  assert.equal(c.adminState().config.reconhecimento.premios[1].indicados[0].nome, 'William Manganeli', 'o painel vê os nomes');
  assert.deepEqual(c.adminState().config.reconhecimento.premios.map(p => p.vencedores), [[2, 4], [1, 3], [3, 1], [4, 2]]);
  // padrão: sem a etapa dos aplausos (o Doc vira a carta direto)
  assert.equal(rc.carga, 'nenhum');
  c.command('reconhecimento', { action: 'raio' });
  rc = c.publicState('reconhecimento'); assert.equal(rc.live.passo, 'sorteio'); assert.equal(rc.live.rodada, 0); assert.equal(rc.premios[1].vencedor, 0); assert.equal(rc.premios[1].indicados[0].nome, 'William Manganeli');
  assert.equal(rc.premios[1].indicados[0].video, '/videos/reconhecimento/will.mp4'); assert.equal(rc.premios[1].indicados[0].boneco, '/img/reconhecimento/will.webp');
  assert.ok(rc.premios[1].indicados.every((x, j) => j === 0 || !x.nome), 'no 1º sorteio só a carta do 1º vencedor tem nome');
  assert.throws(() => c.command('reconhecimento', { action: 'proximo' }), /já passou/);
  c.command('reconhecimento', { action: 'pular' }); assert.equal(c.publicState('reconhecimento').live.pular, 1, 'o ▶ do telão no sorteio: o raio cai já');
  c.command('reconhecimento', { action: 'vencedor' });
  rc = c.publicState('reconhecimento'); assert.equal(rc.live.passo, 'vencedor'); assert.deepEqual(rc.live.feitos, [], 'o prêmio só fica revelado com o último vencedor'); assert.equal(rc.premios[1].feito, false);
  c.command('reconhecimento', { action: 'proximo' });
  rc = c.publicState('reconhecimento'); assert.equal(rc.live.passo, 'sorteio'); assert.equal(rc.live.rodada, 1); assert.equal(rc.premios[1].vencedor, 2); assert.deepEqual(rc.premios[1].ja, [0], 'a carta do 1º vencedor continua à mostra');
  assert.equal(rc.premios[1].indicados[2].nome, 'Horacio Mendez'); assert.deepEqual(rc.premios[1].indicados[1], {});
  c.sync('intervalo'); rc = c.publicState('reconhecimento'); assert.equal(rc.live.passo, 'vencedor'); assert.equal(rc.live.rodada, 0, 'sair no meio do 2º sorteio volta para o 1º vencedor');
  c.command('reconhecimento', { action: 'proximo' }); c.command('reconhecimento', { action: 'vencedor' });
  rc = c.publicState('reconhecimento'); assert.deepEqual(rc.live.feitos, [1]); assert.equal(rc.premios[1].feito, true); assert.deepEqual(rc.premios[1].vencedores, [0, 2]);
  assert.throws(() => c.command('reconhecimento', { action: 'proximo' }), /não tem mais vencedores/);
  c.command('reconhecimento', { action: 'fase', fase: 'hall' }); rc = c.publicState('reconhecimento'); assert.equal(rc.live.fase, 'hall'); assert.deepEqual(rc.premios[1].vencedores, [0, 2], 'revelado continua revelado');
  // The Hoverboard Award: entre o Hall da Fama e os stakeholders
  c.command('reconhecimento', { action: 'fase', fase: 'estags' }); rc = c.publicState('reconhecimento'); assert.equal(rc.live.fase, 'estags'); assert.equal(rc.live.est, 'titulo');
  for (const est of ['video', 'turma', 'grupo']) { c.command('reconhecimento', { action: 'estags', est }); assert.equal(c.publicState('reconhecimento').live.est, est); }
  assert.throws(() => c.command('reconhecimento', { action: 'estags', est: 'xyz' }), /inválido/);
  c.enter('reconhecimento'); rc = c.publicState('reconhecimento'); assert.equal(rc.live.fase, 'intro'); assert.equal(rc.live.est, 'titulo'); assert.deepEqual(rc.live.feitos, [1], 'voltar à cena mantém os prêmios revelados');
  c.command('reconhecimento', { action: 'abrir', premio: 1 }); assert.deepEqual(c.publicState('reconhecimento').live.feitos, [], 'abrir de novo refaz a cerimônia');
  c.command('reconhecimento', { action: 'indicados' }); c.command('reconhecimento', { action: 'raio' }); assert.equal(c.publicState('reconhecimento').live.passo, 'sorteio');
  c.sync('intervalo'); assert.equal(c.publicState('reconhecimento').live.passo, 'indicados', 'sair da cena no meio do sorteio cancela o sorteio');
  // guardados de lado: os aplausos (microfone) e os toques nos celulares carregam o Flux Capacitor
  c.command('reconhecimento', { action: 'abrir', premio: 1 }); c.command('reconhecimento', { action: 'indicados' });
  let last = null; c.onPulse(p => { last = p; });
  c.setConfig({ reconhecimento: { carga: 'mic' } });
  c.command('reconhecimento', { action: 'carregar' }); assert.equal(c.publicState('reconhecimento').live.passo, 'carga');
  assert.equal(c.publicState('reconhecimento').carga, 'mic'); assert.equal(c.tap(7, 47), false, 'no modo microfone, o toque no celular não soma');
  assert.equal(c.mic(.05, .7), true); assert.deepEqual(last, { kind: 'reconhecimento', carga: .05, nivel: .7 }, 'o telão recebe a carga e o nível do som');
  c.setConfig({ reconhecimento: { carga: 'ambos' } }); assert.equal(c.tap(8, 47), true); assert.equal(c.mic(.01, .2), true, 'nos dois modos juntos, aplausos e toques somam');
  c.command('reconhecimento', { action: 'carga', v: 1 }); assert.equal(c.publicState('reconhecimento').live.passo, 'sorteio', 'encheu: o raio cai sozinho');
  c.sync('intervalo'); c.setConfig({ reconhecimento: { carga: 'nenhum' } });
  // o fim do bloco: o recado em vídeo dos stakeholders (cartas como os casos do How AI Helped Us)
  assert.throws(() => c.command('reconhecimento', { action: 'fase', fase: 'tributo' }), /Fase inválida/, 'o tributo saiu');
  rc = c.publicState('reconhecimento'); assert.deepEqual(rc.vozes.map(x => [x.nome, x.cargo, x.area]), [['Gustavo Niemxeski', 'Director', 'Tax Reform'], ['Marcos Alves', 'Manager', 'Ecommerce'], ['Renato Shayeb', 'Director', 'Logistics'], ['Gabriela Umada', 'Manager', 'CMI'], ['Betania Gattai', 'Manager', 'Consumer SAC']]);
  assert.equal(rc.vozes[3].video, '/videos/stakeholder-gabriela.mp4'); assert.equal(rc.vozes[3].foto, '/img/stakeholders/gabriela.jpg'); assert.equal(rc.vozes[1].video, '/videos/stakeholder-marcos.mp4'); assert.equal(rc.vozes[1].foto, '/img/stakeholders/marcos.jpg');
  assert.equal(rc.tributo, undefined); assert.equal(rc.video, undefined);
  assert.throws(() => c.command('reconhecimento', { action: 'vozVideo', on: false }), /Abra a carta/);
  c.command('reconhecimento', { action: 'voz', n: 1 }); rc = c.publicState('reconhecimento'); assert.equal(rc.live.fase, 'vozes'); assert.equal(rc.live.voz, 1); assert.equal(rc.live.vozPaused, false);
  c.command('reconhecimento', { action: 'vozVideo', on: false }); assert.equal(c.publicState('reconhecimento').live.vozPaused, true);
  c.command('reconhecimento', { action: 'vozVisto' }); rc = c.publicState('reconhecimento'); assert.equal(rc.live.voz, -1); assert.deepEqual(rc.live.vozVistas, [1]);
  c.command('reconhecimento', { action: 'voz', n: 0 }); c.command('reconhecimento', { action: 'vozFechar' }); assert.deepEqual(c.publicState('reconhecimento').live.vozVistas, [1], 'fechar não marca como visto');
  c.command('reconhecimento', { action: 'voz', n: 1 }); assert.deepEqual(c.publicState('reconhecimento').live.vozVistas, [], 'abrir de novo tira de "visto"');
  c.command('reconhecimento', { action: 'fase', fase: 'hall' }); assert.equal(c.publicState('reconhecimento').live.voz, -1, 'trocar de fase fecha o vídeo');
  c.command('reconhecimento', { action: 'voz', n: 1 }); c.setConfig({ reconhecimento: { vozes: [{ nome: 'Só um', cargo: 'X', area: 'Y', video: '' }] } }); assert.equal(c.publicState('reconhecimento').live.voz, -1, 'a lista encolheu: o vídeo fecha');
  assert.throws(() => c.setConfig({ reconhecimento: { vozes: [{ nome: 'Z', video: 'javascript:alert(1)' }] } }), /https/);
  c.sync('intervalo'); c.command('reconhecimento', { action: 'reset' }); c.resetConfig('reconhecimento');

  // quem conduz cada bloco (aparece no telão com a foto de perfil)
  assert.deepEqual(HOST_KEYS, ['connections', 'almanaque', 'ia26', 'univoice', 'reconhecimento', 'visao', 'encerramento', 'sucesso']);
  assert.deepEqual(c.hosts('univoice'), ['Luciano Barbosa']);
  assert.deepEqual(c.hosts('connections'), ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes']);
  assert.deepEqual(c.hosts('sucesso'), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']); assert.deepEqual(c.hosts('ia26'), ['Felipe Resck']); assert.deepEqual(c.hosts('reconhecimento'), ['Fermín Grandas']); assert.deepEqual(c.hosts('agenda'), []); assert.deepEqual(c.hosts('xyz'), []);
  assert.equal(c.publicState('almanaque').quem, 'Claudia Meira & Fermín Grandas'); assert.equal(c.publicState('visao').quem, 'Claudia Meira & Fermín Grandas'); assert.deepEqual(c.hosts('visao'), ['Claudia Meira', 'Fermín Grandas']); assert.equal(c.publicState('reconhecimento').quem, 'Fermín Grandas');
  c.setConfig({ anfitrioes: { visao: ['Ana', '  ', 'Bia', 'Caio'], sucesso: [] } }); assert.deepEqual(c.hosts('visao'), ['Ana', 'Bia', 'Caio']); assert.equal(c.publicState('visao').quem, 'Ana, Bia & Caio'); assert.deepEqual(c.hosts('sucesso'), []);
  assert.deepEqual(c.hosts('connections'), ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes'], 'os outros blocos não mudam'); c.resetConfig('anfitrioes'); assert.deepEqual(c.hosts('sucesso'), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']);

  // participação especial nas Conexões (quem ajudou a organizar): nomes e a frase, editáveis
  assert.deepEqual(c.especial(), { nomes: ['Vinicius Santos'], nota: 'Helped organize the whole event.' });
  c.setConfig({ anfitrioes: { especial: ['Ana', ''], especialNota: 'Valeu!' } }); assert.deepEqual(c.especial(), { nomes: ['Ana'], nota: 'Valeu!' }); assert.deepEqual(c.hosts('connections'), ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes']);
  c.resetConfig('anfitrioes'); assert.deepEqual(c.especial().nomes, ['Vinicius Santos']);

  // intervalo: 15 minutos, pausar, somar tempo
  let iv = c.publicState('intervalo'); assert.equal(iv.min, 15); assert.equal(iv.live.phase, 'idle'); assert.equal(iv.live.remaining, 900);
  c.command('intervalo', { action: 'start' }); iv = c.publicState('intervalo'); assert.equal(iv.live.phase, 'run'); assert.ok(Math.abs(iv.live.endsAt - Date.now() - 900000) < 2000);
  c.command('intervalo', { action: 'pause' }); iv = c.publicState('intervalo'); assert.equal(iv.live.phase, 'paused'); assert.ok(iv.live.remaining >= 899 && iv.live.remaining <= 900);
  c.command('intervalo', { action: 'add', seconds: 60 }); assert.ok(c.publicState('intervalo').live.remaining >= 959);
  c.command('intervalo', { action: 'resume' }); assert.equal(c.publicState('intervalo').live.phase, 'run');
  c.command('intervalo', { action: 'start', min: 10 }); assert.equal(c.publicState('intervalo').live.duration, 600);
  c.command('intervalo', { action: 'reset' }); assert.equal(c.publicState('intervalo').live.phase, 'idle');

  // 88 MPH e a estratégia
  assert.equal(c.publicState('mph').live.at, null); c.command('mph', { action: 'go' }); assert.ok(c.publicState('mph').live.at > 0);
  c.enter('mph'); assert.equal(c.publicState('mph').live.at, null, 'entrar na cena volta o velocímetro a zero');
  assert.equal(c.publicState('visao').src, '/estrategia-2027.html'); assert.equal(c.publicState('visao').live.intro, false);
  c.command('visao', { action: 'intro', on: true }); assert.equal(c.publicState('visao').live.intro, true);
  // a Visão 2027 começa pela capa do bloco; o Doc abre a estratégia em tela cheia e pode voltar para a capa
  assert.equal(c.publicState('visao').live.aberta, false); assert.equal(c.publicState('visao').titulo, '2027 Vision');
  c.command('visao', { action: 'abrir' }); assert.equal(c.publicState('visao').live.aberta, true); c.command('visao', { action: 'abrir', on: false }); assert.equal(c.publicState('visao').live.aberta, false);
  c.command('visao', { action: 'abrir', on: true }); c.enter('visao'); assert.equal(c.publicState('visao').live.aberta, false, 'entrar no bloco começa pela capa');
  // o encerramento (depois da Visão 2027): a capa com quem fecha o townhall e, ao comando do Doc, a frase de impacto
  // o encerramento (depois da Visão 2027): só a capa do capítulo, com quem conduz e a frase final; não tem comandos
  { const en = c.publicState('encerramento'); assert.equal(en.titulo, 'Closing'); assert.equal(en.frase, 'Let\'s keep going *back to the future* together.'); assert.deepEqual(en.live, {});
    assert.deepEqual(c.hosts('encerramento'), ['Claudia Meira', 'Fermín Grandas', 'Felipe Resck']); assert.equal(en.quem, 'Claudia Meira, Fermín Grandas & Felipe Resck'); assert.equal(en.ato.n, 'ACT IV');
    assert.throws(() => c.command('encerramento', { action: 'frase', on: true }), /comandos/);
    c.setConfig({ encerramento: { frase: 'Juntos, *de volta ao futuro*.' } }); assert.equal(c.publicState('encerramento').frase, 'Juntos, *de volta ao futuro*.'); c.setConfig({ encerramento: { frase: 'Let\'s keep going *back to the future* together.' } }); }
  // os créditos: o vídeo da tela multimídia do DeLorean só aceita um endereço de verdade (https://… ou /videos/…)
  { assert.equal(c.creditos().video, '/videos/wrapped.mp4'); assert.throws(() => c.setConfig({ creditos: { video: 'javascript:alert(1)' } }), /vídeo/);
    c.setConfig({ creditos: { video: '', videoTitulo: 'Wrapped' } }); assert.equal(c.creditos().video, ''); assert.equal(c.creditos().videoTitulo, 'Wrapped'); c.setConfig({ creditos: { video: '/videos/wrapped.mp4', videoTitulo: 'CDIO Wrapped 2026' } }); }
  assert.throws(() => c.command('visao', { action: 'xyz' }), /inválido/);
  assert.throws(() => c.command('agenda', { action: 'x' }), /não tem comandos/);

  // conteúdo editável: valida, guarda e restaura
  c.setConfig({ agenda: { inicio: '15:30', itens: [{ ato: 1, t: 'Arrival & opening video', d: 'x', min: 20 }, { ato: 4, t: 'Novo item', d: '', min: 40 }] }, atos: ['Um', 'Dois', 'Três', 'Quatro'] });
  ag = c.publicState('agenda', { steps, index: 0 }); assert.equal(ag.inicio, '15:30'); assert.equal(ag.fim, '16:30'); assert.deepEqual(ag.itens.map(x => x.hora), ['15:30', '15:50']); assert.equal(ag.atos[0].nome, 'Um');
  assert.equal(ag.itens[0].estado, 'agora', 'o item de mesmo título continua ligado ao passo do roteiro');
  assert.throws(() => c.setConfig({ agenda: { itens: [] } }), /pelo menos um item/); assert.throws(() => c.setConfig({ xyz: {} }), /desconhecida/);
  const premios = JSON.parse(JSON.stringify(c.adminState().config.reconhecimento.premios));
  assert.throws(() => c.setConfig({ reconhecimento: { premios: [{ ...premios[0], indicados: [{ nome: 'Só um' }] }] } }), /pelo menos 2 cartas/);
  assert.throws(() => c.setConfig({ reconhecimento: { premios: [{ ...premios[0], indicados: [{ nome: '' }, { nome: '' }] }] } }), /indicado com nome/);
  premios[0].indicados = [{ nome: 'Ana', projeto: 'P1' }, { nome: '', projeto: '' }, { nome: 'Caio', projeto: 'P3', boneco: '/img/x.webp', video: 'javascript:x' }]; premios[0].vencedores = [9, 2, 3, 1];
  premios[1].indicados = premios[1].indicados.map(({ boneco, video, lado, ...x }) => x); // sem os campos: ficam o bonequinho e o vídeo de antes (pelo nome)
  c.setConfig({ reconhecimento: { premios } });
  let cfg = c.adminState().config.reconhecimento; assert.deepEqual(cfg.premios[0].vencedores, [3, 1], 'só posições da lista e cartas com nome');
  assert.equal(cfg.premios[0].indicados[1].nome, '', 'a carta sem nome fica na lista'); assert.equal(cfg.premios[0].indicados[2].boneco, '/img/x.webp'); assert.equal(cfg.premios[0].indicados[2].video, undefined, 'endereço inválido sai');
  assert.equal(cfg.premios[1].indicados[0].video, '/videos/reconhecimento/will.mp4'); assert.equal(cfg.premios[1].indicados[0].lado, 'esq');
  assert.deepEqual(c.adminState().config.reconhecimento.premios[2].vencedores, [3, 1]);
  c.setConfig({ reconhecimento: { premios: [{ ...premios[3], vencedor: 2, vencedores: undefined }] } }); assert.deepEqual(c.adminState().config.reconhecimento.premios[0].vencedores, [2], 'o formato antigo (um vencedor) ainda vale');
  c.setConfig({ reconhecimento: { estagiarios: { titulo: 'Outro', pessoas: [{ nome: 'Lucas Barbosa' }, { nome: 'Nova', foto: '/img/n.webp' }] } } });
  cfg = c.adminState().config.reconhecimento; assert.equal(cfg.estagiarios.titulo, 'Outro'); assert.equal(cfg.estagiarios.turmaSub, 'Light as a hoverboard. Powerful as 1.21 gigawatts.');
  assert.deepEqual(cfg.estagiarios.pessoas, [{ nome: 'Lucas Barbosa', foto: '/img/reconhecimento/estagiario-05.webp' }, { nome: 'Nova', foto: '/img/n.webp' }]);
  c.resetConfig('reconhecimento'); premios.splice(0, premios.length, ...JSON.parse(JSON.stringify(c.adminState().config.reconhecimento.premios))); premios[0].indicados[0].nome = 'Ana';
  c.setConfig({ reconhecimento: { premios } }); cfg = c.adminState().config.reconhecimento; assert.equal(cfg.exemplo, false, 'indicados editados deixam de ser "de exemplo"');
  c.setConfig({ reconhecimento: { vozes: [{ nome: 'Ana', cargo: 'Dir', area: 'X', video: 'https://exemplo.com/v.mp4' }] } }); assert.equal(c.adminState().config.reconhecimento.vozes[0].video, 'https://exemplo.com/v.mp4');
  c.setConfig({ almanaque: { itens: [{ m: 2, k: 'E', d: 'SC', s: 'INS', v: 1500000, t: 'Entrega A' }, { m: 0, k: 'M', d: '', v: 0, t: 'Marco B' }, { m: 2, k: 'ZZ', d: 'QQ', v: -5, t: 'Item C' }, { m: 3, k: 'E', d: 'CON', s: 'GEO', v: 9e6, nb: 'ex', tbc: true, t: 'Item D' }],
    indicadores: [{ s: 'INS', v: '10×', l: 'faster' }, { s: 'ZZ', v: '1', l: 'x' }] } });
  const a2 = c.publicState('almanaque'); assert.deepEqual(a2.itens.map(x => [x.m, x.k, x.d, x.s, x.v, x.nb, x.tbc]), [[0, 'M', '', '', 0, '', false], [2, 'E', 'SC', '', 1500000, '', false], [2, 'M', '', '', 0, '', false], [3, 'E', 'CON', 'GEO', 9e6, 'ex', true]]);
  assert.equal(a2.stats.entregues, 2); assert.equal(a2.stats.beneficiosTxt, '€1.5M', 'o esperado não soma'); assert.deepEqual(a2.indicadores, [{ s: 'INS', v: '10×', l: 'faster' }]);
  const again = createCenas(); assert.equal(again.adminState().config.agenda.inicio, '15:30', 'o conteúdo fica guardado no banco');
  c.resetConfig('agenda'); assert.equal(c.adminState().config.agenda.inicio, '14:00'); assert.equal(c.adminState().config.almanaque.itens.length, 4, 'restaurar uma seção não mexe nas outras');
  c.resetConfig(); assert.equal(c.adminState().config.almanaque.itens.length, 93); assert.equal(c.adminState().config.reconhecimento.exemplo, false);
  c.resetState({ silent: true });
  // vídeo de abertura: entra tocando (se o conteúdo pedir), pausa, recomeça do começo e termina; sair da cena para o vídeo
  let ab = c.publicState('abertura'); assert.equal(ab.name, 'Opening video'); assert.equal(ab.video, '/videos/abertura.mp4', 'o vídeo de abertura vem com o app'); assert.deepEqual(ab.live, { play: false, at: 0, fim: false });
  c.enter('abertura'); ab = c.publicState('abertura').live; assert.equal(ab.play, true, 'por padrão o vídeo começa quando o passo entra no ar'); assert.ok(ab.at > 0);
  c.command('abertura', { action: 'play', on: false }); assert.equal(c.publicState('abertura').live.play, false);
  const at0 = c.publicState('abertura').live.at; c.command('abertura', { action: 'play', on: true }); assert.equal(c.publicState('abertura').live.at, at0, 'retomar não volta o vídeo para o começo');
  await0(); c.command('abertura', { action: 'reiniciar' }); assert.ok(c.publicState('abertura').live.at >= at0); assert.equal(c.publicState('abertura').live.play, true);
  c.command('abertura', { action: 'fim' }); assert.deepEqual([c.publicState('abertura').live.play, c.publicState('abertura').live.fim], [false, true]);
  c.command('abertura', { action: 'play', on: true }); c.sync('agenda'); assert.equal(c.publicState('abertura').live.play, false, 'sair da cena para o vídeo');
  c.setConfig({ abertura: { video: 'javascript:alert(1)', auto: false } }); assert.equal(c.adminState().config.abertura.video, '', 'só endereços http(s) ou do próprio site');
  c.enter('abertura'); assert.equal(c.publicState('abertura').live.play, false, 'sem "começar sozinho", espera o botão Tocar'); c.resetConfig('abertura');
  assert.throws(() => c.command('abertura', { action: 'xyz' }), /inválido/);
  // boas-vindas: só a frase e quem fala (a nuvem de palavras agora é um passo próprio do roteiro)
  assert.throws(() => c.command('boasvindas', { action: 'nuvem', on: true }), /não tem comandos/); assert.equal(c.publicState('boasvindas').live, undefined);
  for (const k of ['boasvindas', 'almanaque', 'reconhecimento', 'visao', 'mph', 'nuvem', 'plano26', 'sucessocapa', 'capasucesso', 'sucfim']) assert.equal(c.publicState(k).min, undefined, `${k}: sem minutos`);
  // nuvem de palavras: uma pergunta só (editável nos três idiomas)
  let nv = c.publicState('nuvem'); assert.equal(nv.perguntas.length, 1); assert.equal(nv.perguntasPt.length, 1); assert.equal(nv.perguntasEs.length, 1); assert.ok(nv.dicaPt);
  c.setConfig({ nuvem: { perguntas: ['Como você chega?', 'Uma segunda é ignorada'] } }); assert.deepEqual(c.publicState('nuvem').perguntas, ['Como você chega?'], 'só a primeira pergunta fica');
  assert.throws(() => c.setConfig({ nuvem: { perguntas: [''] } }), /precisa da pergunta/); c.resetConfig('nuvem');
  // Estratégia 2026: o destino, os três motores e a estrada; uma parte em destaque por vez
  const pl = c.publicState('plano26'); assert.equal(pl.topo.t, 'Desire at Scale'); assert.deepEqual([pl.p1.t, pl.p2.t, pl.p3.t], ['Growth', 'Operational Effectiveness', 'Net Productivity']); assert.equal(pl.base.t, 'Governance & Culture');
  assert.deepEqual([pl.topo.itens.length, pl.p1.itens.length, pl.p2.itens.length, pl.p3.itens.length, pl.base.itens.length], [3, 7, 5, 6, 3]); assert.deepEqual(pl.lideres.map(x => x.nome), ['Claudia Meira', 'Fermín Grandas']);
  assert.equal(pl.ato.n, 'ACT II'); assert.equal(pl.live.foco, 0);
  c.command('plano26', { action: 'foco', n: 3 }); assert.equal(c.publicState('plano26').live.foco, 3); c.command('plano26', { action: 'prox' }); c.command('plano26', { action: 'prox' }); assert.equal(c.publicState('plano26').live.foco, 5);
  c.command('plano26', { action: 'prox' }); assert.equal(c.publicState('plano26').live.foco, 0, 'depois da última parte, volta a mostrar tudo'); assert.throws(() => c.command('plano26', { action: 'x' }), /inválido/);
  c.setConfig({ plano26: { p1: { t: 'Crescimento', itens: [{ t: 'Loja perfeita', d: 'EDDGIE' }, { t: '', d: 'sem título sai' }] } } });
  assert.equal(c.publicState('plano26').p1.t, 'Crescimento'); assert.equal(c.publicState('plano26').p1.itens.length, 1); assert.equal(c.publicState('plano26').p1.s, 'Excellence in Frontline Execution · CSP & CD Tooling', 'o que não foi enviado fica'); assert.equal(c.publicState('plano26').p2.itens.length, 5);
  assert.throws(() => c.setConfig({ plano26: { base: { itens: [] } } }), /pelo menos um item/); c.resetConfig('plano26');
  // capa do bloco Jornada 2026: o nome do bloco e quem conduz a Jornada 2026 (vem antes da Estratégia 2026 e do almanaque)
  const cj = c.publicState('capajornada'); assert.equal(cj.titulo, '2026 Journey'); assert.equal(cj.quem, 'Claudia Meira & Fermín Grandas'); assert.deepEqual(c.hosts('capajornada'), ['Claudia Meira', 'Fermín Grandas']); assert.equal(cj.ato.n, 'ACT II');
  assert.throws(() => c.command('capajornada', { action: 'x' }), /não tem comandos/);
  // o roteiro da viagem (slide 2 do PPT do Sucesso): abre o bloco, com quem conduz o Sucesso
  const sc = c.publicState('sucessocapa'); assert.equal(sc.titulo, 'Back to *Success*'); assert.equal(sc.quem, 'Lucas Barbosa, Giovana Romão & Maria Eduarda'); assert.deepEqual(c.hosts('sucessocapa'), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']); assert.equal(sc.paradas, undefined, 'a capa só tem o título e quem apresenta');
  const cs = c.publicState('capasucesso'); assert.equal(cs.titulo, 'The *journey* plan'); assert.equal(cs.quem, 'Lucas Barbosa, Giovana Romão & Maria Eduarda'); assert.deepEqual(c.hosts('capasucesso'), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']);
  assert.deepEqual(cs.paradas.map(p => `${p.quando} ${p.tag}`), ['TODAY DEFINE', '2026 LOOK BACK', '2026 SHARE', '2027 LOOK AHEAD', 'FUTURE REFLECT']);
  for (const p of cs.paradas) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'sucesso', p.ic + '.png')), `ícone ${p.ic}`);
  assert.throws(() => c.command('capasucesso', { action: 'x' }), /não tem comandos/);
  assert.throws(() => c.setConfig({ capasucesso: { paradas: [] } }), /pelo menos uma parada/);
  // encerramento do Sucesso: slides 7 e 8 → vídeo de abertura → nuvem com avanço manual → vídeo de encerramento → "Obrigado(a)!"
  {
    const sf = () => c.publicState('sucfim');
    let x = sf(); assert.equal(x.live.fase, 'slide7'); assert.equal(x.cards.length, 3); assert.equal(x.quem, 'Lucas Barbosa, Giovana Romão & Maria Eduarda'); assert.equal(x.ato.n, 'ACT IV');
    assert.equal(x.titulo, 'Today we started with one question: what does success mean to you?'); assert.equal(x.obrigado, 'Thank you! Destination: 2027');
    for (const f of ['videoAbertura', 'videoFinal']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', x[f])), `${f}: o vídeo está no app`);
    c.command('sucfim', { action: 'prox' }); assert.equal(sf().live.fase, 'slide8');
    c.command('sucfim', { action: 'prox' }); assert.equal(sf().live.fase, 'video1');
    c.command('sucfim', { action: 'videoFim', fase: 'video2' }); assert.equal(sf().live.fase, 'video1', 'o aviso de outro vídeo não muda nada');
    const playbackAt = sf().live.at;
    c.command('sucfim', { action: 'video', fase: 'video1', on: false }); assert.equal(sf().live.paused, true);
    c.command('sucfim', { action: 'videoFim', fase: 'video1', at: playbackAt }); assert.equal(sf().live.fase, 'video1');
    c.command('sucfim', { action: 'video', fase: 'video1', on: true }); assert.equal(sf().live.paused, false); assert.equal(sf().live.at, playbackAt, 'retomar mantém a mesma reprodução');
    c.command('sucfim', { action: 'videoFim', fase: 'video1', at: playbackAt - 1 }); assert.equal(sf().live.fase, 'video1', 'ignora o fim de uma reprodução anterior');
    c.command('sucfim', { action: 'videoFim', fase: 'video1', at: playbackAt }); x = sf();
    assert.equal(x.live.fase, 'nuvem', 'o primeiro vídeo abre a nuvem');
    assert.equal(x.live.ate, undefined);
    assert.throws(() => c.command('sucfim', { action: 'video', on: true }), /Coloque o vídeo no ar/);
    c.command('sucfim', { action: 'ant' }); assert.equal(sf().live.fase, 'video1');
    assert.throws(() => c.command('sucfim', { action: 'fase', fase: 'x' }), /Fase inválida/);
    c.command('sucfim', { action: 'fase', fase: 'video2' });
    assert.equal(c.command('sucfim', { action: 'videoFim', fase: 'video2' }), true, 'o vídeo de encerramento acabou: o servidor leva o roteiro para o próximo passo');
    assert.equal(sf().live.fase, 'video2', 'não há mais a tela final (Thank you)');
    c.command('sucfim', { action: 'prox' }); assert.equal(sf().live.fase, 'video2', 'o vídeo de encerramento é a última fase');
    c.enter('sucfim'); assert.equal(sf().live.fase, 'slide7', 'entrar no ar começa pelo slide 7');
    assert.throws(() => c.setConfig({ sucfim: { videoFinal: 'javascript:alert(1)' } }), /endereço do vídeo/);
    c.resetConfig('sucfim'); c.resetKind('sucfim'); assert.equal(sf().live.fase, 'slide7');
  }
  // intervalo: o alerta de volta (dispara sozinho quando o cronômetro zera; o Doc pode disparar e silenciar na mão)
  iv = c.publicState('intervalo'); assert.equal(iv.live.alerta, null); assert.equal(iv.alertaTitulo, 'Emergency alert'); assert.ok(iv.alertaTexto && iv.alertaOrigem);
  const notes = []; c.onChange(n => { if (n) notes.push(n); });
  c.command('intervalo', { action: 'alerta' }); assert.ok(c.publicState('intervalo').live.alerta > 0); assert.match(notes[notes.length - 1].title, /Emergency alert/);
  c.command('intervalo', { action: 'silenciar' }); assert.equal(c.publicState('intervalo').live.alerta, null);
  c.command('intervalo', { action: 'alerta' }); c.command('intervalo', { action: 'start', min: 1 }); assert.equal(c.publicState('intervalo').live.alerta, null, 'começar o intervalo de novo tira o alerta');
  c.command('intervalo', { action: 'alerta' }); c.enter('intervalo'); assert.equal(c.publicState('intervalo').live.alerta, null, 'um alerta antigo não volta ao entrar no passo'); c.command('intervalo', { action: 'reset' });
  // conteúdo guardado em português (versões 1 e 2): os textos passam para o inglês uma vez; fica só o que não depende do idioma
  const old = kvGet('cenas'); old.v = 1; old.config.agenda.itens = [{ ato: 2, t: 'Como a IA nos ajudou em 2026', d: 'antigo', min: 15 }]; old.config.agenda.inicio = '09:00'; old.config.visao.quem = 'Outra pessoa'; old.config.intervalo.min = 22;
  old.config.anfitrioes = { ...old.config.anfitrioes, visao: ['Pessoa Um', 'Pessoa Dois'] }; old.config.boasvindas.frase = 'Frase antiga em português'; old.config.reconhecimento.carga = 'ambos'; kvSet('cenas', old);
  const up = createCenas(), ucfg = up.adminState().config;
  assert.equal(ucfg.agenda.itens.length, 11); assert.equal(ucfg.agenda.itens[4].t, 'How AI Helped Us'); assert.equal(ucfg.agenda.inicio, '09:00', 'o início da agenda fica'); assert.equal(ucfg.visao.titulo, '2027 Vision'); assert.equal(ucfg.nuvem.perguntas.length, 1); assert.equal(ucfg.plano26.p3.t, 'Net Productivity'); assert.match(ucfg.boasvindas.frase, /^Close 2026/);
  assert.equal(ucfg.intervalo.min, 22, 'a duração do intervalo fica'); assert.equal(ucfg.reconhecimento.carga, 'nenhum', 'v5: a etapa dos aplausos sai da cerimônia'); assert.deepEqual(up.hosts('visao'), ['Pessoa Um', 'Pessoa Dois'], 'quem conduz cada bloco fica');
  assert.deepEqual(up.hosts('connections'), ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes']);
  up.setConfig({ intervalo: { min: 15 } }); assert.equal(kvGet('cenas').v, 28, 'depois de atualizado, não volta a mexer');
  // v23 e v25: o conteúdo salvo com dois stakeholders ganha o terceiro (Renato), a quarta (Gabriela) e o quinto (Marcos); quem já está, e o que foi editado, fica
  { const o = kvGet('cenas'); o.v = 22; o.config.reconhecimento.vozes = [{ nome: 'Gustavo Niemxeski', cargo: 'Diretor', area: 'Tax', video: '/videos/stakeholder-gustavo.mp4', foto: '' }, { nome: 'Betania Gattai', cargo: 'Manager', area: 'Consumer SAC', video: '/videos/stakeholder-bettania.mp4', foto: '' }]; kvSet('cenas', o);
    const V = createCenas().adminState().config.reconhecimento.vozes;
    assert.deepEqual(V.map(x => [x.nome, x.cargo, x.area]), [['Gustavo Niemxeski', 'Diretor', 'Tax'], ['Marcos Alves', 'Manager', 'Ecommerce'], ['Renato Shayeb', 'Director', 'Logistics'], ['Gabriela Umada', 'Manager', 'CMI'], ['Betania Gattai', 'Manager', 'Consumer SAC']], 'v27: na ordem Gustavo, Marcos, Renato, Gabriela e Betania');
    assert.equal(V[2].video, '/videos/stakeholder-renato.mp4'); assert.equal(V[2].foto, '/img/stakeholders/renato.jpg'); assert.equal(V[3].video, '/videos/stakeholder-gabriela.mp4'); assert.equal(V[3].foto, '/img/stakeholders/gabriela.jpg');
    const o2 = kvGet('cenas'); o2.v = 22; kvSet('cenas', o2); assert.equal(createCenas().adminState().config.reconhecimento.vozes.length, 5, 'não entram duas vezes');
    // quem já tinha o Renato (v24) ganha a Gabriela e o Marcos
    const o3 = kvGet('cenas'); o3.v = 24; o3.config.reconhecimento.vozes = [V[0], V[4], V[2]]; kvSet('cenas', o3);
    assert.deepEqual(createCenas().adminState().config.reconhecimento.vozes.map(x => x.nome), ['Gustavo Niemxeski', 'Marcos Alves', 'Renato Shayeb', 'Gabriela Umada', 'Betania Gattai']); }
  { // v26: os prêmios do HTML "reconhecimento-2026" (dois vencedores, bonequinhos e vídeos) e os estagiários; os stakeholders guardados ficam
    const o = kvGet('cenas'); o.v = 25; o.config.reconhecimento.premios = [{ ic: 'i', n: 'Velho', k: 'X', porque: '', criterios: [], indicados: [{ nome: 'A', projeto: '' }, { nome: 'B', projeto: '' }], vencedor: 2, citacao: 'c' }];
    delete o.config.reconhecimento.estagiarios; o.config.reconhecimento.exemplo = true; o.config.reconhecimento.vozes = [{ nome: 'Só eu', cargo: 'X', area: 'Y', video: '', foto: '' }];
    o.state.reconhecimento = { ...o.state.reconhecimento, fase: 'cerimonia', premio: 0, passo: 'vencedor', feitos: [0] }; kvSet('cenas', o);
    const R = createCenas(), cfg = R.adminState().config.reconhecimento;
    assert.deepEqual(cfg.premios.map(p => p.vencedores), [[2, 4], [1, 3], [3, 1], [4, 2]]); assert.equal(cfg.exemplo, false); assert.equal(cfg.estagiarios.pessoas.length, 10);
    assert.deepEqual(cfg.vozes.map(x => x.nome), ['Só eu'], 'os stakeholders guardados no app ficam'); assert.equal(R.publicState('reconhecimento').live.fase, 'intro', 'a cerimônia recomeça'); assert.deepEqual(R.adminState().state.reconhecimento.feitos, []); }
  // v25: os créditos guardados ganham o vídeo da tela multimídia do DeLorean; o resto dos créditos fica como estava
  { const o = kvGet('cenas'); o.v = 24; delete o.config.creditos.video; delete o.config.creditos.videoTitulo; o.config.creditos.fim = 'Valeu'; kvSet('cenas', o);
    const cr = createCenas().adminState().config.creditos; assert.equal(cr.video, '/videos/wrapped.mp4'); assert.equal(cr.videoTitulo, 'CDIO Wrapped 2026'); assert.equal(cr.fim, 'Valeu');
    const o2 = kvGet('cenas'); o2.v = 24; o2.config.creditos.video = ''; o2.config.creditos.fim = 'Thank you'; kvSet('cenas', o2); assert.equal(createCenas().adminState().config.creditos.video, '', 'quem tirou o vídeo de propósito continua sem'); createCenas().setConfig({ creditos: { video: '/videos/wrapped.mp4' } }); }
  // v17: o almanaque guardado no formato antigo (por BU) dá lugar ao bloco v4 (por departamento); os filtros por BU saem
  { const o = kvGet('cenas'); o.v = 17; o.config.almanaque = { titulo: 'Antigo', itens: [{ m: 0, k: 'E', bu: 'HC', v: 0, t: 'Davos' }] }; o.state.almanaque.off = ['HC']; kvSet('cenas', o);
    const u17 = createCenas(), a17 = u17.publicState('almanaque'); assert.equal(a17.itens.length, 93); assert.equal(a17.titulo, 'Our 2026 *almanac*'); assert.deepEqual(a17.live.off, []); }
  assert.deepEqual(ucfg.agenda.itens.map(x => x.ref).slice(-3), ['sucesso', 'visao', 'closing'], 'o Sucesso vem antes da Visão 2027 (e o item 88 MPH vira o encerramento)');
  // Uma agenda já salva ganha UniVoice sem alterar as demais linhas. A edição preserva a associação com o roteiro.
  const current = kvGet('cenas');
  const v9 = structuredClone(current);
  v9.v = 9;
  v9.config.agenda.itens = v9.config.agenda.itens.filter(x => x.ref !== 'univoice');
  v9.config.agenda.itens.find(x => x.ref === 'ia26').d += ' · UniVoice 2026';
  kvSet('cenas', v9);
  const migrated = createCenas();
  const items = migrated.config().agenda.itens;
  assert.deepEqual(items.map(x => x.ref).slice(4, 7), ['ia26', 'univoice', 'reconhecimento']);
  assert.deepEqual(items.filter(x => x.ref !== 'univoice'), current.config.agenda.itens.filter(x => x.ref !== 'univoice'));
  migrated.setConfig({ agenda: { itens: items.map(({ ato, t, d }) => ({ ato, t, d })) } });
  assert.deepEqual(createCenas().config().agenda.itens, items);
  const v10 = structuredClone(current);
  v10.v = 10;
  v10.config.ia26.videos = { aura: '', herm: '/videos/hermes.mp4', comm: 'https://exemplo.com/community.mp4', radar: '' };
  v10.state.ia26.vistos = [0, 1, 2];
  kvSet('cenas', v10);
  const aiMigrated = createCenas().publicState('ia26');
  assert.deepEqual(aiMigrated.videos, AI_VIDEOS);
  assert.deepEqual(aiMigrated.live.vistos, [0]);
  const v11 = structuredClone(current);
  v11.v = 11;
  v11.config.ia26.videos = { aura: '/videos/aura-custom.mp4', raiz: '/videos/raiz.mp4', comm: '', radar: '' };
  v11.state.ia26.vistos = [0, 1, 2, 3];
  kvSet('cenas', v11);
  const withNewVideos = createCenas().publicState('ia26');
  assert.deepEqual(withNewVideos.videos, { ...AI_VIDEOS, aura: '/videos/aura-custom.mp4', raiz: '/videos/raiz.mp4' });
  assert.deepEqual(withNewVideos.live.vistos, [0, 3]);
  const v12 = structuredClone(current);
  v12.v = 12;
  v12.state.ia26 = { slide: 4, caso: 3, vistos: [1, 3], paused: true };
  v12.config.ia26.videos.raiz = '/videos/case-raiz.mp4';
  kvSet('cenas', v12);
  const v13 = createCenas().publicState('ia26');
  assert.equal(v13.slides[v13.live.slide].tipo, 'habito');
  assert.deepEqual(v13.live.vistos.map(i => v13.casos[i].id), ['raiz', 'radar']);
  assert.equal(v13.videos.raiz, '/videos/case-raiz.mp4');
  assert.equal(v13.live.caso, -1);
  assert.equal(v13.live.paused, false);
  kvSet('cenas', current);
  // conteúdo guardado na versão 3: o Aldo Medina sai dos líderes da Estratégia 2026 (o resto do que foi escrito fica)
  const v3 = kvGet('cenas'); v3.v = 3; v3.config.plano26.lideres = [{ nome: 'Claudia Meira', papel: 'CDIO BPC LATAM' }, { nome: 'Aldo Medina', papel: 'CDIO Foods LATAM' }, { nome: 'Outra Pessoa', papel: 'Convidada' }]; v3.config.plano26.p1.t = 'Growth!'; kvSet('cenas', v3);
  const up4 = createCenas().adminState().config; assert.deepEqual(up4.plano26.lideres.map(x => x.nome), ['Claudia Meira', 'Outra Pessoa']); assert.equal(up4.plano26.p1.t, 'Growth!');
  // versão 4 com os aplausos ligados: passa para "sem aplausos" uma vez; escolhido de novo depois disso, fica
  const v4 = kvGet('cenas'); v4.v = 4; v4.config.reconhecimento.carga = 'mic'; kvSet('cenas', v4);
  const up5 = createCenas(); assert.equal(up5.adminState().config.reconhecimento.carga, 'nenhum'); up5.setConfig({ reconhecimento: { carga: 'mic' } }); assert.equal(createCenas().adminState().config.reconhecimento.carga, 'mic');
  // versão 6: a capa antiga do Sucesso ("De Volta para o Sucesso") vira o roteiro da viagem (slide 2 do PPT); escrito depois disso, fica
  const v6 = kvGet('cenas'); v6.v = 6; v6.config.capasucesso = { kicker: 'Frente 3', titulo: 'De Volta para o *Sucesso*', sub: 'antiga' }; kvSet('cenas', v6);
  const up7 = createCenas(); assert.equal(up7.adminState().config.capasucesso.titulo, 'The *journey* plan'); assert.equal(up7.adminState().config.capasucesso.paradas.length, 5);
  up7.setConfig({ capasucesso: { titulo: 'Nosso *roteiro*' } }); assert.equal(createCenas().adminState().config.capasucesso.titulo, 'Nosso *roteiro*');
  const v7 = kvGet('cenas'); v7.v = 7;
  Object.assign(v7.config.sucfim, { videoAbertura: '/videos/sucesso-abertura.mp4', videoFinal: '/videos/sucesso-encerramento.mp4' });
  kvSet('cenas', v7);
  const up8 = createCenas();
  assert.equal(up8.publicState('sucfim').videoAbertura, '/videos/sucesso-encerramento.mp4');
  assert.equal(up8.publicState('sucfim').videoFinal, '/videos/sucesso-abertura.mp4');
  v7.config.sucfim.videoAbertura = 'https://exemplo.com/personalizado.mp4'; kvSet('cenas', v7);
  assert.equal(createCenas().publicState('sucfim').videoAbertura, 'https://exemplo.com/personalizado.mp4');
  const v8 = kvGet('cenas'); v8.v = 8;
  v8.config.anfitrioes.reconhecimento = ['Felipe Resck', 'Claudia Meira', 'Fermín Grandas'];
  Object.assign(v8.config.sucfim, { auto: true, nuvemSeg: 5 });
  v8.state.sucfim = { fase: 'nuvem', at: Date.now(), ate: Date.now() - 1, resta: null };
  kvSet('cenas', v8);
  const up9 = createCenas();
  assert.deepEqual(up9.hosts('reconhecimento'), ['Fermín Grandas', 'Claudia Meira']);
  assert.deepEqual(up9.hosts('ia26'), ['Felipe Resck']);
  assert.equal(up9.publicState('sucfim').live.fase, 'nuvem');
  assert.equal(up9.publicState('sucfim').live.ate, undefined);
  assert.equal(up9.publicState('sucfim').nuvemSeg, undefined);
  console.log('OK · cenas: agenda, almanaque, reconhecimento (cartas viradas; aplausos e toques guardados de lado), anfitriões, intervalo, 88 MPH e conteúdo editável');
}

/* ---------------- 2) pelo servidor ---------------- */
const PORT = 4100 + Math.floor(Math.random() * 90), B = `http://localhost:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'th-cenas-'));
const env = { ...process.env, PORT: String(PORT), DATA_DIR, ADMIN_PASSWORD: 'teste' }; delete env.DB_PATH;
const srv = spawn(process.execPath, ['--no-warnings', path.join(__dirname, '..', 'server', 'index.js')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
const call = async (method, url, body, auth = true) => {
  const r = await fetch(B + url, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { 'x-admin-key': 'teste' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, json, text };
};
const waitUp = async () => { for (let i = 0; i < 50; i++) { try { await fetch(B + '/health'); return; } catch { await new Promise(r => setTimeout(r, 100)); } } throw new Error('servidor não subiu'); };

(async () => {
  try {
    await waitUp();
    const state = async () => (await call('GET', '/api/state', undefined, false)).json;
    const cena = (kind, a) => call('POST', '/api/admin/cena', { kind, ...a });
    const steps = (await call('GET', '/api/admin/overview')).json.settings.steps, id = k => steps.find(s => (s.type === 'cena' ? s.cena : s.type) === k).id, go = k => call('POST', '/api/admin/step', { id: id(k) });

    // Modo confidencial (o padrão): sem a senha mestra, a estratégia não abre e as cenas não saem do servidor
    assert.equal((await call('GET', '/api/admin/overview')).json.settings.confidencial, true);
    assert.equal((await fetch(B + '/estrategia-2027.html')).status, 403, 'confidencial: a estratégia só abre com a senha mestra');
    assert.equal((await fetch(B + '/estrategia-2027.html', { headers: { 'x-admin-key': 'teste' } })).status, 200);
    let r0 = await go('boasvindas'); assert.equal(r0.status, 200);
    let hid = await state(); assert.equal(hid.block, 'standby', 'os celulares veem "olhos no telão"'); assert.equal(hid.cena, null); assert.equal(hid.step.type, 'standby'); assert.equal(hid.step.cena, null); assert.deepEqual(hid.hosts, []);
    assert.ok(!JSON.stringify(hid).includes('Monserrat'), 'nada do conteúdo da cena vaza'); assert.equal((await call('GET', '/api/state')).json.cena.kind, 'boasvindas', 'com a senha mestra, a cena chega inteira');
    r0 = await go('plano26'); hid = await state(); assert.equal(hid.block, 'standby'); assert.ok(!JSON.stringify(hid).includes('Desire at Scale'), 'a Estratégia 2026 também é confidencial');
    r0 = await go('univoice'); assert.equal(r0.status, 200); assert.equal((await state()).cena, null);
    const uv = (await call('GET', '/api/state')).json;
    assert.equal(uv.step.transition, false);
    assert.equal(uv.cena.live.resultados, false);
    assert.deepEqual(uv.cena.hosts.map(h => h.nome), ['Luciano Barbosa']);
    assert.deepEqual(uv.cena.metrics.map(x => x.value), ['79%', '67%', '65%']);
    assert.equal((await call('POST', '/api/admin/cena', { kind: 'univoice', action: 'resultados', on: true })).status, 200);
    assert.equal((await call('GET', '/api/state')).json.cena.live.resultados, true);
    assert.equal((await state()).cena, null);
    r0 = await go('visao'); hid = await state(); assert.equal(hid.block, 'standby'); assert.equal(hid.cena, null);
    await go('univoice'); assert.equal((await call('GET', '/api/state')).json.cena.live.resultados, false, 'ao voltar ao bloco, entra pela capa');
    // o encerramento não esconde os celulares (é o formulário de feedback), mas os créditos continuam guardados
    r0 = await go('closing'); hid = await state(); assert.equal(hid.block, 'closing'); assert.equal(hid.feedback.open, true); assert.equal(hid.creditos, null, 'os créditos também são conteúdo do townhall');
    // nuvem de palavras, intervalo e a capa do Sucesso não contam nada do townhall: chegam a todos mesmo no modo confidencial
    r0 = await go('nuvem'); hid = await state(); assert.equal(hid.block, 'cena'); assert.equal(hid.cena.kind, 'nuvem'); assert.equal(hid.cena.perguntas.length, 1); assert.equal(hid.words.open, true); assert.equal(hid.step.cena, 'nuvem');
    r0 = await go('intervalo'); hid = await state(); assert.equal(hid.cena.kind, 'intervalo'); assert.equal(hid.cena.alertaTitulo, 'Emergency alert');
    r0 = await go('sucessocapa'); hid = await state(); assert.equal(hid.cena.kind, 'sucessocapa'); assert.deepEqual(hid.hosts.map(h => h.nome), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']); assert.equal(hid.step.transition, true, 'a capa do Sucesso entra com a transição');
    r0 = await go('capasucesso'); hid = await state(); assert.equal(hid.cena.kind, 'capasucesso'); assert.deepEqual(hid.hosts.map(h => h.nome), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']); assert.equal(hid.step.transition, false, 'o roteiro da viagem entra direto, depois da capa');
    r0 = await go('sucfim'); hid = await state(); assert.equal(hid.cena.kind, 'sucfim', 'o encerramento do Sucesso também chega a todos'); assert.equal(hid.step.transition, false, 'e entra direto, depois da dinâmica 4'); assert.equal(hid.cena.live.fase, 'slide7');
    r0 = await go('connections'); hid = await state(); assert.equal(hid.block, 'connections', 'as dinâmicas não são confidenciais'); assert.equal(hid.hosts.length, 3);
    r0 = await go('checkin');
    // No dia do evento o Doc libera: daqui em diante todo mundo recebe as cenas (é o que o resto deste teste confere)
    r0 = await call('POST', '/api/admin/action', { type: 'settings', settings: { confidencial: false } }); assert.equal(r0.status, 200);

    // a estratégia 2027 é servida exatamente como foi enviada
    const strat = await fetch(B + '/estrategia-2027.html'), bytes = Buffer.from(await strat.arrayBuffer());
    assert.equal(strat.status, 200); assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), STRATEGY_SHA256, 'o arquivo da estratégia não pode ser alterado');
    assert.match(bytes.toString('utf8', 0, 600), /CDIO LATAM 2027 Strategy/);

    // check-in: o nome do evento e os circuitos de tempo; nenhuma cena no ar
    let st = await state(); assert.equal(st.block, 'welcome'); assert.equal(st.cena, null); assert.equal(st.evento.titulo, 'CDIO HC + BPC'); assert.equal(st.event.name, 'CDIO HC + BPC · Townhall 2026'); assert.equal(st.creditos, null);
    let r = await call('POST', '/api/admin/cena', { kind: 'mph', action: 'go' }, false); assert.equal(r.status, 401);
    r = await cena('mph', { action: 'go' }); assert.equal(r.status, 409, 'a cena precisa estar no ar');

    // plano de voo: o passo no ar marca a agenda
    r = await go('agenda'); assert.equal(r.status, 200); st = await state();
    assert.equal(st.block, 'cena'); assert.equal(st.cena.kind, 'agenda'); assert.equal(st.step.cena, 'agenda'); assert.equal(st.cena.itens[1].estado, 'agora', 'o plano de voo vem depois das boas-vindas'); assert.equal(st.audio.mode, 'off');
    assert.equal(st.step.transition, true, 'o plano de voo entra com a transição do filme'); assert.deepEqual(st.hosts, [], 'a agenda não tem anfitrião'); assert.deepEqual(st.cena.hosts, []);
    // roteiro padrão (* = entra com a transição do filme): a capa da Jornada 2026 abre o bloco; a Estratégia 2026 e o almanaque entram direto; a Visão 2027 e a
    // capa do Sucesso entram com transição (o roteiro da viagem vem logo depois, direto); boas-vindas, nuvem de palavras, reconhecimento, intervalo, as dinâmicas do Sucesso, o Doc, 88 MPH e os créditos entram direto
    assert.deepEqual(steps.map(x => (x.cena || x.activity || x.type) + (x.transition === false ? '' : '*')), ['checkin*', 'abertura', 'nuvem', 'boasvindas', 'agenda*', 'connections*', 'capajornada*', 'plano26', 'almanaque', 'ia26*', 'univoice', 'reconhecimento', 'intervalo', 'sucessocapa*', 'capasucesso', 'd1', 'd2', 'd3', 'd4', 'sucfim', 'visao*', 'encerramento*', 'closing']);
    // vídeo de abertura: entra direto e já tocando; os comandos são do Doc
    r = await go('abertura'); st = await state(); assert.equal(st.cena.kind, 'abertura'); assert.equal(st.step.transition, false); assert.equal(st.cena.live.play, true); assert.equal(st.cena.name, 'Opening video');
    r = await cena('abertura', { action: 'play', on: false }); assert.equal((await state()).cena.live.play, false); r = await cena('abertura', { action: 'fim' }); assert.equal((await state()).cena.live.fim, true);
    r = await go('boasvindas'); st = await state(); assert.equal(st.step.transition, false);
    // quem conduz: nomes e fotos no estado público (Conexões, e a cena leva os seus)
    r = await go('connections'); st = await state(); assert.deepEqual(st.hosts.map(h => h.nome), ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes']); assert.ok(st.hosts.every(h => 'foto' in h)); assert.equal(st.step.transition, true);
    assert.deepEqual(st.especial.pessoas.map(p => p.nome), ['Vinicius Santos']); assert.match(st.especial.nota, /organize/); // participação especial, só nas Conexões
    // How AI Helped Us: um slide por vez; as notas de quem apresenta não saem do servidor
    r = await go('ia26'); st = await state(); assert.equal(st.cena.kind, 'ia26'); assert.deepEqual(st.hosts.map(h => h.nome), ['Felipe Resck']); assert.equal(st.especial, undefined);
    // As cinco paradas do roteiro e da linha do tempo.
    assert.deepEqual(st.cena.slides.map(x => x.tipo), ['pergunta', 'spectrum', 'jornada', 'habito', 'cadeia', 'casos']);
    assert.deepEqual(st.cena.cadeia.cards.map(x => x.quem), ['Mari Dellamea', 'Pedro Teixeira', 'Amanda Papucci', 'Italo', 'Duda', 'Jesus', 'Jesus', 'Jesus']);
    assert.ok(st.cena.cadeia.cards.every(x => Array.isArray(x.fotos)), 'cada projeto de Value Creation traz a foto de quem fez'); assert.equal(st.cena.slides[0].titulo, 'How AI Helped Us in 2026?');
    assert.equal(st.cena.live.slide, 0); assert.equal(st.step.transition, true); assert.ok(!JSON.stringify(st.cena).includes('Pause on the question'), 'a nota de quem apresenta fica só no painel');
    assert.deepEqual(st.cena.capitulos.map(x => x.t), ['Setting the dial', 'Reset & foundations', 'Rules of the road', 'Scale & build', 'From pilots to a portfolio']);
    assert.deepEqual(st.cena.casos.map(x => x.nome), ['AURA', 'Community AI', 'Radar OMO', 'Da Raiz ao Share']); assert.equal(st.cena.casos[0].kpis[0][0], '43.8h');
    assert.deepEqual(st.cena.casos[3].kpis.map(([value]) => value), ['529', '131', '8 weeks', '~R$88k']);
    assert.deepEqual(st.cena.videos, AI_VIDEOS);
    for (const videoPath of Object.values(AI_VIDEOS).filter(Boolean)) {
      const video = await fetch(B + videoPath, { headers: { range: 'bytes=0-63' } });
      assert.equal(video.status, 206, videoPath);
      assert.match(video.headers.get('content-type'), /video\/mp4/);
      assert.equal((await video.arrayBuffer()).byteLength, 64);
    }
    assert.equal(st.cena.habito.bigs[0][1], '4,805'); assert.equal(st.cena.destino, undefined);
    r = await cena('ia26', { action: 'prox' }); assert.equal((await state()).cena.live.slide, 1, 'o AI spectrum (memes) vem depois da pergunta'); assert.equal((await state()).cena.slides[1].tipo, 'spectrum');
    r = await cena('ia26', { action: 'prox' }); r = await cena('ia26', { action: 'prox' }); assert.equal((await state()).cena.live.slide, 3, 'Daily Habit vem depois da jornada');
    r = await cena('ia26', { action: 'prox' }); r = await cena('ia26', { action: 'prox' }); assert.equal((await state()).cena.live.slide, 5, 'AI in Action vem depois de Value Creation');
    r = await cena('ia26', { action: 'slide', n: 99 }); assert.equal((await state()).cena.live.slide, 5, 'o último slide é AI in Action');
    r = await cena('ia26', { action: 'ant' }); assert.equal((await state()).cena.live.slide, 4);
    // o AI Framework abre por cima da jornada; "voltar" primeiro fecha o que está aberto
    r = await cena('ia26', { action: 'fw', on: true }); let lv = (await state()).cena.live; assert.equal(lv.slide, 2, 'o framework leva para a jornada'); assert.equal(lv.fw, true); assert.equal(lv.fwVisto, true);
    r = await cena('ia26', { action: 'ant' }); lv = (await state()).cena.live; assert.equal(lv.fw, false); assert.equal(lv.slide, 2);
    // O fim do vídeo fecha a reprodução e marca o caso como visto.
    r = await cena('ia26', { action: 'caso', n: 1 }); lv = (await state()).cena.live; assert.equal(lv.slide, 5, 'abrir um caso leva para o slide dos casos'); assert.equal(lv.caso, 1);
    for (const on of [false, true]) {
      r = await cena('ia26', { action: 'video', n: 1, on }); assert.equal(r.status, 200);
      lv = (await state()).cena.live; assert.equal(lv.caso, 1); assert.equal(lv.paused, !on);
    }
    r = await cena('ia26', { action: 'visto' }); lv = (await state()).cena.live; assert.equal(lv.caso, -1); assert.deepEqual(lv.vistos, [1]);
    r = await cena('ia26', { action: 'caso', n: 2 }); r = await cena('ia26', { action: 'ant' }); lv = (await state()).cena.live; assert.equal(lv.caso, -1, '"voltar" fecha o caso aberto'); assert.equal(lv.slide, 5); assert.deepEqual(lv.vistos, [1]);
    r = await cena('ia26', { action: 'rever', n: 1 }); assert.deepEqual((await state()).cena.live.vistos, []);
    // A foto da apresentação ao vivo é enviada no painel e fica sob o modo confidencial.
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Sm0AAAAASUVORK5CYII=', 'base64');
    const uploadPhoto = (body, headers) => fetch(B + '/api/admin/cena/raiz-photo', { method: 'POST', headers: { 'Content-Type': 'image/png', ...headers }, body });
    const master = { 'x-admin-key': 'teste' };
    const defaultPhoto = await fetch(B + (await state()).cena.raizPhoto);
    assert.equal(defaultPhoto.status, 200);
    assert.equal(defaultPhoto.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(Buffer.from(await defaultPhoto.arrayBuffer()), fs.readFileSync(path.join(__dirname, '..', 'server', 'seed', 'foto-raiz.jpeg')));
    assert.equal((await uploadPhoto(png)).status, 401);
    assert.equal((await uploadPhoto('arquivo inválido', master)).status, 415);
    const uploaded = await uploadPhoto(png, master);
    assert.equal(uploaded.status, 200);
    const { raizPhoto } = await uploaded.json();
    assert.equal((await state()).cena.raizPhoto, raizPhoto);
    assert.equal((await call('GET', '/api/admin/overview')).json.cenas.raizPhoto, raizPhoto);
    const image = await fetch(B + raizPhoto);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
    await call('POST', '/api/admin/action', { type: 'settings', settings: { confidencial: true } });
    assert.equal((await fetch(B + raizPhoto)).status, 404);
    assert.equal((await fetch(B + raizPhoto, { headers: master })).status, 200);
    await call('POST', '/api/admin/action', { type: 'settings', settings: { confidencial: false } });
    await cena('ia26', { action: 'caso', n: 3 });
    assert.equal((await cena('ia26', { action: 'video', n: 3, on: true })).status, 409);
    await cena('ia26', { action: 'visto' }); assert.deepEqual((await state()).cena.live.vistos, [3]);
    r = await cena('ia26', { action: 'x' }); assert.equal(r.status, 400);
    assert.match((await call('GET', '/api/admin/overview')).json.cenas.config.ia26.slides[0].nota, /Pause on the question/, 'o painel recebe as notas');
    r = await call('POST', '/api/admin/cena', { action: 'config', config: { ia26: { videos: { aura: 'ftp://x' } } } }); assert.equal(r.status, 400);
    r = await call('POST', '/api/admin/cena', { action: 'config', config: { ia26: { videos: { aura: 'https://exemplo.com/aura.mp4', radar: '/videos/radar.mp4' } } } }); assert.equal(r.status, 200);
    assert.deepEqual((await state()).cena.videos, { ...AI_VIDEOS, aura: 'https://exemplo.com/aura.mp4', radar: '/videos/radar.mp4' });
    r = await go('almanaque'); r = await go('ia26'); lv = (await state()).cena.live; assert.deepEqual([lv.slide, lv.fw, lv.fwVisto, lv.caso, lv.vistos], [0, false, false, -1, []], 'o bloco recomeça pela pergunta');
    r = await go('almanaque'); st = await state(); assert.equal(st.cena.kind, 'almanaque'); assert.equal(st.cena.ato.n, 'ACT II'); assert.equal(st.cena.live.mes, 11, 'o almanaque entra em dezembro');
    assert.equal((await fetch(B + raizPhoto)).status, 404, 'o público recebe a foto durante o bloco');
    assert.deepEqual(st.cena.hosts.map(h => h.nome), ['Claudia Meira', 'Fermín Grandas']); assert.equal(st.cena.quem, 'Claudia Meira & Fermín Grandas');
    r = await cena('almanaque', { action: 'mes', mes: 8 }); assert.equal(r.status, 200); assert.equal((await state()).cena.live.mes, 8);
    r = await cena('reconhecimento', { action: 'fase', fase: 'premios' }); assert.equal(r.status, 409, 'comando de outra cena é recusado');

    // intervalo: a música entra; o cronômetro vai no estado público
    r = await go('intervalo'); st = await state(); assert.equal(st.audio.mode, 'spotify', 'no intervalo, o Spotify entra'); assert.equal(st.cena.live.phase, 'idle');
    await cena('intervalo', { action: 'start', min: 5 }); st = await state(); assert.equal(st.cena.live.phase, 'run'); assert.equal(st.cena.live.duration, 300);
    // Spotify: o modo de som existe (a música vem do Spotify de quem está no painel) e pode ser a música do intervalo
    r = await call('POST', '/api/admin/action', { type: 'setAudio', mode: 'spotify' }); assert.equal(r.status, 200); assert.equal((await state()).audio.mode, 'spotify');
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { spotifyClientId: 'não é um id', spotifyBreak: true } }); assert.equal((await call('GET', '/api/admin/overview')).json.settings.spotifyClientId, '');
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { spotifyClientId: '0123456789abcdef0123456789abcdef' } }); assert.equal((await call('GET', '/api/admin/overview')).json.settings.spotifyClientId, '0123456789abcdef0123456789abcdef');
    assert.ok(!JSON.stringify(await state()).includes('0123456789abcdef0123456789abcdef'), 'o Client ID só vai para o Painel do Doc');
    r = await go('visao'); r = await go('intervalo'); assert.equal((await state()).audio.mode, 'spotify', 'com "no intervalo, tocar o meu Spotify", o intervalo liga o modo Spotify');
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { spotifyBreak: false } });

    // estratégia e 88 MPH; um aviso rápido no meio não recomeça a cena
    r = await go('visao'); st = await state(); assert.equal(st.cena.src, '/estrategia-2027.html'); assert.equal(st.audio.mode, 'off'); assert.deepEqual(st.cena.hosts.map(h => h.nome), ['Claudia Meira', 'Fermín Grandas']);
    assert.equal(st.cena.live.aberta, false, 'a Visão 2027 começa pela capa do bloco'); assert.equal(st.step.transition, true, 'e entra com a transição do filme');
    r = await cena('visao', { action: 'abrir', on: true }); assert.equal(r.status, 200); assert.equal((await state()).cena.live.aberta, true, 'o Doc abre a estratégia em tela cheia');
    // o bloco Jornada 2026: capa (com a transição, quem conduz) → Estratégia 2026 (entra direto; os líderes ganham a foto) → almanaque (entra direto)
    r = await go('capajornada'); st = await state(); assert.equal(st.cena.kind, 'capajornada'); assert.equal(st.cena.titulo, '2026 Journey'); assert.deepEqual(st.cena.hosts.map(h => h.nome), ['Claudia Meira', 'Fermín Grandas']); assert.equal(st.step.transition, true);
    r = await go('plano26'); st = await state(); assert.equal(st.cena.kind, 'plano26'); assert.equal(st.cena.name, '2026 Strategy'); assert.equal(st.cena.lideres.length, 2); assert.ok(st.cena.lideres.every(x => Array.isArray(x.fotos))); assert.equal(st.step.transition, false);
    r = await cena('plano26', { action: 'foco', n: 2 }); assert.equal((await state()).cena.live.foco, 2);
    r = await go('almanaque'); st = await state(); assert.equal(st.step.transition, false, 'a Jornada 2026 entra direto depois da Estratégia 2026');
    assert.equal(st.cena.live.mes, 11, 'a viagem começa em dezembro');
    assert.equal(st.cena.live.tocando, true, 'os meses começam a passar sem comando do painel');
    await new Promise(resolve => setTimeout(resolve, 3400));
    assert.equal((await state()).cena.live.mes, 10, 'o telão passa para novembro automaticamente');
    r = await go('sucfim'); await cena('sucfim', { action: 'fase', fase: 'nuvem' }); st = await state(); assert.equal(st.cena.live.fase, 'nuvem');
    r = await call('POST', '/api/admin/action', { type: 'setMessage', message: { title: 'Aviso', body: 'x', emoji: '📣' }, show: true }); st = await state(); assert.equal(st.block, 'message'); assert.equal(st.cena, null);
    r = await cena('sucfim', { action: 'reset' }); assert.equal(r.status, 409, 'com um aviso no ar, a cena não aceita comandos');
    r = await go('sucfim'); st = await state(); assert.equal(st.cena.live.fase, 'nuvem', 'voltar do aviso não recomeça a cena');
    r = await go('agenda'); r = await go('sucfim'); st = await state(); assert.equal(st.cena.live.fase, 'slide7', 'vir de outro passo recomeça a cena');

    // Encerramento do Sucesso pelo servidor: a nuvem fica no ar até o comando de avanço.
    r = await go('sucfim'); st = await state(); assert.equal(st.cena.live.fase, 'slide7');
    r = await cena('sucfim', { action: 'fase', fase: 'nuvem' }); assert.equal(r.status, 200);
    const cloud = (await state()).cena.live;
    assert.equal(cloud.fase, 'nuvem'); assert.equal(cloud.ate, undefined);
    r = await cena('sucfim', { action: 'prox' }); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.cena.live.fase, 'video2');
    for (const on of [false, true]) {
      r = await cena('sucfim', { action: 'video', fase: 'video2', on }); assert.equal(r.status, 200);
      assert.deepEqual((await state()).cena.live, { ...st.cena.live, paused: !on });
    }
    let nv = await call('GET', '/api/cena/sucfim/nuvem', undefined, false); assert.equal(nv.status, 200); assert.equal(nv.json.authenticated, false); assert.deepEqual(nv.json.answers, [], 'as respostas só vão para o telão logado');
    nv = await call('GET', '/api/cena/sucfim/nuvem'); assert.equal(nv.json.authenticated, true); assert.ok(Array.isArray(nv.json.answers));
    for (const v of ['/videos/abertura.mp4', '/videos/sucesso-abertura.mp4', '/videos/sucesso-encerramento.mp4', '/img/sucesso/refletir.png']) { const rv = await fetch(B + v, { headers: { range: 'bytes=0-99' } }); assert.ok([200, 206].includes(rv.status), v); }
    r = await go('agenda'); r = await go('sucfim'); st = await state(); assert.equal(st.cena.live.fase, 'slide7', 'voltar ao passo recomeça pelo slide 7');

    // reconhecimento pelo servidor: o estado público não entrega o vencedor antes da hora
    r = await go('reconhecimento'); await cena('reconhecimento', { action: 'fase', fase: 'premios' }); await cena('reconhecimento', { action: 'abrir', premio: 0 });
    st = await state(); assert.equal(st.cena.premios[0].vencedor, undefined); assert.ok(!JSON.stringify(st.cena).includes('Carolina'), 'o nome do vencedor não vaza');
    const ov = (await call('GET', '/api/admin/overview')).json; assert.deepEqual(ov.cenas.config.reconhecimento.premios[0].vencedores, [2, 4], 'o Painel do Doc sabe os vencedores'); assert.equal(ov.cenas.kinds.length, 17); assert.deepEqual(ov.cenas.open, ['nuvem', 'intervalo', 'sucessocapa', 'capasucesso', 'sucfim']);
    await cena('reconhecimento', { action: 'indicados' }); await cena('reconhecimento', { action: 'raio' }); await cena('reconhecimento', { action: 'vencedor' });
    st = await state(); assert.equal(st.cena.premios[0].feito, false); assert.equal(st.cena.premios[0].indicados[st.cena.premios[0].vencedor].nome, 'Carolina Pasqualin');
    await cena('reconhecimento', { action: 'proximo' }); await cena('reconhecimento', { action: 'vencedor' });
    st = await state(); assert.equal(st.cena.premios[0].feito, true); assert.equal(st.cena.premios[0].indicados[st.cena.premios[0].vencedor].nome, 'Caio Souza');

    // conteúdo pelo painel
    r = await call('POST', '/api/admin/cena', { action: 'config', config: { evento: { titulo: 'Meu Evento' }, intervalo: { min: 20 } } }); assert.equal(r.status, 200);
    st = await state(); assert.equal(st.evento.titulo, 'Meu Evento');
    r = await call('POST', '/api/admin/cena', { action: 'config', config: { agenda: { itens: [] } } }); assert.equal(r.status, 400);
    r = await call('POST', '/api/admin/cena', { action: 'resetConfig', key: 'evento' }); assert.equal((await state()).evento.titulo, 'CDIO HC + BPC');
    r = await call('POST', '/api/admin/cena', { action: 'config', config: { anfitrioes: { reconhecimento: ['Felipe Resck', 'Claudia Meira'] } } }); assert.equal(r.status, 200);
    st = await state(); assert.deepEqual(st.cena.hosts.map(h => h.nome), ['Felipe Resck', 'Claudia Meira']); assert.equal(st.cena.quem, 'Felipe Resck & Claudia Meira');
    // as dinâmicas do Sucesso levam os anfitriões do Sucesso
    r = await call('POST', '/api/admin/step', { id: steps.find(x => x.activity === 'd1').id }); st = await state(); assert.ok(st.presentation); assert.deepEqual(st.hosts.map(h => h.nome), ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda']); assert.equal(st.step.transition, false);

    // créditos e reset do evento
    r = await go('closing'); st = await state(); assert.equal(st.block, 'closing'); assert.equal(st.creditos.blocos[0].h, 'EXECUTIVE PRODUCERS'); assert.equal(st.creditos.final.length, 5); assert.equal(st.cena, null);
    assert.equal(st.creditos.video, '/videos/wrapped.mp4', 'o vídeo da tela multimídia do DeLorean'); assert.equal(st.creditos.videoTitulo, 'CDIO Wrapped 2026');
    r = await call('POST', '/api/admin/action', { type: 'resetEvent' }); assert.equal(r.status, 200);
    const after = (await call('GET', '/api/admin/overview')).json.cenas.state; assert.deepEqual(after.reconhecimento.feitos, []); assert.equal(after.intervalo.phase, 'idle'); assert.equal(after.mph.at, null);
    // um roteiro editado aceita cada cena uma vez só e ignora cenas desconhecidas
    r = await call('POST', '/api/admin/action', { type: 'settings', settings: { steps: [{ type: 'checkin' }, { type: 'cena', cena: 'mph' }, { type: 'cena', cena: 'mph' }, { type: 'cena', cena: 'xyz' }, { type: 'cena', cena: 'agenda', transition: false }, { type: 'cena', cena: 'visao', transition: 'x' }, { type: 'cena', cena: 'ia' }, { type: 'cena', cena: 'manifesto' }] } });
    const saved = (await call('GET', '/api/admin/overview')).json.settings.steps;
    assert.deepEqual(saved.map(x => x.cena || x.type), ['checkin', 'mph', 'agenda', 'visao'], 'as cenas que saíram do app (ia, manifesto) são descartadas');
    assert.deepEqual(saved.map(x => x.transition), [undefined, undefined, false, undefined], 'cada passo guarda se entra direto (sem transição)');
    console.log('OK · cenas no servidor: roteiro em 4 atos, comandos do Doc, estratégia original, créditos e reset');
  } catch (e) {
    console.error('FALHOU:', e); process.exitCode = 1;
  } finally {
    srv.kill(); fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
})();
