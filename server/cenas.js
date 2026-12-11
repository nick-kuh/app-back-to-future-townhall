// Cenas do townhall: o conteúdo do deck "CDIO HC + BPC · 2026 Townhall" (v18, agenda atualizada), em INGLÊS (como
// no deck original) e com a cara do app. Cada cena é um passo do roteiro (tipo "cena") que o Doc coloca no telão:
//   abertura (vídeo de abertura) · boasvindas · nuvem (duas perguntas no celular e as nuvens de palavras) · agenda (plano de voo)
//   capajornada (capa da Jornada 2026) · plano26 (Estratégia 2026) · almanaque (Jornada 2026, de dezembro para janeiro) · ia26 (How AI Helped Us,
//   cinco paradas com o AI Framework e os casos com vídeo)
//   reconhecimento (prêmios) · intervalo (cronômetro e o alerta de volta) · visao (capa e a Estratégia 2027 em tela cheia)
//   capasucesso (o roteiro da viagem: o slide 2 do PPT do Sucesso, abre o bloco) · sucfim (encerramento do Sucesso, depois
//   da dinâmica 4: slides 7 e 8, vídeo de abertura, nuvem do Look Ahead e vídeo de encerramento) · mph (88 MPH)
// Aqui ficam o conteúdo (editável em Preparar → Agenda e cenas), o estado ao vivo de cada cena (mês do almanaque,
// fase da cerimônia, cronômetro do intervalo…) e os comandos do Painel do Doc. Tudo guardado no banco.
// As dinâmicas (Conexões e Sucesso) continuam em português e não ficam neste arquivo.
const { kvGet, kvSet } = require('./db');

const KINDS = ['abertura', 'boasvindas', 'nuvem', 'agenda', 'capajornada', 'plano26', 'almanaque', 'ia26', 'univoice', 'reconhecimento', 'intervalo', 'visao', 'encerramento', 'sucessocapa', 'capasucesso', 'sucfim', 'mph'];
// Cenas que não são conteúdo confidencial do townhall: a nuvem de palavras (precisa dos celulares), o intervalo e as telas do
// bloco Sucesso (a capa, o roteiro da viagem e o encerramento; as respostas da nuvem do Look Ahead continuam só no telão do Doc)
const OPEN_KINDS = ['nuvem', 'intervalo', 'sucessocapa', 'capasucesso', 'sucfim'];
// name: o nome que aparece no telão e nos celulares (inglês) · label e hint: como o passo aparece no Painel do Doc (português)
// act: ato (0 a 3) · tr: a frase da transição do telão (do deck)
const META = {
  abertura: { name: 'Opening video', label: 'Vídeo de abertura', icon: '🎬', act: 0, hint: 'o vídeo que abre o townhall, em tela cheia', tr: 'Roads? Where we\'re going, we don\'t need roads' },
  boasvindas: { name: 'Welcome', label: 'Boas-vindas e jornada', icon: '👋', act: 0, hint: 'abertura com Monserrat, William e Luciano', tr: 'Doc gathers the crew' },
  nuvem: { name: 'Word cloud', label: 'Nuvem de palavras', icon: '☁️', act: 0, hint: 'a pergunta que cada pessoa responde logo depois do login vira a nuvem de palavras no telão', tr: 'The crew has something to say' },
  agenda: { name: 'Flight plan', label: 'Plano de voo (agenda)', icon: '🗺️', act: -1, hint: 'a agenda do dia em 4 atos', tr: 'Set the time circuits' },
  capajornada: { name: '2026 Journey', label: 'Jornada 2026 · capa do bloco', icon: '📅', act: 1, hint: 'a capa do bloco Jornada 2026: o nome e quem conduz (antes da Estratégia 2026)', tr: 'Our year, month by month' },
  plano26: { name: '2026 Strategy', label: 'Estratégia 2026', icon: '🧭', act: 1, hint: 'o plano estratégico LATAM GDT 2026, no visual do filme (entre a capa da Jornada 2026 e o almanaque)', tr: 'First, where we said we would go' },
  almanaque: { name: '2026 Journey', label: 'Jornada 2026 · dezembro a janeiro', icon: '🚗', act: 1, hint: 'o almanaque do ano, de dezembro para janeiro (o carro vai de ré), e o resumo em uma página', tr: 'Our year, month by month' },
  ia26: { name: 'How AI Helped Us', label: 'How AI Helped Us', icon: '🤖', act: 1, hint: 'seis slides com a DeLorean na estrada, os memes do AI spectrum, o AI Framework, o Daily Habit, o Value Creation (quem fez cada caso) e os casos com vídeo', tr: 'Fasten your seatbelts' },
  univoice: { name: 'UniVoice 2026 CDIO++ LATAM', label: 'UniVoice 2026 CDIO++ LATAM', icon: '📊', act: 1, hint: 'capa com os apresentadores e resultados da pesquisa UniVoice', tr: 'UniVoice 2026 CDIO++ LATAM' },
  reconhecimento: { name: 'Recognition 2026', label: 'Reconhecimento 2026', icon: '🏆', act: 2, hint: 'Prêmios Torre do Relógio (dois vencedores cada), Hall da Fama, The Hoverboard Award (estagiários) e o recado dos stakeholders', tr: 'The lightning is coming' },
  intervalo: { name: 'Break', label: 'Intervalo', icon: '☕', act: 2, hint: 'cronômetro: reabastecendo a DeLorean', tr: 'Mr. Fusion recharging' },
  visao: { name: '2027 Vision', label: 'Visão 2027 · Estratégia', icon: '🔭', act: 3, hint: 'a capa do bloco e, em seguida, a Estratégia CDIO LATAM 2027 (arquivo original) em tela cheia', tr: 'Where we\'re going…' },
  encerramento: { name: 'Closing', label: 'Encerramento · Claudia, Fermín e Resck', icon: '🤝', act: 3, hint: 'depois da Visão 2027: a capa do capítulo que fecha o townhall, com quem conduz e a frase final', tr: 'To be continued…' },
  sucessocapa: { name: 'Back to Success', label: 'Sucesso · capa do bloco', icon: '🚀', act: 3, hint: 'abre o bloco Sucesso: só o título e quem apresenta (antes do roteiro da viagem)', tr: 'Your future is whatever you make it' },
  capasucesso: { name: 'Back to Success', label: 'Sucesso · roteiro da viagem', icon: '🗺️', act: 3, hint: 'o slide 2 do PPT: o roteiro da viagem em 5 paradas, com quem conduz (depois da capa do bloco)', tr: 'Set the time machine' },
  sucfim: { name: 'Back to Success', label: 'Sucesso · encerramento', icon: '🏁', act: 3, hint: 'depois da dinâmica 4: os slides 7 e 8, o vídeo de abertura, a nuvem do Look Ahead e o vídeo de encerramento', tr: 'Your future hasn\'t been written yet' },
  mph: { name: '88 MPH', label: '88 MPH · Encerramento', icon: '🏎️', act: 3, hint: 'o velocímetro chega a 88 e todo mundo chega a 2027', tr: 'Hold on…' },
};
const UNIVOICE = {
  kicker: 'Unilever · Employee Survey',
  metrics: [
    { value: '79%', label: 'Performance Edge', comparison: '+10 pp vs 2025 · +9 pp vs CDIO · +5 pp vs GDT' },
    { value: '67%', label: 'Wellbeing', comparison: '+8 pp vs 2025 · +3 pp vs CDIO · +1 pp vs GDT' },
    { value: '65%', label: 'Operational Effectiveness', comparison: '+7 pp vs 2025 · −1 pp vs CDIO · −6 pp vs GDT' },
  ],
  momentum: [
    { title: 'Five domains improved vs 2025', detail: 'Performance Edge (+10 pp), Wellbeing (+8 pp), Operational Effectiveness (+7 pp), Business Integrity and Career Development (+6 pp each).' },
    { title: 'Business Integrity reached 100%', detail: 'Up 6 pp vs 2025, the highest of all 13 domains and +11 pp vs CDIO.' },
    { title: 'A solid base is holding steady', detail: 'Safety 94%, ED&I 83% and Purpose 82% held flat vs 2025 (0 pp).' },
  ],
  priorities: [
    { title: 'Reward remains the critical gap', detail: '36% (−8 pp vs 2025), the lowest of all 13 domains and the widest gap to CDIO (−16 pp) and GDT (−20 pp).' },
    { title: 'Employee Engagement is slipping', detail: '77% (−8 pp vs 2025), tied with Reward as the largest decline and now 3 pp below GDT.' },
  ],
  tools: 'Employee feedback on two Tools & Technology questions showed significant improvements, reflecting the positive impact of AI integration and technology enablement.',
};
const AGENDA_UNIVOICE = { ato: 2, t: 'UniVoice', d: '2026 CDIO++ LATAM · Employee survey results', min: 10, ref: 'univoice' };
const AGENDA_AI_DETAIL = 'From our 2026 AI portfolio to the AI-powered CDIO';
const HOST_KEYS = ['connections', 'almanaque', 'ia26', 'univoice', 'reconhecimento', 'visao', 'encerramento', 'sucesso']; // blocos com anfitriões
const PHONE_REFS = ['connections', 'sucesso', 'closing'];                             // itens da agenda que usam o celular
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// Jornada 2026 (v4): cada item é de um departamento; os do Consumer têm uma sub-categoria e o Consumer mostra indicadores
// de negócio (não benefícios em €). Nome e cor de cada departamento, como no bloco v4.
const DEPTOS = { CD: ['Customer Development', '#2FD3FF'], DATA: ['Data', '#B08CFF'], SC: ['Supply Chain', '#3BE39B'], CO: ['Customer Operations', '#FFC233'], CON: ['Consumer', '#FF4FA3'] };
const SUBS = { INS: 'Insights', MED: 'Media & Influencer', DCOM: 'dCom & Social Commerce', COP: 'CoPilot & Agentic', GEO: 'LLM Search / GEO', BT: 'Beauty Tech' };
const NAO_SOMA = { rv: 'Risk avoided', ex: 'Expected' }; // valores mostrados, mas fora dos totais
const TIPOS = { E: 'Delivered', M: 'Milestone', R: 'Result', C: 'Context' };

