// Cenas do townhall: o conteúdo do deck "CDIO HC + BPC · 2026 Townhall" (v18, agenda atualizada), em INGLÊS (como
// no deck original) e com a cara do app. Cada cena é um passo do roteiro (tipo "cena") que o Doc coloca no telão:
//   abertura (vídeo de abertura) · boasvindas · nuvem (duas perguntas no celular e as nuvens de palavras) · agenda (plano de voo)
//   capajornada (capa da Jornada 2026) · plano26 (Estratégia 2026) · almanaque (Jornada 2026, de dezembro para janeiro) · ia26 (How AI Helped Us,
//   no lugar da Reflexão: os 7 slides do HTML How_AI_Helped_Us_2026) · ia (IA em 2026, cena avulsa antiga)
//   reconhecimento (prêmios) · intervalo (cronômetro e o alerta de volta) · visao (capa e a Estratégia 2027 em tela cheia)
//   capasucesso (o roteiro da viagem: o slide 2 do PPT do Sucesso, abre o bloco) · sucfim (encerramento do Sucesso, depois
//   da dinâmica 4: slides 7 e 8, vídeo de abertura, nuvem do Look Ahead e vídeo de encerramento) · manifesto · mph (88 MPH)
// Aqui ficam o conteúdo (editável em Preparar → Agenda e cenas), o estado ao vivo de cada cena (mês do almanaque,
// fase da cerimônia, cronômetro do intervalo…) e os comandos do Painel do Doc. Tudo guardado no banco.
// As dinâmicas (Conexões, Reflexão e Sucesso) continuam em português e não ficam neste arquivo.
const { kvGet, kvSet } = require('./db');

const KINDS = ['abertura', 'boasvindas', 'nuvem', 'agenda', 'capajornada', 'plano26', 'almanaque', 'ia26', 'univoice', 'ia', 'reconhecimento', 'intervalo', 'visao', 'capasucesso', 'sucfim', 'manifesto', 'mph'];
// Cenas que não são conteúdo confidencial do townhall: a nuvem de palavras (precisa dos celulares), o intervalo e as telas do
// bloco Sucesso (o roteiro da viagem e o encerramento; as respostas da nuvem do Look Ahead continuam só no telão do Doc)
const OPEN_KINDS = ['nuvem', 'intervalo', 'capasucesso', 'sucfim'];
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
  ia26: { name: 'How AI Helped Us', label: 'How AI Helped Us', icon: '🤖', act: 1, hint: 'no lugar da Reflexão: o HTML How AI Helped Us v24 em 6 slides, no visual do app: a DeLorean na estrada, o AI Framework e as cartas dos casos com vídeo', tr: 'Fasten your seatbelts' },
  univoice: { name: 'UniVoice 2026 CDIO LATAM', label: 'UniVoice 2026 CDIO LATAM', icon: '📊', act: 1, hint: 'capa com os apresentadores e resultados da pesquisa UniVoice', tr: 'UniVoice 2026 CDIO LATAM' },
  ia: { name: 'How AI helped us in 2026', label: 'Como a IA nos ajudou em 2026', icon: '🦋', act: 1, hint: 'abertura da Frente 2 (antes da Reflexão)', tr: 'The butterfly effect' },
  reconhecimento: { name: 'Recognition 2026', label: 'Reconhecimento 2026', icon: '🏆', act: 2, hint: 'tributo, Prêmios Torre do Relógio e Hall da Fama', tr: 'The lightning is coming' },
  intervalo: { name: 'Break', label: 'Intervalo', icon: '☕', act: 2, hint: 'cronômetro: reabastecendo a DeLorean', tr: 'Mr. Fusion recharging' },
  visao: { name: '2027 Vision', label: 'Visão 2027 · Estratégia', icon: '🔭', act: 3, hint: 'a capa do bloco e, em seguida, a Estratégia CDIO LATAM 2027 (arquivo original) em tela cheia', tr: 'Where we\'re going…' },
  capasucesso: { name: 'De Volta para o Sucesso', label: 'Sucesso · roteiro da viagem', icon: '🚀', act: 3, hint: 'abre o bloco Sucesso: o slide 2 do PPT (o roteiro da viagem em 5 paradas), com quem conduz', tr: 'Your future is whatever you make it' },
  sucfim: { name: 'De Volta para o Sucesso', label: 'Sucesso · encerramento', icon: '🏁', act: 3, hint: 'depois da dinâmica 4: os slides 7 e 8, o vídeo de abertura, a nuvem do Look Ahead e o vídeo de encerramento', tr: 'Your future hasn\'t been written yet' },
  manifesto: { name: '2027 Manifesto', label: 'Manifesto 2027', icon: '📜', act: 3, hint: 'abertura da Frente 3 (antes das dinâmicas do Sucesso)', tr: 'Your future is whatever you make it' },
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
const AGENDA_UNIVOICE = { ato: 2, t: 'UniVoice', d: '2026 CDIO LATAM · Employee survey results', min: 0, ref: 'univoice' };
const AGENDA_AI_DETAIL = 'From our 2026 AI portfolio to the AI-powered CDIO';
const HOST_KEYS = ['connections', 'almanaque', 'reflexao', 'ia26', 'univoice', 'reconhecimento', 'visao', 'sucesso']; // blocos com anfitriões
const PHONE_REFS = ['connections', 'reflexao', 'sucesso'];                                        // itens da agenda que usam o celular
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const BUS = { HC: 'HC', BPC: 'BPC', X: 'CROSS BU' };
const TIPOS = { E: 'Delivered', M: 'Milestone', R: 'Result', C: 'Context' };

