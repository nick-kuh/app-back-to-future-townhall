// Motor do evento: estado do townhall (blocos), bloco de conexões (fases, timer,
// duplas, filas de perguntas, ranking e resultados), pessoas e perguntas.
const crypto = require('crypto');
const { db, kvGet, kvSet, seedIfEmpty, resetQuestions, dbEpoch } = require('./db');
const { generateRounds, planRounds, checkGroups, pairKey, LEVELS, affinity, feasible, NEUTRAL } = require('./matching');
const { loadRespostas } = require('./respostas');
const { buildQueues, ERAS, eraOfRound, CATEGORIES, catKey, catOfRound, QUESTION_MODES } = require('./queues');
const { computeResults, POINTS } = require('./results');
const { KINDS: CENA_KINDS, META: CENA_META, OPEN_KINDS } = require('./cenas');
const { createFotos } = require('./fotos');

const TOTAL_ROUNDS = 3;
// Conexões, a pedido da organização (vale na primeira vez; depois quem manda é o painel): o grupo da Argentina (com o Francisco
// Navarrete) faz as duplas só entre si. A lista de quem participa online (fora das duplas, que são presenciais) começa vazia.
// Os nomes são os da lista de pessoas.
const CONN_ARGENTINA = ['Fermin Grandas', 'Estela Tiscornia', 'Liliana Marchueta', 'Horacio Mendez', 'Maximiliano Lalla', 'Francisco Navarrete'];
const CONN_ONLINE = [];
// Conexões v2 (pedido da organização, vale uma vez): o grupo da Argentina vira o grupo de 10 (5 da Argentina × 5 do Brasil)
// com as duplas das 3 viagens já definidas. Quem participar online entra nesse grupo (e é encaixado sem quebrar as duplas
// definidas). O Nicolas Kuhnast organiza: fica fora das duplas.
const CONN_ARG_PLAN = [
  [['Fermin Grandas', 'Alexandre Soares'], ['Estela Tiscornia', 'Monserrat Diaz'], ['Liliana Marchueta', 'Carolina Pasqualin'], ['Horacio Mendez', 'Fabio Mariani'], ['Maximiliano Lalla', 'Francisco Navarrete']],
  [['Fermin Grandas', 'Monserrat Diaz'], ['Estela Tiscornia', 'Fabio Mariani'], ['Liliana Marchueta', 'Alexandre Soares'], ['Horacio Mendez', 'Francisco Navarrete'], ['Maximiliano Lalla', 'Carolina Pasqualin']],
  [['Fermin Grandas', 'Fabio Mariani'], ['Estela Tiscornia', 'Alexandre Soares'], ['Liliana Marchueta', 'Francisco Navarrete'], ['Horacio Mendez', 'Carolina Pasqualin'], ['Maximiliano Lalla', 'Monserrat Diaz']],
];
const CONN_FORA = ['Nicolas Kuhnast'];
// Conexões v3 (pedido da organização, vale uma vez): o grupo de 10 é o grupo "Online" (as conversas são por vídeo). A Argentina
// nunca faz dupla entre si: cada pessoa da Argentina só conversa com quem está online do Brasil. Quem mais ficar online entra
// nesse grupo, nas salinhas da Argentina. Ficam fora das duplas: Nicolas Kuhnast, Douglas Hamasaki e Mayara Gomes.
const CONN_ONLINE_GROUP = 'Online', CONN_ARG_SIDE = 'Argentina';
const CONN_FORA_V3 = ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes'];
// quem já se sabe que não vai ao townhall: entra como ausente (falta) — não faz check-in e fica fora de tudo; "reativar" no painel desfaz
const AUSENTES_V1 = ['Jesus Regajo'];
// v2 (pedido da organização): o Vinicius Santos também não vai
const AUSENTES_V2 = ['Vinicius Santos'];
// v3 (pedido da organização): o Bruno Theodoro vai sim (volta a estar presente, no presencial); a Mayara Tavares não vai
const PRESENTES_V3 = ['Bruno Theodoro'];
const AUSENTES_V3 = ['Mayara Tavares'];
const CONN_TROCA_V1 = ['Bruno Theodoro', 'Monserrat Diaz'];
// v3 (pedido da organização): a Monserrat sai do grupo Online (e das duplas definidas) e faz as duplas no presencial;
// o Alex Gonçalves e a Claudia Sawada já vêm como online (o app os encaixa no grupo Online)
const CONN_SAI_V2 = ['Monserrat Diaz'];
const ONLINE_V2 = ['Alex Gonçalves', 'Claudia Sawada'];
// participam de fora (online) desde o começo, além da Argentina
const ONLINE_DEFAULT = ['Francisco Navarrete'];
const BLOCKS = ['standby', 'welcome', 'message', 'connections', 'closing', 'stage', 'doc', 'cena'];
const AUDIO_MODES = ['off', 'spotify']; // a música vem só do Spotify de quem está no Painel do Doc (a música e a trilha geradas pelo app saíram)

// Roteiro do evento: a ordem dos passos que o Doc percorre no painel ("Próximo ▶").
//  checkin · stage (bloco de fala: título, tema, quem fala) · connections · sucesso (dinâmica d1..d4)
//  doc (Visão 2027: o Doc chega de 2027 e resume as respostas do Sucesso)
//  cena (uma cena do deck do townhall: plano de voo, boas-vindas, almanaque 2026, IA, reconhecimento, intervalo,
//        estratégia 2027, 88 MPH; o conteúdo e os comandos ficam em server/cenas.js)
//  message (aviso/intervalo) · standby (olhos no telão) · closing
const STEP_TYPES = ['checkin', 'stage', 'connections', 'sucesso', 'doc', 'cena', 'message', 'standby', 'closing'];
const SUCESSO_ACTS = ['d1', 'd2', 'd3', 'd4'];
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
// Roteiro padrão: a agenda do townhall (deck v18) em 4 atos. Conexões e as dinâmicas do Sucesso são os
// blocos interativos de sempre; os outros passos são as cenas do deck.
//   ATO I · Reconectar: chegada (check-in) · nuvem de palavras · vídeo de abertura · boas-vindas · plano de voo · Conexões
//   ATO II · Rebobinar 2026: capa da Jornada 2026 · Estratégia 2026 · Jornada 2026 · How AI Helped Us · UniVoice
//   ATO III · Reconhecer: Reconhecimento 2026 · intervalo
//   ATO IV · Avançar para 2027: o roteiro da viagem (slide 2) + Sucesso 01 a 04 + encerramento do Sucesso (slides 7 e 8, vídeos e
//   nuvem) · Visão 2027 (capa + estratégia) · 88 MPH · créditos e feedback
function defaultSteps() {
  const cena = k => ({ type: 'cena', cena: k });
  return [
    { type: 'checkin' },                // a porta de entrada: é por aqui que todo mundo faz o login
    cena('abertura'),                   // quando o evento começa: o vídeo de abertura
    cena('nuvem'),                      // a pergunta respondida no check-in vira a nuvem de palavras
    cena('boasvindas'),                 // boas-vindas
    cena('agenda'),                     // o plano de voo do dia
    { type: 'connections' },
    cena('capajornada'),                // capa do bloco Jornada 2026 (o nome e quem conduz)
    cena('plano26'), cena('almanaque'), // a Estratégia 2026 e, em seguida, o almanaque (de dezembro para janeiro)
    cena('ia26'),                       // How AI Helped Us
    cena('univoice'),
    cena('reconhecimento'), cena('intervalo'),
    cena('sucessocapa'),                // abre o bloco Sucesso: a capa (o título e quem apresenta)
    cena('capasucesso'),                // o roteiro da viagem (slide 2 do PPT)
    { type: 'sucesso', activity: 'd1' }, { type: 'sucesso', activity: 'd2' }, { type: 'sucesso', activity: 'd3' }, { type: 'sucesso', activity: 'd4' },
    cena('sucfim'),                     // encerramento do Sucesso: slides 7 e 8 → vídeo de abertura → nuvem com avanço manual → vídeo de encerramento
    cena('visao'),                      // depois do Sucesso: a capa do bloco e a Estratégia 2027 em tela cheia
    cena('encerramento'),               // a capa do capítulo que fecha o townhall (Claudia, Fermín e Resck)
    { type: 'closing' },                // créditos e o formulário de feedback nos celulares
  ].map((x, i) => ({ id: 'p' + (i + 1), ...x, ...(noTransition(x) ? { transition: false } : {}) }));
}
// Passos que entram direto, sem a "viagem no tempo" de transição (pedido da organização): vídeo de abertura, boas-vindas, nuvem de palavras,
// Estratégia 2026 e almanaque (a transição do bloco acontece antes, na capa da Jornada 2026), reconhecimento, intervalo, as dinâmicas do
// Sucesso (a transição acontece na capa do bloco) e o Doc, 88 MPH e os créditos. Em Preparar → Roteiro dá para ligar e desligar em cada passo.
const NO_TRANSITION_CENAS = ['abertura', 'boasvindas', 'nuvem', 'plano26', 'almanaque', 'univoice', 'reconhecimento', 'intervalo', 'capasucesso', 'sucfim', 'mph']; // (o encerramento do Sucesso continua a dinâmica 4)
function noTransition(x) { return ['sucesso', 'doc', 'closing'].includes(x.type) || (x.type === 'cena' && NO_TRANSITION_CENAS.includes(x.cena)); }
// Valida o roteiro vindo do painel: tipos conhecidos, textos com limite, ids únicos; Conexões,
// Visão 2027 e cada dinâmica do Sucesso só entram uma vez (o estado delas é um só).
function cleanSteps(list) {
  const out = [], ids = new Set(), once = new Set();
  for (const raw of (Array.isArray(list) ? list : []).slice(0, 40)) {
    if (!raw || !STEP_TYPES.includes(raw.type)) continue;
    if (raw.type === 'sucesso' && !SUCESSO_ACTS.includes(raw.activity)) continue;
    if (raw.type === 'cena' && !CENA_KINDS.includes(raw.cena)) continue;
    const unique = ['connections', 'doc'].includes(raw.type) ? raw.type : raw.type === 'sucesso' ? raw.activity : raw.type === 'cena' ? 'cena:' + raw.cena : null;
    if (unique) { if (once.has(unique)) continue; once.add(unique); }
    let id = typeof raw.id === 'string' && /^[a-z0-9]{1,16}$/i.test(raw.id) && !ids.has(raw.id) ? raw.id : null;
    while (!id || ids.has(id)) id = 'p' + crypto.randomBytes(4).toString('hex');
    ids.add(id);
    const step = { id, type: raw.type };
    if (raw.type === 'stage') { step.title = clip(raw.title, 60) || 'Bloco'; step.theme = clip(raw.theme, 200); step.speaker = clip(raw.speaker, 80); }
    if (raw.type === 'message') { step.emoji = clip(raw.emoji, 8) || '📣'; step.title = clip(raw.title, 80) || 'Aviso'; step.body = clip(raw.body, 600); }
    if (raw.type === 'sucesso') step.activity = raw.activity;
    if (raw.type === 'cena') step.cena = raw.cena;
    if (raw.transition === false) step.transition = false; // este passo entra direto, sem a transição do filme
    out.push(step);
  }
  return out;
}
// howto: depois da última viagem, a tela "como funciona o match" (o Doc libera a votação quando quiser)
const PHASES = ['idle', 'ready', 'matching', 'talk', 'roundEnd', 'howto', 'ranking', 'results'];

// Vídeos do Doc feitos no Gemini (public/videos): falando e parado/sorrindo. O telão corta entre eles ao vivo.
const DOC_TALK = ['/videos/doc-falando-4.mp4', '/videos/doc-falando-5.mp4', '/videos/doc-falando-6.mp4', '/videos/doc-falando-7.mp4', '/videos/doc-falando-1.mp4', '/videos/doc-falando-2.mp4', '/videos/doc-falando-3.mp4'].join(' ');
const DOC_IDLE = ['/videos/doc-sorrindo-1.mp4', '/videos/doc-sorrindo-2.mp4', '/videos/doc-parado.mp4'].join(' ');
const DEFAULT_SETTINGS = {
  eventName: 'CDIO HC + BPC · Townhall 2026',
  roundSeconds: 120,      // conversa de cada viagem (2 minutos)
  findSeconds: 40,        // tempo para a dupla se encontrar antes da conversa
  questionMode: 'rodada', // perguntas sorteadas: 'rodada' = uma categoria por viagem · 'mix' = as três categorias misturadas em toda viagem
  breakSeconds: 6,        // "88 MPH!" entre uma viagem e a próxima
  rankingSeconds: 120,    // avaliação fecha sozinha depois disso (ou quando todos avaliarem)
  autoFlow: true,         // viagens e avaliação avançam sozinhas
  showMutualOnScreen: false,
  showFormHints: true,
  welcomeText: 'Hang tight: the journey is about to begin.',
  closingText: 'Thank you for travelling with us. Now go grab that coffee with your connection!',
  standbyText: 'You don\'t need your phone right now.',
  steps: null,            // roteiro do evento (montado no construtor; editável em Preparar → Roteiro)
  stageText: 'All eyes on the stage.',
  stageMutes: true,       // exibir um bloco de fala desliga o som do telão
  transitions: true,      // transição do filme no telão e nos celulares ao trocar de bloco
  checkinCounts: true,    // check-in: o telão mostra quantos já entraram e quantos já responderam (o Painel do Doc vê sempre)
  transitionSeconds: 1.5, // quanto dura a transição entre blocos: até 2,5 s = o salto relâmpago (padrão); 3 a 6 s = circuitos, 88 MPH e o raio; 7 s ou mais = a sequência completa
  // Modo confidencial: o conteúdo do townhall (cenas do deck, blocos de fala, créditos e a estratégia 2027) só aparece para
  // quem entrou com a senha mestra (Painel do Doc e o telão aberto nesse navegador). Os celulares e os outros telões veem
  // "olhe para o telão". No dia do evento o Doc libera para todos (Painel do Doc → 🔒 Confidencial).
  confidencial: true,
  // Idioma do app no celular: 'pessoa' = o que cada pessoa escolhe no login (português, espanhol ou inglês) · 'en' = sempre em inglês
  // (aí a escolha vale só para as dinâmicas e para as duas perguntas da nuvem de palavras)
  appLang: 'pessoa',
  // quem não participa de cada bloco (ex.: quem coordena): faz o login e conta presença, mas fica fora das duplas, da votação ou das respostas
  skip: { connections: [], sucesso: [] },
  // Conexões: quem participa online (fora das duplas, que são presenciais) e os grupos à parte, que só formam duplas entre si
  online: [],
  // reservas do grupo online (na ordem): se faltar gente do Brasil no online, quem cobre primeiro (depois, o app escolhe sozinho)
  onlineReserves: [],
  // se faltar alguém da Argentina, quem do Brasil do grupo online volta para o presencial (na ordem), para a Argentina seguir em duplas
  onlineToPresencial: [],
  // quem talvez falte: a colinha já mostra o plano B (as salinhas sem essa pessoa)
  connMaybe: [],
  connGroups: [],         // [{ name: 'Online', ids, plan?: [viagem 1, 2, 3: [[id, id], …]], online?: true, sideA?: [ids que nunca conversam entre si], sideAName?: 'Argentina' }]
  connPlan: null,         // plano fixado para o grupo geral (Prévia das duplas → Fixar): { at, rounds: [viagem 1, 2, 3: [[id, id], …]] }
  musicUrl: '',           // opcional: arquivo de áudio próprio para "Música" (senão, toca a trilha gerada no navegador)
  ambientUrl: '',         // opcional: arquivo de áudio próprio para "Trilha sonora"
  // Visão 2027 (o Doc no telão): voz do navegador do telão lendo a fala, e um vídeo de abertura opcional
  docVoice: true,         // o telão fala o texto (voz em português do navegador)
  docVoiceName: '',       // parte do nome da voz preferida (ex.: "Antonio"); vazio = escolhe a melhor voz masculina em pt-BR
  docRate: 1,             // velocidade da fala (0,7 a 1,4)
  docVideoUrl: '/videos/doc-chegada.mp4', // vídeo da chegada do Doc (feito com IA no Gemini/Veo; vazio = chegada animada no código)
  docVideoFull: false,    // o vídeo já traz a fala completa: depois dele o telão vai direto para o jornal e o 2027
  docImageUrl: '',        // opcional: retrato do Doc feito com IA (fundo escuro), no lugar do desenho
  docIdleVideoUrl: DOC_IDLE,  // trechos do Doc parado/sorrindo, quando ele não está falando (vazio = desenho)
  docTalkVideoUrl: DOC_TALK,  // trechos do Doc falando (um ou mais), editados ao vivo enquanto a voz fala
  // fala fixa com a boca sincronizada (ex.: feita no Higgsfield/MAGI-2): o texto é exatamente o que o Doc diz no vídeo
  docOpenText: '', docOpenVideo: '',    // abertura fixa (vazio = a IA escreve e o telão usa a voz)
  docCloseText: '', docCloseVideo: '',  // encerramento fixo
  spotifyClientId: '',    // Client ID do app do Spotify (Preparar → Ajustes → Spotify); a conexão em si fica no navegador do Doc
  spotifyBreak: false,    // no intervalo, tocar o Spotify em vez da música do app
  agenda: [
    { time: '', title: 'Boas-vindas e check-in' },
    { time: '', title: 'Conexões · 3 viagens no tempo' },
    { time: '', title: 'Encerramento' },
  ],
};
const DEFAULT_MESSAGE = { title: 'Break', body: 'Back in 15 minutes.', emoji: '☕' };
// Passos do roteiro com conteúdo do townhall (confidencial até o Doc liberar): as cenas do deck e os blocos de fala. Ficam de fora
// as cenas que não contam nada do townhall (nuvem de palavras, intervalo e a capa do Sucesso) e o encerramento (só os créditos são guardados).
// Avisos das telas do townhall: em inglês, com a versão em português e em espanhol (o celular mostra no idioma que a pessoa escolheu).
// Os avisos das dinâmicas são em português, com a versão em espanhol.
const tri = (en, pt, es, extra = {}) => ({ title: en[0], body: en[1], pt: { title: pt[0], body: pt[1] }, es: { title: es[0], body: es[1] }, ...extra });
const lookNotice = (name, secret) => tri([name, 'Look at the big screen.'], [name, 'Olhe para o telão.'], [name, 'Mira la pantalla.'], { secret });
const NOTICES = {
  closing: () => tri(['End of the journey', '📱 One last thing: tell us how the Townhall was.'], ['Fim da viagem', '📱 Só mais uma coisa: conte como foi o Townhall.'], ['Fin del viaje', '📱 Una última cosa: cuéntanos cómo estuvo el Townhall.']),
  back: () => tri(['Time circuits on', 'We are back. Check your phone.'], ['Circuitos do tempo ligados', 'Voltamos. Olhe o celular.'], ['Circuitos del tiempo encendidos', 'Volvimos. Mira tu celular.']),
  nuvem: () => tri(['Word cloud', '👀 The answers are on the big screen. Not answered yet? Do it now on your phone.'], ['Nuvem de palavras', '👀 As respostas estão no telão. Ainda não respondeu? Responda agora no celular.'], ['Nube de palabras', '👀 Las respuestas están en la pantalla. ¿Aún no respondiste? Hazlo ahora en tu celular.']),
};
const confidentialStep = step => !!step && (step.type === 'stage' || (step.type === 'cena' && !OPEN_KINDS.includes(step.cena)));
// Nuvem de palavras: a resposta de cada pergunta é um texto livre curto (sem quebras de linha nem símbolos soltos, até 80 letras)
const cleanAnswer = v => String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f<>"`{}\[\]\\|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
function validateWord(value) {
  const answer = Array.isArray(value) ? value[0] : value;
  const word = typeof answer === 'string' ? cleanAnswer(answer) : '';
  if (!word) throw Object.assign(new Error('Write your answer.'), { status: 400 });
  return word;
}
// O que entra na nuvem: a resposta curta inteira (até 3 palavras) ou, se a pessoa escreveu uma frase, as palavras dela sem os conectivos
const STOP = new Set(('a o os as um uma uns umas de do da dos das e em no na nos nas com por para pra que eu me meu minha muito muita muitos muitas mais mas como estou esta está to tô é foi ser sou ao à às bem hoje chegando '
  + 'el la los las un una unos unas y del al en con que yo mi muy más mucho mucha muchos muchas pero estoy es soy lo se hoy llegando '
  + 'the an and of to in on for with i im i\'m my me is am are was very so it this that at be but a lot much many really today feel feeling arriving').split(' '));