// Almanaque 2026 (bloco v5): [mês (0 a 11), tipo (E entregue · M marco · R resultado · C contexto), departamento, sub-categoria do
// Consumer, benefício em €, não soma (rv risco evitado · ex esperado), data a confirmar (1 = DATE TBC), texto].
// Os totais contam só as entregas (E) com benefício que soma: 73 entregas · €51.0M.
const ALMANAQUE = [
  [0, 'E', 'SC', '', 0, '', 0, 'Automated Stock Rebalance in Kinaxis live · HC Brazil planning'],
  [0, 'E', 'SC', '', 0, '', 0, 'Etiquetadora automática - Pouso Alegre'],
  [1, 'E', 'SC', '', 37800, '', 0, 'Predictive Maintenance Igarassu · ML predicts failures · €37.8K (€31.5K in 2026)'],
  [1, 'E', 'SC', '', 0, '', 0, 'Etiquetadora automática - Valinhos'],
  [2, 'E', 'CO', '', 0, '', 0, 'SIDOM UY & PY + CR AR · fiscal compliance River Plate'],
  [2, 'E', 'CO', '', 0, '', 0, 'OTM Reloaded AR · Wave 1 (Q1)'],
  [2, 'E', 'CO', '', 0, '', 0, 'OTM BR · Wave 1 POB Tender & Pick-up / Delivery Appointment (Q1)'],
  [2, 'E', 'CO', '', 0, '', 0, 'Minecraft HUB FG · tax automation (Q1)'],
  [2, 'E', 'CON', 'INS', 0, '', 1, 'HC Nielsen share automation · weekly report from 90 min to 30 s'],
  [2, 'E', 'SC', '', 0, '', 0, 'Projeto Reimagine - Vinhedo BW - Agile'],
  [2, 'E', 'SC', '', 0, '', 0, 'Projeto Reimagine - Vinhedo BW - Omega'],
  [2, 'E', 'SC', '', 0, '', 0, 'Projeto Reimagine - Vinhedo BW - Spotify'],
  [3, 'E', 'CO', '', 11000000, '', 0, 'EOTTS Logistics Pack Go-Live (Q2) · €11M'],
  [3, 'E', 'CO', '', 30000000, '', 0, 'Minecraft Wave 2 · Raw Materials HUB (Q2) · €30M program value'],
  [3, 'E', 'SC', '', 1000000, '', 0, 'Chuck Norris · Suape line from repurposed assets · €1M savings'],
  [3, 'E', 'SC', '', 0, '', 0, 'Assessment - Projeto RFID - CCL'],
  [3, 'E', 'CON', 'MED', 0, '', 1, 'Media data foundation · Azure → Google Cloud · 100% BR media investment, 12 sources'],
  [4, 'M', 'SC', '', 0, '', 0, 'Digital Master Plan BR: MIRAI denied, waves re-scoped'],
  [4, 'E', 'SC', '', 7300000, '', 0, 'ARES · new HC line A10 Vinhedo · €7.3M savings with McGuyver'],
  [4, 'E', 'CON', 'COP', 0, '', 0, 'Copilot Wave 1 HC Northeast · 11 agents · maintenance 40h/week → 10 min'],
  [4, 'E', 'CON', 'COP', 0, '', 1, '300+ Marketing, CMI & Media people trained · Copilot & Databricks'],
  [5, 'E', 'CO', '', 660000, '', 0, 'FEU 2.0 BR + MX · autonomous forecasting · €660K inventory reduction (€330K in 2026)'],
  [5, 'E', 'CO', '', 104000000, 'rv', 0, 'CAE Migration Argentina (L&F) · €104M risk avoided · Waves 3, 3.1 & 4 follow'],
  [5, 'E', 'CO', '', 0, '', 0, 'OTM BR · Wave 2 POB Planning DCs (PAV / auto bulk-plan / shuttle) (Q2)'],
  [5, 'E', 'CO', '', 0, '', 0, 'PlanGPT · training Q1 → go-live Q2'],
  [5, 'E', 'DATA', '', 0, '', 0, 'Discovery BR · single source for freight, WH & finance costs (Q2)'],
  [5, 'E', 'CO', '', 0, '', 0, 'Frete Mínimo BR · ANTT compliance (Q2)'],
  [5, 'E', 'DATA', '', 0, '', 0, 'Data Foundation VTT · Global Data Lake (Q2)'],
  [5, 'E', 'CD', '', 0, '', 0, 'EDDGIE OSA Horizon 2 MX · AI lost-sales (Q2)'],
  [5, 'E', 'CD', '', 0, '', 0, 'SKY 3.0 MX · AI demand generation POC with Walmart (Q2)'],
  [5, 'E', 'CON', 'MED', 0, '', 0, 'Generative AI content · 800+ PC assets in H1 · 14.7K BAIS assets'],
  [5, 'E', 'CON', 'MED', 0, '', 1, 'FIFA World Cup · AI finds 90K+ conversations · 76% of suggestions approved'],
  [5, 'E', 'SC', '', 0, '', 0, 'Projeto Schumacker - BW Vinhedo'],
  [5, 'E', 'SC', '', 0, '', 0, 'Projeto Vinicius - PC Vinhedo'],
  [5, 'E', 'SC', '', 0, '', 0, 'Automação Planning Cotas'],
  [5, 'E', 'SC', '', 0, '', 0, 'Assistente Make Sistemas Locais'],
  [5, 'E', 'SC', '', 0, '', 0, 'Agente Diarização'],
  [6, 'E', 'SC', '', 0, '', 0, 'Yard Management BR & Pack Guru BR Go-Live'],
  [6, 'E', 'SC', '', 0, '', 0, 'Projeto MES - Aguaí'],
  [6, 'E', 'CO', '', 202000, '', 0, 'AOF Argentina · €202K · 3,534 h unlocked · +26% non-touch orders'],
  [6, 'E', 'CON', 'DCOM', 0, '', 1, 'Kwery Brazil · TRESemmé pilot 67 → 885 units in 2 weeks · 100% content quality'],
  [6, 'E', 'CON', 'GEO', 0, '', 1, '15 brand websites optimized for AI search · BR, AR, MX'],
  [7, 'E', 'CO', '', 0, '', 0, 'Sky 2.0 / CPFR 4.0 BR Go-Live'],
  [7, 'E', 'CO', '', 0, '', 0, 'DC Cost Allocation LA · ARB approved'],
  [7, 'E', 'CON', 'DCOM', 0, '', 1, 'Amazon price monitoring · 2 days manual → 25 min automated'],
  [7, 'E', 'CON', 'BT', 0, '', 1, 'Virtual Reality · NPS 97 conventions · 14M consumers via ELLE & TikTok Shop Live'],
  [8, 'M', '', '', 0, '', 0, 'AURA live in Teams for leadership'],
  [8, 'M', 'SC', '', 0, '', 0, 'Anvisa Agent live'],
  [8, 'E', 'SC', '', 0, '', 0, 'McGuyver II · filling machine A09 Vinhedo · part of €7.3M'],
  [8, 'E', 'SC', '', 0, '', 0, 'Project Farewell L05 Vinhedo · Sep 7 · delivered OTIF'],
  [8, 'E', 'SC', '', 0, '', 0, 'Chanel – Comfort Boom Indaiatuba · Sep 30'],
  [8, 'E', 'SC', '', 10400000, 'ex', 0, 'Inbound WMS Indaiatuba · Appius foundation · €10.4M expected from Q4\'27'],
  [8, 'E', 'SC', '', 177000, '', 0, 'Inventory 2.0 PLN · AGV + computer vision · €177K'],
  [8, 'E', 'SC', '', 0, '', 0, 'Maturação Web - Implementação ANVISA HC'],
  [8, 'E', 'CON', 'COP', 0, '', 0, 'Copilot Wave 2 Tortuguitas HC · 5 agents vs. goal 3 · 40+ trained'],
  [8, 'E', 'CON', 'GEO', 0, '', 1, 'R&D Hair Content Agent · ~900 articles · 1 agent for Dove & Seda'],
  [8, 'E', 'CON', 'BT', 0, '', 1, 'ANVISA AI monitoring · 6+ months early view of competitor launches · 120 h/month saved'],
  [9, 'E', 'CO', '', 0, '', 0, 'FTS Jaboatão Go-Live (13/10)'],
  [9, 'M', 'DATA', '', 0, '', 0, 'Phoenix BR CAPEX in global validation'],
  [9, 'M', 'CD', '', 0, '', 0, 'Hermes AI 2027 funding discussion'],
  [9, 'E', 'SC', '', 0, '', 0, 'Safety Suite Indaiatuba · AI for safety · delivered early (Oct 14)'],
  [9, 'E', 'SC', '', 378000, '', 0, 'Wrong Addition Tortuguitas · €378K · fewer raw-material errors'],
  [9, 'E', 'SC', '', 0, '', 0, 'Assessment - Smart Warehouse, Valinhos'],
  [9, 'E', 'SC', '', 0, '', 0, 'Alteração range Production Order'],
  [9, 'E', 'SC', '', 0, '', 0, 'Agente IA Planit Metrics - Quality Vinhedo'],
  [9, 'E', 'SC', '', 0, '', 0, 'Automação de Produtos Químicos Controlados'],
  [9, 'E', 'CO', '', 115000, '', 0, 'HAP R&R + Chatbot · automated customer support · €115K'],
  [9, 'E', 'CON', 'COP', 0, '', 0, 'Copilot Forward PC Supply Chain LATAM · BR, AR, MX · ES & PT'],
  [9, 'E', 'CON', 'DCOM', 0, '', 0, 'Kwery Mexico · TRESemmé Amazon 4.6× units · 3× sales'],
  [9, 'E', 'CON', 'MED', 0, '', 0, 'Oktoberfest Blumenau · AI drafts replies · 67% approved first run'],
  [9, 'R', 'CON', 'COP', 0, '', 0, 'LATAM Marketing 9% above global Copilot usage (48.6 vs 44.4 prompts/user/week)'],
  [9, 'R', 'CON', '', 0, '', 0, 'Copilot AI Adoption #1 BW'],
  [10, 'M', 'DATA', '', 0, '', 0, 'Project Orion AR · Data Foundation assessment · 75 stakeholders · 49 sessions · 13 sources · 4-wave roadmap'],
  [10, 'M', 'DATA', '', 301250, '', 0, 'Phoenix · Data Squad BR · €301K value unlock · 7,712 h saved · 91 screens · +16 p.p. FA-CD'],
  [10, 'M', 'CD', '', 0, '', 0, 'EDDGIE BR H2 · CRM in test'],
  [10, 'M', 'SC', '', 0, '', 0, 'DMP Mexico Go-Live (planned)'],
  [10, 'E', 'SC', '', 0, '', 0, 'Assessment South Pole - Vinhedo'],
  [10, 'E', 'SC', '', 0, '', 0, 'Criação de armazéns externos - Anvisa'],
  [10, 'E', 'SC', '', 0, '', 0, 'TLS Cipher Suite'],
  [10, 'E', 'SC', '', 0, '', 0, 'Risk Equalizer — App, Automação, IA'],
  [10, 'E', 'SC', '', 0, '', 0, 'Dashboard Decisão de Uso Qualidade / Planning - BI'],
  [10, 'E', 'CD', '', 120000, '', 0, 'Mistral & Unitrack · OSA/STK prioritization · €120K · +0.2% OSA'],
  [10, 'E', 'CON', 'INS', 0, '', 1, 'Purple Radar · 63K consumer signals → 12 trends'],
  [10, 'E', 'CON', 'BT', 0, '', 0, 'Violet · 279 artwork projects in 2026 (to Nov 24)'],
  [11, 'M', 'CD', '', 0, '', 0, 'EDDGIE BR H2 · CRM deploy 01/12'],
  [11, 'M', 'SC', '', 0, '', 0, 'SPC Indaiatuba · Statistical Process Control (PGLS)'],
  [11, 'M', 'SC', '', 0, '', 0, 'Maturação Web - Cyber Assessments'],
  [11, 'M', 'SC', '', 0, '', 0, 'P&A - SAP WM - Valinhos'],
  [11, 'M', 'SC', '', 0, '', 0, 'P&A -WM Back to Standard - Vinhedo'],
  [11, 'M', 'SC', '', 0, '', 0, 'Specialties P&A Nova Planta (South Pole) - SAP e Legados'],
  [11, 'M', 'SC', '', 0, '', 0, 'Infra Spotify Armazém'],
  [11, 'M', 'SC', '', 0, '', 0, 'Infra South Pole'],
  [11, 'M', 'SC', '', 0, '', 0, 'Checklist Fácil - Cyber Assessments'],
];
// Indicadores do Consumer (coluna do Consumer no ano em uma página), por sub-categoria
const INDICADORES = [
  { s: 'INS', v: '63K → 12', l: 'consumer signals turned into trends · Purple Radar' },
  { s: 'INS', v: 'up to 85%', l: 'faster market share analysis · CMI agents' },
  { s: 'INS', v: '90 min → 30 s', l: 'HC weekly market share report' },
  { s: 'INS', v: '40+', l: 'Winnin projects delivered' },
  { s: 'MED', v: '100%', l: 'BR media investment in one data foundation' },
  { s: 'MED', v: '~4 days → same day', l: 'pre-production iterations · UCA' },
  { s: 'MED', v: '76%', l: 'AI-suggested mentions approved · FIFA' },
  { s: 'MED', v: '20% → 40%', l: 'original content' },
  { s: 'DCOM', v: '67 → 885', l: 'units sold in 2 weeks · Kwery BR' },
  { s: 'DCOM', v: '4.6×', l: 'units · TRESemmé Amazon MX' },
  { s: 'DCOM', v: '2 days → 25 min', l: 'competitor price monitoring' },
  { s: 'DCOM', v: '104 h/yr', l: 'Amazon sell-out automation' },
  { s: 'COP', v: '300+', l: 'people trained · Copilot & Databricks' },
  { s: 'COP', v: '+9%', l: 'above global Marketing Copilot usage' },
  { s: 'COP', v: '19', l: 'agents built by R&D Home Care' },
  { s: 'COP', v: '12', l: 'agents, tools & studies in use' },
  { s: 'GEO', v: '15', l: 'brand websites optimized for AI search' },
  { s: 'GEO', v: '80+', l: 'pages optimized · Clear BR pilot' },
  { s: 'GEO', v: 'up to 30%', l: 'higher AI readiness on updated pages' },
  { s: 'GEO', v: '~900', l: 'articles behind the R&D Hair agent' },
  { s: 'BT', v: '14M', l: 'consumers reached · VR lives' },
  { s: 'BT', v: 'NPS 97', l: 'national sales conventions · VR' },
  { s: 'BT', v: '6+ months', l: 'early visibility · ANVISA AI' },
  { s: 'BT', v: '120 h/mo', l: 'manual reading saved · ANVISA' },
];