// Almanaque 2026: [mês (0 a 11), tipo (E entregue · M marco · R resultado · C contexto), BU, benefício somado em €, texto]
// Os textos são os do deck (em inglês); a classificação e os valores somados são os mesmos (41 entregas · €51.3M).
const ALMANAQUE = [
  [0, 'C', '', 0, 'Davos 2026: AI moves from pilots to scale'],
  [0, 'E', 'HC', 0, 'Automated Stock Rebalance in Kinaxis live · HC Brazil planning'],
  [1, 'E', 'HC', 37800, 'Predictive Maintenance Igarassu · ML predicts failures · €37.8K (€31.5K in 2026)'],
  [2, 'E', 'X', 0, 'SIDOM UY & PY + CR AR · fiscal compliance River Plate'],
  [2, 'E', 'X', 0, 'OTM Reloaded AR · Wave 1 (Q1)'],
  [2, 'E', 'X', 0, 'OTM BR · Wave 1 POB Tender & Pick-up / Delivery Appointment (Q1)'],
  [2, 'E', 'BPC', 0, 'Minecraft HUB FG · tax automation (Q1)'],
  [3, 'E', 'BPC', 11000000, 'EOTTS Logistics Pack Go-Live (Q2) · €11M'],
  [3, 'E', 'BPC', 30000000, 'Minecraft Wave 2 · Raw Materials HUB (Q2) · €30M program value'],
  [3, 'E', 'HC', 1000000, 'Chuck Norris · Suape line from repurposed assets · €1M savings'],
  [4, 'M', 'BPC', 0, 'Digital Master Plan BR: MIRAI denied, waves re-scoped'],
  [4, 'E', 'HC', 7300000, 'ARES · new HC line A10 Vinhedo · €7.3M savings with McGuyver'],
  [4, 'E', 'HC', 0, 'Copilot Wave 1 HC Northeast · 11 agents · maintenance 40h/week → 10 min'],
  [5, 'E', 'HC', 660000, 'FEU 2.0 BR + MX · autonomous forecasting · €660K inventory reduction (€330K in 2026)'],
  [5, 'E', 'X', 0, 'CAE Migration Argentina (L&F) · €104M risk avoided · Waves 3, 3.1 & 4 follow'],
  [5, 'E', 'X', 0, 'OTM BR · Wave 2 POB Planning DCs (PAV / auto bulk-plan / shuttle) (Q2)'],
  [5, 'E', 'X', 0, 'PlanGPT · training Q1 → go-live Q2'],
  [5, 'E', 'X', 0, 'Discovery BR · single source for freight, WH & finance costs (Q2)'],
  [5, 'E', 'X', 0, 'Frete Mínimo BR · ANTT compliance (Q2)'],
  [5, 'E', 'X', 0, 'Data Foundation VTT · Global Data Lake (Q2)'],
  [5, 'E', 'X', 0, 'PEGA BRE WM MX · Walmart order-unblock rules (Q2)'],
  [5, 'E', 'BPC', 0, 'EDDGIE OSA Horizon 2 MX · AI lost-sales (Q2)'],
  [5, 'E', 'BPC', 0, 'SKY 3.0 MX · AI demand generation POC with Walmart (Q2)'],
  [6, 'E', 'BPC', 0, 'Yard Management BR & Pack Guru BR Go-Live'],
  [6, 'E', 'BPC', 0, 'Portfolio 94% on track · €35M+ targeted savings'],
  [6, 'E', 'X', 202000, 'AOF Argentina · €202K · 3,534 h unlocked · +26% non-touch orders'],
  [7, 'E', 'BPC', 0, 'Sky 2.0 / CPFR 4.0 BR Go-Live'],
  [7, 'E', 'BPC', 0, 'DC Cost Allocation LA · ARB approved'],
  [8, 'E', 'BPC', 0, 'AURA live in Teams for leadership'],
  [8, 'R', 'BPC', 0, 'Anvisa Agent live (to validate)'],
  [8, 'E', 'HC', 0, 'McGuyver II · filling machine A09 Vinhedo · part of €7.3M'],
  [8, 'E', 'HC', 0, 'Project Farewell L05 Vinhedo · Sep 7 · delivered OTIF'],
  [8, 'E', 'HC', 0, 'Chanel – Comfort Boom Indaiatuba · Sep 30'],
  [8, 'E', 'HC', 0, 'Inbound WMS Indaiatuba · Appius foundation · €10.4M expected from Q4\'27'],
  [8, 'E', 'X', 177000, 'Inventory 2.0 PLN · AGV + computer vision · €177K'],
  [8, 'E', 'HC', 0, 'Copilot Wave 2 Tortuguitas HC · 5 agents vs. goal 3 · 40+ trained'],
  [9, 'E', 'HC', 0, 'FTS Jaboatão Go-Live (13/10)'],
  [9, 'M', 'BPC', 0, 'Phoenix BR CAPEX in global validation'],
  [9, 'M', 'BPC', 0, 'Hermes AI 2027 funding discussion'],
  [9, 'E', 'HC', 0, 'Safety Suite Indaiatuba · AI for safety · delivered early (Oct 14)'],
  [9, 'E', 'X', 378000, 'Wrong Addition Tortuguitas · €378K · fewer raw-material errors'],
  [9, 'E', 'X', 115000, 'HAP R&R + Chatbot · automated customer support · €115K'],
  [9, 'E', 'X', 0, 'Copilot Forward PC Supply Chain LATAM · BR, AR, MX · ES & PT'],
  [10, 'R', 'BPC', 0, 'Copilot AI Adoption #1 BW'],
  [10, 'E', 'HC', 0, 'Project Orion AR · Data Foundation assessment · 75 stakeholders · 49 sessions · 13 sources · 4-wave roadmap'],
  [10, 'E', 'HC', 301250, 'Phoenix · Data Squad BR · €301K value unlock · 7,712 h saved · 91 screens · +16 p.p. FA-CD'],
  [10, 'M', 'BPC', 0, 'EDDGIE BR H2 · CRM in test'],
  [10, 'M', 'BPC', 0, 'DMP Mexico Go-Live (planned)'],
  [10, 'E', 'X', 120000, 'Mistral & Unitrack · OSA/STK prioritization · €120K · +0.2% OSA'],
  [11, 'M', 'BPC', 0, 'EDDGIE BR H2 · CRM deploy 01/12'],
  [11, 'M', 'HC', 0, 'SPC Indaiatuba · Statistical Process Control (PGLS)'],
];