function termsOf(answer) {
  const s = String(answer || '').replace(/[.,;:!?¡¿()“”…]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  const parts = s.split(' ');
  if (s.length <= 24 && parts.length <= 3) return [s];
  const seen = new Set(), out = [];
  for (const w of parts) { const k = w.toLocaleLowerCase('pt-BR'); if (w.length < 3 || STOP.has(k) || seen.has(k)) continue; seen.add(k); out.push(w); }
  return out.slice(0, 8);
}
const defaultConn = () => ({ phase: 'idle', round: 0, played: 0, timer: null, generatedAt: null, worstLevel: null, levels: {}, resultsAt: null, repeats: false, locked: false, reforco: [], voltou: [] });
const DEFAULT_SCREEN = { scene: 'auto', qrVisible: false };
// Visão 2027: a mensagem do Doc (gerada no servidor) e a cena no telão (play: qual parte, pausada ou não)
// lip: clipes do Doc com a boca sincronizada (server/lipsync.js), feitos para uma versão (rev) da mensagem
const defaultDoc = () => ({ status: 'idle', message: null, error: '', rev: 0, play: null, phones: false, lip: null });

const now = () => Date.now();
const iso = () => new Date().toISOString();
const bool = v => (v ? 1 : 0);
const human = (s, and = 'e') => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${and} ${s % 60} s` : ''}` : `${s} s`);
const parse = (s, fb) => { try { return s ? JSON.parse(s) : fb; } catch { return fb; } };

function normalizeWl(s) {
  const u = String(s || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!u) return '';
  if (/^(ESTAG|ESTAGIARI|ESTAGIÁRI|INTERN|TRAINEE)/.test(u)) return 'Estag';
  const m = u.match(/^WL?\s*([0-9])$/) || u.match(/^WL([0-9])/);
  if (m) return 'WL' + m[1];
  return String(s).trim();
}
const normName = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const normText = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