// o terceiro e a quarta stakeholders (v23 e v25 os acrescentam também ao conteúdo já salvo)
const GABRIELA = { nome: 'Gabriela Umada', cargo: 'Manager', area: 'CMI', video: '/videos/stakeholder-gabriela.mp4', foto: '/img/stakeholders/gabriela.jpg' };
const MARCOS = { nome: 'Marcos Alves', cargo: 'Manager', area: 'Ecommerce', video: '/videos/stakeholder-marcos.mp4', foto: '/img/stakeholders/marcos.jpg' };
const RENATO = { nome: 'Renato Shayeb', cargo: 'Director', area: 'Logistics', video: '/videos/stakeholder-renato.mp4', foto: '/img/stakeholders/renato.jpg' };
// Nos textos, *asteriscos* marcam as palavras em destaque (as que no deck aparecem "em chamas").
const DEFAULT_CONFIG = () => ({
  evento: { titulo: 'CDIO HC + BPC', sub: '2026 Townhall', sobre: 'YEAR-END TOWNHALL', data: 'DEC 11 2026', local: 'The Garage', destino: 'DEC 11 2027', presente: 'DEC 11 2026', partida: 'JAN 01 2026' },
  atos: ['Reconnect', 'Rewind 2026', 'Recognize', 'Fast-forward 2027'],
  // Vídeo de abertura: o endereço do arquivo (https://… ou caminho do site). Vazio = o arquivo é arrastado para a tela do telão
  // (ele fica guardado no navegador do telão). auto: começa a tocar assim que o passo entra no ar.
  abertura: { kicker: 'Opening', titulo: 'Back to the *Future*', sub: 'CDIO HC + BPC · 2026 Townhall', video: '/videos/abertura.mp4', auto: true },
  agenda: {
    kicker: 'Run of show · The Garage', titulo: 'Today\'s *flight plan*', inicio: '14:00',
    // ato (1 a 4) · título · detalhe · minutos · passo do roteiro
    itens: [
      { ato: 1, t: 'Arrival & opening video', d: 'Check-in in the app · Back to the Future / DeLorean hook', min: 5, ref: 'checkin' },
      { ato: 1, t: 'Welcome & journey', d: 'Monserrat, William & Luciano', min: 5, ref: 'boasvindas' },
      { ato: 1, t: 'Connection', d: 'Speed-connection in pairs · Nicolas, Douglas & Mayara', min: 20, ref: 'connections' },
      { ato: 2, t: '2026 Journey', d: 'Outcomes, impact & leadership takeaways · Claudia & Fermín', min: 20, ref: 'almanaque' },
      { ato: 2, t: 'How AI Helped Us', d: AGENDA_AI_DETAIL, min: 20, ref: 'ia26' },
      { ...AGENDA_UNIVOICE },
      { ato: 3, t: 'Recognition 2026', d: 'Clock Tower Awards · Hall of Fame · stakeholder voices', min: 10, ref: 'reconhecimento' },
      { ato: 3, t: 'Break', d: 'Close 2026 · refuel before the journey to 2027', min: 10, ref: 'intervalo' },
      { ato: 4, t: 'Success', d: '2027 Manifesto in the app · Look Ahead word cloud', min: 20, ref: 'sucesso' },
      { ato: 4, t: '2027 transition & vision', d: 'Back to the Future · Claudia & Fermín', min: 20, ref: 'visao' },
      { ato: 4, t: 'Closing', d: 'Young voices · accelerate together', min: 10, ref: 'closing' },
    ],
  },
  boasvindas: {
    kicker: 'Welcome', frase: 'Close 2026 with *pride*. Leave with a clear 2027 *destination*.',
    pessoas: [{ nome: 'Monserrat Diaz', papel: 'WELCOME & JOURNEY' }, { nome: 'William Manganeli', papel: 'WELCOME & JOURNEY' }, { nome: 'Luciano Barbosa', papel: 'LEADERSHIP CONTEXT' }],
    faixa: 'WELCOME · BACK TO THE FUTURE · 2026 → 2027',
  },
  // Nuvem de palavras: cada pessoa responde UMA pergunta no celular (texto livre) logo depois do login, no idioma que escolheu.
  // Quando o Doc coloca este passo no ar (depois das boas-vindas), o telão mostra uma nuvem por pergunta, já com tudo o que chegou;
  // quem ainda não respondeu responde na hora e a nuvem vai crescendo. No telão as perguntas aparecem em inglês.
  nuvem: {
    kicker: 'Word cloud', titulo: 'The crew, in *your own words*',
    perguntas: ['How are you arriving at the Townhall today?'],
    perguntasPt: ['Como você está chegando ao Townhall hoje?'],
    perguntasEs: ['¿Cómo llegas hoy al Townhall?'],
    dica: 'Short answers work best: one or two words.',
    dicaPt: 'Respostas curtas funcionam melhor: uma ou duas palavras.',
    dicaEs: 'Las respuestas cortas funcionan mejor: una o dos palabras.',
  },
  // Estratégia 2026 (o slide "LATAM GDT 2026 Strategic Plan"), antes da Jornada 2026: uma faixa de cima, três pilares e a base.
  plano26: {
    kicker: '2026 Strategy', titulo: 'LATAM GDT *2026* Strategic Plan',
    lideres: [{ nome: 'Claudia Meira', papel: 'CDIO BPC LATAM' }, { nome: 'Fermín Grandas', papel: 'CDIO HC LATAM' }],
    topo: { t: 'Desire at Scale', s: 'Master our Social First Demand Generation Model',
      itens: [{ t: 'Content & Social First', d: 'Content Studio | UCA (AR) | Insights' }, { t: 'Measurement', d: 'Rapid ROI (BR and MX)' }, { t: 'Influencer & Social Commerce', d: 'Social + dCom | Influencer @ Scale' }] },
    p1: { t: 'Growth', s: 'Excellence in Frontline Execution · CSP & CD Tooling', itens: [
      { t: 'Perfect Store', d: 'EDDGIE Horizon 1 & 2' },
      { t: 'Pricing & Promo Management', d: 'TPM & TPA improvements (MX & BR), Business Process Review, HC BR NRM & Upose' },
      { t: 'Data Governance & Accuracy', d: 'Brazil Phoenix Data Foundation (BR & Arg), Sellout Governance (BR)' },
      { t: 'Analytics and Insights delivery', d: 'Enabling better decisions through insights generation' },
      { t: 'DCommerce Perfect Store Online', d: 'improve operational efficiency & execution (BW paper WIP)' },
      { t: 'Hermes AI (HPC)', d: '' },
      { t: 'One view of performance to Action – Foods MX', d: 'Performance Hub joins sell-in, sell-out and customer data for a comprehensive view' },
    ] },
    p2: { t: 'Operational Effectiveness', s: 'Reduce complexity, unlock capacity, scale AI', itens: [
      { t: 'AI at Scale', d: 'Unlock Productivity at Scale @ Copilot' },
      { t: 'BR Tax Reform (45M UOP)', d: 'Risk 9MM/Day' },
      { t: 'Improve Cost to Serve', d: '& Capital allocation to boost economy' },
      { t: 'Customer Ops Efficiency', d: 'LATAM Forecast (FEU), BR & AR Fix the S&OP, BR Demand Plan (SKY 2.0), BR Logistic Tower (Optimums Prime), BR New Hubs: Minecraft H1 (14.2M total), MX Service Optimization' },
      { t: 'Apolo', d: 'Local and global TSA agreements' },
    ] },
    p3: { t: 'Net Productivity', s: 'Digital Manufacturing', itens: [
      { t: 'PC - MES Aguaí', d: 'Automation, integration, efficiency & cost control' },
      { t: 'PC - Streamline Valinhos', d: 'WMS Implementation, Smart WH' },
      { t: 'Factory Capacity Expansion', d: 'HC - Appius (Indaiatuba), BW - Macgyver (Vinhedo), PC - Dreamland (Aguaí), BPC - Hidalgo (Cuernavaca)' },
      { t: 'BW Reimagine Program', d: 'Spotify I & II, Automatic Goods Receipt (RFID), Specialties (BR & MX)' },
      { t: 'Foods', d: 'Pouso: Automatic labelling and LGVs. Lerma: Traceability waste avoidance. Pilar: Wrong Addition' },
      { t: 'Logistic Master Plan', d: 'Digital Dispatch (RFID, BR & MX), WMS Improvements, Yard Management, Factory Digital Dispatch (MX & AR)' },
    ] },
    base: { t: 'Governance & Culture', s: '',
      itens: [{ t: 'Cost Management', d: 'BU\'s Budget Model' }, { t: 'Governance on Projects', d: 'Prioritization with clear results' }, { t: 'Strengthen Relationship', d: 'Business Leaders / BG&BU leaders / GDT team' }] },
  },
  // Capa do bloco Jornada 2026 (em inglês, como o bloco): o nome do bloco e quem conduz (Quem conduz cada bloco → Jornada 2026).
  // A ordem do bloco: capa → Estratégia 2026 → almanaque de dezembro a janeiro.
  capajornada: { kicker: 'Front 2 · Reconnect 2026', titulo: '2026 Journey', sub: 'Our 2026 almanac: a year of delivery, month by month.' },
  almanaque: {
    kicker: 'Front 2 · Reconnect 2026', titulo: 'Our 2026 *almanac*', sub: 'A year of delivery, month by month.', quem: 'Claudia Meira & Fermín Grandas',
    itens: ALMANAQUE.map(([m, k, d, s, v, nb, tbc, t]) => ({ m, k, d, s, v, nb, tbc: !!tbc, t })),
    indicadores: INDICADORES.map(x => ({ ...x })),
    fonte: 'Source: AURA, Monthly Portfolio Update, Big Rocks Tracking, CDIO LATAM 2026 H2 Results, HC Supply Chain townhall decks · Consumer: LATAM Marketing Powered by Tech 2026 Wrapped.',
    pagina: {
      kicker: '2026 Journey · Year view by department', titulo: 'One year, *one page*: what we delivered in 2026',
      nota: 'Benefits = delivered savings & value reported per project. Not summed: €104M risk avoided (CAE Argentina) · €10.4M expected from Q4\'27 (Inbound WMS). Consumer shows business indicators, not € benefits. Values pending owner validation.',
    },
  },
  // How AI Helped Us: seis slides com a DeLorean 3D (o 2º, AI spectrum, são os seis memes em tela cheia). "nota" é o roteiro de quem apresenta (só no Painel do Doc).
  // Origem de cada marco da jornada: w = público · g = Unilever global · l = CDIO LATAM.
  ia26: {
    marca: 'CDIO LATAM | TOWNHALL 2026',
    videos: {
      aura: '/videos/ai-in-action/rafael-aura.mp4',
      comm: '/videos/ai-in-action/thaiz-community-ai.mp4',
      radar: '/videos/ai-in-action/jesus-radar-omo.mp4',
      raiz: '',
    },
    slides: [
      { tipo: 'pergunta', parada: 'The question', titulo: 'How AI Helped Us in 2026?', nota: 'Pause on the question, then move to the journey.' },
      { tipo: 'spectrum', parada: 'AI spectrum', kicker: 'TIME CIRCUITS · THE QUESTION', titulo: 'Where are you on the AI spectrum today?', nota: 'Six memes: ask the room which one describes them best, then move to the journey.' },
      { tipo: 'jornada', parada: 'Our AI journey', kicker: 'TIME CIRCUITS · OUR 2026 AI JOURNEY', titulo: 'How AI went from Experimentation to Value', sub: 'Four chapters, one direction: every quarter moved AI closer to the way we deliver.',
        nota: 'Tell the year as four chapters. Q1: funding was cut, so we invested in skills. Q2: guardrails and governance came before speed. Q3: Copilot for All and the MAKE agents proved scale (11 solutions vs 5 target). Q4: AI became a governed portfolio of 45 initiatives, 15 already Live or Scaled. Sources: Unilever.com, Microsoft UK Stories, PCHC AI 2026 emails, Copilot for All note, AI Governance updates, Viva Engage, MAKE Copilot Agents Journey, DevOps AI export 25 Nov 2026.' },
      { tipo: 'habito', parada: 'Daily habit', kicker: 'AI ENABLEMENT · CONSUMER LATAM', titulo: 'From training to daily habit: *AI capability at scale*',
        nota: 'Training turned licences into habit: +130 trainings and 6,000+ people upskilled; 76% of licensed users active in the last 30 days, with prompts per user up strongly since January. Source: Consumer LATAM H2 Priorities (AI Journey slides, data as of Oct 2026, Copilot licence dashboard). Note: trainings total and vs-January growth are flagged as unverified in the source.' },
      { tipo: 'cadeia', parada: 'Value creation', kicker: 'CONNECTED JOURNEY · FROM THE FACTORY FLOOR TO THE CONSUMER', titulo: 'AI Framework in action: *Value Creation* across the chain',
        nota: 'Eight delivered cases, each with the person behind it. CDIO BPC cases come from the DevOps AI portfolio; cards tagged HC LATAM come from the Home Care LATAM AI Journey 2026 inventory: gains are measured or declared by each area and are not added up or converted into money.' },
      { tipo: 'casos', parada: 'AI in action', kicker: 'AI IN ACTION · CASE + CAPABILITY', titulo: 'Closer to the work: *AI cases and AI capability*', sub: 'AI supporting portfolio governance, measurable geo-targeted media and practical capability building at scale.',
        nota: 'Four examples closer to the work: AURA (portfolio governance), Community AI (capability building), Radar OMO (HC LATAM social listening: 5,004 mentions in Sep 2026) and Da Raiz ao Share (proposed CMI geo-targeted media pilot using a store-level test vs. control). Select a case to play its video. The full card and its metrics are visible after playback. Radar OMO source: AI Spotlight HC LATAM v5.' },
    ],
    origens: [['w', 'Public'], ['g', 'Unilever global'], ['l', 'CDIO LATAM']],
    capitulos: [
      { q: 'PROLOGUE · NOV 2025', t: 'Setting the dial', h: 'Before the trip, we set the rules.', cor: 'pro',
        itens: [['NOV', 'AI Governance team formally set up', 'g'], ['NOV', '2026 plan: BU licence cohorts & Agentic AI POC funding', 'g']], big: ['275', 'Copilot licences planned for LATAM'] },
      { q: 'CHAPTER 1 · Q1', t: 'Reset & foundations', h: 'Less funding, more focus: we started with skills.', cor: 'orange',
        itens: [['JAN', 'Funding reset: BUs own licences, AI Speedboat paused', 'g'], ['JAN–FEB', 'Copilot 101–103, Train the Trainer, Make it Real', 'g'], ['FEB', '5-year Google Cloud partnership for agentic commerce', 'w']], big: ['3', 'training waves to build the base'] },
      { q: 'CHAPTER 2 · Q2', t: 'Rules of the road', h: 'Before we sped up, we set the guardrails.', cor: 'orange', fw: true,
        itens: [['H1', 'CDIO BPC AI governance framework: democratization & inventory', 'l'], ['APR', '13 mandatory Agentic AI guardrails · Claude inside Copilot', 'g'], ['MAY', 'Brazil Data Strategy Office: AI for S&OP and anomalies', 'l'], ['JUN', '“AI-first” becomes a company pillar', 'w']], big: ['~3 / day', 'AI use cases registered in 2026'] },
      { q: 'CHAPTER 3 · Q3', t: 'Scale & build', h: 'AI reached every employee and the factory floor.', cor: 'cyan',
        itens: [['JUL', '“Copilot for All”: 26k → 49k licences', 'g'], ['JUL', 'Agentic AI Upskilling launched for GDT', 'g'], ['JUL–AUG', 'MAKE agents in Igarassu & Suape: 11 solutions vs 5 target', 'l'], ['AUG', '44 AI initiatives registered in DevOps', 'l']], big: ['2×', 'above target in the MAKE agents sprint'] },
      { q: 'CHAPTER 4 · Q4', t: 'From pilots to a portfolio', h: 'Agents began working with us and for us.', cor: 'cyan',
        itens: [['OCT', 'AURA agent moves toward production', 'l'], ['OCT', 'AI portfolio added to the CDIO Executive Dashboard', 'l'], ['OCT', 'NOVA multi-agent processing orders at global scale', 'w'], ['NOV', 'Agentic AI proposal for WL3/WL4 · Data Mesh for 2027', 'l']] },
    ],
    fwBotao: ['◆ AI Framework creation', 'Open ↗'],
    dados: ['DATA', 'The evolving foundation underneath every step: as our data matured, each stage consolidated and turned AI into results.'],
    // o AI Framework (abre por cima da jornada, a partir do capítulo 2)
    framework: {
      kicker: 'THE AI FRAMEWORK · CDIO LATAM OPERATING MODEL', titulo: 'One framework that lets every AI idea be *registered, tracked and evolved*',
      loop: [['1', 'Data Foundation', 'Governed, trusted & accessible data, built for reuse'], ['2', 'AI Enablement', 'Scalable, secure, governed AI · reusable models'],
        ['4', 'Value Realization', 'Measure outcomes & ROI · communicate impact'], ['3', 'Adoption & Scale', 'Training, change management · scale what works']],
      nucleo: ['THE VALUE LOOP', 'New data from AI outcomes enriches the foundation'],
      motores: [
        { k: 'ENGINE 1 · BAU', t: 'AI Foundations', d: 'Enable & sustain AI adoption across the organization.', itens: ['Licences & access', 'Training & upskilling (Champions)', 'Adoption metrics', 'Support, governance & compliance'], m: 'Measured by: active users · training completion · adoption maturity' },
        { k: 'ENGINE 2 · INNOVATION', t: 'Value Creation', d: 'Deliver business impact through AI use cases & real needs.', itens: ['Use case identification', 'Solution development', 'Value realization (cost, revenue, productivity)', 'Scaling & replication across markets'], m: 'Measured by: use cases deployed · value delivered · time-to-value' },
      ],
      fluxo: [['REGISTER', 'Every use case enters one inventory with problem, solution, value and owner'], ['TRACK', 'Status, adoption and time-to-value followed in one governed portfolio'], ['EVOLVE', 'Enable → Experiment → Prove → Scale']],
      habilitadores: ['ENABLERS ACROSS THE LOOP', ['Governance & Risk', 'People & Culture', 'Security & Compliance', 'Technology & Architecture', 'Measurement & Value Realization']],
      voltar: '← Back to the journey',
    },
    // Value Creation: os 8 casos entregues (Live & Scaled), cada um com quem fez (nome na carta e a foto de perfil, achada pelo
    // nome completo em "foto" ou, sem ele, pelo nome da carta)
    cadeia: {
      label: ['DELIVERED', 'Live & Scaled · recorded impact'],
      cards: [
        { area: 'R&D', tag: 'LIVE', t: 'AI Anvisa Monitor', o: 'ANVISA registrations monitored with Databricks + GenAI.', v: '+6 months', l: 'anticipation · ~120 h/mo freed', quem: 'Mari Dellamea', foto: 'Marianna Dellamea' },
        { area: 'CSP', tag: 'LIVE', t: 'Agente Pricing Skin', o: 'Automated competitor ecommerce pricing.', v: '~€33.5k', l: 'saving in 3 months', quem: 'Pedro Teixeira' },
        { area: 'MAKE', tag: 'SCALED', t: 'Security System Aguaí', o: 'Visual recognition flags safety risks.', v: '−30%', l: 'accident risk', quem: 'Amanda Papucci' },
        { area: 'CSP', tag: 'SCALED', t: 'Rede Entregáveis Inovação', o: 'Automated innovation-deliverable governance.', v: '88 h/mo', l: 'manual work reduced', quem: 'Italo', foto: 'Italo V Santos' },
        { area: 'MAKE · NE PLANTS', tag: 'LIVE', hc: 'HC LATAM', t: 'Maintenance technical agent', o: 'Technical support agent for plant maintenance.', v: '40 h → 10 min', l: 'per week', quem: 'Duda', foto: 'Maria Eduarda' },
        { area: 'CMI', tag: 'LIVE', hc: 'HC LATAM', t: 'Nielsen market share report', o: 'Excel + VBA built with AI, co-created with CMI.', v: '1h30 → 30 s', l: '~78 h/year back · 180× faster', quem: 'Jesus', foto: 'Jesus Regajo' },
        { area: 'ENGINEERING', tag: 'LIVE', hc: 'HC LATAM', t: 'RFP bid equalization', o: 'Agent compares bids and scorecards against criteria.', v: '3–5 d → ~5 h', l: 'per bidding process', quem: 'Jesus', foto: 'Jesus Regajo' },
        { area: 'SALES NE', tag: 'LIVE', hc: 'HC LATAM', t: 'Settlement PDF reader', o: 'Reads settlements and builds Excel + executive summary.', v: '1h30 → 5–10 min', l: 'per settlement', quem: 'Jesus', foto: 'Jesus Regajo' },
      ],
    },
    // Indicadores e vídeos dos quatro casos, na ordem de apresentação.
    casos: [
      { id: 'aura', cor: 'cyan', tag: 'AI CASE · CDIO', pill: 'LIVE · SCALED', nome: 'AURA', sub: 'AI Unified Reporting Agent',
        oque: 'Portfolio analyst in Teams and M365 Copilot: answers questions, generates reports, updates Azure DevOps and follows up with owners.',
        area: 'CDIO LATAM Strategy & Portfolio', areaTxt: 'Manual reporting becomes one interaction.',
        kpis: [['43.8h', 'saved in 30 days'], ['595', 'prompts · 118 conversations'], ['20', 'monthly users'], ['10', 'DevOps items updated'], ['97%', 'successful responses'], ['4', 'specialist assistants']] },
      { id: 'comm', cor: 'purple', tag: 'AI CAPABILITY · CUSTOMER OPS', pill: 'FRIDAYS · 3 PM BRT', nome: 'Community AI', sub: 'People · Ideas · Real impact',
        oque: 'Weekly Customer Operations community in Brazil: trainings, use-case discussions, new AI opportunities and knowledge sharing.',
        area: 'Customer Operations · Brazil', areaTxt: 'A repeatable learning loop (Jun 26 – Nov 6, 2026).',
        kpis: [['306', 'unique participants'], ['999', 'total attendances'], ['16', 'sessions delivered'], ['62', 'avg. per session'], ['41 min', 'avg. participation'], ['116', 'peak attendance']] },
      { id: 'radar', cor: 'green', tag: 'AI CASE · HC LATAM', pill: 'SPOTLIGHT', nome: 'Radar OMO', sub: 'From the indicator to the evidence, in a single file',
        oque: 'Self-contained HTML dashboard for social listening: volume, sentiment, channels and reasons stay linked, record by record, to what consumers actually wrote.',
        area: 'Consumer insights · Social listening', areaTxt: 'A frozen deck becomes an explorable analysis, from executive panorama to consumer voice.',
        kpis: [['5,004', 'mentions · Sep 2–30, 2026'], ['95.3%', 'positive mentions'], ['93.7%', 'perception balance'], ['25.3%', 'negatives on Facebook (23 of 91)'], ['65.8%', 'of negatives in 3 reasons'], ['1', 'portable file · interface + data']] },
      { id: 'raiz', cor: 'orange', tag: 'AI CASE · CMI', pill: 'PILOT · PROPOSED', nome: 'Da Raiz ao Share', sub: 'Geo-targeted media · measurable share growth',
        oque: 'Data-led media capability that identifies priority stores and SKUs, prepares geo-targeted campaigns, and connects media exposure to store-level sell-out through test vs. control.',
        area: 'CMI - Media, DataHub & agency', areaTxt: 'Alexandre Soares · Squad Da Raiz ao Share. Semi-automated pilot today; full automation is a next step.',
        kpis: [['529', 'stores planned for media test'], ['131', 'control stores · no campaign'], ['8 weeks', 'proposed media pilot'], ['~R$88k', 'initial test budget · estimate']] },
    ],
    casoTextos: { oque: 'What it is', area: 'AREA IMPACTED', play: '▶ Play case video', sem: 'No video linked yet', escolher: 'Select video', pular: 'Skip →' },
    habito: {
      bigs: [['COPILOT LICENCES', '4,805', 'AR · BR · MX · PY · UY', 'blue'], ['TRAININGS DELIVERED', '+130', 'BR 58 · MX 24 · AR 26 · LATAM 26', ''], ['UPSKILLED PEOPLE', '6,000+', 'with or without premium licence', 'orange'], ['AVG PROMPTS / USER', '98', 'last 30 days, excl. Argentina', '']],
      trimestresTitulo: 'Trainings by quarter', trimestres: [['Q1', 22], ['Q2', 32], ['Q3', 43], ['Q4', 30]],
      ondasTitulo: 'Three Copilot waves', ondas: [['1.0', '874', 'participations · Nov–Dec 2025 · fundamentals'], ['2.0', '1,093', 'participations · Jun–Jul 2026 · real cases, Prompt Coach'], ['3.0', '783', 'participants · Sep 2026 · agents & processes · 94% attendance']],
      ativosTitulo: ['The impact: active users by BU', '30 days'], ativos: [['B&W', 82], ['Foods', 82], ['Home Care', 76], ['Personal Care', 74]],
      promptsTitulo: 'Prompts per user by BU', prompts: [['B&W', '132', '+200% vs Jan'], ['Home Care', '95', '+148% vs Jan'], ['Foods', '91', '+145% vs Jan'], ['Personal Care', '89', '+68% vs Jan']],
    },
  },
  reconhecimento: {
    kicker: 'Recognition 2026',
    abertura: ['Technology moves us.', '*People take us there.*'], aberturaSub: 'The lightning is coming: let\'s celebrate the people who made 2026.',
    premiosTitulo: 'The 2026 *Clock Tower Awards*', hallTitulo: 'Hall of Fame 2026', hallSub: 'The people who made the 2026 timeline possible.',
    // o fim do bloco: o recado em vídeo de quem está do outro lado (as cartas viram e o vídeo toca em tela cheia, como os casos do How AI Helped Us)
    vozesTitulo: 'Voices from our *stakeholders*', vozesSub: 'What the business says about our 2026.',
    vozes: [
      { nome: 'Gustavo Niemxeski', cargo: 'Director', area: 'Tax Reform', video: '/videos/stakeholder-gustavo.mp4', foto: '/img/stakeholders/gustavo.jpg' },
      MARCOS, RENATO, GABRIELA,
      { nome: 'Betania Gattai', cargo: 'Manager', area: 'Consumer SAC', video: '/videos/stakeholder-bettania.mp4', foto: '/img/stakeholders/bettania.jpg' },
    ],
    exemplo: false,
    // a cerimônia de cada prêmio: os indicados aparecem como cartas viradas (anônimas) e, na revelação, a carta do vencedor vira.
    // 'nenhum' (padrão) = sem a etapa dos aplausos: do "conhecer os indicados" o Doc vai direto para "virar a carta".
    // Guardados de lado, caso voltem: 'mic' = o microfone ouve os aplausos da sala e carrega o Flux Capacitor antes da revelação;
    // 'toques' = cada toque no botão dos celulares soma energia; 'ambos' = as duas coisas
    carga: 'nenhum',
    // ic: ícone (i raio · c dupla · b ferramenta · f relógio) · n: prêmio · k: categoria · indicados: nome e projeto (uma carta sem nome
    // continua virada) · vencedores: as posições na lista (1 a 4), na ordem da revelação: dois vencedores por prêmio, um sorteio cada.
    // boneco: o bonequinho de corpo inteiro (na carta virada e no cartaz) · video: toca antes de a carta virar · lado: 'esq' = o nome à esquerda no vídeo
    premios: [
      { ic: 'i', n: 'Flux Capacitor', k: 'IMPACT', porque: 'The power source of the year. Recognizes delivery of measurable business value in 2026.',
        criterios: ['Measurable value (savings, growth, productivity)', 'Delivered on commitments', 'Visible to the business'],
        indicados: [{ nome: '', projeto: '' }, { nome: 'Carolina Pasqualin', projeto: '', lado: 'esq', boneco: '/img/reconhecimento/carol.webp', video: '/videos/reconhecimento/carol.mp4' }, { nome: '', projeto: '' }, { nome: 'Caio Souza', projeto: '', lado: 'esq', boneco: '/img/reconhecimento/caio.webp', video: '/videos/reconhecimento/caio.mp4' }],
        vencedores: [2, 4] },
      { ic: 'c', n: 'Marty & Doc', k: 'COLLABORATION', porque: 'No time travel without the duo. Recognizes bridges built across business, markets, BU and CDIO.',
        criterios: ['Cross-team or cross-market work', 'Shared ownership', 'Made others successful'],
        indicados: [{ nome: 'William Manganeli', projeto: '', lado: 'esq', boneco: '/img/reconhecimento/will.webp', video: '/videos/reconhecimento/will.mp4' }, { nome: '', projeto: '' }, { nome: 'Horacio Mendez', projeto: '', lado: 'esq', boneco: '/img/reconhecimento/horacio.webp', video: '/videos/reconhecimento/horacio.mp4' }, { nome: '', projeto: '' }],
        vencedores: [1, 3] },
      { ic: 'b', n: 'The Garage', k: 'CONTRIBUTION', porque: 'Where the machine gets built. Recognizes invisible work that keeps everything running.',
        criterios: ['Governance, data, reporting, rituals', 'Consistency and reliability', 'Low visibility, high dependency'],
        indicados: [{ nome: 'Amanda Papucci', projeto: '', boneco: '/img/reconhecimento/amanda.webp', video: '/videos/reconhecimento/amanda.mp4' }, { nome: '', projeto: '' }, { nome: 'Gabriel Candido', projeto: '', boneco: '/img/reconhecimento/gabriel.webp', video: '/videos/reconhecimento/gabriel.mp4' }, { nome: '', projeto: '' }],
        vencedores: [3, 1] },
      { ic: 'f', n: 'Great Scott!', k: 'VISION', porque: 'The breakthrough that changes the timeline. Recognizes those preparing us for 2027.',
        criterios: ['AI and new capabilities', 'Learning and adoption', 'Unlocks 2027 priorities'],
        indicados: [{ nome: '', projeto: '' }, { nome: 'Fernando Bolivar', projeto: '', boneco: '/img/reconhecimento/fernando.webp', video: '/videos/reconhecimento/fer.mp4' }, { nome: '', projeto: '' }, { nome: 'Jesus Regajo', projeto: '', boneco: '/img/reconhecimento/jesus.webp', video: '/videos/reconhecimento/jesus.mp4' }],
        vencedores: [4, 2] },
    ],
    // a 5ª categoria, depois do Hall da Fama e antes dos stakeholders: The Hoverboard Award, para os estagiários.
    // A capa do prêmio (raio) → o vídeo da turma → cada estagiário chega grande, de corpo inteiro, e desce para o hoverboard dele.
    estagiarios: {
      kicker: 'Recognition 2026 · One more thing…', titulo: 'The Hoverboard Award',
      sub: 'For our 2026 interns, who brought *creativity* and made the whole team feel lighter.',
      turmaTitulo: 'The *Class of 2026*', turmaSub: 'Light as a hoverboard. Powerful as 1.21 gigawatts.', cargo: 'INTERN · CLASS OF 2026',
      videoTitulo: 'The Class of 2026', videoTag: 'THE HOVERBOARD AWARD', videoNome: 'Estags 2026', video: '/videos/reconhecimento/estagiarios.mp4',
      pessoas: [
        { nome: 'Giovana Romão', foto: '/img/reconhecimento/estagiario-04.webp' },
        { nome: 'Lucas Barbosa', foto: '/img/reconhecimento/estagiario-05.webp' },
        { nome: 'Nicolas Kuhnast', foto: '/img/reconhecimento/estagiario-07.webp' },
        { nome: 'Geovanna Moreira', foto: '/img/reconhecimento/estagiario-09.webp' },
        { nome: 'Pedro Teixeira', foto: '/img/reconhecimento/estagiario-08.webp' },
        { nome: 'Vinicius Santos', foto: '/img/reconhecimento/estagiario-10.webp' },
        { nome: 'Felipe Zompero', foto: '/img/reconhecimento/estagiario-03.webp' },
        { nome: 'Douglas Hamasaki', foto: '/img/reconhecimento/estagiario-01.webp' },
        { nome: 'Maria Eduarda Oliveira', foto: '/img/reconhecimento/estagiario-02.webp' },
        { nome: 'Mayara Gomes', foto: '/img/reconhecimento/estagiario-06.webp' },
      ],
    },
  },
  intervalo: { kicker: 'Break', titulo: 'Refueling the *DeLorean*', min: 15, texto: 'Mr. Fusion is recharging. Grab a coffee, meet someone new, and be back before the clock hits zero.',
    // quando o cronômetro zera, o telão e os celulares mostram um "alerta de emergência" (no estilo da defesa civil) chamando todo mundo de volta
    alertaTitulo: 'Emergency alert', alertaTexto: 'The break is over. The DeLorean leaves for 2027 in a moment: return to your seat now.', alertaOrigem: 'Hill Valley Civil Defense · Time Travel Division' },
  // Visão 2027: a capa do bloco (o nome do bloco, a frase e quem conduz) e, em seguida, a estratégia em tela cheia
  // Encerramento (depois da Visão 2027): a capa com quem fecha o townhall e, quando o Doc pede, a frase de impacto em tela cheia
  encerramento: { kicker: 'To be continued', titulo: 'Closing', frase: 'Let\'s keep going *back to the future* together.' }, // a capa do capítulo; o trecho entre *asteriscos* vem no estilo do logo
  visao: { kicker: 'Fast-forward to 2027', titulo: '2027 Vision', nota: 'Where we\'re going… the CDIO LATAM 2027 Strategy.', quem: 'Claudia Meira & Fermín Grandas' },
  // A capa que abre o bloco Sucesso: só o título e quem apresenta (Quem conduz cada bloco → Sucesso)
  sucessocapa: { kicker: '', titulo: 'Back to *Success*' },
  // O slide 2 do PPT "Townhall_Sucesso_BackToTheFuture" (em inglês no telão): o roteiro da viagem em 5 paradas, com quem
  // conduz. ic: o ícone de cada parada (em /img/sucesso)
  capasucesso: { kicker: 'Front 3 · Back to Success', titulo: 'The *journey* plan', sub: 'Set the time machine: we start and end with the same question — what is success?',
    paradas: [
      { quando: 'TODAY', tag: 'DEFINE', txt: 'What does success mean to you?', ic: 'definir' },
      { quando: '2026', tag: 'LOOK BACK', txt: 'Our 2026 successes', ic: 'lookback' },
      { quando: '2026', tag: 'SHARE', txt: 'How AI helped us', ic: 'ia' },
      { quando: '2027', tag: 'LOOK AHEAD', txt: 'Success in 2027', ic: 'lookahead' },
      { quando: 'FUTURE', tag: 'REFLECT', txt: 'People + AI = future', ic: 'refletir' },
    ] },
  // Encerramento do Sucesso (depois da dinâmica 4): os slides 7 e 8 do PPT, o vídeo de abertura, a nuvem com as respostas da
  // dinâmica 4 (Look Ahead) com avanço manual e o vídeo de encerramento. Os vídeos ficam em /videos (ou num link).
  sucfim: {
    tag: '05 · Back to the present', titulo: 'Today we started with one question: what does success mean to you?',
    cards: [{ k: '2026', t: 'We looked back', d: 'What we built' }, { k: 'AI', t: 'We shared', d: 'How AI is already part of the journey' }, { k: '2027', t: 'We imagined', d: 'Where we want to go' }],
    destaque: 'AI alone does not define our future.', destaque2: 'We do.', texto: 'Real impact happens when we combine technology with knowledge, creativity and purpose.',
    pergunta: 'Not just “What can AI do for us?”,', pergunta2: 'but “What can we achieve with AI that we never imagined possible?”',
    frase: 'The future is not only about what AI can do.', frase2: 'It is about what we can achieve with it.', obrigado: 'Thank you! Destination: 2027',
    videoAbertura: '/videos/sucesso-encerramento.mp4', videoFinal: '/videos/sucesso-abertura.mp4',
    nuvemTitulo: 'What will success look like in 2027?', nuvemFaixa: 'Destination: 2027 ⚡ Look Ahead',
  },
  mph: { kicker: 'Closing', antes: '2026 gave us the momentum.', chegada: 'Welcome to 2027', depois: 'Where we\'re going, we build the road together.', quem: 'Young voices · accelerate together' },
  // Quem conduz cada bloco: aparece no telão com o nome e a foto de perfil (como nas boas-vindas).
  // connections e sucesso são os blocos interativos; os outros são cenas.
  anfitrioes: {
    connections: ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes'],
    almanaque: ['Claudia Meira', 'Fermín Grandas'],
    ia26: ['Felipe Resck'],
    univoice: ['Luciano Barbosa'],
    reconhecimento: ['Fermín Grandas'],
    visao: ['Claudia Meira', 'Fermín Grandas'],
    encerramento: ['Claudia Meira', 'Fermín Grandas', 'Felipe Resck'],
    sucesso: ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda'],
    // participação especial nas Conexões: quem ajudou a organizar e merece o crédito, mesmo sem estar na sala
    especial: ['Vinicius Santos'], especialNota: 'Helped organize the whole event.',
  },
  creditos: {
    // "TÍTULO: nome, nome" por linha; o elenco (todos os nomes do check-in) entra sozinho no fim
    blocos: [
      { h: 'EXECUTIVE PRODUCERS', l: ['Claudia Meira', 'Luciano Barbosa'] },
      { h: 'FRONT 1 · CONNECTION', l: ['Nicolas Kuhnast', 'Douglas Hamasaki'] },
      { h: 'SPECIAL GUEST · ORGANIZATION', l: ['Vinicius Santos'] },
      { h: 'FRONT 2 · AI IN 2026', l: ['Giovana', 'Pedro', 'Felipe'] },
      { h: 'FRONT 3 · 2027 MANIFESTO', l: ['Lucas', 'Giovana'] },
      { h: 'STRATEGY & STORYLINE', l: ['Monserrat Diaz', 'William Manganeli'] },
      { h: 'DELOREAN APP & AI CHARACTER', l: ['Lucas & Giovana'] },
      { h: 'LOCATION', l: ['The Garage'] },
      { h: 'STARRING', l: ['Every member of CDIO HC + BPC LATAM', 'who made 2026 happen'] },
      { h: 'SPECIAL THANKS', l: ['Our business partners across Brazil, Mexico, River Plate and Andina', 'Global CDIO & D&T teams', 'Everyone who shared their AI story today'] },
    ],
    // frases que passam antes dos créditos (o final estendido do deck)
    final: [['2026', 'The year we delivered'], ['Thank you', 'To every member of CDIO HC + BPC LATAM'], ['Together', 'Brazil · Mexico · River Plate · Andina'], ['Every go-live', 'Every ritual · every report · every story'], ['2027', 'Where we\'re going, we build the road together']],
    fim: 'Thank you', fimSub: 'See you in the future.',
    // o vídeo que toca na tela multimídia do DeLorean enquanto os créditos rolam (vazio = só a tela ligada)
    video: '/videos/wrapped.mp4', videoTitulo: 'CDIO Wrapped 2026',
  },
});

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (v, lo, hi, fb) => (Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), lo, hi) : fb);
const url = v => { const u = String(v ?? '').trim(); return /^(https?:\/\/|\/)[^\s"'<>]*$/i.test(u) ? u.slice(0, 500) : ''; };
const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };
const hhmm = v => { const m = String(v || '').trim().match(/^(\d{1,2})[:h](\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? `${String(+m[1]).padStart(2, '0')}:${m[2]}` : null; };
const fmtE = v => (v >= 1e6 ? `€${(v / 1e6).toFixed(1)}M` : v > 0 ? `€${Math.round(v / 1e3)}K` : '€0'); // em inglês, como no deck: €51.3M

// Confere uma seção vinda do painel: só campos conhecidos, com os tipos e tamanhos certos. O que não vier fica como está.
function cleanSection(key, cur, p) {
  if (!p || typeof p !== 'object') return cur;
  const out = { ...cur }, txt = (k, n = 200) => { if (p[k] !== undefined) out[k] = clip(p[k], n); };
  switch (key) {
    case 'evento': ['titulo', 'sub', 'sobre', 'data', 'local', 'destino', 'presente', 'partida'].forEach(k => txt(k, 60)); break;
    case 'abertura': txt('kicker', 80); txt('titulo', 80); txt('sub', 120); if (p.video !== undefined) out.video = url(p.video); if (p.auto !== undefined) out.auto = !!p.auto; break;
    case 'agenda':
      txt('kicker', 80); txt('titulo', 80);
      if (p.inicio !== undefined) out.inicio = hhmm(p.inicio) || cur.inicio;
      if (Array.isArray(p.itens)) {
        const itens = p.itens.slice(0, 31).filter(x => x && clip(x.t, 80));
        if (!itens.length) fail('A agenda precisa de pelo menos um item.', 400);
        const previous = new Map(cur.itens.map(x => [x.t.toLowerCase(), x]));
        out.itens = itens.map((x, i) => {
          const t = clip(x.t, 80);
          const prior = previous.get(t.toLowerCase()) || (itens.length === cur.itens.length ? cur.itens[i] : null);
          return { ato: int(x.ato, 1, 4, 1), t, d: clip(x.d, 160), min: int(x.min, 0, 600, prior?.min ?? 10), ref: clip(x.ref, 20) || prior?.ref || '' };
        });
      }
      break;
    case 'boasvindas':
      txt('kicker', 80); txt('frase', 240); txt('faixa', 120);
      if (Array.isArray(p.pessoas)) out.pessoas = p.pessoas.slice(0, 6).map(x => ({ nome: clip(x && x.nome, 60), papel: clip(x && x.papel, 60) })).filter(x => x.nome);
      break;
    case 'nuvem':
      txt('kicker', 80); txt('titulo', 100); txt('dica', 160); txt('dicaPt', 160); txt('dicaEs', 160);
      for (const k of ['perguntas', 'perguntasPt', 'perguntasEs']) if (Array.isArray(p[k])) { const q = p[k].slice(0, 1).map(x => clip(x, 140)); if (!q[0]) fail('A nuvem de palavras precisa da pergunta (em inglês, português e espanhol).', 400); out[k] = q; } // uma pergunta só (conteúdo antigo, com duas, fica com a primeira)
      break;
    case 'plano26': {
      txt('kicker', 80); txt('titulo', 100);
      const itens = (list, n) => list.slice(0, n).map(x => ({ t: clip(x && x.t, 80), d: clip(x && x.d, 260) })).filter(x => x.t);
      if (Array.isArray(p.lideres)) out.lideres = p.lideres.slice(0, 5).map(x => ({ nome: clip(x && x.nome, 60), papel: clip(x && x.papel, 60) })).filter(x => x.nome);
      for (const k of ['topo', 'p1', 'p2', 'p3', 'base']) {
        const v = p[k]; if (!v || typeof v !== 'object') continue;
        out[k] = { t: clip(v.t ?? cur[k].t, 60) || cur[k].t, s: clip(v.s ?? cur[k].s, 140), itens: Array.isArray(v.itens) ? itens(v.itens, ['topo', 'base'].includes(k) ? 4 : 10) : cur[k].itens };
        if (!out[k].itens.length) fail('Cada parte da Estratégia 2026 precisa de pelo menos um item.', 400);
      }
      break;
    }
    case 'capajornada': txt('kicker', 80); txt('titulo', 80); txt('sub', 160); break;
    case 'sucessocapa': txt('kicker', 80); txt('titulo', 80); break;
    case 'capasucesso':
      txt('kicker', 80); txt('titulo', 80); txt('sub', 200);
      if (Array.isArray(p.paradas)) {
        const ics = ['definir', 'lookback', 'ia', 'lookahead', 'refletir'];
        const paradas = p.paradas.slice(0, 6).map((x, i) => ({ quando: clip(x && x.quando, 12), tag: clip(x && x.tag, 30), txt: clip(x && x.txt, 90), ic: ics.includes(x && x.ic) ? x.ic : (cur.paradas[i] || {}).ic || ics[i % ics.length] })).filter(x => x.tag || x.txt);
        if (!paradas.length) fail('O roteiro da viagem precisa de pelo menos uma parada.', 400);
        out.paradas = paradas;
      }
      break;
    case 'sucfim':
      txt('tag', 60); txt('titulo', 160); txt('destaque', 120); txt('destaque2', 60); txt('texto', 300); txt('pergunta', 160); txt('pergunta2', 200);
      txt('frase', 140); txt('frase2', 140); txt('obrigado', 60); txt('nuvemTitulo', 100); txt('nuvemFaixa', 80);
      if (Array.isArray(p.cards)) out.cards = p.cards.slice(0, 4).map(x => ({ k: clip(x && x.k, 8), t: clip(x && x.t, 40), d: clip(x && x.d, 80) })).filter(x => x.k || x.t);
      for (const k of ['videoAbertura', 'videoFinal']) if (p[k] !== undefined) { const u = url(p[k]); if (String(p[k] || '').trim() && !u) fail('O endereço do vídeo precisa começar com https:// ou /videos/.', 400); out[k] = u; }
      break;
    case 'almanaque':
      txt('kicker', 80); txt('titulo', 80); txt('sub', 160); txt('quem', 80); txt('fonte', 400);
      delete out.kpis; delete out.kpiEntregas; delete out.kpiBeneficios; // (a v4 troca os indicadores fixos pelos números de cada departamento)
      if (Array.isArray(p.itens)) {
        const itens = p.itens.slice(0, 200).map(x => {
          const d = DEPTOS[x && x.d] ? x.d : '', s = d === 'CON' && SUBS[x && x.s] ? x.s : '';
          return { m: int(x && x.m, 0, 11, 0), k: TIPOS[x && x.k] ? x.k : 'M', d, s, v: int(x && x.v, 0, 1e10, 0), nb: NAO_SOMA[x && x.nb] ? x.nb : '', tbc: !!(x && x.tbc), t: clip(x && x.t, 220) };
        }).filter(x => x.t);
        if (!itens.length) fail('O almanaque precisa de pelo menos um item.', 400);
        out.itens = itens.sort((a, b) => a.m - b.m); // estável: dentro do mês vale a ordem digitada
      }
      if (Array.isArray(p.indicadores)) out.indicadores = p.indicadores.slice(0, 60).map(x => ({ s: SUBS[x && x.s] ? x.s : '', v: clip(x && x.v, 24), l: clip(x && x.l, 100) })).filter(x => x.s && x.v);
      if (p.pagina && typeof p.pagina === 'object') out.pagina = { kicker: clip(p.pagina.kicker ?? cur.pagina.kicker, 80), titulo: clip(p.pagina.titulo ?? cur.pagina.titulo, 160), nota: clip(p.pagina.nota ?? cur.pagina.nota, 400) };
      break;
    case 'ia26': // o vídeo de cada caso (link ou arquivo em /videos)
      if (p.videos && typeof p.videos === 'object') { out.videos = { ...cur.videos }; for (const k of Object.keys(cur.videos)) if (p.videos[k] !== undefined) { const u = url(p.videos[k]); if (String(p.videos[k] || '').trim() && !u) fail('O endereço do vídeo precisa começar com https:// (ou /videos/…).', 400); out.videos[k] = u; } }
      break;
    case 'reconhecimento':
      txt('kicker', 80); txt('aberturaSub', 200); txt('premiosTitulo', 100); txt('hallTitulo', 80); txt('hallSub', 160); txt('vozesTitulo', 100); txt('vozesSub', 200);
      if (Array.isArray(p.vozes)) {
        const vozes = p.vozes.slice(0, 6).map(x => {
          const v = String((x && x.video) || '').trim(), u = url(v);
          if (v && !u) fail('O endereço do vídeo precisa começar com https:// (ou /videos/…).', 400);
          // a foto: o endereço dado; sem o campo, fica a que a pessoa já tinha (pelo nome)
          const foto = x && x.foto !== undefined ? url(x.foto) : ((cur.vozes || []).find(y => y.nome === clip(x && x.nome, 60)) || {}).foto || '';
          return { nome: clip(x && x.nome, 60), cargo: clip(x && x.cargo, 60), area: clip(x && x.area, 60), video: u, foto };
        }).filter(x => x.nome);
        out.vozes = vozes;
      }
      if (p.exemplo !== undefined) out.exemplo = !!p.exemplo;
      if (p.carga !== undefined) out.carga = ['nenhum', 'mic', 'toques', 'ambos'].includes(p.carga) ? p.carga : cur.carga;
      if (Array.isArray(p.abertura)) out.abertura = p.abertura.slice(0, 3).map(x => clip(x, 120)).filter(Boolean);
      if (Array.isArray(p.premios)) {
        const premios = p.premios.slice(0, 8).map((x, i) => {
          const old = cur.premios[i] || {};
          // uma carta sem nome continua na lista (fica virada até o fim); o bonequinho, o vídeo e o lado vêm junto (sem o campo, ficam os de antes, pelo nome)
          const indicados = (Array.isArray(x && x.indicados) ? x.indicados : []).slice(0, 6).map(y => {
            const nome = clip(y && y.nome, 60), was = (old.indicados || []).find(z => z.nome && z.nome === nome) || {}, o = { nome, projeto: clip(y && y.projeto, 80) };
            for (const k of ['boneco', 'video']) { const u = y && y[k] !== undefined ? url(y[k]) : nome ? was[k] || '' : ''; if (u) o[k] = u; }
            const lado = y && y.lado !== undefined ? y.lado : nome ? was.lado : ''; if (lado === 'esq') o.lado = 'esq';
            const cit = clip(y && y.citacao, 240); if (cit) o.citacao = cit;
            return o;
          });
          while (indicados.length && !indicados[indicados.length - 1].nome) indicados.pop();
          // os vencedores: as posições na lista (1 a 6), na ordem da revelação; só cartas com nome. (vencedor: o formato antigo, um só)
          const raw = Array.isArray(x && x.vencedores) ? x.vencedores : [x && x.vencedor];
          const vencedores = [...new Set(raw.map(v => int(v, 1, Math.max(1, indicados.length), 0)).filter(v => v && indicados[v - 1] && indicados[v - 1].nome))].slice(0, 4);
          if (!vencedores.length) { const f = indicados.findIndex(y => y.nome); vencedores.push(f >= 0 ? f + 1 : 1); }
          const out = { ic: ['i', 'c', 'b', 'f'].includes(x && x.ic) ? x.ic : old.ic || 'i', n: clip(x && x.n, 40), k: clip(x && x.k, 40), porque: clip(x && x.porque, 240),
            criterios: (Array.isArray(x && x.criterios) ? x.criterios : []).slice(0, 5).map(y => clip(y, 100)).filter(Boolean), indicados, vencedores };
          const cit = clip(x && x.citacao, 240); if (cit) out.citacao = cit; // a citação do cartaz (uma para o prêmio; cada indicado também pode ter a sua)
          return out;
        }).filter(x => x.n);
        if (!premios.length || premios.some(x => x.indicados.length < 2 || !x.indicados.some(y => y.nome))) fail('Cada prêmio precisa de um nome, de pelo menos 2 cartas e de um indicado com nome.', 400);
        out.premios = premios;
        if (p.exemplo === undefined && JSON.stringify(premios.map(x => x.indicados)) !== JSON.stringify(cur.premios.map(x => x.indicados))) out.exemplo = false; // indicados editados: deixam de ser "de exemplo"
      }
      if (p.estagiarios === null) out.estagiarios = null;
      else if (p.estagiarios && typeof p.estagiarios === 'object') { // The Hoverboard Award (a turma de estagiários)
        const e = p.estagiarios, c0 = cur.estagiarios || {}, t = (k, n) => clip(e[k] !== undefined ? e[k] : c0[k], n);
        const pessoas = Array.isArray(e.pessoas) ? e.pessoas.slice(0, 12).map(x => {
          const nome = clip(x && x.nome, 60), was = (c0.pessoas || []).find(z => z.nome === nome) || {};
          return { nome, foto: x && x.foto !== undefined ? url(x.foto) : was.foto || '' };
        }).filter(x => x.nome) : (c0.pessoas || []);
        const v = e.video !== undefined ? String(e.video || '').trim() : c0.video || '';
        if (v && !url(v)) fail('O endereço do vídeo precisa começar com https:// (ou /videos/…).', 400);
        out.estagiarios = { kicker: t('kicker', 80), titulo: t('titulo', 60), sub: t('sub', 200), turmaTitulo: t('turmaTitulo', 80), turmaSub: t('turmaSub', 160), cargo: t('cargo', 60),
          videoTitulo: t('videoTitulo', 60), videoTag: t('videoTag', 60), videoNome: t('videoNome', 60), video: url(v), pessoas };
      }
      break;
    case 'intervalo': txt('kicker', 80); txt('titulo', 100); txt('texto', 300); txt('alertaTitulo', 40); txt('alertaTexto', 200); txt('alertaOrigem', 80); if (p.min !== undefined) out.min = int(p.min, 1, 120, cur.min); break;
    case 'visao': txt('kicker', 100); txt('titulo', 80); txt('nota', 100); txt('quem', 80); break;
    case 'encerramento': txt('kicker', 100); txt('titulo', 80); txt('frase', 160); break;
    case 'mph': txt('kicker', 80); txt('antes', 160); txt('chegada', 60); txt('depois', 160); txt('quem', 80); break;
    case 'anfitrioes':
      for (const k of [...HOST_KEYS, 'especial']) if (Array.isArray(p[k])) out[k] = p[k].slice(0, 6).map(x => clip(x, 60)).filter(Boolean);
      txt('especialNota', 120);
      break;
    case 'creditos':
      txt('fim', 40); txt('fimSub', 80); txt('videoTitulo', 40);
      if (p.video !== undefined) { const u = url(p.video); if (String(p.video || '').trim() && !u) fail('O endereço do vídeo precisa começar com https:// ou /videos/.', 400); out.video = u; }
      if (Array.isArray(p.blocos)) out.blocos = p.blocos.slice(0, 20).map(x => ({ h: clip(x && x.h, 60), l: (Array.isArray(x && x.l) ? x.l : []).slice(0, 12).map(y => clip(y, 100)).filter(Boolean) })).filter(x => x.h && x.l.length);
      if (Array.isArray(p.final)) out.final = p.final.slice(0, 8).map(x => [clip(x && x[0], 40), clip(x && x[1], 100)]).filter(x => x[0]);
      break;
    default: return cur;
  }
  return out;
}
function cleanConfig(saved) {
  const d = DEFAULT_CONFIG();
  if (!saved || typeof saved !== 'object') return d;
  for (const key of Object.keys(d)) {
    if (key === 'atos') { if (Array.isArray(saved.atos) && saved.atos.length === 4) d.atos = saved.atos.map((x, i) => clip(x, 40) || d.atos[i]); continue; }
    try { d[key] = cleanSection(key, d[key], saved[key]); } catch { /* seção guardada inválida: fica o padrão */ }
  }
  return d;
}

const SF = ['slide7', 'slide8', 'video1', 'nuvem', 'video2']; // as fases do encerramento do Sucesso, na ordem (ao fim do vídeo de encerramento, o roteiro segue para a Visão 2027)
const DRAW_MS = 6400;      // revelação do prêmio: o holofote passa pelas cartas viradas, para na do vencedor, o raio cai e a carta vira (o servidor vira para "vencedor")
const PLAY_MS = 3200;      // "tocar o ano": um mês a cada 3,2 s (como no deck)
const defaultState = () => ({
  abertura: { play: false, at: 0, fim: false },                                                 // vídeo de abertura: tocando, desde quando, terminou
  nuvem: { foco: 0 },                                                                           // (destaque da nuvem: sem uso com uma pergunta só)
  ia26: { slide: 0, fw: false, fwVisto: false, caso: -1, vistos: [], paused: false },                         // How AI Helped Us: o slide no telão, o AI Framework (aberto / já visto), a carta virada (vídeo) e os casos já vistos
  univoice: { resultados: false },
  plano26: { foco: 0 },                                                                         // Estratégia 2026: 0 = tudo · 1 a 5 = uma parte em destaque
  almanaque: { mes: 11, tocando: false, pagina: false, fim: 0, off: [] },                       // começa em dezembro (a capa do bloco é um passo próprio do roteiro)
  reconhecimento: { fase: 'intro', premio: null, passo: 'categoria', at: 0, carga: 0, feitos: [], voz: -1, vozVistas: [], vozPaused: false, est: 'titulo', rodada: 0, pular: 0 }, // voz: a carta do stakeholder aberta (vídeo no telão) · est: o passo dos estagiários · rodada: qual dos vencedores do prêmio está sendo revelado · pular: o "→" do telão (conta os pedidos)
  intervalo: { phase: 'idle', endsAt: null, remaining: null, alerta: null },                 // alerta: quando o "alerta de emergência" de volta do intervalo foi disparado
  visao: { intro: false, aberta: false, video: null },                                                     // aberta: false = a capa do bloco · true = a estratégia em tela cheia
  sucfim: { fase: 'slide7', at: 0, paused: false },                                  // encerramento do Sucesso: a fase (slide7 → slide8 → video1 → nuvem → video2), desde quando e se o vídeo está pausado
  mph: { at: null },
});

// v2: as dinâmicas na agenda, anfitriões por bloco · v3: o conteúdo das cenas passou para o inglês (deck original),
// entrou o vídeo de abertura e saíram os minutos de cada bloco
// v4: o Aldo Medina saiu dos líderes da Estratégia 2026
// v5: a cerimônia do Reconhecimento deixou de ter a etapa dos aplausos (as cartas viradas vão direto para a revelação)
// v6: na agenda, o Sucesso (com o vídeo do Doc e o AURA) passou para antes da Visão 2027; o How AI Helped Us passou para a v24 (6 slides)
// v7: a capa do Sucesso virou o slide 2 do PPT (o roteiro da viagem): os textos da capa antiga dão lugar aos do slide
// v8: os vídeos padrão do Sucesso trocam de posição e as descrições padrão da agenda acompanham o roteiro
// v9: novos apresentadores e avanço manual na nuvem do Look Ahead
// v10: UniVoice vira um item próprio na agenda, logo depois de How AI Helped Us
// v11: Da Raiz ao Share substitui a carta de Hermes AI e AURA recebe o vídeo do Rafael.
// v12: Community AI e Radar OMO recebem os vídeos da Thaiz e do Jesus.
// v13: Daily Habit precede AI in Action, e os casos passam para a nova ordem.
// v16: Betania Gattai · v17: Jornada 2026 no formato do bloco v4 (departamentos) · v18: Jornada 2026 com os itens do bloco v5
// v19: How AI Helped Us ganha de volta o slide Value Creation, com quem fez cada caso
// v20: Value Creation passa para depois do Daily Habit (4º slide) · v21: novos minutos de cada bloco da agenda
// v22: a página 88 MPH saiu (o item da agenda vira "Closing", ligado aos créditos) · UniVoice 2026 CDIO++ LATAM
// v23: Renato Shayeb, o terceiro stakeholder · v24: o vídeo de abertura vem com o app (/videos/abertura.mp4)
// v25: Gabriela Umada e Marcos Alves, a quarta e o quinto stakeholders · a capa do encerramento (Claudia, Fermín e Resck) · o vídeo Wrapped nos créditos
// v26: o Reconhecimento do HTML "reconhecimento-2026": dois vencedores por prêmio (com bonequinho e vídeo), os indicados de verdade
//      e a 5ª categoria, The Hoverboard Award (estagiários), entre o Hall da Fama e os stakeholders
// v27: a ordem dos stakeholders: Gustavo, Marcos Alves, Renato, Gabriela e Betania
// v28: How AI Helped Us ganha o 2º slide, AI spectrum (os seis memes)
const CONFIG_VERSION = 28;
const AGENDA_MIN = { checkin: 5, boasvindas: 5, connections: 20, almanaque: 20, ia26: 20, univoice: 10, reconhecimento: 10, intervalo: 10, sucesso: 20, visao: 20, mph: 10, closing: 10 }; // v21: minutos de cada bloco da agenda
// a revelação foi interrompida (o servidor reiniciou, o telão saiu da cena) no meio da carga ou do sorteio: volta para o passo
// anterior (as cartas dos indicados; no 2º vencedor de um prêmio, o 1º vencedor revelado)
function rcInterrompido(s) {
  if (!['carga', 'sorteio'].includes(s.passo)) return;
  s.carga = 0; s.rapido = false;
  if (s.rodada > 0) { s.rodada--; s.passo = 'vencedor'; } else s.passo = 'indicados';
}
function createCenas() {
  const saved = kvGet('cenas', {}) || {}, savedV = saved.v || 1;
  if (saved.config && savedV === 3 && saved.config.plano26 && Array.isArray(saved.config.plano26.lideres)) saved.config.plano26.lideres = saved.config.plano26.lideres.filter(x => !/^aldo medina$/i.test(String((x && x.nome) || '').trim()));
  if (saved.config && savedV < 3) {
    // Dos textos guardados em português fica só o que não depende do idioma: quem conduz cada bloco, o início da agenda, a
    // duração do intervalo, o vídeo-tributo e como o Flux Capacitor carrega; e, se os indicados já foram trocados pelos de
    // verdade, os indicados, o vencedor e a citação de cada prêmio.
    const old = saved.config, keep = {}, r = old.reconhecimento;
    if (old.anfitrioes) keep.anfitrioes = old.anfitrioes;
    if (old.agenda && old.agenda.inicio) keep.agenda = { inicio: old.agenda.inicio };
    if (old.intervalo && old.intervalo.min) keep.intervalo = { min: old.intervalo.min };
    if (r) {
      const d = DEFAULT_CONFIG().reconhecimento, real = r.exemplo === false && Array.isArray(r.premios);
      keep.reconhecimento = { carga: r.carga, ...(real ? { exemplo: false, premios: d.premios.map((p, i) => (r.premios[i] ? { ...p, indicados: r.premios[i].indicados, vencedor: r.premios[i].vencedor, citacao: r.premios[i].citacao || p.citacao } : p)) } : {}) };
    }
    saved.config = keep;
  }
  if (saved.config && savedV < 5 && saved.config.reconhecimento) saved.config.reconhecimento.carga = 'nenhum';
  if (saved.config && savedV < 7) delete saved.config.capasucesso;                                  // a capa antiga ("De Volta para o Sucesso") virou o roteiro da viagem
  if (savedV < 8 && saved.config?.sucfim) {
    const sf = saved.config.sucfim;
    if (sf.videoAbertura === '/videos/sucesso-abertura.mp4') delete sf.videoAbertura;
    if (sf.videoFinal === '/videos/sucesso-encerramento.mp4') delete sf.videoFinal;
  }
  if (savedV < 11 && saved.config?.ia26?.videos) delete saved.config.ia26.videos.aura;
  if (savedV < 12 && saved.config?.ia26?.videos) {
    delete saved.config.ia26.videos.comm;
    delete saved.config.ia26.videos.radar;
  }
  // v14: o roteiro da viagem e o encerramento do Sucesso passam para o inglês no telão (os textos guardados em português saem;
  // os vídeos ficam); o UniVoice passa a ser só do Luciano Barbosa e a Mayara Gomes entra nas Conexões
  if (savedV < 14 && saved.config) {
    delete saved.config.capasucesso;
    if (saved.config.sucfim) saved.config.sucfim = Object.fromEntries(Object.entries(saved.config.sucfim).filter(([k]) => ['videoAbertura', 'videoFinal'].includes(k)));
    const an = saved.config.anfitrioes, same = (a, b) => Array.isArray(a) && a.join('|') === b.join('|');
    if (an && same(an.univoice, ['Claudia Meira', 'Fermín Grandas'])) an.univoice = ['Luciano Barbosa'];
    if (an && same(an.connections, ['Nicolas Kuhnast', 'Douglas Hamasaki'])) an.connections = ['Nicolas Kuhnast', 'Douglas Hamasaki', 'Mayara Gomes'];
    if (an && an.especialNota === 'Ajudou em toda a organização.') an.especialNota = 'Helped organize the whole event.';
    const ag = saved.config.agenda && saved.config.agenda.itens;
    if (Array.isArray(ag)) for (const it of ag) if (it && it.ref === 'connections' && it.d === 'Speed-connection in pairs · Nicolas & Douglas') it.d = 'Speed-connection in pairs · Nicolas, Douglas & Mayara';
  }
  // v15: o tributo do Reconhecimento sai (o bloco termina com o recado em vídeo dos stakeholders)
  if (savedV < 15 && saved.config) {
    const r = saved.config.reconhecimento;
    if (r && r.aberturaSub === 'Before the lightning strikes, let\'s hear why this matters most.') delete r.aberturaSub;
    const ag = saved.config.agenda && saved.config.agenda.itens;
    if (Array.isArray(ag)) for (const it of ag) if (it && it.ref === 'reconhecimento' && it.d === 'Stakeholder tributes · 2 BPC + 2 HC') it.d = 'Clock Tower Awards · Hall of Fame · stakeholder voices';
  }
  // v16: o nome certo é Betania (com um t só)
  if (savedV < 16 && Array.isArray(saved.config?.reconhecimento?.vozes)) for (const v of saved.config.reconhecimento.vozes) if (v && v.nome === 'Bettania Gattai') v.nome = 'Betania Gattai';
  // v17: a Jornada 2026 passa para o bloco v4 (departamentos, sub-categorias e indicadores do Consumer, "não soma" e DATE TBC):
  // os itens guardados no formato antigo (por BU) dão lugar aos novos; os filtros por BU deixam de existir
  // v18: o bloco v5 (93 itens; Supply Chain com os projetos das fábricas): os itens guardados dão lugar aos novos
  if (savedV < 18 && saved.config) delete saved.config.almanaque;
  let config = cleanConfig(saved.config);
  if (savedV < 21) for (const it of config.agenda.itens) if (AGENDA_MIN[it.ref] != null) it.min = AGENDA_MIN[it.ref];
  if (savedV < 24 && config.abertura && !config.abertura.video) config.abertura.video = '/videos/abertura.mp4'; // quem ainda não tinha posto um vídeo
  if (savedV < 23) { const V = config.reconhecimento.vozes; if (Array.isArray(V) && V.length < 4 && !V.some(v => v && /Renato/i.test(v.nome || ''))) V.push({ ...RENATO }); }
  if (savedV < 25 && config.creditos && config.creditos.video === undefined) { config.creditos.video = DEFAULT_CONFIG.creditos.video; config.creditos.videoTitulo = DEFAULT_CONFIG.creditos.videoTitulo; } // os créditos agora são dentro do DeLorean, com o vídeo Wrapped
  if (savedV < 25) { const V = config.reconhecimento.vozes; if (Array.isArray(V) && V.length < 5 && !V.some(v => v && /Gabriela/i.test(v.nome || ''))) V.push({ ...GABRIELA });
    if (Array.isArray(V) && V.length < 6 && !V.some(v => v && /Marcos Alves/i.test(v.nome || ''))) V.push({ ...MARCOS }); }
  if (savedV < 27 && Array.isArray(config.reconhecimento.vozes)) { // a nova ordem dos stakeholders (quem não está na lista vai para o fim)
    const ORDEM = [/Gustavo/i, /Marcos Alves/i, /Renato/i, /Gabriela/i, /Betania|Bettania/i], pos = v => { const i = ORDEM.findIndex(r => r.test((v && v.nome) || '')); return i < 0 ? ORDEM.length : i; };
    config.reconhecimento.vozes = config.reconhecimento.vozes.map((v, i) => [v, i]).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map(x => x[0]);
  }
  if (savedV < 26) { const d = DEFAULT_CONFIG().reconhecimento; Object.assign(config.reconhecimento, { premios: d.premios, estagiarios: d.estagiarios, exemplo: false }); }
  if (savedV < 22) for (const it of config.agenda.itens) {
    if (it.ref === 'mph') { it.ref = 'closing'; if (it.t === '88 MPH · Closing') it.t = 'Closing'; }
    if (it.ref === 'univoice' && it.d === '2026 CDIO LATAM · Employee survey results') it.d = '2026 CDIO++ LATAM · Employee survey results';
  }
  if (savedV < 6) { // o Sucesso + vídeo do Doc + AURA vem antes da Visão 2027
    const it = config.agenda.itens, v = it.findIndex(x => x.ref === 'visao'), su = it.findIndex(x => x.ref === 'sucesso');
    if (v >= 0 && su === v + 1) { [it[v], it[su]] = [it[su], it[v]]; if (it[v].d === '2027 Manifesto · collective commitment in the app') it[v].d = '2027 Manifesto in the app · the Doc’s video · AURA'; }
  }
  if (savedV < 8) {
    for (const it of config.agenda.itens) {
      if (it.ref === 'sucesso' && it.d === '2027 Manifesto in the app · the Doc’s video · AURA') it.d = '2027 Manifesto in the app · Look Ahead word cloud';
    }
  }
  if (savedV < 9) {
    config.anfitrioes.reconhecimento = [...new Set(config.anfitrioes.reconhecimento.map(nome =>
      /^felipe resck$/i.test(nome) ? 'Fermín Grandas' : nome))];
  }
  if (savedV < 10) {
    const items = config.agenda.itens;
    const ai = items.find(item => item.ref === 'ia26');
    if (ai) {
      if (ai.d === AGENDA_AI_DETAIL + ' · UniVoice 2026') ai.d = AGENDA_AI_DETAIL;
      const index = items.findIndex(item => item.ref === 'univoice' || (!item.ref && /^univoice(?: 2026(?: cdio latam)?)?$/i.test(item.t)));
      const item = index < 0 ? AGENDA_UNIVOICE : items.splice(index, 1)[0];
      items.splice(items.indexOf(ai) + 1, 0, { ...item, ato: ai.ato, ref: 'univoice' });
    }
  }
  const state = defaultState();
  for (const k of Object.keys(state)) if (saved.state && saved.state[k] && typeof saved.state[k] === 'object') Object.assign(state[k], saved.state[k]);
  const ai = state.ia26, { slides, casos } = config.ia26;
  if (!Array.isArray(ai.vistos)) ai.vistos = [];
  if (savedV < 13) {
    // A antiga cadeia de valor leva ao Daily Habit, e o antigo encerramento leva aos casos.
    const oldSlideMap = [0, 1, 2, 4, 2, 4], oldCases = ['aura', 'raiz', 'comm', 'radar'];
    ai.slide = oldSlideMap[int(ai.slide, 0, oldSlideMap.length - 1, 0)];
    ai.vistos = ai.vistos.filter(Number.isInteger).map(i => casos.findIndex(c => c.id === oldCases[i]));
  }
  if (savedV < 19 && savedV >= 13 && Number.isInteger(ai.slide) && ai.slide >= 3) ai.slide += 1; // Value Creation entra como 4º slide
  if (savedV === 19 && (ai.slide === 2 || ai.slide === 3)) ai.slide = 5 - ai.slide; // v20: Daily Habit e Value Creation trocam de lugar
  if (savedV < 28 && Number.isInteger(ai.slide) && ai.slide >= 1) ai.slide += 1; // v28: o AI spectrum (memes) entra como 2º slide
  ai.slide = int(ai.slide, 0, slides.length - 1, 0);
  ai.fw = !!ai.fw && slides[ai.slide].tipo === 'jornada'; ai.fwVisto = !!ai.fwVisto;
  ai.caso = -1; ai.paused = false;
  ai.vistos = ai.vistos.filter(i => Number.isInteger(i) && i >= 0 && i < casos.length);
  if (savedV < 11) state.ia26.vistos = state.ia26.vistos.filter(i => config.ia26.casos[i].id !== 'raiz');
  if (savedV < 12) state.ia26.vistos = state.ia26.vistos.filter(i => !['comm', 'radar'].includes(config.ia26.casos[i].id));
  state.almanaque.off = (Array.isArray(state.almanaque.off) ? state.almanaque.off : []).filter(k => DEPTOS[k] || TIPOS[k]); // filtros de BU antigos saem
  state.almanaque.tocando = false;                                                                   // o servidor reiniciou: nada fica "tocando"
  if (savedV < 26) Object.assign(state.reconhecimento, defaultState().reconhecimento); // os prêmios mudaram: a cerimônia recomeça
  rcInterrompido(state.reconhecimento);
  { const r = state.reconhecimento, nv = config.reconhecimento.vozes.length;
    const P = config.reconhecimento.premios; r.rodada = r.premio !== null && P[r.premio] ? int(r.rodada, 0, P[r.premio].vencedores.length - 1, 0) : 0;
    if (!['titulo', 'video', 'turma', 'grupo'].includes(r.est)) r.est = 'titulo'; if (r.fase === 'estags' && !config.reconhecimento.estagiarios) r.fase = 'hall';
    r.rapido = false; r.pular = 0;
    if (r.fase === 'tributo') r.fase = 'intro';
    delete r.video; r.voz = -1; r.vozPaused = false;
    r.vozVistas = (Array.isArray(r.vozVistas) ? r.vozVistas : []).filter(i => Number.isInteger(i) && i >= 0 && i < nv); }
  const listeners = [], pulses = [];
  let playT = null, drawT = null, breakT = null, pulseT = null, pageT = null;
  delete state.sucfim.ate;
  delete state.sucfim.resta;
  if (state.sucfim.fase === 'fim') state.sucfim.fase = 'video2'; // a tela final (Thank you) saiu
  if (!SF.includes(state.sucfim.fase)) state.sucfim = defaultState().sucfim;

  const save = () => kvSet('cenas', { v: CONFIG_VERSION, config, state });
  const emit = notice => { save(); for (const fn of listeners) fn(notice || null); };
  const now = () => Date.now();

  /* ---------- números do almanaque ---------- */
  function almanaqueStats() {
    const it = config.almanaque.itens, del = it.filter(x => x.k === 'E'), ben = x => (x.nb ? 0 : x.v || 0), sum = r => r.reduce((a, x) => a + ben(x), 0);
    const deptos = Object.keys(DEPTOS).map(d => { const r = del.filter(x => x.d === d); return { d, name: DEPTOS[d][0], cor: DEPTOS[d][1], n: r.length, itens: it.filter(x => x.d === d).length, total: sum(r), txt: fmtE(sum(r)) }; });
    return { entregues: del.length, beneficios: sum(del), beneficiosTxt: fmtE(sum(del)), deptos,
      porDepto: Object.fromEntries(Object.keys(DEPTOS).map(d => [d, it.filter(x => x.d === d).length])), porTipo: Object.fromEntries(Object.keys(TIPOS).map(k => [k, it.filter(x => x.k === k).length])) };
  }

  /* ---------- agenda: horários a partir do início e onde o evento está ---------- */
  function agendaView(ctx) {
    const a = config.agenda, [h, m] = a.inicio.split(':').map(Number);
    let t = h * 60 + m;
    const f = x => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
    // posição de cada item no roteiro (pelo passo a que ele corresponde), para marcar o que já passou e o que está no ar
    const steps = (ctx && ctx.steps) || [], cur = ctx ? ctx.index : -1;
    // (o item "2026 Journey" começa na capa do bloco; o "Success", na capa do Sucesso)
    const ALIAS = { almanaque: ['capajornada', 'plano26', 'almanaque'], sucesso: ['sucessocapa', 'capasucesso', 'sucesso'], closing: ['encerramento', 'closing'] }; // (e o "Closing", na página de encerramento)
    const at = ref => steps.findIndex(s => (ALIAS[ref] || [ref]).includes(s.type === 'cena' ? s.cena : s.type));
    const itens = a.itens.map((x, i) => { const start = t; t += x.min; const pos = x.ref ? at(x.ref) : -1; return { ...x, i, hora: f(start), fim: f(t), pos }; });
    // o item "no ar" é o último cujo passo já chegou (os passos entre dois itens, como as dinâmicas do Sucesso, contam para o anterior)
    let live = -1; itens.forEach(x => { if (x.pos >= 0 && x.pos <= cur) live = x.i; });
    const total = itens.reduce((s, x) => s + x.min, 0);
    return { kicker: a.kicker, titulo: a.titulo, inicio: a.inicio, fim: f(h * 60 + m + total), total, data: config.evento.data, local: config.evento.local,
      atos: config.atos.map((nome, k) => { const r = itens.filter(x => x.ato === k + 1); return { n: `ACT ${['I', 'II', 'III', 'IV'][k]}`, nome, de: r.length ? r[0].hora : '', ate: r.length ? r[r.length - 1].fim : '', min: r.reduce((s, x) => s + x.min, 0) }; }),
      itens: itens.map(x => ({ ato: x.ato, t: x.t, d: x.d, min: x.min, hora: x.hora, fone: PHONE_REFS.includes(x.ref), estado: x.i === live ? 'agora' : live >= 0 && x.i < live ? 'feito' : '' })) };
  }

  /* ---------- o que vai para todos (telão e celulares) ---------- */
  const actOf = kind => { const k = META[kind].act; return k < 0 ? null : { n: `ACT ${['I', 'II', 'III', 'IV'][k]}`, nome: config.atos[k], k }; };
  function publicState(kind, ctx) {
    if (!META[kind]) return null;
    const base = { kind, name: META[kind].name, ato: actOf(kind) };
    switch (kind) {
      case 'abertura': return { ...base, ...config.abertura, live: { ...state.abertura } };
      case 'agenda': return { ...base, ...agendaView(ctx) };
      case 'boasvindas': return { ...base, ...config.boasvindas };
      case 'nuvem': return { ...base, ...config.nuvem, live: { ...state.nuvem } };
      case 'plano26': return { ...base, ...config.plano26, live: { ...state.plano26 } };
      case 'sucessocapa': return { ...base, ...config.sucessocapa, quem: names(hosts('sucesso')) };
      case 'capasucesso': return { ...base, ...config.capasucesso, quem: names(hosts('sucesso')) };
      case 'sucfim': return { ...base, ...config.sucfim, quem: names(hosts('sucesso')), live: { ...state.sucfim } };
      case 'capajornada': return { ...base, ...config.capajornada, quem: names(hosts('almanaque')) };
      case 'almanaque': { const c = config.almanaque, s = state.almanaque; return { ...base, kicker: c.kicker, titulo: c.titulo, sub: c.sub, quem: names(hosts('almanaque')) || c.quem, itens: c.itens, indicadores: c.indicadores, fonte: c.fonte, pagina: c.pagina, stats: almanaqueStats(), meses: MONTHS, deptos: DEPTOS, subs: SUBS, naoSoma: NAO_SOMA, tipos: TIPOS, live: { ...s } }; }
      case 'ia26': { const c = config.ia26; return { ...base, ...c, quem: names(hosts('ia26')), slides: c.slides.map(({ nota, ...x }) => x), live: { ...state.ia26 } }; } // as notas de quem apresenta ficam só no painel
      case 'univoice': return { ...base, ...UNIVOICE, quem: names(hosts('univoice')), live: { ...state.univoice } };
      case 'reconhecimento': {
        const c = config.reconhecimento, s = state.reconhecimento, feitos = new Set(s.feitos);
        // os indicados são cartas viradas: os aparelhos só sabem quantos são. Cada vencedor (e só ele) vai para os aparelhos quando a
        // revelação dele começa (o telão precisa saber em que carta o holofote para e o que aparece quando ela vira). Dois vencedores por
        // prêmio: um sorteio para cada (rodada 0, rodada 1…); as cartas dos que já saíram continuam à mostra.
        const reveladas = (p, i) => { const W = p.vencedores.map(x => x - 1); if (feitos.has(i)) return W; if (s.fase !== 'cerimonia' || s.premio !== i) return []; return W.slice(0, s.rodada + (['sorteio', 'vencedor'].includes(s.passo) ? 1 : 0)); };
        const abertos = (p, i) => { const rv = reveladas(p, i); if (!rv.length) return {}; const cur = rv[rv.length - 1]; return { vencedores: rv, vencedor: cur, ja: rv.slice(0, -1), citacao: p.indicados[cur].citacao || p.citacao || '' }; };
        const e = c.estagiarios;
        return { ...base, kicker: c.kicker, abertura: c.abertura, aberturaSub: c.aberturaSub, vozesTitulo: c.vozesTitulo, vozesSub: c.vozesSub, vozes: c.vozes, premiosTitulo: c.premiosTitulo, hallTitulo: c.hallTitulo, hallSub: c.hallSub, exemplo: !!c.exemplo,
          premios: c.premios.map((p, i) => { const rv = reveladas(p, i); return { ic: p.ic, n: p.n, k: p.k, porque: p.porque, criterios: p.criterios, indicados: p.indicados.map((x, j) => (rv.includes(j) ? x : {})), feito: feitos.has(i), ...abertos(p, i) }; }),
          estagiarios: e && (e.pessoas || []).length ? { ...e, pessoas: e.pessoas.map(x => ({ ...x, fotos: [] })) } : null,
          carga: c.carga || 'nenhum', quem: names(hosts('reconhecimento')),
          live: { fase: s.fase, premio: s.premio, passo: s.passo, at: s.at, carga: s.carga, nivel: s.passo === 'carga' ? s.nivel || 0 : 0, feitos: s.feitos, voz: s.voz, vozVistas: s.vozVistas, vozPaused: !!s.vozPaused, sorteioMs: DRAW_MS, est: s.est, rodada: s.rodada, pular: s.pular || 0 } };
      }
      case 'intervalo': { const c = config.intervalo, s = state.intervalo; return { ...base, ...c, live: { phase: s.phase, endsAt: s.endsAt, remaining: s.remaining === null ? c.min * 60 : s.remaining, duration: s.duration || c.min * 60, alerta: s.alerta || null } }; }
      case 'encerramento': return { ...base, ...config.encerramento, quem: names(hosts('encerramento')), live: {} };
      case 'visao': return { ...base, ...config.visao, quem: names(hosts('visao')) || config.visao.quem, src: '/estrategia-2027.html', live: { ...state.visao } };
      case 'mph': return { ...base, ...config.mph, live: { ...state.mph } };
      default: return base;
    }
  }
  // quem conduz um bloco (nomes): o servidor junta a foto de perfil de cada um
  const hosts = key => { const k = { sucessocapa: 'sucesso', capasucesso: 'sucesso', sucfim: 'sucesso', capajornada: 'almanaque' }[key] || key; return HOST_KEYS.includes(k) ? (config.anfitrioes[k] || []).slice() : []; }; // as capas mostram quem conduz o bloco
  // a pergunta (e a dica) em cada idioma: os celulares precisam dela desde o check-in, antes de a cena entrar no ar
  const nuvemTexts = () => { const n = config.nuvem; return { q: { en: n.perguntas, pt: n.perguntasPt, es: n.perguntasEs }, tip: { en: n.dica, pt: n.dicaPt, es: n.dicaEs } }; };
  const especial = () => ({ nomes: (config.anfitrioes.especial || []).slice(), nota: config.anfitrioes.especialNota || '' }); // participação especial (Conexões)
  const names = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} & ${list[list.length - 1]}` : list[0] || '');
  const evento = () => ({ ...config.evento });
  const creditos = () => ({ ...config.creditos, titulo: config.evento.titulo, sub: config.evento.sub });
  const adminState = () => ({ kinds: KINDS, open: OPEN_KINDS, meta: META, config, state, stats: almanaqueStats(), months: MONTHS, deptos: DEPTOS, subs: SUBS, naoSoma: NAO_SOMA, tipos: TIPOS, drawMs: DRAW_MS });

  /* ---------- almanaque ---------- */
  function stopPlay() { clearInterval(playT); playT = null; clearTimeout(pageT); pageT = null; state.almanaque.tocando = false; }
  // A Jornada 2026 é contada de trás para a frente: começa em dezembro e o carro vai de ré, mês a mês, até janeiro.
  function startPlay() {
    const s = state.almanaque;
    stopPlay(); s.pagina = false; s.fim = 0; s.tocando = true;
    if (s.mes <= 0) s.mes = 11;
    playT = setInterval(() => {
      if (s.mes <= 0) {
        clearInterval(playT); playT = null; s.tocando = false; s.fim = now();
        pageT = setTimeout(() => { pageT = null; s.pagina = true; emit(); }, 2600);
      } else s.mes--;
      emit();
    }, PLAY_MS);
  }
  function almanaque(a) {
    const s = state.almanaque;
    switch (a.action) {
      case 'mes': stopPlay(); s.mes = int(a.mes, -1, 11, 11); s.pagina = false; break;
      case 'prox': stopPlay(); s.mes = s.mes < 0 ? 11 : Math.max(0, s.mes - 1); s.pagina = false; break;   // próximo passo da viagem: um mês para trás
      case 'ant': stopPlay(); s.mes = s.mes < 0 ? 11 : Math.min(11, s.mes + 1); s.pagina = false; break;   // volta um passo: um mês para a frente
      case 'tocar': if (s.tocando) stopPlay(); else startPlay(); break;
      case 'pagina': stopPlay(); s.pagina = !!a.on; break;
      case 'filtro': { // esconde/mostra um departamento (CD, DATA, SC, CO, CON) ou um tipo (E, M, R, C) nos cartões do mês
        const k = String(a.key || ''); if (!DEPTOS[k] && !TIPOS[k]) fail('Filtro inválido.', 400);
        s.off = s.off.includes(k) ? s.off.filter(x => x !== k) : [...s.off, k]; break;
      }
      case 'reiniciar': stopPlay(); Object.assign(s, defaultState().almanaque); break;
      default: fail('Comando inválido.', 400);
    }
    emit();
  }

  /* ---------- reconhecimento: abertura → prêmios → cerimônia de cada prêmio → Hall da Fama → recado dos stakeholders ---------- */
  function winner() {
    const s = state.reconhecimento; clearTimeout(drawT); drawT = null;
    if (s.fase !== 'cerimonia' || s.premio === null) return;
    s.passo = 'vencedor'; s.at = now(); s.carga = 1; s.rapido = false;
    if (ultima() && !s.feitos.includes(s.premio)) s.feitos.push(s.premio); // o prêmio só fica "revelado" com o último vencedor dele
    const p = config.reconhecimento.premios[s.premio], w = p && p.indicados[p.vencedores[s.rodada] - 1];
    emit(w ? { title: `🏆 ${p.n}`, body: w.nome } : null);
  }
  const ultima = () => { const s = state.reconhecimento, p = s.premio !== null && config.reconhecimento.premios[s.premio]; return !p || s.rodada >= p.vencedores.length - 1; };
  function draw() {
    const s = state.reconhecimento;
    s.rapido = false; s.passo = 'sorteio'; s.at = now(); s.carga = 1;
    clearTimeout(drawT); drawT = setTimeout(winner, DRAW_MS);
    emit();
  }
  function reconhecimento(a) {
    const s = state.reconhecimento, c = config.reconhecimento, inCeremony = passo => { if (s.fase !== 'cerimonia' || s.premio === null) fail('Abra a cerimônia de um prêmio antes.'); if (passo && !passo.includes(s.passo)) fail('Esse passo da cerimônia já passou.'); };
    switch (a.action) {
      case 'fase': {
        if (!['intro', 'premios', 'hall', 'estags', 'vozes'].includes(a.fase)) fail('Fase inválida.', 400);
        if (a.fase === 'estags' && !c.estagiarios) fail('O bloco não tem a categoria dos estagiários.', 400);
        clearTimeout(drawT); drawT = null;
        s.fase = a.fase; s.premio = null; s.passo = 'categoria'; s.carga = 0; s.at = now(); s.voz = -1; s.vozPaused = false; s.est = 'titulo'; s.rodada = 0;
        break;
      }
      // The Hoverboard Award (estagiários): a capa (raio) → o vídeo da turma → as chegadas, um por um → todo mundo no lugar
      case 'estags': {
        if (!c.estagiarios || !['titulo', 'video', 'turma', 'grupo'].includes(a.est)) fail('Passo inválido.', 400);
        if (s.fase !== 'estags') { clearTimeout(drawT); drawT = null; s.fase = 'estags'; s.premio = null; s.voz = -1; s.vozPaused = false; }
        s.est = a.est; break;
      }
      // o recado dos stakeholders: abrir a carta toca o vídeo; ele acabar (ou "terminar") marca como visto e fecha
      case 'voz': {
        const i = int(a.n, 0, c.vozes.length - 1, -1); if (i < 0) fail('Stakeholder inválido.', 400);
        clearTimeout(drawT); drawT = null;
        s.fase = 'vozes'; s.premio = null; s.voz = i; s.vozPaused = false; s.vozVistas = s.vozVistas.filter(x => x !== i);
        break;
      }
      case 'vozVideo': if (s.fase !== 'vozes' || s.voz < 0) fail('Abra a carta de um stakeholder antes.'); s.vozPaused = !a.on; break;
      case 'vozVisto': { const i = a.n === undefined ? s.voz : int(a.n, 0, c.vozes.length - 1, -1); if (i < 0) break; if (!s.vozVistas.includes(i)) s.vozVistas.push(i); if (s.voz === i) { s.voz = -1; s.vozPaused = false; } break; }
      case 'vozFechar': s.voz = -1; s.vozPaused = false; break;
      case 'vozLimpar': s.voz = -1; s.vozPaused = false; s.vozVistas = []; break;
      case 'abrir': {
        const i = int(a.premio, 0, c.premios.length - 1, -1); if (i < 0) fail('Prêmio inválido.', 400);
        clearTimeout(drawT); drawT = null;
        s.fase = 'cerimonia'; s.premio = i; s.passo = 'categoria'; s.carga = 0; s.at = now(); s.rodada = 0; s.feitos = s.feitos.filter(x => x !== i); // abrir de novo refaz a cerimônia
        break;
      }
      case 'indicados': inCeremony(['categoria']); s.passo = 'indicados'; s.at = now(); break;
      case 'carregar': inCeremony(['indicados']); s.passo = 'carga'; s.carga = 0; s.nivel = 0; s.at = now(); break;
      case 'carga': inCeremony(['carga']); s.carga = clamp(s.carga + clamp(Number(a.v) || .15, .01, 1), 0, 1); if (s.carga >= 1) return draw(); break;
      case 'raio': inCeremony(['indicados', 'carga']); return draw();
      case 'vencedor': inCeremony(['sorteio']); return winner(); // pular o suspense
      // o próximo vencedor do mesmo prêmio: outro sorteio (a carta de quem já ganhou continua à mostra)
      case 'proximo': inCeremony(['vencedor']); if (ultima()) fail('Este prêmio não tem mais vencedores.'); s.rodada++; return draw();
      // o "→" do telão: no sorteio, o raio cai já (a revelação vem 1 s depois); com o vídeo do vencedor, vídeo → carta → cartaz
      case 'pular':
        inCeremony(['sorteio', 'vencedor']); s.pular = (s.pular || 0) + 1;
        if (s.passo === 'sorteio' && !s.rapido) { s.rapido = true; clearTimeout(drawT); drawT = setTimeout(winner, 1000); }
        break;
      case 'reset': clearTimeout(drawT); drawT = null; Object.assign(s, defaultState().reconhecimento); break;
      default: fail('Comando inválido.', 400);
    }
    emit();
  }
  // Aplausos pelo microfone: o Painel do Doc ouve a sala e manda, algumas vezes por segundo, quanto a carga anda
  // (delta pode ser negativo: sem barulho, a carga escorre devagar) e o nível do som (0 a 1), para o medidor do telão.
  function mic(delta, nivel) {
    const s = state.reconhecimento;
    if (s.fase !== 'cerimonia' || s.passo !== 'carga' || !['mic', 'ambos'].includes(config.reconhecimento.carga)) return false;
    s.carga = clamp(s.carga + clamp(Number(delta) || 0, -.1, .2), 0, 1); s.nivel = clamp(Number(nivel) || 0, 0, 1);
    if (s.carga >= 1) { s.nivel = 0; draw(); return true; }
    for (const fn of pulses) fn({ kind: 'reconhecimento', carga: s.carga, nivel: s.nivel });
    return true;
  }
  // Toques de "aplauso" nos celulares durante a carga: somam energia; os avisos saem agrupados (no máximo 4 por segundo)
  const taps = new Map();
  function tap(personId, people) {
    const s = state.reconhecimento;
    if (s.fase !== 'cerimonia' || s.passo !== 'carga' || !['toques', 'ambos'].includes(config.reconhecimento.carga)) return false;
    const t = now(), mine = taps.get(personId) || { at: 0, n: 0 };
    if (t - mine.at > 1000) { mine.at = t; mine.n = 0; }
    if (++mine.n > 12) { taps.set(personId, mine); return false; }  // no máximo 12 toques por segundo por pessoa
    taps.set(personId, mine);
    s.carga = clamp(s.carga + 1 / Math.max(40, (Number(people) || 0) * 6), 0, 1); // em média, 6 toques por pessoa enchem o capacitor
    if (s.carga >= 1) { clearTimeout(pulseT); pulseT = null; draw(); return true; }
    if (!pulseT) pulseT = setTimeout(() => { pulseT = null; save(); for (const fn of pulses) fn({ kind: 'reconhecimento', carga: state.reconhecimento.carga }); }, 250);
    return true;
  }

  /* ---------- intervalo: cronômetro ---------- */
  function armBreak() {
    clearTimeout(breakT); breakT = null;
    const s = state.intervalo;
    // o cronômetro zerou: dispara o "alerta de emergência" no telão e nos celulares
    if (s.phase === 'run' && s.endsAt) breakT = setTimeout(() => { breakT = null; s.phase = 'done'; s.endsAt = null; s.remaining = 0; s.alerta = now(); emit({ title: `🚨 ${config.intervalo.alertaTitulo}`, body: config.intervalo.alertaTexto }); }, Math.max(0, s.endsAt - now()) + 50);
  }
  function intervalo(a) {
    const s = state.intervalo, left = () => (s.phase === 'run' && s.endsAt ? Math.max(0, Math.ceil((s.endsAt - now()) / 1000)) : s.remaining === null ? config.intervalo.min * 60 : s.remaining);
    switch (a.action) {
      case 'start': { const d = a.min ? int(a.min, 1, 120, config.intervalo.min) * 60 : config.intervalo.min * 60; s.duration = d; s.remaining = d; s.endsAt = now() + d * 1000; s.phase = 'run'; s.alerta = null; break; }
      case 'alerta': s.alerta = now(); armBreak(); return emit({ title: `🚨 ${config.intervalo.alertaTitulo}`, body: config.intervalo.alertaTexto }); // dispara (ou repete) o alerta na hora
      case 'silenciar': s.alerta = null; break;
      case 'pause': if (s.phase === 'run') { s.remaining = left(); s.endsAt = null; s.phase = 'paused'; } break;
      case 'resume': if (s.phase === 'paused') { s.endsAt = now() + s.remaining * 1000; s.phase = 'run'; } break;
      case 'add': { const d = int(a.seconds, -600, 600, 60), r = Math.max(0, left() + d); s.duration = Math.max(1, (s.duration || config.intervalo.min * 60) + d); if (s.phase === 'run') s.endsAt = now() + r * 1000; else { s.remaining = r; if (s.phase === 'done' && r > 0) { s.phase = 'paused'; s.alerta = null; } } break; }
      case 'reset': Object.assign(s, defaultState().intervalo); break;
      default: fail('Comando inválido.', 400);
    }
    armBreak(); emit();
  }

  /* ---------- encerramento do Sucesso: slides 7 e 8 → vídeo de abertura → nuvem com avanço manual → vídeo de encerramento ---------- */
  // Os vídeos sinalizam seu fim. A nuvem só avança por comando do apresentador.
  const sucVideo = f => f === 'video1' || f === 'video2';
  function sucGo(f) {
    const s = state.sucfim;
    s.fase = f; s.at = Math.max(now(), s.at + 1); s.paused = false;
  }
  function sucfim(a) {
    const s = state.sucfim, i = SF.indexOf(s.fase);
    switch (a.action) {
      case 'fase': if (!SF.includes(a.fase)) fail('Fase inválida.', 400); sucGo(a.fase); break;
      case 'prox': sucGo(SF[Math.min(SF.length - 1, i + 1)]); break;
      case 'ant': sucGo(SF[Math.max(0, i - 1)]); break;
      case 'video':
        if (!sucVideo(s.fase) || (a.fase && s.fase !== a.fase)) fail('Coloque o vídeo no ar antes.');
        s.paused = !a.on; break;
      case 'videoFim':
        if (s.fase !== a.fase || !sucVideo(s.fase) || (a.at !== undefined && a.at !== s.at) || s.paused) return false;
        if (a.fase === 'video2') return true; // o vídeo de encerramento acabou: quem chamou leva o roteiro para o próximo passo (a Visão 2027)
        sucGo('nuvem'); break;
      case 'reset': Object.assign(s, defaultState().sucfim); break;
      default: fail('Comando inválido.', 400);
    }
    emit();
  }

  /* ---------- vídeo de abertura: tocar, pausar, recomeçar, terminou ---------- */
  function abertura(a) {
    const s = state.abertura;
    switch (a.action) {
      case 'play': s.play = a.on === undefined ? true : !!a.on; if (s.play) { s.fim = false; if (!s.at) s.at = now(); } break;
      case 'reiniciar': s.play = true; s.fim = false; s.at = now(); break;   // "at" novo: o telão volta o vídeo para o começo
      case 'fim': s.play = false; s.fim = true; break;                       // o vídeo chegou ao fim (o telão avisa) ou o Doc encerrou
      case 'reset': Object.assign(s, defaultState().abertura); break;
      default: fail('Comando inválido.', 400);
    }
    emit();
  }

  // How AI Helped Us: a jornada abre o AI Framework; os casos abrem o vídeo por cima dos cartões com os indicadores.
  function ia26(a) {
    const n = config.ia26.slides.length - 1, s = state.ia26, nc = config.ia26.casos.length, casos = config.ia26.slides.findIndex(x => x.tipo === 'casos');
    const jornada = config.ia26.slides.findIndex(x => x.tipo === 'jornada');
    const go = i => { if (i !== s.slide) { s.slide = i; s.fw = false; s.caso = -1; } };
    switch (a.action) {
      case 'slide': go(int(a.n, 0, n, 0)); s.fw = false; s.caso = -1; break;                       // (clicar no slide em que já está fecha o que estiver aberto)
      case 'prox': go(Math.min(n, s.slide + 1)); break;
      case 'ant': if (s.fw) s.fw = false; else if (s.caso >= 0) s.caso = -1; else go(Math.max(0, s.slide - 1)); break; // "voltar" primeiro fecha o que está aberto
      case 'fw': go(jornada >= 0 ? jornada : s.slide); s.fw = a.on === undefined ? !s.fw : !!a.on; if (s.fw) s.fwVisto = true; break;
      case 'caso': { const i = int(a.n, 0, nc - 1, 0); go(casos >= 0 ? casos : s.slide); s.caso = i; s.paused = false; s.vistos = s.vistos.filter(x => x !== i); break; }
      case 'video':
        if (s.caso < 0 || (a.n !== undefined && a.n !== s.caso)) fail('Abra a carta do caso antes.');
        if (config.ia26.casos[s.caso].id === 'raiz') fail('Da Raiz ao Share é uma apresentação com foto.');
        s.paused = !a.on; break;
      case 'visto': { const i = a.n === undefined ? s.caso : int(a.n, 0, nc - 1, 0); if (i < 0) break; if (!s.vistos.includes(i)) s.vistos.push(i); if (s.caso === i) s.caso = -1; break; } // o vídeo acabou (ou pulou)
      case 'fechar': s.caso = -1; break;                                                             // volta para os detalhes sem marcar como visto
      case 'rever': { const i = int(a.n, 0, nc - 1, 0); s.vistos = s.vistos.filter(x => x !== i); if (s.caso === i) s.caso = -1; break; }
      case 'limpar': s.caso = -1; s.vistos = []; break;
      default: fail('Comando inválido.', 400);
    }
    return emit();
  }

  function command(kind, a) {
    if (!a || typeof a !== 'object') fail('Comando inválido.', 400);
    switch (kind) {
      case 'abertura': return abertura(a);
      case 'ia26': return ia26(a);
      case 'univoice':
        if (a.action !== 'resultados') fail('Comando inválido.', 400);
        state.univoice.resultados = !!a.on;
        return emit();
      case 'nuvem': if (a.action !== 'foco') fail('Comando inválido.', 400); state.nuvem.foco = int(a.n, 0, 2, 0); return emit();
      case 'plano26': // uma parte em destaque por vez (1 a 5), ou tudo (0)
        if (a.action === 'foco') state.plano26.foco = int(a.n, 0, 5, 0); else if (a.action === 'prox') state.plano26.foco = (state.plano26.foco + 1) % 6; else fail('Comando inválido.', 400);
        return emit();
      case 'almanaque': return almanaque(a);
      case 'reconhecimento': return reconhecimento(a);
      case 'intervalo': return intervalo(a);
      case 'sucfim': return sucfim(a);
      case 'visao': // capa do bloco → a estratégia em tela cheia; a página pode começar pela abertura em vídeo dela
        if (a.action === 'intro') Object.assign(state.visao, { intro: !!a.on, video: null });
        else if (a.action === 'abrir') Object.assign(state.visao, { aberta: a.on === undefined ? true : !!a.on, video: null });
        else if (a.action === 'video' && state.visao.aberta && state.visao.intro) state.visao.video = { play: !!a.on, at: Math.max(now(), (state.visao.video?.at || 0) + 1) };
        else fail('Comando inválido.', 400);
        return emit();
      case 'encerramento': fail('Esta cena não tem comandos: é só a capa.', 400); // (a capa do capítulo; o passador segue para os créditos)
      case 'mph': if (a.action === 'go') state.mph.at = now(); else if (a.action === 'reset') state.mph.at = null; else fail('Comando inválido.', 400); return emit(a.action === 'go' ? { title: '88 MPH!', body: config.mph.chegada } : null);
      default: fail('Esta cena não tem comandos.', 400);
    }
  }
  // A cena entrou no ar vinda de outro passo: começa do início, como no deck (o almanaque em branco, o reconhecimento
  // na abertura, o velocímetro em zero). Os prêmios já revelados e o cronômetro do intervalo ficam como estão.
  function enter(kind) {
    if (kind === 'abertura') Object.assign(state.abertura, { play: !!config.abertura.auto, at: now(), fim: false }); // o vídeo começa do início
    if (kind === 'nuvem') state.nuvem.foco = 0;
    if (kind === 'ia26') Object.assign(state.ia26, defaultState().ia26); // o bloco começa pela pergunta
    if (kind === 'univoice') state.univoice.resultados = false;
    if (kind === 'plano26') state.plano26.foco = 0;
    if (kind === 'visao') Object.assign(state.visao, { aberta: false, video: null });                                                // o bloco começa pela capa
    if (kind === 'intervalo') state.intervalo.alerta = null;                                         // um alerta antigo não volta para a tela
    if (kind === 'almanaque') { state.almanaque.mes = 11; startPlay(); }
    if (kind === 'reconhecimento') { clearTimeout(drawT); drawT = null; Object.assign(state.reconhecimento, { est: 'titulo', rodada: 0, fase: 'intro', premio: null, passo: 'categoria', carga: 0, at: now(), voz: -1, vozPaused: false }); }
    if (kind === 'mph') state.mph.at = null;
    if (kind === 'sucfim') sucGo('slide7'); // começa pelo slide 7
    save();
  }
  // O evento saiu de uma cena (outro passo, aviso, dinâmica): o que estava "tocando" para. O cronômetro do intervalo segue contando.
  function sync(onAir) {
    if (onAir !== 'abertura' && state.abertura.play) { state.abertura.play = false; save(); }
    if (onAir !== 'almanaque' && (playT || pageT)) { stopPlay(); save(); }
    const s = state.reconhecimento;
    if (onAir !== 'reconhecimento' && (s.passo === 'carga' || s.passo === 'sorteio') && s.fase === 'cerimonia') { clearTimeout(drawT); drawT = null; rcInterrompido(s); save(); }
  }

  /* ---------- conteúdo (Preparar → Agenda e cenas) ---------- */
  function setConfig(patch) {
    if (!patch || typeof patch !== 'object') fail('Nada para salvar.', 400);
    const next = { ...config };
    for (const key of Object.keys(patch)) {
      if (key === 'atos') { if (Array.isArray(patch.atos) && patch.atos.length === 4) next.atos = patch.atos.map((x, i) => clip(x, 40) || config.atos[i]); continue; }
      if (!(key in config)) fail(`Seção desconhecida: ${key}.`, 400);
      next[key] = cleanSection(key, config[key], patch[key]);
    }
    config = next;
    // prêmios mudaram de quantidade: a cerimônia volta para um estado válido
    const s = state.reconhecimento, n = config.reconhecimento.premios.length;
    s.feitos = s.feitos.filter(i => i < n); if (s.premio !== null && s.premio >= n) { s.premio = null; s.fase = 'premios'; }
    const nv = config.reconhecimento.vozes.length; s.vozVistas = s.vozVistas.filter(i => i < nv); if (s.voz >= nv) { s.voz = -1; s.vozPaused = false; }
    if (s.premio !== null && config.reconhecimento.premios[s.premio]) s.rodada = Math.min(s.rodada || 0, config.reconhecimento.premios[s.premio].vencedores.length - 1);
    if (s.fase === 'estags' && !config.reconhecimento.estagiarios) { s.fase = 'hall'; s.est = 'titulo'; }
    emit();
  }
  function resetConfig(key) {
    const d = DEFAULT_CONFIG();
    if (key) { if (!(key in d)) fail('Seção desconhecida.', 400); config = { ...config, [key]: d[key] }; } else config = d;
    if (!key || key === 'reconhecimento') Object.assign(state.reconhecimento, defaultState().reconhecimento);
    emit();
  }
  // Recomeça as cenas (ensaio, reset do evento): volta tudo ao início, sem mexer no conteúdo
  function resetState({ silent = false } = {}) {
    stopPlay(); clearTimeout(drawT); drawT = null; clearTimeout(breakT); breakT = null;
    Object.assign(state, defaultState());
    if (silent) save(); else emit();
  }

  // Reinicia uma cena só (o mês do almanaque, os prêmios revelados, o cronômetro, o velocímetro…), sem mexer no conteúdo
  function resetKind(kind) {
    if (!(kind in state)) fail('Esta cena não tem nada para reiniciar.', 400);
    if (kind === 'almanaque') stopPlay();
    if (kind === 'reconhecimento') { clearTimeout(drawT); drawT = null; }
    if (kind === 'intervalo') { clearTimeout(breakT); breakT = null; }
    for (const k of Object.keys(state[kind])) delete state[kind][k];
    Object.assign(state[kind], defaultState()[kind]);
    emit();
  }

  armBreak();
  return { publicState, adminState, evento, creditos, hosts, especial, nuvemTexts, command, tap, mic, enter, sync, setConfig, resetConfig, resetState, resetKind,
    onChange: fn => listeners.push(fn), onPulse: fn => pulses.push(fn), agendaView, config: () => config };
}

module.exports = { createCenas, KINDS, OPEN_KINDS, META, MONTHS, HOST_KEYS, PHONE_REFS, DEFAULT_CONFIG, SF };