// Nos textos, *asteriscos* marcam as palavras em destaque (as que no deck aparecem "em chamas").
const DEFAULT_CONFIG = () => ({
  evento: { titulo: 'CDIO HC + BPC', sub: '2026 Townhall', sobre: 'YEAR-END TOWNHALL', data: 'DEC 11 2026', local: 'The Garage', destino: 'DEC 11 2027', presente: 'DEC 11 2026', partida: 'JAN 01 2026' },
  atos: ['Reconnect', 'Rewind 2026', 'Recognize', 'Fast-forward 2027'],
  // Vídeo de abertura: o endereço do arquivo (https://… ou caminho do site). Vazio = o arquivo é arrastado para a tela do telão
  // (ele fica guardado no navegador do telão). auto: começa a tocar assim que o passo entra no ar.
  abertura: { kicker: 'Opening', titulo: 'Back to the *Future*', sub: 'CDIO HC + BPC · 2026 Townhall', video: '', auto: true },
  agenda: {
    kicker: 'Run of show · The Garage', titulo: 'Today\'s *flight plan*', inicio: '14:00',
    // ato (1 a 4) · título · detalhe · minutos (configurações antigas) · passo do roteiro
    itens: [
      { ato: 1, t: 'Arrival & opening video', d: 'Check-in in the app · Back to the Future / DeLorean hook', min: 10, ref: 'checkin' },
      { ato: 1, t: 'Welcome & journey', d: 'Monserrat, William & Luciano', min: 10, ref: 'boasvindas' },
      { ato: 1, t: 'Connection', d: 'Speed-connection in pairs · Nicolas & Douglas', min: 20, ref: 'connections' },
      { ato: 2, t: '2026 Journey', d: 'Outcomes, impact & leadership takeaways · Claudia & Fermín', min: 35, ref: 'almanaque' },
      { ato: 2, t: 'How AI Helped Us', d: AGENDA_AI_DETAIL, min: 15, ref: 'ia26' },
      { ...AGENDA_UNIVOICE },
      { ato: 3, t: 'Recognition 2026', d: 'Stakeholder tributes · 2 BPC + 2 HC', min: 25, ref: 'reconhecimento' },
      { ato: 3, t: 'Break', d: 'Close 2026 · refuel before the journey to 2027', min: 15, ref: 'intervalo' },
      { ato: 4, t: 'Success', d: '2027 Manifesto in the app · Look Ahead word cloud', min: 15, ref: 'sucesso' },
      { ato: 4, t: '2027 transition & vision', d: 'Back to the Future · Claudia & Fermín', min: 30, ref: 'visao' },
      { ato: 4, t: '88 MPH · Closing', d: 'Young voices · accelerate together', min: 5, ref: 'mph' },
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
    kpis: [{ v: '94%', l: 'Portfolio on track' }, { v: '€35M+', l: 'Targeted savings' }, { v: '#1', l: 'Copilot AI Adoption BW' }],
    kpiEntregas: 'Delivered HC + BPC', kpiBeneficios: 'Benefits delivered 2026',
    itens: ALMANAQUE.map(([m, k, bu, v, t]) => ({ m, k, bu, v, t })),
    fonte: 'Source: AURA, Monthly Portfolio Update, Big Rocks Tracking (10 Deployed · 09 PGLS), CDIO LATAM 2026 H2 Results (Roadmap 2026 & Core Projects), HC Supply Chain BR & Argentina/River Plate Townhall decks.',
    pagina: {
      kicker: '2026 Journey · Delivered', titulo: 'One year, *one page*: everything CDIO HC + BPC delivered in 2026',
      nota: 'Benefits = delivered savings & value reported per project. Not summed: €104M risk avoided (CAE Argentina) · €10.4M expected from Q4\'27 (Inbound WMS). Values pending owner validation.',
      lideranca: 'Claudia Meira, BPC Director & Fermín Grandas, HC Director · Outcomes, impact and the few lessons that define 2026. The almanac is visual evidence, not a project-by-project review.',
    },
  },
  // How AI Helped Us (no lugar da Reflexão): o conteúdo exato do HTML CDIO_LATAM_How_AI_Helped_Us_2026_v24, no visual do app
  // (fontes, cores, a estrada com a DeLorean 3D). São 6 slides; "nota" é o roteiro de quem apresenta (só no Painel do Doc).
  // Origem de cada marco da jornada: w = público · g = Unilever global · l = CDIO LATAM.
  ia26: {
    marca: 'CDIO LATAM | TOWNHALL 2026',
    videos: {
      aura: '/videos/ai-in-action/rafael-aura.mp4',
      raiz: '',
      comm: '/videos/ai-in-action/thaiz-community-ai.mp4',
      radar: '/videos/ai-in-action/jesus-radar-omo.mp4',
    },
    slides: [
      { tipo: 'pergunta', parada: 'The question', titulo: 'How AI Helped Us in 2026?', nota: 'Pause on the question, then move to the journey.' },
      { tipo: 'jornada', parada: 'Our AI journey', kicker: 'TIME CIRCUITS · OUR 2026 AI JOURNEY', titulo: 'How AI went from Experimentation to Value', sub: 'Four chapters, one direction: every quarter moved AI closer to the way we deliver.',
        nota: 'Tell the year as four chapters. Q1: funding was cut, so we invested in skills. Q2: guardrails and governance came before speed. Q3: Copilot for All and the MAKE agents proved scale (11 solutions vs 5 target). Q4: AI became a governed portfolio of 45 initiatives, 15 already Live or Scaled. Sources: Unilever.com, Microsoft UK Stories, PCHC AI 2026 emails, Copilot for All note, AI Governance updates, Viva Engage, MAKE Copilot Agents Journey, DevOps AI export 25 Nov 2026.' },
      { tipo: 'cadeia', parada: 'Value creation', kicker: 'CONNECTED JOURNEY · FROM THE FACTORY FLOOR TO THE CONSUMER', titulo: 'AI Framework in action: Value Creation across the chain',
        nota: 'CDIO BPC cases come from the DevOps AI portfolio. Cards tagged HC LATAM come from the Home Care LATAM AI Journey 2026 inventory: gains are measured or declared by each area and are not added up or converted into money. The next slide includes AURA and the Da Raiz ao Share proposed media pilot. Only delivered cases are shown on this slide.' },
      { tipo: 'casos', parada: 'AI in action', kicker: 'AI IN ACTION · CASE + CAPABILITY', titulo: 'Closer to the work: *AI cases and AI capability*', sub: 'AI supporting portfolio governance, measurable geo-targeted media and practical capability building at scale.',
        nota: 'Four examples closer to the work: AURA (portfolio governance), Da Raiz ao Share (proposed CMI geo-targeted media pilot using a store-level test vs. control), Community AI (capability building) and Radar OMO (HC LATAM social listening: 5,004 mentions in Sep 2026, from indicator to consumer evidence in one portable HTML). Click a card to flip it and play its video; when the video ends the card shows the case name and a button to move to the next case. Radar OMO source: AI Spotlight HC LATAM v5.' },
      { tipo: 'habito', parada: 'Daily habit', kicker: 'AI ENABLEMENT · CONSUMER LATAM', titulo: 'From training to daily habit: *AI capability at scale*',
        nota: 'Training turned licences into habit: +130 trainings and 6,000+ people upskilled; 76% of licensed users active in the last 30 days, with prompts per user up strongly since January. Source: Consumer LATAM H2 Priorities (AI Journey slides, data as of Oct 2026, Copilot licence dashboard). Note: trainings total and vs-January growth are flagged as unverified in the source.' },
      { tipo: 'destino', parada: '2027', kicker: 'DESTINATION: 2027 AND BEYOND', titulo: 'Let’s accelerate to 88 mph and get to the AI Future', nota: 'Close on 2027: scale, connect and go agentic. End on the final line and pause.' },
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
    cadeia: {
      label: ['DELIVERED', 'Live & Scaled · recorded impact'],
      cards: [
        { area: 'R&D', tag: 'LIVE', t: 'AI Anvisa Monitor', o: 'ANVISA registrations monitored with Databricks + GenAI.', v: '+6 months', l: 'anticipation · ~120 h/mo freed' },
        { area: 'CSP', tag: 'LIVE', t: 'Agente Pricing Skin', o: 'Automated competitor ecommerce pricing.', v: '~€33.5k', l: 'saving in 3 months' },
        { area: 'MAKE', tag: 'SCALED', t: 'Security System Aguaí', o: 'Visual recognition flags safety risks.', v: '−30%', l: 'accident risk' },
        { area: 'CSP', tag: 'SCALED', t: 'Rede Entregáveis Inovação', o: 'Automated innovation-deliverable governance.', v: '88 h/mo', l: 'manual work reduced' },
        { area: 'MAKE · NE PLANTS', tag: 'LIVE', hc: 'HC LATAM', t: 'Maintenance technical agent', o: 'Technical support agent for plant maintenance.', v: '40 h → 10 min', l: 'per week' },
        { area: 'CMI', tag: 'LIVE', hc: 'HC LATAM', t: 'Nielsen market share report', o: 'Excel + VBA built with AI, co-created with CMI.', v: '1h30 → 30 s', l: '~78 h/year back · 180× faster' },
        { area: 'ENGINEERING', tag: 'LIVE', hc: 'HC LATAM', t: 'RFP bid equalization', o: 'Agent compares bids and scorecards against criteria.', v: '3–5 d → ~5 h', l: 'per bidding process' },
        { area: 'SALES NE', tag: 'LIVE', hc: 'HC LATAM', t: 'Settlement PDF reader', o: 'Reads settlements and builds Excel + executive summary.', v: '1h30 → 5–10 min', l: 'per settlement' },
      ],
    },
    // os 4 casos (cartas que viram e tocam o vídeo do caso)
    casos: [
      { id: 'aura', cor: 'cyan', tag: 'AI CASE · CDIO', pill: 'LIVE · SCALED', nome: 'AURA', sub: 'AI Unified Reporting Agent',
        oque: 'Portfolio analyst in Teams and M365 Copilot: answers questions, generates reports, updates Azure DevOps and follows up with owners.',
        area: 'CDIO LATAM Strategy & Portfolio', areaTxt: 'Manual reporting becomes one interaction.',
        kpis: [['43.8h', 'saved in 30 days'], ['595', 'prompts · 118 conversations'], ['20', 'monthly users'], ['10', 'DevOps items updated'], ['97%', 'successful responses'], ['4', 'specialist assistants']] },
      { id: 'raiz', cor: 'orange', tag: 'AI CASE · CMI', pill: 'PILOT · PROPOSED', nome: 'Da Raiz ao Share', sub: 'Geo-targeted media · measurable share growth',
        oque: 'Data-led media capability that identifies priority stores and SKUs, prepares geo-targeted campaigns, and connects media exposure to store-level sell-out through test vs. control.',
        area: 'CMI - Media, DataHub & agency', areaTxt: 'Alexandre Soares · Squad Da Raiz ao Share. Semi-automated pilot today; full automation is a next step.',
        kpis: [['529', 'stores planned for media test'], ['131', 'control stores · no campaign'], ['8 weeks', 'proposed media pilot'], ['~R$88k', 'initial test budget · estimate']] },
      { id: 'comm', cor: 'purple', tag: 'AI CAPABILITY · CUSTOMER OPS', pill: 'FRIDAYS · 3 PM BRT', nome: 'Community AI', sub: 'People · Ideas · Real impact',
        oque: 'Weekly Customer Operations community in Brazil: trainings, use-case discussions, new AI opportunities and knowledge sharing.',
        area: 'Customer Operations · Brazil', areaTxt: 'A repeatable learning loop (Jun 26 – Nov 6, 2026).',
        kpis: [['306', 'unique participants'], ['999', 'total attendances'], ['16', 'sessions delivered'], ['62', 'avg. per session'], ['41 min', 'avg. participation'], ['116', 'peak attendance']] },
      { id: 'radar', cor: 'green', tag: 'AI CASE · HC LATAM', pill: 'SPOTLIGHT', nome: 'Radar OMO', sub: 'From the indicator to the evidence, in a single file',
        oque: 'Self-contained HTML dashboard for social listening: volume, sentiment, channels and reasons stay linked, record by record, to what consumers actually wrote.',
        area: 'Consumer insights · Social listening', areaTxt: 'A frozen deck becomes an explorable analysis, from executive panorama to consumer voice.',
        kpis: [['5,004', 'mentions · Sep 2–30, 2026'], ['95.3%', 'positive mentions'], ['93.7%', 'perception balance'], ['25.3%', 'negatives on Facebook (23 of 91)'], ['65.8%', 'of negatives in 3 reasons'], ['1', 'portable file · interface + data']] },
    ],
    casoTextos: { oque: 'What it is', area: 'AREA IMPACTED', play: '▶ Play case video', sem: 'No video linked yet', escolher: 'Select video', pular: 'Skip →', visto: '✓ Seen', proximo: 'Next:', fim: 'All cases seen ↻', detalhes: 'View details' },
    habito: {
      bigs: [['COPILOT LICENCES', '4,805', 'AR · BR · MX · PY · UY', 'blue'], ['TRAININGS DELIVERED', '+130', 'BR 58 · MX 24 · AR 26 · LATAM 26', ''], ['UPSKILLED PEOPLE', '6,000+', 'with or without premium licence', 'orange'], ['AVG PROMPTS / USER', '98', 'last 30 days, excl. Argentina', '']],
      trimestresTitulo: 'Trainings by quarter', trimestres: [['Q1', 22], ['Q2', 32], ['Q3', 43], ['Q4', 30]],
      ondasTitulo: 'Three Copilot waves', ondas: [['1.0', '874', 'participations · Nov–Dec 2025 · fundamentals'], ['2.0', '1,093', 'participations · Jun–Jul 2026 · real cases, Prompt Coach'], ['3.0', '783', 'participants · Sep 2026 · agents & processes · 94% attendance']],
      ativosTitulo: ['The impact: active users by BU', '30 days'], ativos: [['B&W', 82], ['Foods', 82], ['Home Care', 76], ['Personal Care', 74]],
      promptsTitulo: 'Prompts per user by BU', prompts: [['B&W', '132', '+200% vs Jan'], ['Home Care', '95', '+148% vs Jan'], ['Foods', '91', '+145% vs Jan'], ['Personal Care', '89', '+68% vs Jan']],
    },
    destino: { tag: 'WHERE WE\'RE GOING · 2027', titulo: 'AI as the way CDIO delivers',
      itens: [['Scale', ' what already works across LATAM'], ['Enhance', ' agents, data and patterns so every new case starts ahead'], ['Go agentic', ': move from AI that assists to AI agents that act, coordinating work end-to-end alongside our teams']],
      final: '2027 is the year AI becomes how we work.' },
  },
  ia: {
    kicker: 'Front 2 · AI in 2026', titulo: 'How AI helped us in *2026*', quem: 'Giovana, Pedro & Felipe',
    texto: 'From experimentation to adoption, use cases and value realization. A concise view of the highlights that changed our timeline.',
    faixa: 'AI 2026 HIGHLIGHTS · EXPERIMENTATION → VALUE REALIZATION',
    nota: 'Use apenas destaques selecionados, exemplos e impacto mensurável. Deixe os bloqueios e o dashboard completo fora da narrativa do Townhall.',
  },
  reconhecimento: {
    kicker: 'Recognition 2026',
    abertura: ['Technology moves us.', '*People take us there.*'], aberturaSub: 'Before the lightning strikes, let\'s hear why this matters most.',
    tributo: 'Our people are the *flux capacitor*', fala: 'Claudia Meira / Luciano Barbosa (to confirm) · 3–5 min', video: '',
    premiosTitulo: 'The 2026 *Clock Tower Awards*', hallTitulo: 'Hall of Fame 2026', hallSub: 'The people who made the 2026 timeline possible.',
    exemplo: true, // os nomes do deck são de exemplo: o aviso sai quando os indicados forem editados
    // a cerimônia de cada prêmio: os indicados aparecem como cartas viradas (anônimas) e, na revelação, a carta do vencedor vira.
    // 'nenhum' (padrão) = sem a etapa dos aplausos: do "conhecer os indicados" o Doc vai direto para "virar a carta".
    // Guardados de lado, caso voltem: 'mic' = o microfone ouve os aplausos da sala e carrega o Flux Capacitor antes da revelação;
    // 'toques' = cada toque no botão dos celulares soma energia; 'ambos' = as duas coisas
    carga: 'nenhum',
    // ic: ícone (i raio · c dupla · b ferramenta · f relógio) · n: prêmio · k: categoria · indicados: nome e projeto · vencedor: posição na lista (1 a 4)
    premios: [
      { ic: 'i', n: 'Flux Capacitor', k: 'IMPACT', porque: 'The power source of the year. Recognizes delivery of measurable business value in 2026.',
        criterios: ['Measurable value (savings, growth, productivity)', 'Delivered on commitments', 'Visible to the business'],
        indicados: [{ nome: 'Caio Souza', projeto: 'Phoenix BR' }, { nome: 'William Manganeli', projeto: 'Portfolio' }, { nome: 'Fernando Bolivar', projeto: 'AI Democratization' }, { nome: 'Thaiz Cabral', projeto: 'Delivery' }],
        vencedor: 1, citacao: 'For moving Phoenix forward and turning data foundation work into business value.' },
      { ic: 'c', n: 'Marty & Doc', k: 'COLLABORATION', porque: 'No time travel without the duo. Recognizes bridges built across business, markets, BU and CDIO.',
        criterios: ['Cross-team or cross-market work', 'Shared ownership', 'Made others successful'],
        indicados: [{ nome: 'Vinicius & Nicolas', projeto: 'Townhall Connection' }, { nome: 'Giovana & Lucas', projeto: 'Success 2027 app' }, { nome: 'Felipe & Pedro', projeto: 'Reconnect 2026' }, { nome: 'Nicolas Kuhnast', projeto: 'Copilot Adoption' }],
        vencedor: 2, citacao: 'For building together, across teams, an experience the whole organization will use.' },
      { ic: 'b', n: 'The Garage', k: 'BEHIND THE SCENES', porque: 'Where the machine gets built. Recognizes invisible work that keeps everything running.',
        criterios: ['Governance, data, reporting, rituals', 'Consistency and reliability', 'Low visibility, high dependency'],
        indicados: [{ nome: 'Nicolas Kuhnast', projeto: 'Reporting' }, { nome: 'Thaiz Cabral', projeto: 'Operations' }, { nome: 'Monserrat Diaz', projeto: 'Governance & AURA' }, { nome: 'William Manganeli', projeto: 'Portfolio rituals' }],
        vencedor: 1, citacao: 'For keeping the numbers, rituals and reports right, every single month.' },
      { ic: 'f', n: 'Great Scott!', k: 'FUTURE READY', porque: 'The breakthrough that changes the timeline. Recognizes those preparing us for 2027.',
        criterios: ['AI and new capabilities', 'Learning and adoption', 'Unlocks 2027 priorities'],
        indicados: [{ nome: 'Fernando Bolivar', projeto: 'AI Democratization' }, { nome: 'Monserrat Diaz', projeto: 'AURA agent' }, { nome: 'Caio Souza', projeto: 'Hermes AI' }, { nome: 'Lucas', projeto: 'DeLorean app' }],
        vencedor: 2, citacao: 'For building an AI agent that changes how leadership tracks and decides.' },
    ],
  },
  intervalo: { kicker: 'Break', titulo: 'Refueling the *DeLorean*', min: 15, texto: 'Mr. Fusion is recharging. Grab a coffee, meet someone new, and be back before the clock hits zero.',
    // quando o cronômetro zera, o telão e os celulares mostram um "alerta de emergência" (no estilo da defesa civil) chamando todo mundo de volta
    alertaTitulo: 'Emergency alert', alertaTexto: 'The break is over. The DeLorean leaves for 2027 in a moment: return to your seat now.', alertaOrigem: 'Hill Valley Civil Defense · Time Travel Division' },
  // Visão 2027: a capa do bloco (o nome do bloco, a frase e quem conduz) e, em seguida, a estratégia em tela cheia
  visao: { kicker: 'Fast-forward to 2027', titulo: '2027 Vision', nota: 'Where we\'re going… the CDIO LATAM 2027 Strategy.', quem: 'Claudia Meira & Fermín Grandas' },
  // Abre o bloco Sucesso (em português, como a dinâmica): o slide 2 do PPT "Townhall_Sucesso_BackToTheFuture", o roteiro da
  // viagem em 5 paradas, com quem conduz (Quem conduz cada bloco → Sucesso). ic: o ícone de cada parada (em /img/sucesso)
  capasucesso: { kicker: 'Frente 3 · De Volta para o Sucesso', titulo: 'O roteiro da *viagem*', sub: 'Ajuste a máquina do tempo: começamos e terminamos com a mesma pergunta — o que é sucesso?',
    paradas: [
      { quando: 'HOJE', tag: 'DEFINIR', txt: 'O que é sucesso para você?', ic: 'definir' },
      { quando: '2026', tag: 'LOOK BACK', txt: 'Os sucessos de 2026', ic: 'lookback' },
      { quando: '2026', tag: 'COMPARTILHAR', txt: 'Como a IA nos ajudou', ic: 'ia' },
      { quando: '2027', tag: 'LOOK AHEAD', txt: 'O sucesso em 2027', ic: 'lookahead' },
      { quando: 'FUTURO', tag: 'REFLETIR', txt: 'Pessoas + IA = futuro', ic: 'refletir' },
    ] },
  // Encerramento do Sucesso (depois da dinâmica 4): os slides 7 e 8 do PPT, o vídeo de abertura, a nuvem com as respostas da
  // dinâmica 4 (Look Ahead) com avanço manual e o vídeo de encerramento. Os vídeos ficam em /videos (ou num link).
  sucfim: {
    tag: '05 · De volta ao presente', titulo: 'Hoje começamos com uma pergunta: o que significa sucesso para você?',
    cards: [{ k: '2026', t: 'Olhamos para trás', d: 'O que construímos' }, { k: 'IA', t: 'Compartilhamos', d: 'Como a IA já faz parte da jornada' }, { k: '2027', t: 'Imaginamos', d: 'Onde queremos chegar' }],
    destaque: 'A IA, sozinha, não define o nosso futuro.', destaque2: 'Nós definimos.', texto: 'O verdadeiro impacto acontece quando combinamos tecnologia com conhecimento, criatividade e propósito.',
    pergunta: 'Não apenas “O que a IA pode fazer por nós?”,', pergunta2: 'mas “O que podemos alcançar com a IA que antes não imaginávamos ser possível?”',
    frase: 'O futuro não é somente sobre o que a IA pode fazer.', frase2: 'É sobre o que nós podemos alcançar com ela.', obrigado: 'Obrigado(a)! Destino: 2027',
    videoAbertura: '/videos/sucesso-encerramento.mp4', videoFinal: '/videos/sucesso-abertura.mp4',
    nuvemTitulo: 'O que será sucesso em 2027?', nuvemFaixa: 'Destino: 2027 ⚡ Look Ahead',
  },
  manifesto: { kicker: 'Front 3 · 2027 Commitment', mes: 'DEC', dia: '11', ano: '2027', titulo: 'We know the 2027 destination.', pergunta: 'What made it a success?', faixa: 'INTERACTIVE QR / APP · COLLECTIVE 2027 MANIFESTO', quem: 'Lucas & Giovana' },
  mph: { kicker: 'Closing', antes: '2026 gave us the momentum.', chegada: 'Welcome to 2027', depois: 'Where we\'re going, we build the road together.', quem: 'Young voices · accelerate together' },
  // Quem conduz cada bloco: aparece no telão com o nome e a foto de perfil (como nas boas-vindas).
  // connections, reflexao e sucesso são os blocos interativos; os outros são cenas.
  anfitrioes: {
    connections: ['Nicolas Kuhnast', 'Douglas Hamasaki'],
    almanaque: ['Claudia Meira', 'Fermín Grandas'],
    reflexao: ['Felipe Zompero', 'Mayara Gomes', 'Pedro Teixeira', 'Geovanna Moreira'],
    ia26: ['Felipe Resck'],
    univoice: ['Claudia Meira', 'Fermín Grandas'],
    reconhecimento: ['Fermín Grandas'],
    visao: ['Claudia Meira', 'Fermín Grandas'],
    sucesso: ['Lucas Barbosa', 'Giovana Romão', 'Maria Eduarda'],
    // participação especial nas Conexões: quem ajudou a organizar e merece o crédito, mesmo sem estar na sala
    especial: ['Vinicius Santos'], especialNota: 'Ajudou em toda a organização.',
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
  },
});

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (v, lo, hi, fb) => (Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), lo, hi) : fb);
const url = v => { const u = String(v ?? '').trim(); return /^(https?:\/\/|\/)[^\s"'<>]*$/i.test(u) ? u.slice(0, 500) : ''; };
const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };
const hhmm = v => { const m = String(v || '').trim().match(/^(\d{1,2})[:h](\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? `${String(+m[1]).padStart(2, '0')}:${m[2]}` : null; };
const fmtE = v => (v >= 1e6 ? `€${(v / 1e6).toFixed(1)}M` : `€${Math.round(v / 1e3)}K`); // em inglês, como no deck: €51.3M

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
      txt('kicker', 80); txt('titulo', 80); txt('sub', 160); txt('quem', 80); txt('kpiEntregas', 60); txt('kpiBeneficios', 60); txt('fonte', 400);
      if (Array.isArray(p.kpis)) out.kpis = p.kpis.slice(0, 4).map(x => ({ v: clip(x && x.v, 12), l: clip(x && x.l, 60) })).filter(x => x.v);
      if (Array.isArray(p.itens)) {
        const itens = p.itens.slice(0, 200).map(x => ({ m: int(x && x.m, 0, 11, 0), k: TIPOS[x && x.k] ? x.k : 'M', bu: BUS[x && x.bu] ? x.bu : '', v: int(x && x.v, 0, 1e10, 0), t: clip(x && x.t, 220) })).filter(x => x.t);
        if (!itens.length) fail('O almanaque precisa de pelo menos um item.', 400);
        out.itens = itens.sort((a, b) => a.m - b.m); // estável: dentro do mês vale a ordem digitada
      }
      if (p.pagina && typeof p.pagina === 'object') out.pagina = { kicker: clip(p.pagina.kicker ?? cur.pagina.kicker, 80), titulo: clip(p.pagina.titulo ?? cur.pagina.titulo, 160), nota: clip(p.pagina.nota ?? cur.pagina.nota, 400), lideranca: clip(p.pagina.lideranca ?? cur.pagina.lideranca, 400) };
      break;
    case 'ia26': // o vídeo de cada caso (link ou arquivo em /videos)
      if (p.videos && typeof p.videos === 'object') { out.videos = { ...cur.videos }; for (const k of Object.keys(cur.videos)) if (p.videos[k] !== undefined) { const u = url(p.videos[k]); if (String(p.videos[k] || '').trim() && !u) fail('O endereço do vídeo precisa começar com https:// (ou /videos/…).', 400); out.videos[k] = u; } }
      break;
    case 'ia': txt('kicker', 80); txt('titulo', 100); txt('texto', 400); txt('faixa', 120); txt('nota', 400); txt('quem', 80); break;
    case 'reconhecimento':
      txt('kicker', 80); txt('aberturaSub', 200); txt('tributo', 120); txt('fala', 160); txt('premiosTitulo', 100); txt('hallTitulo', 80); txt('hallSub', 160);
      if (p.video !== undefined) out.video = url(p.video);
      if (p.exemplo !== undefined) out.exemplo = !!p.exemplo;
      if (p.carga !== undefined) out.carga = ['nenhum', 'mic', 'toques', 'ambos'].includes(p.carga) ? p.carga : cur.carga;
      if (Array.isArray(p.abertura)) out.abertura = p.abertura.slice(0, 3).map(x => clip(x, 120)).filter(Boolean);
      if (Array.isArray(p.premios)) {
        const premios = p.premios.slice(0, 8).map((x, i) => {
          const old = cur.premios[i] || {}, indicados = (Array.isArray(x && x.indicados) ? x.indicados : []).slice(0, 6).map(y => ({ nome: clip(y && y.nome, 60), projeto: clip(y && y.projeto, 80) })).filter(y => y.nome);
          return { ic: ['i', 'c', 'b', 'f'].includes(x && x.ic) ? x.ic : old.ic || 'i', n: clip(x && x.n, 40), k: clip(x && x.k, 40), porque: clip(x && x.porque, 240),
            criterios: (Array.isArray(x && x.criterios) ? x.criterios : []).slice(0, 5).map(y => clip(y, 100)).filter(Boolean), indicados, vencedor: int(x && x.vencedor, 1, Math.max(1, indicados.length), 1), citacao: clip(x && x.citacao, 240) };
        }).filter(x => x.n);
        if (!premios.length || premios.some(x => x.indicados.length < 2)) fail('Cada prêmio precisa de um nome e de pelo menos 2 indicados.', 400);
        out.premios = premios;
        if (p.exemplo === undefined && JSON.stringify(premios.map(x => x.indicados)) !== JSON.stringify(cur.premios.map(x => x.indicados))) out.exemplo = false; // indicados editados: deixam de ser "de exemplo"
      }
      break;
    case 'intervalo': txt('kicker', 80); txt('titulo', 100); txt('texto', 300); txt('alertaTitulo', 40); txt('alertaTexto', 200); txt('alertaOrigem', 80); if (p.min !== undefined) out.min = int(p.min, 1, 120, cur.min); break;
    case 'visao': txt('kicker', 100); txt('titulo', 80); txt('nota', 100); txt('quem', 80); break;
    case 'manifesto': txt('kicker', 80); txt('mes', 6); txt('dia', 4); txt('ano', 6); txt('titulo', 120); txt('pergunta', 120); txt('faixa', 120); txt('quem', 80); break;
    case 'mph': txt('kicker', 80); txt('antes', 160); txt('chegada', 60); txt('depois', 160); txt('quem', 80); break;
    case 'anfitrioes':
      for (const k of [...HOST_KEYS, 'especial']) if (Array.isArray(p[k])) out[k] = p[k].slice(0, 6).map(x => clip(x, 60)).filter(Boolean);
      txt('especialNota', 120);
      break;
    case 'creditos':
      txt('fim', 40); txt('fimSub', 80);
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

const SF = ['slide7', 'slide8', 'video1', 'nuvem', 'video2', 'fim']; // as fases do encerramento do Sucesso, na ordem
const DRAW_MS = 6400;      // revelação do prêmio: o holofote passa pelas cartas viradas, para na do vencedor, o raio cai e a carta vira (o servidor vira para "vencedor")
const PLAY_MS = 3200;      // "tocar o ano": um mês a cada 3,2 s (como no deck)
const defaultState = () => ({
  abertura: { play: false, at: 0, fim: false },                                                 // vídeo de abertura: tocando, desde quando, terminou
  nuvem: { foco: 0 },                                                                           // (destaque da nuvem: sem uso com uma pergunta só)
  ia26: { slide: 0, fw: false, fwVisto: false, caso: -1, vistos: [], paused: false },                         // How AI Helped Us: o slide no telão, o AI Framework (aberto / já visto), a carta virada (vídeo) e os casos já vistos
  univoice: { resultados: false },
  plano26: { foco: 0 },                                                                         // Estratégia 2026: 0 = tudo · 1 a 5 = uma parte em destaque
  almanaque: { mes: 11, tocando: false, pagina: false, fim: 0, off: [] },                       // começa em dezembro (a capa do bloco é um passo próprio do roteiro)
  reconhecimento: { fase: 'intro', premio: null, passo: 'categoria', at: 0, carga: 0, feitos: [], video: false },
  intervalo: { phase: 'idle', endsAt: null, remaining: null, alerta: null },                 // alerta: quando o "alerta de emergência" de volta do intervalo foi disparado
  visao: { intro: false, aberta: false, video: null },                                                     // aberta: false = a capa do bloco · true = a estratégia em tela cheia
  sucfim: { fase: 'slide7', at: 0, paused: false },                                  // encerramento do Sucesso: a fase (slide7 → slide8 → video1 → nuvem → video2 → fim), desde quando e se o vídeo está pausado
  mph: { at: null },
});

// v2: Reflexão e Sucesso na agenda, anfitriões por bloco · v3: o conteúdo das cenas passou para o inglês (deck original),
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
const CONFIG_VERSION = 12;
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
      keep.reconhecimento = { video: r.video || '', carga: r.carga, ...(real ? { exemplo: false, premios: d.premios.map((p, i) => (r.premios[i] ? { ...p, indicados: r.premios[i].indicados, vencedor: r.premios[i].vencedor, citacao: r.premios[i].citacao || p.citacao } : p)) } : {}) };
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
  let config = cleanConfig(saved.config);
  if (savedV < 6) { // o Sucesso + vídeo do Doc + AURA vem antes da Visão 2027
    const it = config.agenda.itens, v = it.findIndex(x => x.ref === 'visao'), su = it.findIndex(x => x.ref === 'sucesso');
    if (v >= 0 && su === v + 1) { [it[v], it[su]] = [it[su], it[v]]; if (it[v].d === '2027 Manifesto · collective commitment in the app') it[v].d = '2027 Manifesto in the app · the Doc’s video · AURA'; }
  }
  // a Reflexão deu lugar ao How AI Helped Us: o item da agenda que apontava para ela passa a apontar para a cena nova
  for (const it of config.agenda.itens) if (it.ref === 'reflexao') { it.ref = 'ia26'; if (it.t === 'Reflection') { it.t = 'How AI Helped Us'; it.d = AGENDA_AI_DETAIL; } }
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
  { const x = state.ia26; x.slide = int(x.slide, 0, config.ia26.slides.length - 1, 0); x.fw = !!x.fw; x.fwVisto = !!x.fwVisto; x.caso = -1; x.vistos = Array.isArray(x.vistos) ? x.vistos.filter(i => Number.isInteger(i) && i >= 0 && i < config.ia26.casos.length) : []; } // (a v24 tem 6 slides)
  if (savedV < 11) state.ia26.vistos = state.ia26.vistos.filter(i => config.ia26.casos[i].id !== 'raiz');
  if (savedV < 12) state.ia26.vistos = state.ia26.vistos.filter(i => !['comm', 'radar'].includes(config.ia26.casos[i].id));
  state.almanaque.tocando = false;                                                                   // o servidor reiniciou: nada fica "tocando"
  if (['carga', 'sorteio'].includes(state.reconhecimento.passo)) state.reconhecimento.passo = 'indicados';
  const listeners = [], pulses = [];
  let playT = null, drawT = null, breakT = null, pulseT = null, pageT = null;
  delete state.sucfim.ate;
  delete state.sucfim.resta;
  if (!SF.includes(state.sucfim.fase)) state.sucfim = defaultState().sucfim;

  const save = () => kvSet('cenas', { v: CONFIG_VERSION, config, state });
  const emit = notice => { save(); for (const fn of listeners) fn(notice || null); };
  const now = () => Date.now();

  /* ---------- números do almanaque ---------- */
  function almanaqueStats() {
    const it = config.almanaque.itens, del = it.filter(x => x.k === 'E'), sum = r => r.reduce((a, x) => a + (x.v || 0), 0);
    const bus = Object.keys(BUS).map(u => { const r = del.filter(x => (x.bu || 'BPC') === u); return { bu: u, name: BUS[u], n: r.length, total: sum(r), txt: fmtE(sum(r)) }; });
    return { entregues: del.length, beneficios: sum(del), beneficiosTxt: fmtE(sum(del)), bus,
      porBu: Object.fromEntries(Object.keys(BUS).map(u => [u, it.filter(x => x.bu === u).length])), porTipo: Object.fromEntries(Object.keys(TIPOS).map(k => [k, it.filter(x => x.k === k).length])) };
  }

  /* ---------- agenda: horários a partir do início e onde o evento está ---------- */
  function agendaView(ctx) {
    const a = config.agenda, [h, m] = a.inicio.split(':').map(Number);
    let t = h * 60 + m;
    const f = x => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
    // posição de cada item no roteiro (pelo passo a que ele corresponde), para marcar o que já passou e o que está no ar
    const steps = (ctx && ctx.steps) || [], cur = ctx ? ctx.index : -1;
    // (o item "2026 Journey" começa na capa do bloco; o "Success", na capa do Sucesso)
    const ALIAS = { almanaque: ['capajornada', 'plano26', 'almanaque'], sucesso: ['capasucesso', 'sucesso'] };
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
      case 'capasucesso': return { ...base, ...config.capasucesso, quem: names(hosts('sucesso')) };
      case 'sucfim': return { ...base, ...config.sucfim, quem: names(hosts('sucesso')), live: { ...state.sucfim } };
      case 'capajornada': return { ...base, ...config.capajornada, quem: names(hosts('almanaque')) };
      case 'almanaque': { const c = config.almanaque, s = state.almanaque; return { ...base, kicker: c.kicker, titulo: c.titulo, sub: c.sub, quem: names(hosts('almanaque')) || c.quem, kpis: c.kpis, kpiEntregas: c.kpiEntregas, kpiBeneficios: c.kpiBeneficios, itens: c.itens, fonte: c.fonte, pagina: c.pagina, stats: almanaqueStats(), meses: MONTHS, bus: BUS, tipos: TIPOS, live: { ...s } }; }
      case 'ia26': { const c = config.ia26; return { ...base, ...c, quem: names(hosts('ia26')), slides: c.slides.map(({ nota, ...x }) => x), live: { ...state.ia26 } }; } // as notas de quem apresenta ficam só no painel
      case 'univoice': return { ...base, ...UNIVOICE, quem: names(hosts('univoice')), live: { ...state.univoice } };
      case 'ia': { const { nota, ...c } = config.ia; return { ...base, ...c }; } // a nota é para quem apresenta: fica só no painel
      case 'reconhecimento': {
        const c = config.reconhecimento, s = state.reconhecimento, feitos = new Set(s.feitos);
        // os indicados são cartas viradas: os aparelhos só sabem quantos são. O vencedor (e só ele) vai para os aparelhos quando a
        // revelação dele começa (o telão precisa saber em que carta o holofote para e o que aparece quando ela vira)
        const aberto = i => feitos.has(i) || (s.fase === 'cerimonia' && s.premio === i && ['sorteio', 'vencedor'].includes(s.passo));
        const cartas = (p, i) => p.indicados.map((x, j) => (aberto(i) && j === p.vencedor - 1 ? x : {}));
        return { ...base, kicker: c.kicker, abertura: c.abertura, aberturaSub: c.aberturaSub, tributo: c.tributo, fala: c.fala.replace(/\s*\((a confirmar|to confirm)\)/i, ''), video: c.video, premiosTitulo: c.premiosTitulo, hallTitulo: c.hallTitulo, hallSub: c.hallSub, exemplo: !!c.exemplo,
          premios: c.premios.map((p, i) => ({ ic: p.ic, n: p.n, k: p.k, porque: p.porque, criterios: p.criterios, indicados: cartas(p, i), feito: feitos.has(i), ...(aberto(i) ? { vencedor: p.vencedor - 1, citacao: p.citacao } : {}) })),
          carga: c.carga || 'nenhum', quem: names(hosts('reconhecimento')),
          live: { fase: s.fase, premio: s.premio, passo: s.passo, at: s.at, carga: s.carga, nivel: s.passo === 'carga' ? s.nivel || 0 : 0, feitos: s.feitos, video: !!s.video, sorteioMs: DRAW_MS } };
      }
      case 'intervalo': { const c = config.intervalo, s = state.intervalo; return { ...base, ...c, live: { phase: s.phase, endsAt: s.endsAt, remaining: s.remaining === null ? c.min * 60 : s.remaining, duration: s.duration || c.min * 60, alerta: s.alerta || null } }; }
      case 'visao': return { ...base, ...config.visao, quem: names(hosts('visao')) || config.visao.quem, src: '/estrategia-2027.html', live: { ...state.visao } };
      case 'manifesto': return { ...base, ...config.manifesto };
      case 'mph': return { ...base, ...config.mph, live: { ...state.mph } };
      default: return base;
    }
  }
  // quem conduz um bloco (nomes): o servidor junta a foto de perfil de cada um
  const hosts = key => { const k = { capasucesso: 'sucesso', sucfim: 'sucesso', capajornada: 'almanaque' }[key] || key; return HOST_KEYS.includes(k) ? (config.anfitrioes[k] || []).slice() : []; }; // as capas mostram quem conduz o bloco
  // a pergunta (e a dica) em cada idioma: os celulares precisam dela desde o check-in, antes de a cena entrar no ar
  const nuvemTexts = () => { const n = config.nuvem; return { q: { en: n.perguntas, pt: n.perguntasPt, es: n.perguntasEs }, tip: { en: n.dica, pt: n.dicaPt, es: n.dicaEs } }; };
  const especial = () => ({ nomes: (config.anfitrioes.especial || []).slice(), nota: config.anfitrioes.especialNota || '' }); // participação especial (Conexões)
  const names = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} & ${list[list.length - 1]}` : list[0] || '');
  const evento = () => ({ ...config.evento });
  const creditos = () => ({ ...config.creditos, titulo: config.evento.titulo, sub: config.evento.sub });
  const adminState = () => ({ kinds: KINDS, open: OPEN_KINDS, meta: META, config, state, stats: almanaqueStats(), months: MONTHS, bus: BUS, tipos: TIPOS, drawMs: DRAW_MS });

  /* ---------- almanaque ---------- */
  function stopPlay() { clearInterval(playT); playT = null; clearTimeout(pageT); pageT = null; state.almanaque.tocando = false; }
  // A Jornada 2026 é contada de trás para a frente: começa em dezembro e o carro vai de ré, mês a mês, até janeiro.
  function almanaque(a) {
    const s = state.almanaque;
    switch (a.action) {
      case 'mes': stopPlay(); s.mes = int(a.mes, -1, 11, 11); s.pagina = false; break;
      case 'prox': stopPlay(); s.mes = s.mes < 0 ? 11 : Math.max(0, s.mes - 1); s.pagina = false; break;   // próximo passo da viagem: um mês para trás
      case 'ant': stopPlay(); s.mes = s.mes < 0 ? 11 : Math.min(11, s.mes + 1); s.pagina = false; break;   // volta um passo: um mês para a frente
      case 'tocar': {
        if (s.tocando) { stopPlay(); break; }
        stopPlay(); s.pagina = false; s.tocando = true;
        if (s.mes <= 0) s.mes = 11;                                                                         // em branco (ou já em janeiro): parte de dezembro
        playT = setInterval(() => {
          if (s.mes <= 0) { // chegou a janeiro: fanfarra no telão e, logo depois, o resumo em uma página
            clearInterval(playT); playT = null; s.tocando = false; s.fim = now(); emit();
            pageT = setTimeout(() => { pageT = null; s.pagina = true; emit(); }, 2600);
            return;
          }
          s.mes--; emit();
        }, PLAY_MS);
        break;
      }
      case 'pagina': stopPlay(); s.pagina = !!a.on; break;
      case 'filtro': { // esconde/mostra uma BU (HC, BPC, X) ou um tipo (E, M, R, C) nos cartões do mês
        const k = String(a.key || ''); if (!BUS[k] && !TIPOS[k]) fail('Filtro inválido.', 400);
        s.off = s.off.includes(k) ? s.off.filter(x => x !== k) : [...s.off, k]; break;
      }
      case 'reiniciar': stopPlay(); Object.assign(s, defaultState().almanaque); break;
      default: fail('Comando inválido.', 400);
    }
    emit();
  }

  /* ---------- reconhecimento: abertura → tributo → prêmios → cerimônia de cada prêmio → Hall da Fama ---------- */
  function winner() {
    const s = state.reconhecimento; clearTimeout(drawT); drawT = null;
    if (s.fase !== 'cerimonia' || s.premio === null) return;
    s.passo = 'vencedor'; s.at = now(); s.carga = 1;
    if (!s.feitos.includes(s.premio)) s.feitos.push(s.premio);
    const p = config.reconhecimento.premios[s.premio], w = p && p.indicados[p.vencedor - 1];
    emit(w ? { title: `🏆 ${p.n}`, body: w.nome } : null);
  }
  function draw() {
    const s = state.reconhecimento;
    s.passo = 'sorteio'; s.at = now(); s.carga = 1;
    clearTimeout(drawT); drawT = setTimeout(winner, DRAW_MS);
    emit();
  }
  function reconhecimento(a) {
    const s = state.reconhecimento, c = config.reconhecimento, inCeremony = passo => { if (s.fase !== 'cerimonia' || s.premio === null) fail('Abra a cerimônia de um prêmio antes.'); if (passo && !passo.includes(s.passo)) fail('Esse passo da cerimônia já passou.'); };
    switch (a.action) {
      case 'fase': {
        if (!['intro', 'tributo', 'premios', 'hall'].includes(a.fase)) fail('Fase inválida.', 400);
        clearTimeout(drawT); drawT = null;
        s.fase = a.fase; s.premio = null; s.passo = 'categoria'; s.carga = 0; s.at = now(); s.video = a.fase === 'tributo' && !!c.video;
        break;
      }
      case 'video': if (s.fase !== 'tributo') fail('O vídeo toca na fase do tributo.'); s.video = !!a.on; break;
      case 'abrir': {
        const i = int(a.premio, 0, c.premios.length - 1, -1); if (i < 0) fail('Prêmio inválido.', 400);
        clearTimeout(drawT); drawT = null;
        s.fase = 'cerimonia'; s.premio = i; s.passo = 'categoria'; s.carga = 0; s.at = now(); s.feitos = s.feitos.filter(x => x !== i); // abrir de novo refaz a cerimônia
        break;
      }
      case 'indicados': inCeremony(['categoria']); s.passo = 'indicados'; s.at = now(); break;
      case 'carregar': inCeremony(['indicados']); s.passo = 'carga'; s.carga = 0; s.nivel = 0; s.at = now(); break;
      case 'carga': inCeremony(['carga']); s.carga = clamp(s.carga + clamp(Number(a.v) || .15, .01, 1), 0, 1); if (s.carga >= 1) return draw(); break;
      case 'raio': inCeremony(['indicados', 'carga']); return draw();
      case 'vencedor': inCeremony(['sorteio']); return winner(); // pular o suspense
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
        if (s.fase !== a.fase || !sucVideo(s.fase) || (a.at !== undefined && a.at !== s.at) || s.paused) return;
        sucGo(a.fase === 'video1' ? 'nuvem' : 'fim'); break;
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

  // How AI Helped Us: um slide por vez; no slide da jornada, o AI Framework abre por cima; no slide dos casos, cada carta vira
  // e toca o vídeo do caso. Quando o vídeo acaba (ou "pular"), a carta mostra o nome do caso e "visto".
  function ia26(a) {
    const n = config.ia26.slides.length - 1, s = state.ia26, nc = config.ia26.casos.length, casos = config.ia26.slides.findIndex(x => x.tipo === 'casos');
    const jornada = config.ia26.slides.findIndex(x => x.tipo === 'jornada');
    const go = i => { if (i !== s.slide) { s.slide = i; s.fw = false; s.caso = -1; } };
    switch (a.action) {
      case 'slide': go(int(a.n, 0, n, 0)); s.fw = false; s.caso = -1; break;                       // (clicar no slide em que já está fecha o que estiver aberto)
      case 'prox': go(Math.min(n, s.slide + 1)); break;
      case 'ant': if (s.fw) s.fw = false; else if (s.caso >= 0) s.caso = -1; else go(Math.max(0, s.slide - 1)); break; // "voltar" primeiro fecha o que está aberto
      case 'fw': go(jornada >= 0 ? jornada : s.slide); s.fw = a.on === undefined ? !s.fw : !!a.on; if (s.fw) s.fwVisto = true; break;
      case 'caso': { const i = int(a.n, 0, nc - 1, 0); go(casos >= 0 ? casos : s.slide); s.caso = i; s.paused = false; s.vistos = s.vistos.filter(x => x !== i); break; } // vira a carta (e toca o vídeo)
      case 'video': if (s.caso < 0 || (a.n !== undefined && a.n !== s.caso)) fail('Abra a carta do caso antes.'); s.paused = !a.on; break;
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
      case 'mph': if (a.action === 'go') state.mph.at = now(); else if (a.action === 'reset') state.mph.at = null; else fail('Comando inválido.', 400); return emit(a.action === 'go' ? { title: '88 MPH!', body: config.mph.chegada } : null);
      default: fail('Esta cena não tem comandos.', 400);
    }
  }
  // A cena entrou no ar vinda de outro passo: começa do início, como no deck (o almanaque em branco, o reconhecimento
  // na abertura, o velocímetro em zero). Os prêmios já revelados e o cronômetro do intervalo ficam como estão.
  function enter(kind) {
    if (kind === 'abertura') Object.assign(state.abertura, { play: !!config.abertura.auto, at: now(), fim: false }); // o vídeo começa do início
    if (kind === 'nuvem') state.nuvem.foco = 0;
    if (kind === 'ia26') Object.assign(state.ia26, { slide: 0, fw: false, fwVisto: false, caso: -1, vistos: [] }); // o bloco começa pela pergunta
    if (kind === 'univoice') state.univoice.resultados = false;
    if (kind === 'plano26') state.plano26.foco = 0;
    if (kind === 'visao') Object.assign(state.visao, { aberta: false, video: null });                                                // o bloco começa pela capa
    if (kind === 'intervalo') state.intervalo.alerta = null;                                         // um alerta antigo não volta para a tela
    if (kind === 'almanaque') { stopPlay(); Object.assign(state.almanaque, { mes: 11, tocando: false, pagina: false, fim: 0 }); } // entra em dezembro, pronto para voltar no tempo
    if (kind === 'reconhecimento') { clearTimeout(drawT); drawT = null; Object.assign(state.reconhecimento, { fase: 'intro', premio: null, passo: 'categoria', carga: 0, at: now(), video: false }); }
    if (kind === 'mph') state.mph.at = null;
    if (kind === 'sucfim') sucGo('slide7'); // começa pelo slide 7
    save();
  }
  // O evento saiu de uma cena (outro passo, aviso, dinâmica): o que estava "tocando" para. O cronômetro do intervalo segue contando.
  function sync(onAir) {
    if (onAir !== 'abertura' && state.abertura.play) { state.abertura.play = false; save(); }
    if (onAir !== 'almanaque' && state.almanaque.tocando) { stopPlay(); save(); }
    const s = state.reconhecimento;
    if (onAir !== 'reconhecimento' && (s.passo === 'carga' || s.passo === 'sorteio') && s.fase === 'cerimonia') { clearTimeout(drawT); drawT = null; s.passo = 'indicados'; s.carga = 0; save(); }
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