class Engine {
  constructor() {
    seedIfEmpty();
    // Atualização da lista pedida pela organização (vale uma vez, para bancos que já tinham a lista antiga):
    // sai Jonathan Toledo; entram Evelyn Aguiar e Renato Malvino.
    const added = []; // quem entrou na lista agora (para buscar a foto no pacote da instalação)
    if (!kvGet('peopleV2', false)) {
      const byName = name => db.prepare('SELECT id FROM people WHERE name = ?').get(name);
      const out = byName('Jonathan Toledo');
      if (out) {
        // quem já está em duplas sorteadas não pode sumir da lista: fica marcado como ausente
        if (this.allGroups().some(g => g.members.includes(out.id))) db.prepare('UPDATE people SET active = 0 WHERE id = ?').run(out.id);
        else for (const sql of ['DELETE FROM people WHERE id = ?', 'DELETE FROM person_ranks WHERE person_id = ?', 'DELETE FROM results WHERE person_id = ?', 'DELETE FROM seen WHERE person_id = ?', 'DELETE FROM photos WHERE person_id = ?']) db.prepare(sql).run(out.id);
      }
      let order = db.prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM people').get().m;
      for (const p of require('./seed/people').filter(x => ['Evelyn Aguiar', 'Renato Malvino'].includes(x.name))) {
        if (!byName(p.name)) added.push(Number(db.prepare('INSERT INTO people (name, email, wl, team, manager, area, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)').run(p.name, p.email, p.wl, p.team, p.manager, p.area, ++order).lastInsertRowid));
      }
      kvSet('peopleV2', true);
    }
    // Acerto dos dois que entraram (vale uma vez, e só se a linha ainda estiver como entrou): a Evelyn é do time
    // Consumer do BPC, com o Felipe Resck; a área do Renato é Tech Foundation, com a Claudia Meira.
    if (!kvGet('peopleV3', false)) {
      db.prepare("UPDATE people SET team = 'CDIO BPC', manager = 'Felipe Resck' WHERE name = 'Evelyn Aguiar' AND team = '' AND manager = ''").run();
      db.prepare("UPDATE people SET area = 'Tech Foundation' WHERE name = 'Renato Malvino' AND area = 'Architecture' AND team = 'Tech Found'").run();
      kvSet('peopleV3', true);
    }
    // fotos de perfil: guardadas no banco; a pasta de fotos da instalação (se houver) entra quando o banco começa vazio
    this.fotos = createFotos();
    { // fotos que acompanham a instalação: a pasta (se houver) e o pacote criptografado (aberto com FOTOS_KEY)
      const people = db.prepare('SELECT id, name FROM people').all();
      this.fotos.seedFromDir(people);
      const r = this.fotos.seedFromPack(people);
      for (const id of added) this.fotos.seedFor(id, people); // quem entrou na lista agora ganha a foto que já está no pacote
      const quiet = process.env.DB_PATH === ':memory:'; // nos testes, sem avisos
      if (r && r.locked) { if (!quiet) console.warn(`[fotos] o pacote de fotos da instalação não foi aberto: ${r.reason}. O app segue com as iniciais.`); }
      else if (r && !quiet) console.log(`[fotos] ${r.matched} fotos de perfil carregadas do pacote da instalação.`);
    }
    // respostas do questionário das Conexões que acompanham a instalação (pacote criptografado): entram para quem ainda não tem
    this.respostas = loadRespostas(this.listPeople(), process.env.DB_PATH === ':memory:' && !process.env.RESPOSTAS_TEST);
    const saved = kvGet('state', {});
    if (saved.message && saved.message.title === 'Intervalo' && saved.message.body === 'Voltamos em 15 minutos.') delete saved.message; // aviso padrão antigo
    this.state = {
      block: BLOCKS.includes(saved.block) ? saved.block : 'welcome',
      message: Object.assign({}, DEFAULT_MESSAGE, saved.message || {}),
      conn: Object.assign(defaultConn(), saved.conn || {}),
      screen: Object.assign({}, DEFAULT_SCREEN, saved.screen || {}),
      // Dinâmica do "De Volta para o Sucesso" em exibição no telão e nos celulares (null = townhall)
      presentation: saved.presentation && saved.presentation.roomId ? saved.presentation : null,
      step: typeof saved.step === 'string' ? saved.step : null,      // passo do roteiro que está no ar
      detour: saved.detour === 'message' || saved.detour === 'standby' ? saved.detour : null, // tela avulsa fora do roteiro
      returnStep: typeof saved.returnStep === 'string' ? saved.returnStep : null,           // de onde o evento saiu para uma dinâmica do Sucesso
      sucessoRoom: typeof saved.sucessoRoom === 'string' ? saved.sucessoRoom : null,        // sala das dinâmicas do Sucesso (criada sozinha)
      audio: Object.assign({ mode: 'off', volume: 60, sfx: 100, out: 'telao', beeps: true }, saved.audio || {}), // música: off | spotify · volume da música e dos efeitos · os efeitos saem do telão ou do painel · bipes do cronômetro
      drawn: saved.drawn && typeof saved.drawn === 'object' ? saved.drawn : {}, // respostas já sorteadas por dinâmica/rodada
      doc: Object.assign(defaultDoc(), saved.doc || {}),
    };
    if (this.state.doc.status === 'generating') this.state.doc.status = this.state.doc.message ? 'ready' : 'idle'; // o servidor reiniciou no meio da geração
    const lip = this.state.doc.lip;
    if (lip && lip.status === 'generating') Object.assign(lip, { status: 'error', error: 'O servidor reiniciou no meio da geração dos clipes. Gere de novo.' });
    delete this.state.conn.talk; // modelo antigo
    this.settings = Object.assign({}, DEFAULT_SETTINGS, kvGet('settings', {}));
    this.settings.skip = this.cleanSkip(this.settings.skip);
    this.settings.online = this.cleanIds(this.settings.online);
    this.settings.onlineReserves = this.cleanIds(this.settings.onlineReserves);
    this.settings.onlineToPresencial = this.cleanIds(this.settings.onlineToPresencial);
    this.settings.connMaybe = this.cleanIds(this.settings.connMaybe);
    this.settings.connGroups = this.cleanConnGroups(this.settings.connGroups);
    // Conexões (vale uma vez): o grupo da Argentina e quem participa online, achados pelo nome na lista de pessoas.
    if (!this.settings.connLocaisV1) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const people = this.listPeople(), idOf = n => { const p = people.find(x => key(x.name) === key(n)); return p ? p.id : null; };
      const ar = CONN_ARGENTINA.map(idOf).filter(Boolean), on = CONN_ONLINE.map(idOf).filter(Boolean);
      if (ar.length >= 2 && !this.settings.connGroups.length) this.settings.connGroups = this.cleanConnGroups([{ name: 'Argentina', ids: ar }]);
      if (on.length) this.settings.online = this.cleanIds([...this.settings.online, ...on]);
      this.settings.connLocaisV1 = true;
    }
    if (!this.settings.connLocaisV2) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const people = this.listPeople(), idOf = n => { const p = people.find(x => key(x.name) === key(n)); return p ? p.id : null; };
      const plan = CONN_ARG_PLAN.map(r => r.map(pair => pair.map(idOf)).filter(pair => pair.every(Boolean)));
      const ids = [...new Set(plan.flat(2))];
      if (ids.length >= 2) {
        const others = this.settings.connGroups.filter(g => g.name !== 'Argentina').map(g => ({ ...g, online: false }));
        this.settings.connGroups = this.cleanConnGroups([{ name: 'Argentina', ids, plan, online: true }, ...others]);
      }
      const fora = CONN_FORA.map(idOf).filter(Boolean);
      if (fora.length) this.settings.skip = this.cleanSkip({ ...this.settings.skip, connections: [...this.settings.skip.connections, ...fora] });
      this.settings.connLocaisV2 = true;
    }
    if (!this.settings.connLocaisV3) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const people = this.listPeople(), idOf = n => { const p = people.find(x => key(x.name) === key(n)); return p ? p.id : null; };
      const side = CONN_ARG_PLAN[0].map(pair => idOf(pair[0])).filter(Boolean);
      this.settings.connGroups = this.cleanConnGroups(this.settings.connGroups.map(g => (g.name === 'Argentina' && g.plan
        ? { ...g, name: CONN_ONLINE_GROUP, online: true, sideA: side, sideAName: CONN_ARG_SIDE } : g)));
      const fora = CONN_FORA_V3.map(idOf).filter(Boolean);
      if (fora.length) this.settings.skip = this.cleanSkip({ ...this.settings.skip, connections: [...this.settings.skip.connections, ...fora] });
      this.settings.connLocaisV3 = true;
    }
    // se faltar alguém da Argentina, o Alexandre Soares sai do grupo online e vai para o presencial (pedido da organização)
    // quem participa de fora (online): a Argentina e o Francisco Navarrete; o resto é presencial (o painel muda)
    if (!this.settings.onlineDefaultsV1) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const people = this.listPeople(), og = this.onlineGroup();
      const ids = [...((og && og.sideA) || []), ...people.filter(p => ONLINE_DEFAULT.some(n => key(n) === key(p.name))).map(p => p.id)];
      this.settings.online = this.cleanIds([...this.settings.online, ...ids]);
      this.settings.onlineDefaultsV1 = true;
    }
    // a Liliana talvez não venha: a colinha já mostra as salinhas sem ela (plano B)
    if (!this.settings.talvezV1) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const lili = this.listPeople().find(p => key(p.name) === key('Liliana Marchueta'));
      if (lili && !(this.settings.connMaybe || []).length) this.settings.connMaybe = [lili.id];
      this.settings.talvezV1 = true;
    }
    if (!this.settings.voltaV1) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const ale = this.listPeople().find(p => key(p.name) === key('Alexandre Soares'));
      if (ale && !(this.settings.onlineToPresencial || []).length) this.settings.onlineToPresencial = [ale.id];
      this.settings.voltaV1 = true;
    }
    if (!this.settings.ausentesV1) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      for (const p of this.listPeople()) if (AUSENTES_V1.some(n => key(n) === key(p.name))) db.prepare('UPDATE people SET active = 0, checked_in_at = NULL, token = NULL WHERE id = ?').run(p.id);
      this.settings.ausentesV1 = true;
    }
    if (!this.settings.ausentesV2) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      for (const p of this.listPeople()) if (AUSENTES_V2.some(n => key(n) === key(p.name))) db.prepare('UPDATE people SET active = 0, checked_in_at = NULL, token = NULL WHERE id = ?').run(p.id);
      this.settings.ausentesV2 = true;
    }
    if (!this.settings.ausentesV3) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      for (const p of this.listPeople()) {
        if (PRESENTES_V3.some(n => key(n) === key(p.name)) && !p.active) db.prepare('UPDATE people SET active = 1 WHERE id = ?').run(p.id);
        if (AUSENTES_V3.some(n => key(n) === key(p.name))) db.prepare('UPDATE people SET active = 0, checked_in_at = NULL, token = NULL WHERE id = ?').run(p.id);
      }
      this.settings.ausentesV3 = true;
    }
    // no grupo Online (e nas duplas definidas dele), a Monserrat entra no lugar do Bruno (bancos que já tinham o plano antigo)
    if (!this.settings.connTrocaV1) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const people = this.listPeople(), idOf = n => { const p = people.find(x => key(x.name) === key(n)); return p ? p.id : null; };
      const [de, para] = CONN_TROCA_V1.map(idOf);
      if (de && para && !this.settings.connGroups.some(g => g.ids.includes(para))) {
        const sw = id => (id === de ? para : id);
        this.settings.connGroups = this.cleanConnGroups(this.settings.connGroups.map(g => (g.ids.includes(de)
          ? { ...g, ids: g.ids.map(sw), sideA: g.sideA && g.sideA.map(sw), plan: g.plan && g.plan.map(r => r.map(pair => pair.map(sw))) } : g)));
        for (const k of ['online', 'onlineReserves', 'onlineToPresencial']) if (Array.isArray(this.settings[k])) this.settings[k] = this.settings[k].filter(id => id !== para || k === 'online');
        this.settings.skip = this.cleanSkip({ ...this.settings.skip, connections: this.settings.skip.connections.filter(id => id !== para) });
      }
      this.settings.connTrocaV1 = true;
    }
    if (!this.settings.connTrocaV2) {
      const key = n => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const people = this.listPeople(), idOf = n => { const p = people.find(x => key(x.name) === key(n)); return p ? p.id : null; };
      const sai = CONN_SAI_V2.map(idOf).filter(Boolean), on = ONLINE_V2.map(idOf).filter(Boolean);
      const fora = id => !sai.includes(id);
      this.settings.connGroups = this.cleanConnGroups(this.settings.connGroups.map(g => ({ ...g, ids: g.ids.filter(fora), sideA: g.sideA && g.sideA.filter(fora),
        plan: g.plan && g.plan.map(r => r.filter(pair => pair.every(fora))) })));
      this.settings.online = this.cleanIds([...this.settings.online.filter(fora), ...on]);
      for (const k of ['onlineReserves', 'onlineToPresencial']) if (Array.isArray(this.settings[k])) this.settings[k] = this.settings[k].filter(id => !on.includes(id));
      this.settings.skip = this.cleanSkip({ ...this.settings.skip, connections: this.settings.skip.connections.filter(id => !on.includes(id)) });
      this.settings.connTrocaV2 = true;
    }
    this.settings.connPlan = this.cleanConnPlan(this.settings.connPlan);
    if (!QUESTION_MODES.includes(this.settings.questionMode)) this.settings.questionMode = 'rodada';
    // Ajustes das Conexões pedidos pela organização (valem uma vez; o que for mudado depois no painel fica):
    // 2 minutos de conversa por viagem e 40 segundos para a dupla se encontrar.
    if (!this.settings.connV2) {
      this.settings.roundSeconds = DEFAULT_SETTINGS.roundSeconds; this.settings.findSeconds = DEFAULT_SETTINGS.findSeconds;
      this.settings.connV2 = true;
    }
    // Banco de perguntas antigo (eras presente/passado/futuro) dá lugar ao banco do "Speed Dating" em três categorias.
    if (db.prepare("SELECT COUNT(*) AS n FROM questions WHERE era IN ('presente', 'passado', 'futuro')").get().n && !['matching', 'talk'].includes(this.state.conn.phase)) {
      resetQuestions(); db.exec('DELETE FROM seen WHERE question_id NOT IN (SELECT id FROM questions)');
    }
    if (this.state.screen.scene === 'clock') this.state.screen.scene = 'auto'; // o modo "relógio" do telão saiu
    if (!AUDIO_MODES.includes(this.state.audio.mode)) this.state.audio.mode = 'off'; // a música e a trilha geradas pelo app saíram: fica só o Spotify
    if (!Number.isFinite(this.state.audio.sfx)) this.state.audio.sfx = 100;
    // Spotify: o Client ID também pode vir da instalação (variável SPOTIFY_CLIENT_ID), para não se perder quando o servidor reinicia
    // Spotify: o Client ID também pode vir da instalação (variável SPOTIFY_CLIENT_ID), para não se perder quando o servidor reinicia
    // Perguntas guardadas antes de existir a versão em espanhol recebem a tradução do banco padrão (pelo texto em português)
    if (!kvGet('questionsEs', false)) {
      const es = new Map(require('./seed/questions').map(q => [normText(q.text), q.es])), upd = db.prepare("UPDATE questions SET text_es = ? WHERE id = ? AND COALESCE(text_es, '') = ''");
      for (const q of db.prepare('SELECT id, text FROM questions').all()) if (es.has(normText(q.text))) upd.run(es.get(normText(q.text)), q.id);
      kvSet('questionsEs', true);
    }
    this.epoch = dbEpoch(); // muda quando o banco nasce de novo (servidor reiniciado sem disco): os celulares refazem o check-in sozinhos
    // A página 88 MPH saiu do roteiro (pedido da organização; vale uma vez: dá para colocá-la de volta em Preparar → Roteiro)
    if (!this.settings.semMphV1) {
      if (Array.isArray(this.settings.steps)) this.settings.steps = this.settings.steps.filter(x => !(x && x.type === 'cena' && x.cena === 'mph'));
      this.settings.semMphV1 = true;
    }
    // O vídeo de abertura passou para antes da nuvem de palavras (check-in → vídeo → nuvem → boas-vindas). Vale uma vez.
    if (!this.settings.aberturaAntesV1) {
      const st = this.settings.steps;
      if (Array.isArray(st)) {
        const n = st.findIndex(x => x && x.type === 'cena' && x.cena === 'nuvem'), a = st.findIndex(x => x && x.type === 'cena' && x.cena === 'abertura');
        if (n >= 0 && a > n) st.splice(n, 0, st.splice(a, 1)[0]);
      }
      this.settings.aberturaAntesV1 = true;
    }
    // A capa do encerramento (Claudia, Fermín e Resck) entra depois da Visão 2027, antes dos créditos. Vale uma vez.
    if (!this.settings.encerramentoV1) {
      const st = this.settings.steps;
      if (Array.isArray(st) && st.length && !st.some(x => x && x.type === 'cena' && x.cena === 'encerramento')) {
        const v = st.findIndex(x => x && x.type === 'cena' && x.cena === 'visao'), c = st.findIndex(x => x && x.type === 'closing'), at = v >= 0 ? v + 1 : c;
        if (at >= 0) { const ids = new Set(st.map(x => x && x.id)); let n = st.length + 1; while (ids.has('p' + n)) n++; st.splice(at, 0, { id: 'p' + n, type: 'cena', cena: 'encerramento' }); }
      }
      this.settings.encerramentoV1 = true;
    }
    // Roteiro guardado (Preparar → Roteiro): passos de blocos que saíram do app são descartados; vazio = o roteiro padrão
    const steps = cleanSteps(this.settings.steps);
    this.settings.steps = steps.length ? steps : defaultSteps();
    // o passo que estava no ar saiu do roteiro (ex.: um bloco removido do app): volta para o primeiro passo
    if (!this.stepById(this.state.step)) { this.state.step = this.settings.steps[0].id; this.state.block = 'welcome'; this.state.detour = null; }
    this.listeners = [];
    this.timer = null;
    this.rearmTimer();
  }

  onChange(fn) { this.listeners.push(fn); }
  save() { kvSet('state', this.state); kvSet('settings', this.settings); }
  commit(notice) {
    this.save();
    for (const fn of this.listeners) fn(notice || null);
  }

  /* ---------------- pessoas ---------------- */
  rowToPerson(r) {
    if (!r) return null;
    return {
      id: r.id, name: r.name, email: r.email || '', wl: r.wl || '', team: r.team || '', manager: r.manager || '',
      area: r.area || '', active: !!r.active, checkedInAt: r.checked_in_at || null, token: r.token || null,
      form: parse(r.form_json, null), sortOrder: r.sort_order || 0, photo: this.fotos.url(r.id),
    };
  }
  listPeople() {
    return db.prepare('SELECT * FROM people ORDER BY sort_order, name').all().map(r => this.rowToPerson(r));
  }
  personById(id) { return this.rowToPerson(db.prepare('SELECT * FROM people WHERE id = ?').get(Number(id))); }
  personByToken(token) {
    if (typeof token !== 'string' || !token || token.length > 128) return null;
    return this.rowToPerson(db.prepare('SELECT * FROM people WHERE token = ?').get(token));
  }
  // quem entra nas duplas das Conexões: fez check-in, não está na lista de quem fica de fora desse bloco e não participa online
  // Online: se um grupo à parte recebe quem está online (o da Argentina), a pessoa faz as duplas nesse grupo; senão, fica fora.
  participants({ all = false } = {}) {
    const out = new Set([...this.settings.skip.connections, ...(this.onlineGroup() ? [] : this.settings.online)]);
    return this.listPeople().filter(p => p.active && (all || p.checkedInAt) && !out.has(p.id));
  }
  isOnline(personId) { return this.settings.online.includes(Number(personId)); }
  onlineGroup() { return this.settings.connGroups.find(g => g.online) || null; }
  onlineOut(personId) { return this.isOnline(personId) && !this.onlineGroup(); } // online e fora das duplas
  // o grupo à parte da pessoa (ex.: Argentina) ou null; quem está online vai para o grupo que recebe quem está online
  // ref: o reforço do grupo online (gente do presencial puxada para cobrir quem faltou); por padrão, o do sorteio
  // back: quem do grupo online voltou para o presencial (faltou alguém da Argentina); por padrão, o do sorteio
  connGroupOf(personId, ref = this.state.conn.reforco || [], back = this.state.conn.voltou || []) {
    const og = this.onlineGroup();
    if (og && back.includes(Number(personId))) return null;
    if (og && (this.isOnline(personId) || ref.includes(Number(personId)))) return og.name;
    const g = this.settings.connGroups.find(x => x.ids.includes(Number(personId))); return g ? g.name : null;
  }
  // no grupo online com lado: 'A' (ex.: Argentina, só conversa com quem está online do outro lado) ou 'B'; senão null
  connSideOf(personId) {
    const og = this.onlineGroup(), id = Number(personId);
    if (!og || !og.sideA || this.connGroupOf(id) !== og.name) return null;
    const out = { side: og.sideA.includes(id) ? 'A' : 'B', name: og.sideAName || '' };
    if ((this.state.conn.reforco || []).includes(id)) out.reforco = true; // puxado do presencial para cobrir quem faltou no online
    return out;
  }
  // Reforço do grupo online: com um lado que nunca conversa entre si (a Argentina), cada pessoa desse lado precisa de alguém do
  // outro lado em toda viagem. Se faltar gente do Brasil no online (alguém do grupo não fez check-in ou foi marcado ausente), o
  // app puxa gente do presencial para o online até cobrir: primeiro as reservas (na ordem da lista), depois quem tem mais
  // afinidade com a Argentina pelas respostas, sem deixar o presencial sem solução dentro da regra e sem desfazer o plano fixado
  // do presencial, se der. keep: quem já foi puxado antes (recalcular as viagens que faltam mantém essas pessoas no online).
  reforcoFor(people, keep = [], back = []) {
    const og = this.onlineGroup();
    if (!og || !og.sideA || !og.sideA.length) return [];
    const side = new Set(og.sideA), ref = [];
    const pools0 = this.connPools(people, [], back), general0 = new Set(pools0[0].people.map(p => p.id));
    for (const id of keep) if (general0.has(Number(id)) && !back.includes(Number(id)) && !ref.includes(Number(id))) ref.push(Number(id));
    const pools = this.connPools(people, ref, back), ogPool = pools.find(p => p.name === og.name);
    if (!ogPool) return ref;
    const As = ogPool.people.filter(p => side.has(p.id));
    let need = As.length - (ogPool.people.length - As.length);
    if (need <= 0) return ref;
    let general = pools[0].people.filter(p => !back.includes(p.id)); // quem acabou de voltar para o presencial não volta para o online
    const planned = new Set(((this.settings.connPlan && this.settings.connPlan.rounds) || []).flat(2).map(Number));
    const reserves = this.settings.onlineReserves || [];
    const hash = id => { let h = 2166136261; for (const ch of String(id * 7919)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
    const affA = p => As.reduce((t, a) => { const v = affinity(p, a); return t + (v === null ? NEUTRAL : v); }, 0) / Math.max(1, As.length);
    while (need > 0 && general.length) {
      const L = LEVELS.find(x => feasible(general, x)) || LEVELS[LEVELS.length - 1], li = LEVELS.indexOf(L);
      const keepsLevel = p => { const rest = general.filter(x => x.id !== p.id); return rest.length < 2 || LEVELS.slice(0, li + 1).some(x => feasible(rest, x)); };
      const score = p => { const r = reserves.indexOf(p.id); return (r >= 0 ? 1000 + 20 * (reserves.length - r) : 0) + (keepsLevel(p) ? 10 : 0) + (planned.has(p.id) ? 0 : 2) + affA(p) + hash(p.id) * 0.01; };
      const pick = general.reduce((b, p) => { const v = score(p); return !b || v > b.v ? { p, v } : b; }, null).p;
      ref.push(pick.id); general = general.filter(p => p.id !== pick.id); need--;
    }
    return ref;
  }
  // Volta para o presencial: se faltar alguém da Argentina, sobra gente do Brasil no grupo online. Em vez de virar trio, quem
  // está na lista "volta para o presencial" (na ordem; ex.: o Alexandre) sai do online e faz as duplas no presencial, e a
  // Argentina continua em duplas. Só o necessário: tantas pessoas quanto a sobra (os 5 do Brasil do grupo menos a Argentina
  // a bordo; quem está a mais online não conta, porque não está no presencial). keep: quem já voltou antes (recalcular as
  // viagens que faltam mantém).
  voltaFor(people, keep = []) {
    const og = this.onlineGroup();
    if (!og || !og.sideA || !og.sideA.length) return [];
    const side = new Set(og.sideA), present = new Set(people.map(p => p.id));
    const list = (this.settings.onlineToPresencial || []).filter(id => og.ids.includes(id) && !side.has(id) && present.has(id) && !this.isOnline(id));
    const back = keep.map(Number).filter(id => list.includes(id) || (og.ids.includes(id) && present.has(id)));
    const As = og.sideA.filter(id => present.has(id)).length;
    let surplus = og.ids.filter(id => !side.has(id) && present.has(id) && !back.includes(id)).length - As;
    for (const id of list) { if (surplus <= 0) break; if (!back.includes(id)) { back.push(id); surplus--; } }
    return back;
  }
  // As Conexões em "piscinas": cada grupo à parte forma duplas só entre si; quem não está em nenhum, entre todos (name '').
  // plan: as duplas já definidas do grupo (ou o plano fixado do grupo geral).
  connPools(people, ref = this.state.conn.reforco || [], back = this.state.conn.voltou || []) {
    const og = this.onlineGroup(), taken = new Set(), refSet = new Set(ref), backSet = new Set(back), onl = id => !backSet.has(id) && (this.isOnline(id) || refSet.has(id));
    const pools = this.settings.connGroups.map(g => {
      const ids = new Set(g === og ? g.ids.filter(id => !backSet.has(id)) : g.ids), ps = people.filter(p => (ids.has(p.id) && !(og && og !== g && onl(p.id)) || (g === og && onl(p.id))) && !taken.has(p.id));
      ps.forEach(p => taken.add(p.id)); return { name: g.name, people: ps, plan: g.plan || null, sideA: g.sideA || null, online: g === og };
    });
    return [{ name: '', people: people.filter(p => !taken.has(p.id)), plan: this.settings.connPlan ? this.settings.connPlan.rounds : null }, ...pools];
  }
  cleanIds(list) { return [...new Set((Array.isArray(list) ? list : []).map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 500); }
  cleanSkip(v) {
    const ids = list => this.cleanIds(list);
    return { connections: ids(v && v.connections), sucesso: ids(v && v.sucesso) };
  }
  // grupos à parte das Conexões: nome + pessoas (cada pessoa em um grupo só; grupo sem ninguém sai da lista)
  cleanConnGroups(v) {
    const seen = new Set();
    let online = false;
    return (Array.isArray(v) ? v : []).slice(0, 10).map(g => {
      const ids = this.cleanIds(g && g.ids).filter(id => !seen.has(id) && seen.add(id)), out = { name: clip(g && g.name, 40) || 'Grupo à parte', ids };
      const plan = this.cleanPlanRounds(g && g.plan, new Set(ids));
      if (plan) out.plan = plan;
      // um lado do grupo que nunca conversa entre si (ex.: a Argentina no grupo Online)
      const side = this.cleanIds(g && g.sideA).filter(id => ids.includes(id));
      if (side.length) { out.sideA = side; out.sideAName = clip(g.sideAName, 30) || 'Lado A'; }
      if (g && g.online && !online && ids.length) { out.online = true; online = true; } // só um grupo recebe quem está online
      return out;
    }).filter(g => g.ids.length);
  }
  // duplas definidas de um grupo: até 3 viagens, cada uma com grupos de 2 ou 3 pessoas (só ids do grupo, cada pessoa uma vez por viagem)
  cleanPlanRounds(v, allowed) {
    if (!Array.isArray(v)) return null;
    const rounds = v.slice(0, TOTAL_ROUNDS).map(r => {
      const seen = new Set();
      return (Array.isArray(r) ? r : []).map(g => this.cleanIds(g).filter(id => (!allowed || allowed.has(id)) && !seen.has(id) && seen.add(id)).slice(0, 3)).filter(g => g.length >= 2);
    });
    return rounds.some(r => r.length) ? rounds : null;
  }
  cleanConnPlan(v) {
    const rounds = v && this.cleanPlanRounds(v.rounds);
    return rounds ? { at: typeof v.at === 'string' ? v.at.slice(0, 40) : iso(), rounds } : null;
  }
  skips(block, personId) { return (this.settings.skip[block] || []).includes(Number(personId)); }
  // full=true só para o painel do admin: os viajantes não veem área, WL nem time uns dos outros.
  publicPerson(p, withHints = false, full = false) {
    if (!p) return null;
    const out = full ? { id: p.id, name: p.name, area: p.area, wl: p.wl, team: p.team } : { id: p.id, name: p.name };
    if (p.photo) out.photo = p.photo; // foto de perfil (quem não tem aparece com as iniciais)
    if (withHints && this.settings.showFormHints && p.form) {
      out.hints = Object.entries(p.form).filter(([, v]) => String(v || '').trim()).map(([q, a]) => ({ q, a: String(a) }));
    }
    return out;
  }

  // name (opcional): o celular que refaz o check-in sozinho (o servidor reiniciou e esqueceu todo mundo) manda também
  // o nome guardado. Se o número daquela pessoa mudou no banco novo, vale o nome.
  checkin(personId, existingToken, name, { requireAnswer = false, answer } = {}) {
    let p = this.personById(personId);
    if (name !== undefined && name !== null && (!p || normName(p.name) !== normName(name))) p = this.listPeople().find(x => normName(x.name) === normName(name)) || null;
    if (!p) throw new Error('Pessoa não encontrada.');
    if (!p.active) throw new Error('Essa pessoa está marcada como ausente. Fale com o apresentador.');
    const token = (p.token && existingToken && existingToken === p.token) ? p.token : crypto.randomBytes(16).toString('hex');
    const needsAnswer = requireAnswer && this.wordsOpen() && !this.wordsOf(p.id);
    const word = needsAnswer ? validateWord(answer) : '';
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE people SET checked_in_at = COALESCE(checked_in_at, ?), token = ? WHERE id = ?').run(iso(), token, p.id);
      if (needsAnswer) this.saveWord(p.id, word);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    this.commit();
    return { token, person: this.publicPerson(this.personById(p.id)) };
  }

  // Desfaz o próprio check-in (nome errado). Só antes das duplas existirem.
  checkout(token) {
    const p = this.personByToken(token);
    if (!p) return { ok: true };
    if (this.allGroups().some(g => g.members.includes(p.id))) throw new Error('As duplas já foram sorteadas com você. Fale com o Doc para trocar.');
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE people SET checked_in_at = NULL, token = NULL WHERE id = ?').run(p.id);
      // a resposta da nuvem foi dada com o nome errado: sai junto (senão fica na nuvem e na extração em nome de outra pessoa;
      // quem desfez responde de novo ao entrar com o nome certo)
      db.prepare('DELETE FROM words WHERE person_id = ?').run(p.id);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    this.commit();
    return { ok: true };
  }

  /* ---------------- nuvem de palavras: uma pergunta, texto livre ---------------- */
  // Cada pessoa responde a pergunta (o texto vem do conteúdo da cena "nuvem") no check-in, em texto livre. A
  // resposta fica ligada à pessoa: quem entrar de novo (outro celular, navegador limpo) não responde de novo. As respostas são
  // aceitas do começo do roteiro até o passo da nuvem (inclusive): é nele que o telão mostra uma nuvem por pergunta, já com tudo
  // o que chegou, e quem ainda não respondeu responde na hora. Depois dele, quem chega atrasado vai direto para o que está no ar.
  wordsOpen() {
    const steps = this.settings.steps, at = steps.findIndex(x => x.type === 'cena' && x.cena === 'nuvem'), cur = steps.findIndex(x => x.id === this.state.step);
    return at >= 0 && cur <= at && !this.state.presentation;
  }
  // as nuvens estão no telão (o passo da nuvem está no ar): só aí as palavras de todo mundo aparecem
  wordsLive() { const st = this.currentStep(); return this.state.block === 'cena' && !this.state.presentation && st.type === 'cena' && st.cena === 'nuvem'; }
  wordsOf(personId) { const r = db.prepare('SELECT w1 FROM words WHERE person_id = ?').get(Number(personId)); return r ? [r.w1] : null; }
  wordRespondents() { return new Set(db.prepare('SELECT person_id FROM words').all().map(r => r.person_id)); }
  saveWord(personId, word) {
    db.prepare("INSERT INTO words (person_id, w1, w2, at) VALUES (?, ?, '', ?) ON CONFLICT(person_id) DO UPDATE SET w1 = excluded.w1, w2 = '', at = excluded.at").run(Number(personId), word, iso());
  }
  setWords(personId, answers) {
    const word = validateWord(answers);
    this.saveWord(personId, word);
    this.commit();
    return [word];
  }
  removeWords(personId) { db.prepare('DELETE FROM words WHERE person_id = ?').run(Number(personId)); this.commit(); }
  clearWords({ silent = false } = {}) { db.exec('DELETE FROM words'); if (!silent) this.commit(); }
  // A nuvem (da pergunta única): cada termo com quantas pessoas o escreveram, sem nomes. Maiúsculas e minúsculas contam como o mesmo termo.
  wordsCloud() {
    const maps = [new Map()]; let count = 0;
    for (const r of db.prepare('SELECT w.w1 FROM words w JOIN people p ON p.id = w.person_id ORDER BY w.at').all()) {
      count++;
      for (const w of termsOf(r.w1)) { const k = w.toLocaleLowerCase('pt-BR'), t = maps[0].get(k); if (t) t[1]++; else maps[0].set(k, [w, 1]); }
    }
    return { count, clouds: maps.map(m => [...m.values()].sort((a, b) => b[1] - a[1]).slice(0, 80)) };
  }
  wordsList() { return db.prepare('SELECT w.person_id AS id, p.name, w.w1, w.w2, w.at FROM words w JOIN people p ON p.id = w.person_id ORDER BY w.at').all().map(r => ({ id: r.id, name: r.name, words: [r.w1], at: r.at })); }

  /* ---------------- feedback do encerramento ---------------- */
  // No encerramento, cada pessoa conta no celular como foi o townhall: uma nota de 1 a 5 e dois textos obrigatórios (o que mais gostou e
  // o que pode melhorar). Vale uma resposta por pessoa (enviar de novo troca). O feedback vai sempre com o nome de quem respondeu.
  feedbackOpen() { return this.state.block === 'closing' && !this.state.presentation; }
  feedbackOf(personId) { const r = db.prepare('SELECT rating, liked, improve FROM feedback WHERE person_id = ?').get(Number(personId)); return r ? { rating: r.rating, liked: r.liked || '', improve: r.improve || '' } : null; }
  setFeedback(personId, f) {
    const rating = Number(f?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw Object.assign(new Error('Pick a rating from 1 to 5.'), { status: 400 });
    const text = v => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, 600) : '';
    const liked = text(f.liked), improve = text(f.improve);
    if (!liked || !improve) throw Object.assign(new Error('Answer both feedback questions.'), { status: 400 });
    db.prepare('INSERT INTO feedback (person_id, rating, liked, improve, anonymous, at) VALUES (?, ?, ?, ?, 0, ?) ON CONFLICT(person_id) DO UPDATE SET rating = excluded.rating, liked = excluded.liked, improve = excluded.improve, anonymous = 0, at = excluded.at')
      .run(Number(personId), rating, liked, improve, iso());
    this.commit();
    return this.feedbackOf(personId);
  }
  clearFeedback({ silent = false } = {}) { db.exec('DELETE FROM feedback'); if (!silent) this.commit(); }
  feedbackStats() {
    const dist = [0, 0, 0, 0, 0]; let sum = 0, count = 0;
    for (const r of db.prepare('SELECT rating, COUNT(*) AS n FROM feedback GROUP BY rating').all()) if (r.rating >= 1 && r.rating <= 5) { dist[r.rating - 1] = r.n; sum += r.rating * r.n; count += r.n; }
    return { count, avg: count ? Math.round(sum / count * 10) / 10 : 0, dist };
  }
  // Para o painel e a extração de dados: cada resposta com o nome de quem respondeu
  feedbackList() {
    return db.prepare('SELECT f.rating, f.liked, f.improve, f.at, p.name, p.area FROM feedback f LEFT JOIN people p ON p.id = f.person_id ORDER BY f.at').all()
      .map(r => ({ name: r.name || '', area: r.area || '', rating: r.rating, liked: r.liked || '', improve: r.improve || '', at: r.at }));
  }

  addPerson(f) {
    const name = String(f.name || '').trim();
    if (!name) throw new Error('Nome obrigatório.');
    const max = db.prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM people').get().m;
    const r = db.prepare('INSERT INTO people (name, email, wl, team, manager, area, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(name, String(f.email || '').trim().toLowerCase(), normalizeWl(f.wl), String(f.team || '').trim(), String(f.manager || '').trim(), String(f.area || '').trim(), max + 1);
    this.fotos.seedFor(r.lastInsertRowid, this.listPeople()); // se as fotos da instalação têm a foto dessa pessoa, ela já entra com foto
    this.commit();
    return this.personById(r.lastInsertRowid);
  }
  updatePerson(id, f) {
    const p = this.personById(id);
    if (!p) throw new Error('Pessoa não encontrada.');
    const fields = [], vals = [];
    if (f.name !== undefined) { const name = String(f.name).trim(); if (!name) throw new Error('Nome obrigatório.'); fields.push('name = ?'); vals.push(name); }
    if (f.email !== undefined) { fields.push('email = ?'); vals.push(String(f.email).trim().toLowerCase()); }
    if (f.wl !== undefined) { fields.push('wl = ?'); vals.push(normalizeWl(f.wl)); }
    if (f.team !== undefined) { fields.push('team = ?'); vals.push(String(f.team).trim()); }
    if (f.manager !== undefined) { fields.push('manager = ?'); vals.push(String(f.manager).trim()); }
    if (f.area !== undefined) { fields.push('area = ?'); vals.push(String(f.area).trim()); }
    if (f.active !== undefined) { fields.push('active = ?'); vals.push(bool(f.active)); }
    if (f.checkedIn !== undefined) { fields.push('checked_in_at = ?'); vals.push(f.checkedIn ? (p.checkedInAt || iso()) : null); if (!f.checkedIn) { fields.push('token = ?'); vals.push(null); } }
    if (f.form !== undefined) { fields.push('form_json = ?'); vals.push(f.form ? JSON.stringify(f.form) : null); }
    if (fields.length) { vals.push(p.id); db.prepare(`UPDATE people SET ${fields.join(', ')} WHERE id = ?`).run(...vals); }
    if (f.name !== undefined) this.fotos.seedFor(p.id, this.listPeople()); // nome corrigido: pode passar a casar com uma foto da instalação
    this.commit();
    return this.personById(p.id);
  }
  deletePerson(id) {
    if (this.allGroups().some(g => g.members.includes(Number(id)))) throw new Error('Essa pessoa está em duplas já geradas. Marque como ausente em vez de excluir, ou resete o bloco de conexões.');
    db.prepare('DELETE FROM people WHERE id = ?').run(Number(id));
    db.prepare('DELETE FROM person_ranks WHERE person_id = ?').run(Number(id));
    db.prepare('DELETE FROM results WHERE person_id = ?').run(Number(id));
    db.prepare('DELETE FROM seen WHERE person_id = ?').run(Number(id));
    db.prepare('DELETE FROM words WHERE person_id = ?').run(Number(id)); db.prepare('DELETE FROM feedback WHERE person_id = ?').run(Number(id));
    this.fotos.remove(id);
    this.commit();
  }
  /* ---------------- fotos de perfil ---------------- */
  // Várias de uma vez (o nome do arquivo diz de quem é), uma só para uma pessoa, ou remover.
  importPhotos(files) { const r = this.fotos.importMany(files, this.listPeople()); this.commit(); return r; }
  setPhoto(id, data) { if (!this.personById(id)) throw new Error('Pessoa não encontrada.'); this.fotos.setOne(id, data); this.commit(); }
  removePhoto(id) { this.fotos.remove(id); this.commit(); }
  // A foto de alguém pelo nome escrito em uma cena ("Caio Souza", "Monserrat Diaz"): só quando o nome aponta para uma pessoa só
  photoByName(name, people) { const p = this.fotos.match(name, people || this.listPeople()); return p ? this.fotos.url(p.id) : null; }
  importPeople(rows, mode = 'merge') {
    const clean = rows.map(r => ({
      name: String(r.name || '').trim(), email: String(r.email || '').trim().toLowerCase(), wl: normalizeWl(r.wl),
      team: String(r.team || '').trim(), manager: String(r.manager || '').trim(), area: String(r.area || '').trim(),
    })).filter(r => r.name);
    db.exec('BEGIN');
    try {
      let inserted = 0, updated = 0;
      if (mode === 'replace') {
        db.exec('DELETE FROM people; DELETE FROM groups; DELETE FROM seen; DELETE FROM person_ranks; DELETE FROM results; DELETE FROM words; DELETE FROM feedback;');
        this.state.conn = defaultConn();
      }
      const existing = this.listPeople();
      const byEmail = new Map(existing.filter(p => p.email).map(p => [p.email, p]));
      const byName = new Map(existing.map(p => [normName(p.name), p]));
      let order = db.prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM people').get().m;
      const ins = db.prepare('INSERT INTO people (name, email, wl, team, manager, area, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const upd = db.prepare('UPDATE people SET name = ?, email = ?, wl = ?, team = ?, manager = ?, area = ? WHERE id = ?');
      for (const r of clean) {
        const found = (r.email && byEmail.get(r.email)) || byName.get(normName(r.name));
        if (found && mode !== 'replace') { upd.run(r.name, r.email || found.email, r.wl || found.wl, r.team || found.team, r.manager || found.manager, r.area || found.area, found.id); updated++; }
        else { ins.run(r.name, r.email, r.wl, r.team, r.manager, r.area, ++order); inserted++; }
      }
      db.exec('COMMIT');
      this.fotos.prune(); // lista substituída: as fotos de quem saiu vão junto
      this.commit();
      return { inserted, updated, total: clean.length };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  // rows: [{col: val}], keyColumn: coluna com e-mail ou nome
  importForm(rows, keyColumn) {
    const people = this.listPeople();
    const byEmail = new Map(people.filter(p => p.email).map(p => [p.email, p]));
    const byName = new Map(people.map(p => [normName(p.name), p]));
    const matched = [], unmatched = [];
    const upd = db.prepare('UPDATE people SET form_json = ? WHERE id = ?');
    for (const row of rows) {
      const key = String(row[keyColumn] || '').trim();
      if (!key) continue;
      const person = byEmail.get(key.toLowerCase()) || byName.get(normName(key))
        || people.find(p => normName(p.name) && normName(key).includes(normName(p.name)));
      if (!person) { unmatched.push(key); continue; }
      const answers = {};
      for (const [k, v] of Object.entries(row)) {
        if (k === keyColumn) continue;
        if (/e-?mail|timestamp|carimbo|start time|completion time|hora de (in[ií]cio|conclus[aã]o)|last modified|^id$|^nome$|^name$/i.test(k.trim())) continue;
        if (String(v || '').trim()) answers[k] = String(v).trim();
      }
      upd.run(JSON.stringify(answers), person.id);
      matched.push(person.name);
    }
    this.commit();
    return { matched: matched.length, unmatched };
  }

  /* ---------------- perguntas ---------------- */
  listQuestions() {
    // a coluna "era" do banco guarda a categoria da pergunta (quebragelo | conexao | alem)
    return db.prepare('SELECT * FROM questions ORDER BY sort_order, id').all().map(q => ({ id: q.id, text: q.text, es: q.text_es || '', cat: catKey(q.era) || 'quebragelo', active: !!q.active, sortOrder: q.sort_order }));
  }
  guardQuestions() {
    if (this.state.conn.phase === 'talk') throw new Error('Há uma conversa em andamento. Encerre-a antes de mexer no banco de perguntas.');
  }
  afterQuestionsChange() {
    if (this.state.conn.phase === 'matching') this.assignQueues(this.state.conn.round);
    this.commit();
  }
  addQuestion({ text, cat, era, es }) {
    this.guardQuestions();
    const t = String(text || '').trim();
    if (!t) throw new Error('Texto da pergunta obrigatório.');
    const max = db.prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM questions').get().m;
    db.prepare('INSERT INTO questions (text, text_es, era, sort_order) VALUES (?, ?, ?, ?)').run(t, String(es || '').trim(), catKey(cat ?? era) || 'quebragelo', max + 1);
    this.afterQuestionsChange();
  }
  updateQuestion(id, f) {
    this.guardQuestions();
    const fields = [], vals = [];
    if (f.text !== undefined) { const t = String(f.text).trim(); if (!t) throw new Error('Texto da pergunta obrigatório.'); fields.push('text = ?'); vals.push(t); }
    if (f.es !== undefined) { fields.push('text_es = ?'); vals.push(String(f.es).trim()); } // a mesma pergunta em espanhol (opcional)
    if (f.cat !== undefined || f.era !== undefined) { fields.push('era = ?'); vals.push(catKey(f.cat ?? f.era) || 'quebragelo'); }
    if (f.active !== undefined) { fields.push('active = ?'); vals.push(bool(f.active)); }
    if (fields.length) { vals.push(Number(id)); db.prepare(`UPDATE questions SET ${fields.join(', ')} WHERE id = ?`).run(...vals); }
    this.afterQuestionsChange();
  }
  deleteQuestion(id) { this.guardQuestions(); db.prepare('DELETE FROM questions WHERE id = ?').run(Number(id)); this.afterQuestionsChange(); }
  // Substitui o banco preservando o id das perguntas cujo texto não mudou (filas e histórico continuam válidos).
  replaceQuestions(list) {
    this.guardQuestions();
    const existing = this.listQuestions();
    const byText = new Map(existing.map(q => [normText(q.text), q]));
    db.exec('BEGIN');
    try {
      const keep = new Set();
      const upd = db.prepare('UPDATE questions SET text = ?, text_es = ?, era = ?, active = ?, sort_order = ? WHERE id = ?');
      const ins = db.prepare('INSERT INTO questions (text, text_es, era, active, sort_order) VALUES (?, ?, ?, ?, ?)');
      let i = 0;
      for (const q of list) {
        const t = String(q.text || '').trim();
        if (!t) continue;
        const cat = catKey(q.cat ?? q.era) || 'quebragelo';
        const active = (q.active === false || q.active === 0) ? 0 : 1;
        const found = byText.get(normText(t));
        // espanhol: o que veio na lista; sem isso, a pergunta cujo texto não mudou mantém a tradução que já tinha
        const es = q.es !== undefined ? String(q.es || '').trim() : (found && !keep.has(found.id) ? found.es : '');
        if (found && !keep.has(found.id)) { upd.run(t, es, cat, active, ++i, found.id); keep.add(found.id); }
        else { const r = ins.run(t, es, cat, active, ++i); keep.add(Number(r.lastInsertRowid)); }
      }
      const del = db.prepare('DELETE FROM questions WHERE id = ?');
      for (const q of existing) if (!keep.has(q.id)) del.run(q.id);
      db.exec('DELETE FROM seen WHERE question_id NOT IN (SELECT id FROM questions)');
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    this.afterQuestionsChange();
  }
  resetQuestions() { this.replaceQuestions(require('./seed/questions')); }

  /* ---------------- grupos ---------------- */
  rowToGroup(r) { return r ? { id: r.id, round: r.round, idx: r.idx, members: parse(r.members, []), queue: parse(r.queue, []), position: r.position || 0 } : null; }
  allGroups() { return db.prepare('SELECT * FROM groups ORDER BY round, idx').all().map(r => this.rowToGroup(r)); }
  groupsOfRound(round) { return db.prepare('SELECT * FROM groups WHERE round = ? ORDER BY idx').all(Number(round)).map(r => this.rowToGroup(r)); }
  groupOfPerson(personId, round) { return this.groupsOfRound(round).find(g => g.members.includes(Number(personId))) || null; }

  // Monta as rodadas fromRound..3 (sem gravar): cada piscina com as suas regras (duplas definidas → planRounds; senão, o sorteio).
  // ref: quem do presencial vai para o grupo online cobrir quem faltou (ver reforcoFor); recalcular as viagens que faltam
  // mantém quem já foi puxado antes.
  // only (opcional): sorteia só os grupos que passam no filtro (a colinha das salinhas só mostra o grupo online: sem isso, cada
  // check-in com o painel aberto refazia também o sorteio do grupo geral com a afinidade, ~2 s de servidor parado no plano gratuito)
  buildRounds(people, fromRound, kept = [], only = null) {
    const back = this.voltaFor(people, fromRound > 1 ? (this.state.conn.voltou || []) : []);
    const ref = this.reforcoFor(people, fromRound > 1 ? (this.state.conn.reforco || []) : [], back);
    // cada grupo à parte (ex.: Argentina) é sorteado só entre si; quem fica sozinho no seu grupo não tem dupla
    const all = this.connPools(people, ref, back).filter(p => p.people.length >= 2);
    if (!all.length) throw new Error('É preciso ter pelo menos 2 viajantes com check-in no mesmo grupo.');
    const pools = only ? all.filter(only) : all;
    const used = new Set(), trios = new Set();
    for (const g of kept) {
      for (let i = 0; i < g.members.length; i++) for (let j = i + 1; j < g.members.length; j++) used.add(pairKey(g.members[i], g.members[j]));
      if (g.members.length === 3) g.members.forEach(id => trios.add(id));
    }
    const opts = p => ({ people: p.people, totalRounds: TOTAL_ROUNDS, fromRound, usedPairs: used, trioHistory: trios });
    // grupo com duplas definidas ou com um lado que nunca conversa entre si: planRounds (encaixa quem sobra respeitando o lado)
    const parts = pools.map(p => ({ name: p.name, planned: !!p.plan, res: p.plan || p.sideA ? planRounds({ ...opts(p), plan: p.plan || [], sideA: p.sideA }) : generateRounds(opts(p)) }));
    const fail = parts.find(p => !p.res);
    if (fail) throw new Error(`Não foi possível montar as duplas${fail.name ? ` do grupo ${fail.name}` : ''} com essas pessoas. Confira se há pelo menos 2 viajantes a bordo e tente de novo.`);
    const LV = LEVELS.map(L => L.id), worse = (a, b) => (LV.indexOf(b) > LV.indexOf(a) ? b : a);
    const res = { rounds: [], repeats: parts.some(p => p.res.repeats), ms: parts.reduce((n, p) => n + p.res.ms, 0) };
    for (let r = fromRound; r <= TOTAL_ROUNDS; r++) {
      const rs = parts.map(p => p.res.rounds.find(x => x.round === r)).filter(Boolean);
      res.rounds.push({ round: r, level: rs.map(x => x.level).reduce(worse, 'strict'), groups: rs.flatMap(x => x.groups), alone: rs.flatMap(x => x.alone || []) });
    }
    res.worstLevel = res.rounds.map(r => r.level).reduce(worse, 'strict'); res.worstLabel = LEVELS[LV.indexOf(res.worstLevel)].label;
    res.reforco = ref; res.voltou = back;
    return { parts, res };
  }

  generate({ fromRound = 1 } = {}) {
    const c = this.state.conn;
    fromRound = Number(fromRound) || 1;
    if (fromRound < 1 || fromRound > TOTAL_ROUNDS) throw new Error('Não há rodadas restantes para recalcular.');
    if (fromRound <= (c.played || 0)) throw new Error(`A viagem ${fromRound} já aconteceu e não pode ser refeita. Para incluir alguém, recalcule só as rodadas restantes; para recomeçar do zero, resete o bloco de conexões.`);
    const people = this.participants();
    if (people.length < 2) throw new Error('É preciso ter pelo menos 2 viajantes com check-in.');
    const { parts, res } = this.buildRounds(people, fromRound, this.allGroups().filter(g => g.round < fromRound));
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM groups WHERE round >= ?').run(fromRound);
      const ins = db.prepare('INSERT INTO groups (round, idx, members, queue, position) VALUES (?, ?, ?, ?, 0)');
      for (const r of res.rounds) r.groups.forEach((members, idx) => ins.run(r.round, idx, JSON.stringify(members), '[]'));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    const levels = Object.assign({}, c.levels || {});
    for (const r of res.rounds) levels[r.round] = r.level;
    c.levels = levels;
    c.worstLevel = Object.values(levels).reduce((w, l) => (['strict', 'wl', 'area', 'all'].indexOf(l) > ['strict', 'wl', 'area', 'all'].indexOf(w) ? l : w), 'strict');
    c.generatedAt = iso();
    c.repeats = !!res.repeats;
    c.repeatsIn = parts.filter(p => p.res.repeats).map(p => p.name); // '' = o grupo geral
    // quem ficou sem dupla numa viagem (ex.: alguém da Argentina cuja dupla faltou, sem ninguém online sobrando)
    const aloneBy = Object.assign({}, c.aloneBy || {});
    for (const r of res.rounds) aloneBy[r.round] = r.alone || [];
    c.aloneBy = aloneBy;
    c.reforco = res.reforco || []; // quem do presencial foi para o online cobrir quem faltou
    c.voltou = res.voltou || [];   // quem do grupo online voltou para o presencial (faltou alguém da Argentina)
    // a ordem das salas: fixada no sorteio (recalcular as viagens que faltam mantém; quem chegar depois entra no fim)
    c.roomHosts = fromRound === 1 || !Array.isArray(c.roomHosts) ? this.roomHosts(people) : [...c.roomHosts, ...this.roomHosts(people).filter(id => !c.roomHosts.includes(id))];
    if (c.phase === 'idle') c.phase = 'ready';
    if (c.phase === 'matching' && c.round >= fromRound) this.assignQueues(c.round);
    this.commit();
    return { fromRound, rounds: res.rounds.length, worstLevel: res.worstLevel, worstLabel: res.worstLabel, repeats: !!res.repeats, ms: res.ms, reforco: c.reforco.length };
  }

  // Prévia das duplas (não grava nada): as 3 viagens com todo mundo da lista que participa das Conexões (com ou sem check-in),
  // do jeito que o sorteio faria agora. Cada grupo vem com a afinidade pelas respostas do questionário.
  previewRounds() {
    const people = this.participants({ all: true }), byId = Object.fromEntries(this.listPeople().map(p => [p.id, p]));
    if (people.length < 2) throw new Error('É preciso ter pelo menos 2 pessoas na lista.');
    const { res } = this.buildRounds(people, 1, []);
    const planned = this.plannedKeys();
    return {
      at: iso(), people: people.length, answered: people.filter(p => p.form && Object.keys(p.form).length).length,
      fora: this.settings.skip.connections.map(id => byId[id] && byId[id].name).filter(Boolean),
      online: this.settings.online.map(id => byId[id] && byId[id].name).filter(Boolean),
      reforco: res.reforco.map(id => byId[id] && byId[id].name).filter(Boolean),
      voltou: res.voltou.map(id => byId[id] && byId[id].name).filter(Boolean),
      worstLabel: res.worstLabel, plan: !!this.settings.connPlan,
      rounds: res.rounds.map(r => { const nums = this.roomNumbers(r.groups, res.reforco, this.roomHosts(people), res.voltou); return { round: r.round, level: r.level, alone: (r.alone || []).map(id => byId[id] && byId[id].name).filter(Boolean), groups: r.groups.map(g => ({
        ids: g, pool: this.poolName(g, res.reforco, res.voltou), fixed: this.isPlanned(planned, r.round, g), aff: this.groupAffinity(g, byId), room: nums.get(g) || null,
        members: g.map(id => this.publicPerson(byId[id], false, true)),
        flags: checkGroups([g], byId).detail[0],
      })) }; }),
    };
  }
  // Fixar a prévia como plano do grupo geral (os grupos à parte já têm as suas duplas). null = volta ao sorteio livre.
  setConnPlan(rounds) {
    const c = this.state.conn;
    if (c.played >= 1) throw new Error('As viagens já começaram: o plano não pode mais mudar.');
    if (rounds) {
      const pooled = new Set(this.settings.connGroups.flatMap(g => g.ids));
      rounds = rounds.map(r => (r || []).filter(g => Array.isArray(g) && !g.some(id => pooled.has(Number(id)))));
    }
    this.settings.connPlan = rounds ? this.cleanConnPlan({ at: iso(), rounds }) : null;
    this.commit();
    return { ok: true, plan: !!this.settings.connPlan };
  }
  // pares das duplas definidas (grupos à parte + plano do grupo geral), por viagem
  plannedKeys() {
    const out = new Map();
    const add = rounds => (rounds || []).forEach((r, i) => { const set = out.get(i + 1) || new Set(); for (const g of r) for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) set.add(pairKey(g[a], g[b])); out.set(i + 1, set); });
    for (const g of this.settings.connGroups) add(g.plan);
    if (this.settings.connPlan) add(this.settings.connPlan.rounds);
    return out;
  }
  isPlanned(planned, round, members) {
    const set = planned.get(round); if (!set) return false;
    for (let a = 0; a < members.length; a++) for (let b = a + 1; b < members.length; b++) if (set.has(pairKey(members[a], members[b]))) return true;
    return false;
  }
  poolName(ids, ref, back) { const n = ids.map(id => this.connGroupOf(id, ref, back)); return n.length && n[0] && n.every(x => x === n[0]) ? n[0] : null; }
  // afinidade média do grupo pelas respostas (0 a 100) ou null se alguém não respondeu
  groupAffinity(ids, byId) {
    let sum = 0, n = 0;
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) { const v = affinity(byId[ids[a]], byId[ids[b]]); if (v === null) return null; sum += v; n++; }
    return n ? Math.round(100 * sum / n) : null;
  }

  /* ---------- salinhas do grupo online ---------- */
  // Cada pessoa do lado A (Argentina) tem a sua salinha fixa nas 3 viagens (Sala 1 = a primeira da lista, …): quem está online
  // do Brasil é que troca de sala. Grupos sem ninguém do lado A ganham as salas seguintes. Devolve Map(grupo → número).
  // hosts: as pessoas do lado A com sala, na ordem (Sala 1, 2, …). No sorteio, são as que estavam a bordo quando as duplas
  // foram sorteadas (quem não veio não deixa sala vazia: as salas são renumeradas sem buraco); recalcular as viagens que
  // faltam não muda os números (quem sair no meio do evento deixa a sala dele vazia; quem chegar depois ganha a sala seguinte).
  roomNumbers(groups, ref = this.state.conn.reforco || [], hosts = this.roomHosts(), back = this.state.conn.voltou || []) {
    const og = this.onlineGroup(), out = new Map();
    if (!og) return out;
    const inOg = new Set([...og.ids, ...this.settings.online, ...ref].filter(id => !back.includes(id))), side = new Set(og.sideA || []), order = hosts.slice();
    for (const g of groups) for (const id of g) if (side.has(id) && !order.includes(id)) order.push(id);
    let next = order.length;
    for (const g of groups) {
      // uma sala: o grupo com alguém do lado A (mesmo com quem voltou para o presencial depois daquela viagem) ou só gente do online
      if (!g.length || !(g.some(id => side.has(id)) || g.every(id => inOg.has(id)))) continue;
      const a = order.findIndex(id => g.includes(id));
      out.set(g, a >= 0 ? a + 1 : ++next);
    }
    return out;
  }
  // a ordem das salas do lado A: a do sorteio; antes dele, quem do lado A está nas duplas (people: quem entra no sorteio)
  roomHosts(people = null) {
    const og = this.onlineGroup(), c = this.state.conn;
    if (!og || !og.sideA) return [];
    if (!people && c.generatedAt && Array.isArray(c.roomHosts)) return c.roomHosts;
    const ids = new Set((people || this.participants()).map(p => p.id));
    return og.sideA.filter(id => ids.has(id));
  }
  // As salinhas das 3 viagens: do sorteio, se já houve; senão, a prévia com a lista toda (com ou sem check-in).
  // without: o plano B (as salinhas se essas pessoas não vierem), calculado com quem está contando agora menos elas
  onlineRooms(without = []) {
    const og = this.onlineGroup();
    if (!og) return null;
    const c = this.state.conn, planB = without.length > 0, byId = Object.fromEntries(this.listPeople().map(p => [p.id, p])), nm = id => (byId[id] ? byId[id].name : '?');
    let rounds, source, ref = c.reforco || [], hosts = this.roomHosts(), back = c.voltou || [];
    if (c.generatedAt && !planB) {
      source = 'sorteio';
      rounds = [1, 2, 3].map(r => ({ round: r, groups: this.groupsOfRound(r).map(g => g.members), alone: ((c.aloneBy || {})[r] || []) }));
    } else {
      // a colinha: com o check-in começado, é exatamente o que o sorteio faria agora com quem está a bordo (o sorteio do grupo
      // online é repetível); antes disso, a lista toda
      const checked = this.participants();
      source = checked.length >= 2 ? 'checkin' : 'previa';
      const people = (source === 'checkin' ? checked : this.participants({ all: true })).filter(p => !without.includes(p.id));
      ({ rounds, ref, hosts, back } = this.roomsCalc(people));
      if (planB) return { without: without.map(nm), hosts: hosts.map(nm), reforco: ref.map(nm), voltou: back.map(nm), rounds: this.roomsOut(rounds, og, ref, hosts, back, nm) };
    }
    const sideSet = new Set(og.sideA || []), out = this.roomsOut(rounds, og, ref, hosts, back, nm);
    const reserves = (this.settings.onlineReserves || []).map(nm);
    // quem é do grupo online e não está nas salinhas: ausente (falta) ou ainda sem check-in (com o check-in começado)
    const skip = new Set(this.settings.skip.connections), started = source !== 'previa';
    const members = [...new Set([...og.ids, ...this.settings.online])].filter(id => byId[id] && !skip.has(id) && !back.includes(id));
    const absent = members.filter(id => !byId[id].active).map(id => ({ id, name: nm(id), argentina: sideSet.has(id) }));
    const noCheckin = started ? members.filter(id => byId[id].active && !byId[id].checkedInAt).map(id => ({ id, name: nm(id), argentina: sideSet.has(id) })) : [];
    return { name: og.name, sideAName: og.sideAName || '', source, hosts: hosts.map(nm), rounds: out, reforco: ref.map(nm), reserves, absent, noCheckin, voltou: back.map(nm), voltaList: (this.settings.onlineToPresencial || []).map(nm),
      scenarios: source === 'sorteio' ? [] : this.roomScenarios(), members: this.ogMembers().map(id => ({ id, name: nm(id), argentina: sideSet.has(id), online: this.isOnline(id) })) };
  }
  // o sorteio das salinhas para estas pessoas (sem gravar; o mesmo que o sorteio daria): guardado por um tempo
  roomsCalc(people) {
    const og = this.onlineGroup();
    const key = JSON.stringify([people.map(p => p.id), og, this.settings.online, this.settings.onlineReserves, this.settings.onlineToPresencial, this.settings.connPlan]);
    const cache = this._roomsCache instanceof Map ? this._roomsCache : (this._roomsCache = new Map());
    if (!cache.has(key)) {
      let res = null;
      try { res = this.buildRounds(people, 1, [], p => p.online).res; } catch { /* sem gente suficiente */ }
      if (cache.size > 24) cache.clear();
      cache.set(key, { ref: res ? res.reforco : [], back: res ? res.voltou : [], hosts: this.roomHosts(people), rounds: res ? res.rounds.map(r => ({ round: r.round, groups: r.groups, alone: r.alone || [] })) : [] });
    }
    return cache.get(key);
  }
  // quem é do grupo online (os 10 + quem está marcado online), sem quem não participa nem quem é falta
  ogMembers() {
    const og = this.onlineGroup(); if (!og) return [];
    const skip = new Set(this.settings.skip.connections), byId = Object.fromEntries(this.listPeople().map(p => [p.id, p]));
    return [...new Set([...og.ids, ...this.settings.online])].filter(id => byId[id] && byId[id].active && !skip.has(id));
  }
  // Cenários prontos para montar as salas do Teams antes do bloco: 5, 4 e 3 salas (quantas pessoas da Argentina vierem).
  // Quem sai primeiro: a lista "talvez falte" (a Liliana: o plano B de 4 salas é sempre sem ela), depois quem da Argentina
  // ainda não fez check-in (com o check-in começado), depois de trás para frente na lista. O resto do grupo online: como está agora (check-ins, ou todos antes deles).
  roomScenarios() {
    const og = this.onlineGroup();
    if (!og || !og.sideA || !og.sideA.length) return [];
    const byId = Object.fromEntries(this.listPeople().map(p => [p.id, p])), nm = id => (byId[id] ? byId[id].name : '?');
    const started = this.participants().length >= 2, members = this.ogMembers(), side = new Set(og.sideA);
    const ar = og.sideA.filter(id => members.includes(id));
    const base = members.filter(id => !side.has(id) && (!started || byId[id].checkedInAt));
    const order = [...(this.settings.connMaybe || []).filter(id => ar.includes(id)), ...ar.filter(id => started && !byId[id].checkedInAt), ...ar.slice().reverse()].filter((id, i, a) => a.indexOf(id) === i);
    const out = [];
    for (const k of [5, 4, 3]) {
      if (k > ar.length || k < 1) continue;
      const fora = order.slice(0, ar.length - k), present = [...ar.filter(id => !fora.includes(id)), ...base];
      out.push({ k, label: `${k} salas${fora.length ? ` · sem ${fora.map(id => nm(id).split(' ')[0]).join(' e ')}` : ''}`, present, fora: fora.map(nm) });
    }
    return out;
  }
  // Simulação (não grava nada): as salinhas se, do grupo online, estiverem exatamente estas pessoas; o resto como está agora
  simulateRooms(present) {
    const og = this.onlineGroup();
    if (!og) return null;
    const want = new Set((Array.isArray(present) ? present : []).map(Number)), members = new Set(this.ogMembers());
    const checked = this.participants(), base = checked.length >= 2 ? checked : this.participants({ all: true });
    const people = [...base.filter(p => !members.has(p.id)), ...this.participants({ all: true }).filter(p => members.has(p.id) && want.has(p.id))];
    const byId = Object.fromEntries(this.listPeople().map(p => [p.id, p])), nm = id => (byId[id] ? byId[id].name : '?');
    const { rounds, ref, hosts, back } = this.roomsCalc(people);
    return { present: [...want].filter(id => members.has(id)).map(nm), fora: [...members].filter(id => !want.has(id)).map(nm), hosts: hosts.map(nm), reforco: ref.map(nm), voltou: back.map(nm), sideAName: og.sideAName || '', rounds: this.roomsOut(rounds, og, ref, hosts, back, nm) };
  }
  roomsOut(rounds, og, ref, hosts, back, nm) {
    const sideSet = new Set(og.sideA || []), inOg = new Set([...og.ids, ...this.settings.online, ...ref].filter(id => !back.includes(id))), refSet = new Set(ref);
    return rounds.map(r => {
      const nums = this.roomNumbers(r.groups, ref, hosts, back);
      const rooms = r.groups.filter(g => nums.has(g)).map(g => ({ n: nums.get(g), host: g.filter(id => sideSet.has(id)).map(nm), guests: g.filter(id => !sideSet.has(id)).map(id => ({ name: nm(id), online: this.isOnline(id), reforco: refSet.has(id) })) }))
        .sort((a, b) => a.n - b.n);
      return { round: r.round, rooms, alone: r.alone.filter(id => inOg.has(id)).map(nm) };
    });
  }

  assignQueues(round) {
    const groups = this.groupsOfRound(round);
    const questions = this.listQuestions();
    const seenByPerson = {};
    for (const s of db.prepare('SELECT person_id, question_id FROM seen').all()) (seenByPerson[s.person_id] = seenByPerson[s.person_id] || []).push(s.question_id);
    const queues = buildQueues({ groups: groups.map(g => g.members), round, questions, seenByPerson, mode: this.settings.questionMode });
    const upd = db.prepare('UPDATE groups SET queue = ?, position = 0 WHERE id = ?');
    groups.forEach((g, i) => upd.run(JSON.stringify(queues[i]), g.id));
  }

  /* ---------------- fases do bloco de conexões ---------------- */
  // Timer genérico (uma etapa por vez): kind = matching | talk | break | ranking
  startTimer(kind, seconds) {
    const s = Math.max(1, Number(seconds) || 1);
    this.state.conn.timer = { kind, startedAt: now(), endsAt: now() + s * 1000, duration: s, paused: false, remaining: null };
    this.rearmTimer();
  }
  stopTimer() { this.clearTimer(); this.state.conn.timer = null; }
  rearmTimer() {
    this.clearTimer();
    const t = this.state.conn.timer;
    if (!t || t.paused) return;
    const ms = t.endsAt - now();
    if (ms <= 0) { this.expireTimer(); return; }
    this.timer = setTimeout(() => this.expireTimer(), ms + 30);
  }
  clearTimer() { if (this.timer) { clearTimeout(this.timer); this.timer = null; } }
  // O que acontece quando a etapa acaba (também usado por "Pular etapa" no painel)
  expireTimer() {
    const c = this.state.conn, t = c.timer;
    this.clearTimer();
    if (!t) return;
    c.timer = null;
    if (t.kind === 'matching' && c.phase === 'matching') return this.startTalk();
    if (t.kind === 'talk' && c.phase === 'talk') return this.endTalk();
    if (t.kind === 'break' && c.phase === 'roundEnd') return this.afterBreak();
    if (t.kind === 'ranking' && c.phase === 'ranking') return this.lockRanking(); // o tempo acabou: a votação fecha; o match sai quando o Doc liberar
    this.commit();
  }
  auto() { return !!this.settings.autoFlow; }

  reveal(round) {
    const c = this.state.conn;
    round = Number(round) || (c.round + 1);
    if (round < 1 || round > TOTAL_ROUNDS) throw new Error('Rodada inválida.');
    if (!this.groupsOfRound(round).length) throw new Error(`As duplas da viagem ${round} ainda não foram geradas.`);
    if (c.phase === 'talk') this.finishTalk();
    this.stopTimer();
    c.phase = 'matching'; c.round = round;
    this.state.block = 'connections'; this.state.detour = null; this.syncCursor('connections');
    this.assignQueues(round);
    if (this.auto() && Number(this.settings.findSeconds) > 0) this.startTimer('matching', this.settings.findSeconds);
    this.commit({ title: `Viagem ${round} · ${eraOfRound(round).year}`, body: 'Sua dupla foi revelada. Encontre essa pessoa na sala!', es: { title: `Viaje ${round} · ${eraOfRound(round).year}`, body: '¡Tu pareja fue revelada! Encuéntrala en la sala.' } });
  }
  // Botão único do painel: sorteia (se preciso) e começa a viagem 1.
  startJourney() {
    const c = this.state.conn;
    if (c.played >= 1 || !['idle', 'ready'].includes(c.phase)) throw new Error('As viagens já começaram. Use os controles da viagem em andamento ou resete o bloco.');
    if (!c.generatedAt || c.phase === 'idle') this.generate({ fromRound: 1 });
    this.reveal(1);
  }
  startTalk() {
    const c = this.state.conn;
    if (c.phase !== 'matching') throw new Error('Revele as duplas antes de iniciar a conversa.');
    const dur = Math.max(10, Number(this.settings.roundSeconds) || 120);
    c.phase = 'talk';
    c.played = Math.max(c.played || 0, c.round);
    this.startTimer('talk', dur);
    this.commit({ title: 'Conversa liberada!', body: `Vocês têm ${human(dur)}. Boa viagem!`, es: { title: '¡A conversar!', body: `Tienen ${human(dur, 'y')}. ¡Buen viaje!` } });
  }
  pause() {
    const t = this.state.conn.timer;
    if (!t || t.paused) return;
    t.paused = true; t.remaining = Math.max(0, Math.round((t.endsAt - now()) / 1000));
    this.clearTimer(); this.commit();
  }
  resume() {
    const t = this.state.conn.timer;
    if (!t || !t.paused) return;
    t.paused = false; t.endsAt = now() + t.remaining * 1000; t.remaining = null;
    this.rearmTimer(); this.commit();
  }
  addTime(seconds) {
    const t = this.state.conn.timer;
    if (!t) return;
    const s = Number(seconds) || 30;
    if (t.paused) t.remaining = Math.max(0, t.remaining + s); else t.endsAt = Math.max(now(), t.endsAt + s * 1000);
    t.duration = Math.max(1, t.duration + s);
    this.rearmTimer(); this.commit();
  }
  skip() { // encerra a etapa atual agora (ou avança quando não há timer)
    const c = this.state.conn;
    if (c.timer) return this.expireTimer();
    if (c.phase === 'matching') return this.startTalk();
    if (c.phase === 'talk') return this.endTalk();
    if (c.phase === 'roundEnd') return this.afterBreak();
    if (c.phase === 'howto') return this.openRanking();
    if (c.phase === 'ranking') return c.locked ? this.computeResults() : this.lockRanking();
    throw new Error('Nada para pular nesta fase.');
  }
  finishTalk() {
    // marca as perguntas vistas por cada pessoa (até a posição alcançada)
    const c = this.state.conn;
    const ins = db.prepare('INSERT OR IGNORE INTO seen (person_id, question_id, round) VALUES (?, ?, ?)');
    for (const g of this.groupsOfRound(c.round)) {
      const upto = Math.min(g.position, g.queue.length - 1);
      for (let i = 0; i <= upto; i++) for (const m of g.members) ins.run(m, g.queue[i], c.round);
    }
    this.stopTimer();
  }
  endTalk() {
    const c = this.state.conn;
    if (c.phase !== 'talk') return;
    this.finishTalk();
    c.phase = 'roundEnd';
    const last = c.round >= TOTAL_ROUNDS;
    if (this.auto()) {
      const brk = Number(this.settings.breakSeconds);
      if (brk > 0) this.startTimer('break', brk); else { this.commit(); return this.afterBreak(); }
    }
    this.commit({ title: '88 MPH!', body: last ? 'Fim das viagens. Avalie as conversas no celular.' : 'Tempo esgotado. Próxima viagem chegando!', es: { title: '88 MPH!', body: last ? 'Fin de los viajes. Evalúa las conversaciones en tu celular.' : '¡Se acabó el tiempo! Ya viene el próximo viaje.' } });
  }
  afterBreak() {
    const c = this.state.conn;
    if (c.phase !== 'roundEnd') return;
    this.stopTimer();
    if (c.round < TOTAL_ROUNDS) return this.reveal(c.round + 1);
    return this.openHowto();
  }

  // Depois da última viagem: a tela "como funciona o match" (telão e celulares), até o Doc liberar a votação.
  openHowto() {
    const c = this.state.conn;
    if (c.phase === 'talk') this.finishTalk();
    if (!(c.played >= 1)) throw new Error('Nenhuma viagem foi realizada ainda.');
    this.stopTimer();
    c.phase = 'howto'; c.locked = false;
    this.state.block = 'connections';
    this.commit({ title: 'Como funciona o match', body: 'Olhe para o telão: daqui a pouco você vota aqui no celular.', es: { title: 'Cómo funciona el match', body: 'Mira la pantalla: en un momento votas aquí en tu celular.' } });
  }
  // A votação: cada pessoa ordena as pessoas com quem conversou. seconds: quanto tempo fica aberta (0 = até o Doc fechar).
  openRanking(seconds) {
    const c = this.state.conn;
    if (c.phase === 'talk') { this.finishTalk(); }
    if (!(c.played >= 1)) throw new Error('Nenhuma viagem foi realizada ainda.');
    this.stopTimer();
    c.phase = 'ranking'; c.locked = false;
    this.state.block = 'connections';
    const secs = seconds === undefined || seconds === null ? (this.auto() ? Number(this.settings.rankingSeconds) || 0 : 0) : Math.max(0, Math.min(1800, Number(seconds) || 0));
    if (secs > 0) this.startTimer('ranking', secs);
    this.commit({ title: 'Hora de votar', body: 'Coloque em ordem as pessoas com quem você conversou.', es: { title: 'Hora de votar', body: 'Ordena a las personas con las que conversaste.' } });
  }
  // fecha a votação (tempo esgotado ou o Doc): ninguém mais vota; o match sai quando o Doc liberar
  lockRanking() {
    const c = this.state.conn;
    if (c.phase !== 'ranking') throw new Error('A votação não está aberta.');
    this.stopTimer(); c.locked = true;
    this.commit({ title: 'Votação encerrada', body: 'O match já vai chegar.', es: { title: 'Votación cerrada', body: 'El match ya viene.' } });
  }
  everyoneRanked() {
    const c = this.state.conn;
    if (!c.played) return false;
    const exists = new Set(this.participants().map(p => p.id));
    const ids = new Set(this.allGroups().filter(g => g.round <= c.played).flatMap(g => g.members).filter(id => exists.has(id)));
    const ranked = new Set(db.prepare('SELECT DISTINCT person_id FROM person_ranks').all().map(r => r.person_id));
    return ids.size > 0 && [...ids].every(id => ranked.has(id));
  }
  roundsOfPerson(personId) {
    const c = this.state.conn;
    const out = [];
    for (let r = 1; r <= (c.played || 0); r++) { const g = this.groupOfPerson(personId, r); if (g) out.push({ round: r, group: g }); }
    return out;
  }
  // as pessoas com quem cada um conversou nas viagens já feitas (uma vez cada, na ordem em que conversaram; o trio conta as duas)
  partnersOf(personId) {
    const exists = new Set(this.listPeople().map(p => p.id)), seen = new Set(), out = [];
    for (const { round, group } of this.roundsOfPerson(personId)) {
      for (const id of group.members) if (id !== Number(personId) && exists.has(id) && !seen.has(id)) { seen.add(id); out.push({ id, round }); }
    }
    return out;
  }
  // a votação: { id da pessoa: posição } com todas as pessoas com quem conversou, posições 1..N sem repetir
  submitRanking(personId, ranks) {
    const c = this.state.conn;
    if (c.phase !== 'ranking') throw new Error('A votação não está aberta.');
    if (c.locked) throw new Error('A votação já foi encerrada.');
    const partners = this.partnersOf(personId);
    if (!partners.length) throw new Error('Você não participou de nenhuma viagem.');
    const given = partners.map(p => Number((ranks || {})[p.id]));
    const sorted = given.slice().sort((a, b) => a - b);
    if (sorted.some((v, i) => v !== i + 1)) throw new Error('Coloque todas as pessoas em ordem (1º, 2º, 3º…) sem repetir posições.');
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM person_ranks WHERE person_id = ?').run(Number(personId));
      const ins = db.prepare('INSERT INTO person_ranks (person_id, partner_id, rank, submitted_at) VALUES (?, ?, ?, ?)');
      partners.forEach((p, i) => ins.run(Number(personId), p.id, given[i], iso()));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    this.commit();
  }
  // pessoa -> { pessoa votada: posição }
  rankingsMap() {
    const map = {};
    for (const r of db.prepare('SELECT * FROM person_ranks').all()) (map[r.person_id] = map[r.person_id] || {})[r.partner_id] = r.rank;
    return map;
  }
  computeResults() {
    const c = this.state.conn;
    if (!(c.played >= 1)) throw new Error('Nenhuma viagem foi realizada ainda.');
    const exists = new Set(this.listPeople().map(p => p.id));
    const groups = this.allGroups().filter(g => g.round <= c.played).map(g => ({ ...g, members: g.members.filter(id => exists.has(id)) })).filter(g => g.members.length >= 2);
    const ids = new Set(); groups.forEach(g => g.members.forEach(id => ids.add(id)));
    const byId = Object.fromEntries(this.listPeople().map(p => [p.id, p]));
    const res = computeResults({ groups, rankings: this.rankingsMap(), personIds: [...ids], affinity: (a, b) => affinity(byId[a], byId[b]) });
    db.exec('BEGIN');
    try {
      db.exec('DELETE FROM results');
      const ins = db.prepare('INSERT INTO results (person_id, match_id, mutual, score, detail) VALUES (?, ?, ?, ?, ?)');
      for (const [pid, r] of Object.entries(res)) ins.run(Number(pid), r.match, r.mutual, r.score, JSON.stringify(r.detail));
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    this.stopTimer();
    c.phase = 'results'; c.resultsAt = iso();
    this.state.block = 'connections';
    this.commit({ title: 'Sua conexão do futuro chegou!', body: 'Abra o app para descobrir com quem você deve continuar o papo.', es: { title: '¡Llegó tu conexión del futuro!', body: 'Abre la app para descubrir con quién debes seguir la charla.' } });
  }
  resultOf(personId) {
    const r = db.prepare('SELECT * FROM results WHERE person_id = ?').get(Number(personId));
    if (!r) return null;
    // o celular não recebe como cada um votou nele nem a pontuação (dela sairia o voto do outro): "ninguém vê a sua ordem"
    const detail = parse(r.detail, []).map(({ aff, theirs, score, ...d }) => ({ ...d, partner: this.publicPerson(this.personById(d.id)) })).filter(d => d.partner);
    return { match: this.publicPerson(this.personById(r.match_id), true), mutual: !!r.mutual, detail };
  }

  groupStep(personId, dir, from) {
    const c = this.state.conn;
    if (c.phase !== 'talk') throw new Error('A conversa não está em andamento.');
    const g = this.groupOfPerson(personId, c.round);
    if (!g) throw new Error('Você não está em nenhuma dupla nesta viagem.');
    // se o celular estava vendo outra posição (a dupla já avançou), não avança de novo
    if (from !== undefined && from !== null && Number(from) !== g.position) return { groupId: g.id, position: g.position, members: g.members, ignored: true };
    const pos = Math.max(0, Math.min(g.queue.length - 1, g.position + (dir < 0 ? -1 : 1)));
    db.prepare('UPDATE groups SET position = ? WHERE id = ?').run(pos, g.id);
    return { groupId: g.id, position: pos, members: g.members };
  }

  /* ---------------- blocos / mensagem / settings ---------------- */
  setBlock(block) {
    if (!BLOCKS.includes(block)) throw new Error('Bloco inválido.');
    const wasOff = this.state.block === 'standby';
    this.state.block = block;
    if (block === 'stage' && this.settings.stageMutes) this.state.audio.mode = 'off';
    // mensagem e "olhos no telão" são telas avulsas (fora do roteiro); as outras levam o cursor junto
    if (block === 'message' || block === 'standby') { this.state.detour = block; this.holdJourney(); }
    else { this.state.detour = null; this.syncCursor({ welcome: 'checkin', connections: 'connections', closing: 'closing', stage: 'stage', doc: 'doc' }[block]); if (block === 'connections') this.releaseJourney(); else this.holdJourney(); }
    const notices = {
      message: { title: this.state.message.title, body: this.state.message.body },
      welcome: wasOff ? NOTICES.back() : null,
      connections: wasOff ? { title: 'Circuitos ligados', body: 'O bloco Conexões está começando.', es: { title: 'Circuitos encendidos', body: 'El bloque Conexiones está por comenzar.' } } : null,
      closing: NOTICES.closing(),
    };
    this.commit(notices[block] || null);
  }
  setMessage(m, show = false) {
    this.state.message = { title: String(m.title || '').trim(), body: String(m.body || '').trim(), emoji: String(m.emoji || '📣').trim() };
    if (show) { this.state.block = 'message'; this.state.detour = 'message'; this.holdJourney(); }
    this.commit(show ? { title: this.state.message.title, body: this.state.message.body } : null);
  }
  updateSettings(partial) {
    const s = this.settings;
    if (partial.roundSeconds !== undefined) s.roundSeconds = Math.max(10, Math.min(3600, Number(partial.roundSeconds) || 120));
    if (partial.questionMode !== undefined) { s.questionMode = QUESTION_MODES.includes(partial.questionMode) ? partial.questionMode : 'rodada'; if (this.state.conn.phase === 'matching') this.assignQueues(this.state.conn.round); }
    if (partial.findSeconds !== undefined) s.findSeconds = Math.max(0, Math.min(600, Number(partial.findSeconds) || 0));
    if (partial.breakSeconds !== undefined) s.breakSeconds = Math.max(0, Math.min(120, Number(partial.breakSeconds) || 0));
    if (partial.rankingSeconds !== undefined) s.rankingSeconds = Math.max(0, Math.min(1800, Number(partial.rankingSeconds) || 0));
    if (partial.autoFlow !== undefined) s.autoFlow = !!partial.autoFlow;
    if (partial.showMutualOnScreen !== undefined) s.showMutualOnScreen = !!partial.showMutualOnScreen;
    if (partial.showFormHints !== undefined) s.showFormHints = !!partial.showFormHints;
    for (const k of ['eventName', 'welcomeText', 'closingText', 'standbyText', 'stageText']) if (partial[k] !== undefined) s[k] = String(partial[k]);
    if (partial.stageMutes !== undefined) s.stageMutes = !!partial.stageMutes;
    if (partial.confidencial !== undefined) s.confidencial = !!partial.confidencial; // modo confidencial (só a senha mestra muda)
    if (partial.appLang !== undefined) s.appLang = partial.appLang === 'en' ? 'en' : 'pessoa';
    if (partial.transitions !== undefined) s.transitions = !!partial.transitions;
    if (partial.checkinCounts !== undefined) s.checkinCounts = !!partial.checkinCounts;
    if (partial.transitionSeconds !== undefined) s.transitionSeconds = Math.max(1, Math.min(30, Math.round((Number(partial.transitionSeconds) || 1.5) * 2) / 2)); // de meio em meio segundo
    if (partial.skip !== undefined) s.skip = this.cleanSkip({ ...s.skip, ...(partial.skip && typeof partial.skip === 'object' ? partial.skip : {}) });
    if (partial.online !== undefined) s.online = this.cleanIds(partial.online);                 // Conexões: quem participa online
    if (partial.onlineReserves !== undefined) s.onlineReserves = this.cleanIds(partial.onlineReserves); // Conexões: reservas do grupo online
    if (partial.onlineToPresencial !== undefined) s.onlineToPresencial = this.cleanIds(partial.onlineToPresencial); // Conexões: quem volta para o presencial
    if (partial.connMaybe !== undefined) s.connMaybe = this.cleanIds(partial.connMaybe); // Conexões: quem talvez falte (plano B na colinha)
    if (partial.connGroups !== undefined) s.connGroups = this.cleanConnGroups(partial.connGroups); // Conexões: grupos à parte (ex.: Argentina)
    if (partial.connPlan !== undefined) s.connPlan = this.cleanConnPlan(partial.connPlan);          // Conexões: plano fixado do grupo geral
    // áudio próprio: só endereços http(s) ou caminhos do próprio site
    // vídeos do Doc parado/falando: um ou mais endereços (separados por espaço, vírgula ou linha)
    for (const k of ['docIdleVideoUrl', 'docTalkVideoUrl']) if (partial[k] !== undefined) s[k] = String(partial[k]).split(/[\s,]+/).filter(u => /^(https?:\/\/|\/)[^\s"'<>]*$/i.test(u)).slice(0, 12).join(' ').slice(0, 3000);
    for (const k of ['musicUrl', 'ambientUrl', 'docVideoUrl', 'docImageUrl', 'docOpenVideo', 'docCloseVideo']) if (partial[k] !== undefined) { const u = String(partial[k]).trim(); s[k] = /^(https?:\/\/|\/)[^\s"'<>]*$/i.test(u) ? u.slice(0, 500) : ''; }
    for (const k of ['docOpenText', 'docCloseText']) if (partial[k] !== undefined) s[k] = String(partial[k]).replace(/\s+/g, ' ').trim().slice(0, 600);
    // Spotify: o "Client ID" do app criado no painel de desenvolvedor do Spotify (não é segredo) e se o intervalo toca o Spotify
    if (partial.spotifyClientId !== undefined) { const id = String(partial.spotifyClientId).trim(); s.spotifyClientId = /^[0-9a-zA-Z]{20,64}$/.test(id) ? id : ''; }
    if (partial.spotifyBreak !== undefined) s.spotifyBreak = !!partial.spotifyBreak;
    if (partial.docVoice !== undefined) s.docVoice = !!partial.docVoice;
    if (partial.docVideoFull !== undefined) s.docVideoFull = !!partial.docVideoFull;
    if (partial.docVoiceName !== undefined) s.docVoiceName = clip(partial.docVoiceName, 80);
    if (partial.docRate !== undefined) s.docRate = Math.max(.7, Math.min(1.4, Math.round((Number(partial.docRate) || 1) * 100) / 100));
    if (partial.steps !== undefined) {
      const list = cleanSteps(partial.steps);
      if (!list.length) throw new Error('O roteiro precisa de pelo menos um passo.');
      s.steps = list;
      if (!this.stepById(this.state.step)) this.state.step = list[0].id; // o passo que estava no ar foi removido
      const cur = this.currentStep();                                   // mudou o texto do passo que está no ar: reflete na hora
      if (!this.state.detour && cur.type === 'message' && this.state.block === 'message') this.state.message = { title: cur.title, body: cur.body, emoji: cur.emoji };
    }
    if (Array.isArray(partial.agenda)) s.agenda = partial.agenda.map(a => ({ time: String(a.time || ''), title: String(a.title || '') })).filter(a => a.title);
    this.commit();
  }
  resetConnections() {
    db.exec('DELETE FROM groups; DELETE FROM seen; DELETE FROM person_ranks; DELETE FROM results;');
    this.clearTimer();
    this.state.conn = defaultConn();
    this.commit();
  }
  setScene(scene) {
    const ok = ['auto', 'logo'];
    this.state.screen.scene = ok.includes(scene) ? scene : 'auto';
    this.commit();
  }
  setScreenQr(on) {
    this.state.screen.qrVisible = on === true;
    this.commit();
  }
  // Reiniciar tudo: o roteiro volta para o primeiro passo e somem check-ins, duplas, avaliações e a mensagem do Doc.
  // keepCheckins: as pessoas continuam a bordo (útil para recomeçar com a sala já cheia). Pessoas, fotos, perguntas,
  // roteiro e textos não são tocados. (Sucesso e cenas são reiniciados pelo servidor, que conhece esses blocos.)
  resetEvent({ keepCheckins = false } = {}) {
    this.resetConnections();
    db.exec('DELETE FROM words; DELETE FROM feedback;'); // as respostas da nuvem de palavras e o feedback do encerramento
    if (!keepCheckins) db.exec("UPDATE people SET checked_in_at = NULL, token = NULL;");
    this.state.presentation = null; this.state.returnStep = null; this.state.drawn = {};
    this.state.doc = defaultDoc();
    this.state.screen = Object.assign({}, DEFAULT_SCREEN);
    this.applyStep(this.settings.steps[0].id); // o roteiro volta para o começo
  }
  // Reiniciar o check-in: todo mundo escolhe o nome de novo. As Conexões vão junto, porque as duplas dependem de quem está a bordo.
  resetCheckins() {
    db.exec('DELETE FROM groups; DELETE FROM seen; DELETE FROM person_ranks; DELETE FROM results;');
    this.clearTimer(); this.state.conn = defaultConn();
    db.exec("UPDATE people SET checked_in_at = NULL, token = NULL; DELETE FROM words; DELETE FROM feedback;");
    this.commit();
  }
  logoutAll() {
    db.exec('UPDATE people SET token = NULL WHERE token IS NOT NULL');
    this.commit();
  }
  // utilidades de teste
  testCheckinAll() { db.prepare('UPDATE people SET checked_in_at = COALESCE(checked_in_at, ?) WHERE active = 1').run(iso()); this.commit(); }
  testRandomRankings() {
    const c = this.state.conn;
    if (c.phase !== 'ranking') throw new Error('Abra a avaliação antes.');
    for (const p of this.participants()) {
      const partners = this.partnersOf(p.id);
      if (!partners.length) continue;
      const ranks = partners.map((_, i) => i + 1).sort(() => Math.random() - 0.5);
      const obj = {}; partners.forEach((x, i) => { obj[x.id] = ranks[i]; });
      try { this.submitRanking(p.id, obj); } catch { /* ignora */ }
    }
    this.commit();
  }

  /* ---------------- De Volta para o Sucesso ---------------- */
  // A viagem (cronômetro das Conexões) espera quando o evento sai do passo Conexões — para uma
  // dinâmica do Sucesso, outro passo do roteiro ou uma tela avulsa — e continua de onde parou quando
  // o evento volta. Se foi o Doc que pausou na mão, ela continua pausada.
  pausedTimerKey() {
    const { phase, round, timer } = this.state.conn;
    if (!timer || !timer.paused) return null;
    return JSON.stringify([phase, round, timer.kind, timer.endsAt, timer.remaining, timer.duration]);
  }
  holdJourney() {
    const c = this.state.conn, t = c.timer;
    if (!t || t.paused) return;
    t.paused = true; t.remaining = Math.max(0, Math.round((t.endsAt - now()) / 1000)); this.clearTimer();
    c.held = this.pausedTimerKey();
  }
  releaseJourney() {
    const c = this.state.conn, t = c.timer, held = c.held; c.held = null;
    if (!held || !t || !t.paused || held !== this.pausedTimerKey()) return;
    t.paused = false; t.endsAt = now() + t.remaining * 1000; t.remaining = null; this.rearmTimer();
  }
  setPresentation(selection, { silent = false } = {}) {
    const previous = this.state.presentation;
    if (!selection) {
      if (!previous) return null;
      this.state.presentation = null;
      if (!silent) this.commit({ title: 'Back to the townhall', body: 'Check your phone.' });
      return null;
    }
    this.holdJourney();
    const { roomId, activityId, title, question, ownerId } = selection;
    this.state.presentation = { roomId, activityId, title, question, ownerId };
    this.commit({ title: 'De Volta para o Sucesso', body: `📱 ${title}` });
    return this.presentation();
  }
  presentation() {
    const p = this.state.presentation;
    if (!p) return null;
    const d = p.draw; // o texto da resposta sorteada não vai no estado público (só telão logado e o próprio sorteado)
    return { roomId: p.roomId, activityId: p.activityId, title: p.title, question: p.question, revealed: p.activityId !== 'd4' && !!p.revealed, draw: d ? { name: d.name, at: d.at, talk: d.talk, n: d.n || 1, of: d.of || 1 } : null };
  }
  // Sorteio de viajante (dinâmicas com tempo de fala): o estado fica aqui para o Painel do Doc,
  // o telão e o celular do sorteado mostrarem a mesma coisa.
  drawKey(roundId) { const p = this.state.presentation; return `${p.roomId}:${p.activityId}:${roundId}`; }
  drawnIds(roundId) { return this.state.presentation ? (this.state.drawn[this.drawKey(roundId)] || []).slice() : []; }
  setDraw(winner, roundId, talkSeconds, round = {}) {
    const p = this.state.presentation;
    if (!p) throw new Error('Nenhuma dinâmica em exibição.');
    const key = this.drawKey(roundId), keys = Object.keys(this.state.drawn);
    if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete this.state.drawn[k];
    (this.state.drawn[key] = this.state.drawn[key] || []).push(winner.id);
    const s = Math.max(10, Number(talkSeconds) || 60);
    p.draw = { responseId: winner.id, name: winner.name, answer: winner.answer, personId: winner.personId || null, at: now(), n: round.n || 1, of: round.of || 1, talk: { duration: s, remaining: s, endsAt: null } };
    this.commit({ title: 'Viajante sorteado', body: winner.name, es: { title: 'Viajero sorteado', body: winner.name } });
    return p.draw;
  }
  drawTalk(action) {
    const d = this.state.presentation && this.state.presentation.draw;
    if (!d) throw new Error('Nenhum sorteio em andamento.');
    const t = d.talk, running = t.endsAt !== null && t.endsAt > now();
    if (action === 'start') { if (!running) { const left = t.endsAt === null && t.remaining > 0 ? t.remaining : t.duration; t.remaining = left; t.endsAt = now() + left * 1000; } }
    else if (action === 'pause') { if (t.endsAt !== null) { t.remaining = Math.max(0, Math.ceil((t.endsAt - now()) / 1000)); t.endsAt = null; } }
    else if (action === 'reset') { t.remaining = t.duration; t.endsAt = null; }
    else throw new Error('Comando inválido.');
    this.commit();
  }
  closeDraw() {
    const p = this.state.presentation;
    if (!p || !p.draw) return;
    p.draw = null; this.commit();
  }
  // As respostas ficam guardadas enquanto chegam: a nuvem de palavras só vai para o telão quando o Doc revela.
  setReveal(on) {
    const p = this.state.presentation;
    if (!p) throw new Error('Nenhuma dinâmica em exibição.');
    if (on && p.activityId === 'd4') throw Object.assign(new Error('As respostas do Look Ahead aparecem na nuvem do encerramento do Sucesso.'), { status: 409 });
    p.revealed = !!on;
    this.commit(on ? { title: 'Respostas reveladas', body: 'Olhe para o telão.', es: { title: 'Respuestas reveladas', body: 'Mira la pantalla.' } } : null);
  }

  /* ---------------- Visão 2027 (o Doc) ---------------- */
  // A mensagem é escrita no servidor (server/doc.js); aqui fica o estado que o painel, o telão e os celulares leem.
  setDocGenerating() {
    const d = this.state.doc;
    if (d.status === 'generating') throw Object.assign(new Error('O Doc já está escrevendo a mensagem. Aguarde.'), { status: 409 });
    d.status = 'generating'; d.error = ''; this.commit();
  }
  setDocMessage(message) {
    const d = this.state.doc;
    d.message = message; d.status = message ? 'ready' : 'idle'; d.error = ''; d.rev = (d.rev || 0) + 1;
    if (!message) { d.play = null; d.phones = false; }
    this.commit();
  }
  setDocError(msg) { const d = this.state.doc; d.status = d.message ? 'ready' : 'idle'; d.error = String(msg || 'Não foi possível gerar a mensagem.'); this.commit(); }
  // Cena no telão: começar, pausar/retomar, ir para outra parte. Cada comando aumenta o "seq" para o telão
  // saber que deve pular para a parte pedida (dentro de uma parte, o telão avança sozinho no fim da fala).
  docPlay(action, { part, total } = {}) {
    const d = this.state.doc;
    if (!d.message) throw Object.assign(new Error('Gere a mensagem do Doc antes.'), { status: 409 });
    if (this.state.block !== 'doc' || this.state.presentation) throw Object.assign(new Error('Coloque a Visão 2027 no ar (no roteiro) antes.'), { status: 409 });
    const last = Math.max(0, (Number(total) || 1) - 1), p = d.play, seq = ((p && p.seq) || 0) + 1, at = now();
    if (action === 'start') d.play = { seq, part: 0, paused: false, at };
    else if (action === 'stop') d.play = null;
    else if (!p) throw Object.assign(new Error('A cena ainda não começou.'), { status: 409 });
    else if (action === 'pause') d.play = { ...p, paused: true };
    else if (action === 'resume') d.play = { ...p, seq, paused: false, at };
    else if (action === 'next') d.play = { seq, part: Math.min(last, p.part + 1), paused: false, at };
    else if (action === 'prev') d.play = { seq, part: Math.max(0, p.part - 1), paused: false, at };
    else if (action === 'goto') d.play = { seq, part: Math.max(0, Math.min(last, Math.round(Number(part) || 0))), paused: false, at };
    else throw Object.assign(new Error('Comando inválido.'), { status: 400 });
    this.commit(action === 'start' ? { title: 'Visão 2027', body: 'O Doc chegou de 2027. Olhe para o telão!', es: { title: 'Visión 2027', body: '¡El Doc llegó de 2027! Mira la pantalla.' } } : null);
  }
  setDocPhones(on) {
    const d = this.state.doc;
    if (on && !d.message) throw Object.assign(new Error('Gere a mensagem do Doc antes.'), { status: 409 });
    d.phones = !!on; this.commit(on ? { title: 'Mensagem do Doc', body: 'A visão de 2027 chegou no seu celular.', es: { title: 'Mensaje del Doc', body: 'La visión de 2027 llegó a tu celular.' } } : null);
  }
  // Clipes com a boca sincronizada (gerados em server/lipsync.js): progresso, resultado e se o telão usa ou não
  lipStart({ total, want, seconds, usd }) {
    const d = this.state.doc;
    if (!d.message) throw Object.assign(new Error('Gere a mensagem do Doc antes.'), { status: 409 });
    if (d.lip && d.lip.status === 'generating') throw Object.assign(new Error('Os clipes já estão sendo gerados. Aguarde.'), { status: 409 });
    d.lip = { status: 'generating', rev: d.rev, use: true, total, done: 0, failed: 0, want, clips: {}, errors: [], seconds, usd, startedAt: now(), endedAt: null, error: '' };
    this.commit();
    return d.lip;
  }
  lipProgress(lip, { done, failed, clips, errors }) {
    if (this.state.doc.lip !== lip) return; // apagado ou gerado de novo no meio do caminho
    Object.assign(lip, { done, failed, clips: JSON.parse(JSON.stringify(clips)), errors: errors.slice(-12) });
    this.commit();
  }
  lipEnd(lip, { clips, failed, errors, error }) {
    if (this.state.doc.lip !== lip) return;
    const ok = Object.keys(clips || {}).length;
    Object.assign(lip, { clips: clips || {}, failed: failed || 0, errors: (errors || []).slice(-12), endedAt: now(), error: error || '',
      status: error && !ok ? 'error' : failed ? 'partial' : 'ready', done: error ? lip.done : lip.total });
    this.commit();
  }
  lipUse(on) { const l = this.state.doc.lip; if (!l) throw Object.assign(new Error('Não há clipes gerados.'), { status: 409 }); l.use = !!on; this.commit(); }
  lipClear() { this.state.doc.lip = null; this.commit(); }
  // Só as partes com todos os clipes prontos, e só se forem da versão atual do texto
  lipPublic() {
    const d = this.state.doc, l = d.lip;
    if (!l || !l.use || l.rev !== d.rev || !l.clips) return null;
    const clips = {};
    for (const [k, list] of Object.entries(l.clips)) if (Array.isArray(list) && list.length === (l.want || {})[k] && list.every(Boolean)) clips[k] = list.map(c => ({ url: c.url, text: c.text, seconds: c.seconds }));
    return Object.keys(clips).length ? { rev: l.rev, clips } : null;
  }
  // O que vai para todos (telão e celulares): a mensagem só depois que a cena começa ou é enviada aos celulares
  docPublic() {
    const d = this.state.doc, open = !!(d.play || d.phones);
    return { status: d.status, rev: d.rev || 0, play: d.play, phones: !!d.phones, ready: !!d.message, message: open ? d.message : null, lip: open ? this.lipPublic() : null };
  }

  /* ---------------- roteiro do evento ---------------- */
  stepById(id) { return (this.settings.steps || []).find(x => x.id === id) || null; }
  currentStep() { return this.stepById(this.state.step) || this.settings.steps[0]; }
  // Alguma ação antiga mudou a tela direto (ex.: revelar as duplas): o cursor do roteiro acompanha.
  syncCursor(type) {
    if (this.currentStep().type === type) return;
    const step = this.settings.steps.find(x => x.type === type);
    if (step) this.state.step = step.id;
  }
  // Coloca um passo do roteiro no ar (celulares e telão). As dinâmicas do Sucesso são ligadas pelo
  // servidor, que conhece a sala: aqui só o cursor anda e a viagem fica esperando.
  applyStep(id, { silent = false } = {}) {
    const step = this.stepById(id);
    if (!step) throw Object.assign(new Error('Esse passo não está mais no roteiro.'), { status: 404 });
    const before = this.currentStep();
    if (step.type === 'sucesso' && before.type !== 'sucesso') this.state.returnStep = before.id;
    this.state.step = step.id; this.state.detour = null;
    let notice = null;
    switch (step.type) {
      case 'checkin': this.state.block = 'welcome'; break;
      case 'stage': this.state.block = 'stage'; if (this.settings.stageMutes) this.state.audio.mode = 'off'; notice = { title: step.title, body: step.theme || this.settings.stageText, secret: true }; break;
      case 'connections': this.state.block = 'connections'; notice = { title: 'Conexões', body: '📱 Pegue o celular: esta dinâmica acontece no app.', es: { title: 'Conexiones', body: '📱 Toma tu celular: esta dinámica ocurre en la app.' } }; break;
      case 'message': this.state.message = { title: step.title, body: step.body, emoji: step.emoji }; this.state.block = 'message'; notice = { title: step.title, body: step.body }; break;
      case 'standby': this.state.block = 'standby'; break;
      case 'closing': this.state.block = 'closing'; notice = NOTICES.closing(); break;
      case 'doc': this.state.block = 'doc'; notice = { title: 'Visão 2027', body: 'Olhe para o telão: o Doc está chegando de 2027.', es: { title: 'Visión 2027', body: 'Mira la pantalla: el Doc está llegando de 2027.' } }; break;
      case 'cena': // cena do deck: atenção no telão; o som segue a regra dos blocos de fala (no intervalo, a música entra)
        this.state.block = 'cena';
        if (this.settings.stageMutes) this.state.audio.mode = step.cena === 'intervalo' ? 'spotify' : 'off'; // no intervalo, o Spotify
        notice = step.cena === 'nuvem' ? NOTICES.nuvem()
          : ['sucessocapa', 'capasucesso'].includes(step.cena) ? { title: 'De Volta para o Sucesso', body: 'Olhe para o telão: o bloco Sucesso vai começar.', es: { title: 'De Vuelta al Éxito', body: 'Mira la pantalla: el bloque Éxito va a comenzar.' } }
          : step.cena === 'sucfim' ? { title: 'De Volta para o Sucesso', body: 'Olhe para o telão: o encerramento do Sucesso.', es: { title: 'De Vuelta al Éxito', body: 'Mira la pantalla: el cierre del bloque Éxito.' } }
          : lookNotice(CENA_META[step.cena].name, confidentialStep(step)); // secret: no modo confidencial, só quem tem a senha mestra recebe
        break;
      default: break; // sucesso: a apresentação entra em seguida
    }
    if (step.type === 'connections') this.releaseJourney(); else this.holdJourney();
    if (!silent) this.commit(notice);
    return step;
  }
  // Bloco de fala no ar: o que o celular e o telão mostram
  stageInfo() {
    const step = this.currentStep();
    return step && step.type === 'stage' ? { title: step.title, theme: step.theme, speaker: step.speaker } : { title: 'Bloco', theme: '', speaker: '' };
  }
  setAudio({ mode, volume, out, beeps, sfx } = {}) {
    if (beeps !== undefined) this.state.audio.beeps = !!beeps;
    if (sfx !== undefined) this.state.audio.sfx = Math.max(0, Math.min(100, Math.round(Number(sfx) || 0)));
    if (mode !== undefined) { if (!AUDIO_MODES.includes(mode)) throw new Error('Modo de som inválido.'); this.state.audio.mode = mode; }
    if (out !== undefined) this.state.audio.out = out === 'painel' ? 'painel' : 'telao';
    if (volume !== undefined) this.state.audio.volume = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
    this.commit();
  }
  requireJourney() {
    if (this.state.presentation) throw Object.assign(new Error('Há uma dinâmica do Sucesso no telão. Volte ao Townhall antes de mudar o evento.'), { status: 409 });
  }

  /* ---------------- snapshots ---------------- */
  publicState() {
    const c = this.state.conn;
    const people = this.listPeople();
    const active = people.filter(p => p.active);
    const checked = active.filter(p => p.checkedInAt);
    // quem foi marcado como ausente depois das viagens não entra no placar dos votos (senão ele nunca fecha: "40 de 41")
    const exists = new Set(active.map(p => p.id));
    const rankingTotal = c.played ? new Set(this.allGroups().filter(g => g.round <= c.played).flatMap(g => g.members).filter(id => exists.has(id))).size : 0;
    const rankingDone = db.prepare('SELECT DISTINCT person_id AS id FROM person_ranks').all().filter(r => exists.has(r.id)).length;
    return {
      event: { name: this.settings.eventName, agenda: this.settings.agenda, welcomeText: this.settings.welcomeText, closingText: this.settings.closingText, standbyText: this.settings.standbyText, stageText: this.settings.stageText },
      block: this.state.block,
      message: this.state.message,
      counts: { checkedIn: checked.length, total: active.length },
      conn: {
        phase: c.phase, round: c.round, totalRounds: TOTAL_ROUNDS, played: c.played || 0,
        era: eraOfRound(Math.max(1, c.round || 1)), eras: ERAS, cats: CATEGORIES, timer: c.timer, worstLevel: c.worstLevel,
        generatedAt: c.generatedAt, resultsAt: c.resultsAt, rankingDone, rankingTotal, locked: !!c.locked,
        mutualPairs: (c.phase === 'results' && this.settings.showMutualOnScreen) ? this.mutualPairs() : [],
        mutualCount: c.phase === 'results' ? this.mutualPairs().length : 0,
      },
      screen: this.state.screen,
      presentation: this.presentation(),
      doc: this.docPublic(),
      stage: this.stageInfo(),
      // nuvem de palavras: open = os celulares pedem as duas respostas a quem ainda não respondeu (do check-in até o passo da nuvem) ·
      // live = as nuvens estão no telão (só aí as palavras vão para todos); cada nuvem = [termo, quantas pessoas]
      words: this.wordsLive() ? { open: true, live: true, ...this.wordsCloud() } : { open: this.wordsOpen(), live: false, count: db.prepare('SELECT COUNT(*) AS n FROM words').get().n, clouds: [[]] },
      // feedback do encerramento: aberto enquanto o encerramento está no ar; o telão mostra só quantas pessoas já responderam
      feedback: { open: this.feedbackOpen(), count: db.prepare('SELECT COUNT(*) AS n FROM feedback').get().n },
      epoch: this.epoch,
      step: { index: Math.max(0, this.settings.steps.findIndex(x => x.id === this.state.step)), count: this.settings.steps.length, type: this.currentStep().type, cena: this.currentStep().cena || null, transition: this.currentStep().transition !== false },
      audio: { mode: this.state.audio.mode, volume: this.state.audio.volume, out: this.state.audio.out || 'telao', beeps: this.state.audio.beeps !== false, sfx: this.state.audio.sfx === undefined ? 100 : this.state.audio.sfx },
      settings: { roundSeconds: this.settings.roundSeconds, findSeconds: this.settings.findSeconds, questionMode: this.settings.questionMode, breakSeconds: this.settings.breakSeconds, rankingSeconds: this.settings.rankingSeconds, autoFlow: !!this.settings.autoFlow, showFormHints: this.settings.showFormHints, transitions: this.settings.transitions !== false, checkinCounts: this.settings.checkinCounts !== false, transitionSeconds: this.settings.transitionSeconds || 1.5, appLang: this.settings.appLang === 'en' ? 'en' : 'pessoa',
        docVoice: this.settings.docVoice !== false, docVoiceName: this.settings.docVoiceName || '', docRate: this.settings.docRate || 1, docVideoUrl: this.settings.docVideoUrl || '', docVideoFull: !!this.settings.docVideoFull, docImageUrl: this.settings.docImageUrl || '', docIdleVideoUrl: this.settings.docIdleVideoUrl || '', docTalkVideoUrl: this.settings.docTalkVideoUrl || '',
        docOpenText: this.settings.docOpenText || '', docOpenVideo: this.settings.docOpenVideo || '', docCloseText: this.settings.docCloseText || '', docCloseVideo: this.settings.docCloseVideo || '' },
      now: now(),
    };
  }
  mutualPairs() {
    const rows = db.prepare('SELECT person_id, match_id FROM results WHERE mutual = 1').all();
    const seen = new Set(), out = [];
    for (const r of rows) {
      const k = [r.person_id, r.match_id].sort((a, b) => a - b).join('|');
      if (seen.has(k)) continue; seen.add(k);
      const a = this.personById(r.person_id), b = this.personById(r.match_id);
      if (a && b) out.push([a.name, b.name]);
    }
    return out;
  }
  meState(personId, shared = {}) {
    const p = this.personById(personId);
    if (!p) return null;
    const c = this.state.conn;
    // Estas listas são compartilhadas apenas durante uma transmissão síncrona aos celulares.
    const activeRound = c.round >= 1 && ['matching', 'talk', 'roundEnd'].includes(c.phase);
    if (activeRound || c.played) {
      shared.people ??= Object.fromEntries(this.listPeople().map(x => [x.id, x]));
      shared.groups ??= this.allGroups();
    }
    const groups = (shared.groups || []).filter(g => g.members.includes(p.id));
    let group = null;
    if (activeRound) {
      const g = groups.find(g => g.round === c.round);
      if (g) {
        const questions = shared.questions ??= Object.fromEntries(this.listQuestions().map(q => [q.id, q]));
        group = {
          id: g.id, round: c.round, code: String(g.idx + 1).padStart(2, '0'),
          partners: g.members.filter(id => id !== p.id).map(id => this.publicPerson(shared.people[id], true)).filter(Boolean),
          queue: g.queue.map(id => questions[id]).filter(Boolean).map(q => ({ id: q.id, text: q.text, ...(q.es ? { es: q.es } : {}), cat: q.cat })),
          position: Math.min(g.position, Math.max(0, g.queue.length - 1)),
          flags: checkGroups([g.members], shared.people).detail[0],
          room: ((shared.rooms ??= {})[c.round] ??= this.roomNumbers((shared.groups || []).filter(x => x.round === c.round).map(x => x.members))).get(g.members) || null, // salinha do grupo online
        };
      } else group = { missing: true, round: c.round, sitOut: ((c.aloneBy || {})[c.round] || []).includes(p.id) }; // sitOut: a dupla faltou e não sobrou ninguém para conversar nesta viagem
    }
    const conversations = groups.filter(g => g.round <= c.played).map(g => ({
      round: g.round, era: eraOfRound(g.round), partners: g.members.filter(id => id !== p.id).map(id => this.publicPerson(shared.people[id])).filter(Boolean),
    }));
    const rk = db.prepare('SELECT partner_id, rank FROM person_ranks WHERE person_id = ?').all(p.id);
    const ranking = rk.length ? Object.fromEntries(rk.map(r => [r.partner_id, r.rank])) : null;
    // quem a pessoa vota: cada pessoa com quem conversou, uma vez (o trio conta as duas)
    const toRank = [];
    if (['howto', 'ranking', 'results'].includes(c.phase) && shared.groups) {
      const seen = new Set([p.id]);
      for (const g of shared.groups.filter(x => x.round <= c.played && x.members.includes(p.id)).sort((a, b) => a.round - b.round)) {
        for (const id of g.members) if (!seen.has(id) && shared.people[id]) { seen.add(id); toRank.push({ ...this.publicPerson(shared.people[id]), round: g.round, era: eraOfRound(g.round) }); }
      }
    }
    const result = c.phase === 'results' ? this.resultOf(p.id) : null;
    const skip = { connections: this.skips('connections', p.id), sucesso: this.skips('sucesso', p.id) };
    return { person: { ...this.publicPerson(p), checkedInAt: p.checkedInAt }, group, conversations, toRank, ranking, result, skip, online: this.isOnline(p.id), connGroup: this.connGroupOf(p.id), connSide: this.connSideOf(p.id), words: this.wordsOf(p.id), feedback: this.feedbackOf(p.id) };
  }
  // Extração de dados das Conexões: duplas de cada viagem com as perguntas que tiveram, a avaliação
  // (ranking) de cada pessoa e a conexão sugerida (match) de cada uma.
  exportConnections() {
    const c = this.state.conn, played = c.played || 0;
    const byId = Object.fromEntries(this.listPeople().map(p => [p.id, p]));
    const who = id => { const p = byId[id]; return p ? { id: p.id, name: p.name, area: p.area, wl: p.wl, team: p.team } : { id, name: '(removido)', area: '', wl: '', team: '' }; };
    const questions = Object.fromEntries(this.listQuestions().map(q => [q.id, { ...q, catName: CATEGORIES[q.cat].name }]));
    const groups = this.allGroups(), rankings = this.rankingsMap(), code = g => String(g.idx + 1).padStart(2, '0');
    const results = Object.fromEntries(db.prepare('SELECT * FROM results').all().map(r => [r.person_id, r]));
    const rounds = [];
    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      const era = eraOfRound(r), talked = r <= played; // a conversa da viagem aconteceu (ou está acontecendo)
      rounds.push({ round: r, era: { label: era.label, year: era.year }, cat: this.settings.questionMode === 'mix' ? 'As três categorias' : catOfRound(r).name, talked, groups: groups.filter(g => g.round === r).map(g => ({
        code: code(g), members: g.members.map(who),
        // fila de perguntas da dupla; "shown" = até onde a dupla chegou durante a conversa
        questions: g.queue.map((id, i) => ({ text: (questions[id] || {}).text || '(pergunta removida)', cat: (questions[id] || {}).catName || '', shown: talked && i <= g.position })),
      })) });
    }
    const ids = [...new Set(groups.filter(g => g.round <= played).flatMap(g => g.members))];
    const people = ids.map(who).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(p => {
      const conversations = [];
      for (let r = 1; r <= played; r++) {
        const g = groups.find(x => x.round === r && x.members.includes(p.id)); if (!g) continue;
        for (const id of g.members) if (id !== p.id) { const mine = (rankings[p.id] || {})[id] || null, theirs = (rankings[id] || {})[p.id] || null; conversations.push({ round: r, year: eraOfRound(r).year, code: code(g), partner: who(id), gave: mine, got: theirs, points: (POINTS[mine] || 0) + (POINTS[theirs] || 0) }); }
      }
      const res = results[p.id];
      return { ...p, ranked: !!rankings[p.id], conversations, match: res && res.match_id ? who(res.match_id) : null, score: res ? res.score : null, mutual: !!(res && res.mutual), hasResult: !!res };
    });
    return { phase: c.phase, played, totalRounds: TOTAL_ROUNDS, rounds, people };
  }
  adminOverview() {
    const c = this.state.conn;
    const people = this.listPeople();
    const byId = Object.fromEntries(people.map(p => [p.id, p]));
    const rankings = this.rankingsMap();
    const generatedAt = c.generatedAt ? Date.parse(c.generatedAt) : null;
    const inRounds = new Set(this.allGroups().flatMap(g => g.members));
    // quem ficou sozinho no seu grupo à parte (ou no geral) não tem com quem fazer dupla: não conta como "entrou depois do sorteio"
    const alone = new Set(this.connPools(this.participants()).filter(p => p.people.length === 1).map(p => p.people[0].id));
    const poolOf = ids => this.poolName(ids), planned = this.plannedKeys();
    const rounds = [];
    for (let r = 1; r <= TOTAL_ROUNDS; r++) {
      const groups = this.groupsOfRound(r);
      const chk = checkGroups(groups.map(g => g.members), byId), nums = this.roomNumbers(groups.map(g => g.members)), mem = groups.map(g => g.members);
      rounds.push({
        round: r, era: eraOfRound(r), cat: catOfRound(r), level: (c.levels || {})[r] || null, check: { ok: chk.ok, total: chk.total },
        groups: groups.map((g, i) => ({
          id: g.id, code: String(g.idx + 1).padStart(2, '0'), position: g.position, queueLen: g.queue.length, pool: poolOf(g.members),
          fixed: this.isPlanned(planned, r, g.members), aff: this.groupAffinity(g.members, byId), room: nums.get(mem[i]) || null,
          currentQuestion: g.queue.length ? (db.prepare('SELECT text FROM questions WHERE id = ?').get(g.queue[Math.min(g.position, g.queue.length - 1)]) || {}).text : null,
          flags: chk.detail[i], members: g.members.map(id => this.publicPerson(byId[id], false, true) || { id, name: '(removido)', area: '', wl: '' }),
        })),
      });
    }
    const results = db.prepare('SELECT * FROM results').all().map(r => ({
      person: this.publicPerson(byId[r.person_id], false, true), match: this.publicPerson(byId[r.match_id], false, true), mutual: !!r.mutual, score: r.score,
    })).filter(r => r.person);
    return {
      state: this.state, settings: this.settings, now: now(),
      people: people.map(p => ({ id: p.id, name: p.name, photo: p.photo, email: p.email, wl: p.wl, team: p.team, manager: p.manager, area: p.area, active: p.active, checkedInAt: p.checkedInAt, hasForm: !!(p.form && Object.keys(p.form).length), form: p.form, inRounds: inRounds.has(p.id), ranked: !!rankings[p.id], online: this.isOnline(p.id), connGroup: this.connGroupOf(p.id), alone: alone.has(p.id), late: !!(generatedAt && p.active && p.checkedInAt && !inRounds.has(p.id) && !this.skips('connections', p.id) && !this.onlineOut(p.id) && !alone.has(p.id)) })),
      rounds, rooms: this.onlineRooms(), rankings, results, questions: this.listQuestions(), eras: ERAS, cats: CATEGORIES, points: POINTS, fotosSeed: this.fotos.seedStatus(), words: this.wordsList(), wordsCloud: this.wordsCloud(), feedback: { stats: this.feedbackStats(), list: this.feedbackList() },
      counts: this.publicState().counts,
    };
  }
}

module.exports = { Engine, TOTAL_ROUNDS, BLOCKS, PHASES, STEP_TYPES, confidentialStep, normalizeWl, defaultSteps };
