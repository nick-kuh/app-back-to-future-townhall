# ⚡ De Volta ao Futuro · app do townhall

App em tempo real para o townhall **CDIO HC + BPC · Townhall 2026**: check-in dos participantes (cada pessoa só
escolhe o próprio nome na lista), o **roteiro do evento em 4 atos** controlado pelo apresentador (as cenas do deck
no telão, em português) e os blocos interativos. O bloco **Conexões** são três "viagens no tempo" em duplas de
áreas e WLs diferentes, com perguntas sorteadas e sincronizadas nos dois celulares, timer de 2 minutos, votação
por pessoa (cada um ordena todo mundo com quem conversou) e cálculo de quem cada pessoa deve procurar depois.

- **App do viajante** (celular): `http://SEU-SERVIDOR/`
- **Painel do Doc** (apresentador/admin, tudo): `http://SEU-SERVIDOR/admin.html` · **senha mestra**, padrão `doc1985`
  (troque definindo a variável de ambiente `ADMIN_PASSWORD`).
- **Painel das Dinâmicas** (só Conexões e Sucesso): `http://SEU-SERVIDOR/dinamicas` · **senha das dinâmicas**
  (variável de ambiente `DINAMICAS_PASSWORD`).

## 🔐 Dois níveis de acesso e modo confidencial

O conteúdo do townhall (roteiro, agenda, vídeo, boas-vindas, Estratégia 2026, Jornada 2026, prêmios, estratégia 2027,
créditos) é **confidencial até o evento**. O app separa quem vê o quê:

| Quem entra com… | Vê e controla |
|---|---|
| **Senha mestra** (`ADMIN_PASSWORD`) | o Painel do Doc completo: roteiro inteiro, Agenda e cenas, prêmios, tudo |
| **Senha das dinâmicas** (`DINAMICAS_PASSWORD`) | o "segundo app": só os passos de **Conexões e Sucesso** (mais o check-in, o roteiro da viagem e o encerramento do Sucesso, com os vídeos e a nuvem), as pessoas, as perguntas, os tempos das viagens e os dados dessas dinâmicas |

- O bloqueio é **no servidor**: para a senha das dinâmicas ele nem envia o roteiro completo, as cenas, a agenda ou os prêmios,
  e recusa os comandos (pôr uma cena no ar, editar conteúdo, reiniciar tudo). Não é só um botão escondido.
- É a mesma página: a senha digitada decide o que aparece. O endereço `/dinamicas` existe para passar à equipe.
- Sem `DINAMICAS_PASSWORD` definida (ou igual à mestra), só a senha mestra entra.
- Quando o que está no ar é um bloco do townhall, o Painel das Dinâmicas mostra só "o townhall está em outro bloco".

**Modo confidencial** (🔒 no topo do Painel do Doc; vem **ligado**): enquanto ligado, as cenas do townhall só chegam ao
Painel do Doc e ao **telão aberto no navegador logado com a senha mestra**. Os celulares e os outros telões veem
"olhe para o telão", e o endereço da estratégia 2027 não abre. Dá para ensaiar com a sala vazia ou cheia sem mostrar nada.

- As cenas entram diretamente com o modo de exibição que estiver selecionado no painel.
- **No dia do evento**, clique em 🔒 → **Liberar para todos** para exibir as cenas em todos os celulares e telões.
- Use **Mostrar QR no telão** no topo do painel para exibir o QR de acesso ao app no canto superior direito. O QR acompanha a troca de cenas até você clicar em **Ocultar QR no telão**.
- Conexões e Sucesso nunca são confidenciais. Também chegam a todos, mesmo com o modo ligado, as telas que
  precisam dos celulares e não contam nada do townhall: a **nuvem de palavras**, o **intervalo** (com o alerta de volta),
  o **roteiro da viagem** e o **encerramento do Sucesso** (slides 7 e 8, vídeos e a nuvem do Look Ahead) e o **encerramento** nos celulares (o formulário de feedback; os créditos do telão continuam guardados).

> ⚠️ **O repositório do GitHub é outra porta.** As senhas protegem o app. Se o repositório continuar **público**, quem
> tiver o link lê o conteúdo direto nos arquivos (`server/cenas.js`, `public/estrategia-2027.html`, este README).
> Para o conteúdo ficar de fato confidencial, deixe o repositório **privado** (GitHub → Settings → General → Danger Zone
> → Change visibility) e confira no Render se o serviço continua com acesso a ele.

## 🌎 Idiomas

- **A primeira tela do app é a escolha do idioma: Português ou Español** (não há opção em inglês). O toque já configura o
  app e segue para o login; tudo o que a pessoa lê no celular passa para esse idioma (login, a pergunta da nuvem, telas de
  espera, intervalo, prêmios, alerta, feedback, avisos e as dinâmicas). Dá para trocar depois pela chave **PT | ES** no
  topo do app.
- **As dinâmicas** (Conexões, Sucesso e a mensagem do Doc) seguem o mesmo idioma. Nas Conexões a dupla vê a
  **mesma** pergunta, cada um no seu idioma.
- **O conteúdo do deck fica em inglês**, como foi escrito: a agenda, os títulos das cenas, os prêmios e os blocos da
  Claudia e do Fermín (Estratégia 2026, Jornada 2026 e Visão 2027). **O telão** também: todo em inglês, inclusive as dinâmicas (os celulares seguem em português ou espanhol).
- Os textos padrão que o Doc pode trocar em Ajustes (boas-vindas, encerramento, "olhos no telão", alerta do intervalo)
  aparecem traduzidos enquanto forem os originais; um texto escrito à mão aparece como foi escrito.
- **Sempre em inglês (opcional):** em Preparar → Ajustes → "Idioma do app no celular" dá para fixar o app em inglês; aí a
  escolha da entrada vale só para as dinâmicas e para a pergunta da nuvem (Português ou Español).
- **O Painel do Doc é em português.** Os textos das cenas ficam em Preparar → Agenda e cenas (em inglês; edite à vontade).
  Cada pergunta das Conexões tem o campo "em espanhol" (Preparar → Perguntas); sem ele, a pergunta aparece em português.

## 🚪 Check-in: os números no telão

- No passo **Chegada · Check-in**, o Painel do Doc tem a chave **"Mostrar no telão os números"** (quantos entraram e quantos
  responderam). Desligada, o telão mostra só o QR e o carro carregando; o painel mostra os números sempre. Só a senha mestra muda.
- O painel lista **quem já entrou** (com o horário), **quem ainda não entrou**, **quem já respondeu** e **quem entrou e ainda não respondeu**.
- Ao passar para o próximo passo sem todo mundo a bordo, o carro do telão **carrega até o fim** (o número sobe até o total)
  e só então o próximo passo entra, como se todos tivessem embarcado.

## 👥 Participantes: tudo de cada pessoa numa tabela

- No Painel do Doc, a aba **👥 Participantes** (ao lado de Preparar) mostra **uma linha por pessoa**: presença (✅ com o
  horário, ⏳ ainda não entrou, 🚫 ausente), a resposta da **nuvem**, o par de cada **viagem** das Conexões, se **votou**,
  o **match** (⚡ quando é mútuo), as respostas de cada **Sucesso** e o **feedback** (estrelas, o que gostou, o que melhorar).
- Em cima, os totais de cada bloco. Dá para **buscar** por nome, área ou WL e **filtrar** (a bordo, fora, sem nuvem, sem voto, ausentes).
- A tabela **atualiza sozinha** enquanto a aba está aberta. Nuvem e feedback só aparecem para a senha mestra.

## ☁️ Nuvem de palavras: uma pergunta logo depois do login

1. **No login:** depois de escolher o idioma e o nome, a primeira tela do celular é **uma pergunta** ("Como você está
   chegando ao Townhall hoje?"), com um **campo de texto** (até 80 letras), no idioma da pessoa. Ao enviar, ela entra na
   tela de sempre, que mostra a resposta dela (com "trocar minha resposta"). Enquanto a nuvem está aberta, a resposta é
   obrigatória para fazer o check-in (não há "responder depois"); quem chega depois do passo da nuvem entra só com o nome.
2. **Enquanto isso, as palavras ficam guardadas:** o telão do check-in mostra só quantas pessoas já responderam.
3. **No passo ☁️ Nuvem de palavras** (logo depois das Boas-vindas e antes do Plano de voo): o telão mostra **a nuvem, já
   com tudo o que chegou**, com a pergunta como título. Quem ainda não respondeu vê a pergunta de novo e a nuvem **vai
   crescendo ao vivo**; quem já respondeu vê a nuvem também no celular.
4. **Depois desse passo** as respostas fecham: quem chega atrasado vai direto para o que está no ar.

Respostas curtas entram inteiras na nuvem; frases são quebradas em palavras (sem os conectivos). As perguntas são
editáveis em português e espanhol (celulares) e em inglês (telão) em **Preparar → Agenda e cenas → ☁️ Nuvem de palavras**.
Quem já respondeu **não vê o formulário de novo**, mesmo entrando por outro celular: a resposta fica ligada à pessoa no
servidor. No passo do Check-in e no da Nuvem, o Doc vê quem respondeu o quê, **remove** alguma resposta que não deva
aparecer ou apaga todas; a extração fica em 📊 Dados → Nuvem de palavras (só a senha mestra).

## 📝 Feedback no encerramento

No último passo do roteiro (**Encerramento**), os celulares mostram um mini formulário, no idioma da pessoa: **nota de 1
a 5** ("Como foi o Townhall para você?"), **"Do que você mais gostou?"** e **"O que podemos fazer melhor na próxima?"**
(as duas perguntas de texto são obrigatórias). Vale uma resposta por pessoa (dá para trocar) e ela vai **sempre com o nome** de quem
respondeu (não há opção de enviar sem nome). O telão chama para o celular e mostra quantas pessoas já responderam, acima
dos créditos. No painel, o passo mostra a nota média, a distribuição das notas e os comentários; tudo sai em 📊 Dados →
Feedback (só a senha mestra).

## 🚨 Alerta de volta do intervalo

Quando o cronômetro do intervalo **zera**, o app chama todo mundo de volta com um "alerta de emergência" no estilo dos
alertas da defesa civil:

- no **telão**: tela cheia, faixas amarelas e pretas, "BACK TO YOUR SEATS" e a sirene de duas notas (toca se o som do
  telão já foi liberado com um clique);
- nos **celulares**: um cartão de alerta por cima do app, com o mesmo toque e vibração; sai com "OK · I'm on my way".

O alerta some quando o Doc clica em **🔕 Silenciar o alerta** ou avança no roteiro. Também dá para disparar na mão
(**🚨 Chamar todo mundo de volta agora**) e repetir. Os textos ficam em Preparar → Agenda e cenas → ☕ Intervalo.

> **Limite honesto:** o alerta aparece no celular de quem está com o **app aberto na tela**. Uma página da web não
> consegue acordar um celular bloqueado no bolso (isso exigiria um aplicativo instalado com notificações). Por isso o
> telão com a sirene é o chamado principal; peça para o pessoal deixar o app aberto durante o intervalo.

## 🔌 Login que não se perde

- O login fica guardado no aparelho (armazenamento do navegador e, de reserva, um cookie de 30 dias). Apagar a tela, fechar a
  aba ou trocar de app não tira ninguém do evento.
- Quando o celular volta (tela acesa, aba de volta, rede de volta), a conexão é refeita na hora e a tela mostra o que está no
  ar. Se o WebSocket não responder, o estado vem por HTTP; de tempos em tempos o app confere se está em dia.
- **Versão nova publicada**: os celulares abertos recarregam sozinhos (sem atrapalhar quem está digitando) e continuam logados.
- **Servidor reiniciado sem banco** (plano gratuito do Render): o celular percebe que o servidor "esqueceu todo mundo" e refaz
  o próprio check-in sozinho, com o mesmo nome, e reenvia as respostas da nuvem de palavras. Duplas, votos e respostas do evento, porém, se
  perdem: para o dia do evento use o plano Starter com um disco em `/app/data` (veja "Colocar no ar").
- Se foi o apresentador que encerrou o check-in (ou reiniciou os check-ins), a pessoa volta para a tela de login.

## 📱 Dinâmicas no celular

Conexões e Sucesso acontecem no app. Enquanto o celular é necessário, o telão mostra um **selo animado no
canto** (um celular vibrando, com ondas, e "NO CELULAR · EN TU CELULAR"): ele entra grande logo depois da transição do
bloco, assenta no canto e de tempos em tempos dá uma chamada. Não cobre a cena nem ocupa a tela inteira. No celular, a dinâmica abre com o aviso "esta
dinâmica acontece aqui, no seu celular". No plano de voo e no roteiro do painel, 📱 marca o que acontece no celular
(as dinâmicas, a nuvem de palavras e o feedback do encerramento).

## 🎬 Roteiro em 4 atos e as cenas do deck

O roteiro padrão segue a agenda do deck `CDIO_HC_BPC_Townhall_2026_BTTF_v18` (14:00 às 16:30, 150 minutos).
Todo o conteúdo do deck está no app, **em inglês (os textos originais do deck)** e com o visual do app; **Conexões
e Sucesso continuam em português**. O "Manifesto 2027" é o próprio bloco **Sucesso**: um passo só no roteiro e um item só na agenda.

| Ato | Passo do roteiro | O que é |
|---|---|---|
| I · Reconectar | 🚪 Chegada · Check-in 📱 | QR do app e o carro carregando a cada check-in; no celular: idioma, nome e a pergunta da nuvem de palavras |
| | 🎬 Vídeo de abertura | o vídeo que abre o evento, em tela cheia (veja abaixo) |
| | ☁️ Nuvem de palavras 📱 | o telão mostra a nuvem com as respostas dadas no check-in e recebe novas respostas enquanto está no ar |
| | 👋 Boas-vindas e jornada | "Close 2026 with pride. Leave with a clear 2027 destination." e os nomes de quem fala |
| | 🗺️ Plano de voo | a sequência do dia em 4 atos. No telão, um destaque suave passeia pelos itens |
| | ⚡ Conexões 📱 | bloco interativo (em português/espanhol) |
| II · Rebobinar 2026 | 📅 Jornada 2026 · capa do bloco | o nome do bloco e quem conduz (Claudia Meira e Fermín Grandas), com a DeLorean na estrada |
| | 🧭 Estratégia 2026 | o **plano estratégico LATAM GDT 2026** no visual do filme: o destino (Desire at Scale), os três motores (Growth, Operational Effectiveness, Net Productivity) e a estrada (Governance & Culture) |
| | 🚗 Jornada 2026 · dezembro a janeiro | o **almanaque** (bloco v5): 12 meses, 93 itens em 5 departamentos (Customer Development, Data, Supply Chain, Customer Operations e Consumer), 73 entregas, €51,0M, **de dezembro para janeiro** (a DeLorean vai de ré), e o ano em uma página por departamento (o Consumer com os indicadores das 6 frentes) |
| | 🤖 How AI Helped Us | Quatro paradas na trilha da DeLorean: The Question → Our AI Journey (com o **AI Framework**) → Daily Habit → AI in Action. Os casos aparecem na ordem AURA, Community AI, Radar OMO e Da Raiz ao Share. |
| | 📊 UniVoice 2026 CDIO++ LATAM | capa com Luciano Barbosa. Use **Mostrar resultados** ou o passador para exibir os avanços, as prioridades e os resultados de Tools & Technology |
| III · Reconhecer | 🏆 Reconhecimento 2026 | abertura → **Prêmios Torre do Relógio** → cerimônia de cada prêmio (dois vencedores) → Hall da Fama → **The Hoverboard Award** (estagiários) → **recado dos stakeholders** (vídeos) |
| | ☕ Intervalo | cronômetro de 15 min no telão e nos celulares; a música entra; no fim, o **alerta de volta** |
| IV · Avançar para 2027 | 🚀 Sucesso · capa do bloco | "Back to Success": só o título e quem apresenta, com a transição do filme |
| | 🗺️ Sucesso · roteiro da viagem | o **slide 2** do deck, em inglês: "The journey plan", com as 5 paradas (Define, Look Back, Share, Look Ahead, Reflect) e quem conduz (entra direto) |
| | 🚀 Sucesso 01 a 04 📱 | bloco interativo: as quatro dinâmicas, do jeito que já eram |
| | 🏁 Sucesso · encerramento 📱 | fecha a dinâmica 4 e a apresentação: **slide 7** ("De volta ao presente") → **slide 8** ("Your future hasn't been written yet") → **vídeo de abertura** → **nuvem** com as respostas da pergunta 4, até o apresentador avançar → **vídeo de encerramento**; quando ele acaba, o roteiro vai sozinho para a **Visão 2027** |
| | 🔭 Visão 2027 · Estratégia | a **capa do bloco** (nome e quem conduz) e, em seguida, a **Estratégia CDIO LATAM 2027** em **tela cheia**, interativa (arquivo original, sem alterações) |
| | 🤝 Encerramento · Claudia, Fermín e Resck | só a **capa** do capítulo que fecha o townhall: o nome, quem conduz e a frase **"Let's keep going back to the future together."** |
| | 🏎️ 88 MPH · Encerramento | saiu do roteiro padrão (continua disponível em Preparar → Roteiro): o velocímetro vai a 88 (telão e celulares) e "Bem-vindos a 2027" |
| | 🏁 Créditos 📱 | **dentro do DeLorean** (`public/cabine.js`): a porta abre, o painel liga, a **tela multimídia** sobe do console e, aos 88 MPH, toca o vídeo **Wrapped** (`public/videos/wrapped.mp4`, em loop); os créditos e o elenco (todos os nomes do check-in) rolam no holograma ao lado e as frases finais passam no canto; nos celulares, o **formulário de feedback** |

**Quem conduz cada bloco.** O telão mostra o nome e a foto de perfil de quem conduz (placas como as das boas-vindas):
Conexões (tela de preparação), Jornada 2026, Reconhecimento (abertura), Visão 2027 e
Sucesso (linha de cima). Nos celulares, as fotos aparecem nas telas de "olhe para o telão". Os nomes ficam em
**Preparar → Agenda e cenas → 🎙️ Quem conduz cada bloco**, um por linha, escritos como na lista de pessoas (é pelo
nome que a foto é encontrada). Nas Conexões há também a **participação especial**: uma placa dourada, abaixo de quem
conduz, para quem ajudou a organizar e merece o crédito mesmo sem estar na sala (nome e frase editáveis no mesmo lugar).

Como conduzir cada cena (no **Ao vivo**, um botão principal por vez):

- **Vídeo de abertura:** o vídeo já vem com o app (`public/videos/abertura.mp4`, a montagem v11) e o telão o toca pelo site.
  Para trocar, informe outro endereço em Preparar → Agenda e cenas → Vídeo de abertura, ou deixe o endereço vazio e
  **arraste o arquivo do vídeo para a tela do telão** (ou clique na tela do telão para escolher o arquivo): ele fica
  **guardado no navegador do telão** (use no dia o mesmo computador e navegador). O painel mostra "✔ vídeo carregado no telão". Por
  padrão o vídeo começa quando o passo entra no ar; os botões são `▶ Tocar`, `⏸ Pausar`, `↺ Tocar do começo` e
  `⏹ Encerrar`. Quando o vídeo chega ao fim, o roteiro vai **direto para a ☁️ Nuvem de palavras** (o telão do Doc avisa o fim; `⏹ Encerrar` não avança). O vídeo toca com som
  depois de um clique na tela do telão (o mesmo que libera o som). Também dá para informar um endereço direto do arquivo
  (.mp4/.webm) em Preparar → Agenda e cenas → Vídeo de abertura.
- **How AI Helped Us.** O botão principal percorre os cinco slides (incluindo Value Creation, com a foto e o nome de quem fez cada projeto), o AI Framework e os casos de AI in Action. Cada vídeo abre em tela grande e, ao terminar, o telão volta aos cartões com os indicadores. O painel marca o caso como visto e oferece o próximo. Configure os links em Preparar → Agenda e cenas → How AI Helped Us, ou arraste o vídeo para o cartão no telão. As notas de apresentação aparecem no painel.
  - **Da Raiz ao Share.** Abra o caso para exibir a foto já incluída no app. Clique em **Encerrar apresentação** para voltar aos indicadores. O botão **Trocar foto** fica em **Preparar → Agenda e cenas → How AI Helped Us**.
- **Nuvem de palavras:** ao entrar no ar, o telão já mostra tudo o que foi respondido desde o login e quem ainda não respondeu recebe a pergunta.
- **Estratégia 2026:** o plano inteiro aparece de uma vez; os botões `1 · Desire at Scale` … `5 · Governance & Culture`
  (ou `Destacar a próxima parte →`) deixam uma parte em destaque e apagam as outras. O conteúdo (inclusive os líderes, com
  foto) é editável em Preparar → Agenda e cenas → 🧭 Estratégia 2026. Ela vem **depois da capa da Jornada 2026** e entra
  direto; ao avançar, o almanaque de dezembro a janeiro também entra direto.
- **Visão 2027:** o passo entra com a transição e mostra a **capa**. `🔭 Abrir a estratégia em tela cheia` troca a capa
  pela página da estratégia ocupando a tela inteira (sem moldura, sem relógio); `← Voltar para a capa do bloco` desfaz.
- **Intervalo:** além do cronômetro, `🚨 Chamar todo mundo de volta agora` e `🔕 Silenciar o alerta`.
- **Sucesso · encerramento:** `Slide 8 →` → `🎬 Tocar o vídeo de abertura` → nuvem com as respostas da pergunta 4
  (Look Ahead). Clique em `🎬 Vídeo de encerramento agora` ou use o passador quando quiser avançar. Quando o segundo vídeo termina, o roteiro segue sozinho para a Visão 2027.
  - Durante os vídeos, use `⏸ Pausar o vídeo` e `▶ Continuar o vídeo`. O passador pede **dois toques** para pular um vídeo.
  - Os botões também permitem voltar uma fase, tocar de novo e escolher qualquer fase na barra de detalhes do topo.
  - Deixe o telão aberto desde a capa do Sucesso. Ele prepara uma cópia local da abertura. Nos slides 7 e 8, o painel mostra
    **✓ Vídeo de abertura pronto para tocar localmente no telão** quando todos os telões conectados já têm o arquivo completo.
    A preparação vale para o MP4 servido pelo próprio app, até 128 MiB. Links externos tocam pela rede.
  - Os vídeos já estão no app (`public/videos/sucesso-abertura.mp4` e `sucesso-encerramento.mp4`) e tocam em tela cheia,
    abaixando a música. Como os outros vídeos, tocam com som depois de **um clique na tela do telão**. Para trocar por outro
    arquivo, cole o endereço em Preparar → Agenda e cenas → Sucesso · encerramento. Lá também ficam os textos dos slides e o título da nuvem.
  - A equipe (senha das dinâmicas) também conduz o roteiro da viagem e o encerramento, mas não muda o conteúdo.

- **Jornada 2026.** Ao entrar no almanaque, a DeLorean vai de **dezembro** a **janeiro** automaticamente, um mês a cada
  3,2 s. Depois de janeiro, abre o ano em
  uma página. Dá para clicar direto em um mês, ir mês a mês e esconder/mostrar departamentos e tipos (Mais opções). A **capa do
  bloco** (o nome, quem conduz e a DeLorean 3D na estrada) é um passo próprio do roteiro, antes da Estratégia 2026; por
  isso o almanaque já abre em dezembro e não repete as placas de quem conduz. Na linha do tempo, quem anda de mês em mês é o **modelo 3D de verdade**
  (de frente para o futuro, andando de ré, com as rodas girando para trás e o rastro de fogo a cada mês). O céu e a estrada continuam rodando no fundo em todas as cenas.
- **Reconhecimento 2026:** `Abrir os Prêmios` → para cada prêmio: `🃏 Mostrar as cartas dos indicados` →
  `🃏 Virar a carta do vencedor` → `🃏 Próximo vencedor` → `🃏 Virar…`. O bloco é o do HTML `reconhecimento-2026`:
  **dois vencedores por prêmio**, um sorteio para cada. Os indicados aparecem como **cartas viradas, sem nome** (no telão e
  nos celulares, "4 indicados · em segredo"); na revelação o holofote passa pelas cartas, para na do vencedor, o raio cai,
  **o vídeo do vencedor** toca em tela cheia (com o nome no canto) e, quando ele acaba, **a carta vira** com o bonequinho
  de corpo inteiro; depois entra o cartaz grande. No 2º sorteio a carta do 1º vencedor continua à mostra.
  O ▶ do passador no telão faz o raio cair já no sorteio e, na revelação, vai do vídeo para a carta e dela para o cartaz;
  no painel, o mesmo pelos botões `⚡ O raio cai já` e `⏭ Pular`. Não há mais a etapa dos aplausos.
  Os vencedores são definidos antes (Preparar → Agenda e cenas: as cartas, os vencedores na ordem da revelação, o
  bonequinho em `public/img/reconhecimento/` e o vídeo em `public/videos/reconhecimento/`) e só o Painel do Doc vê os
  nomes: os aparelhos recebem só quantos são os indicados e, na revelação, apenas o vencedor da vez.
  - **The Hoverboard Award** (depois do Hall da Fama, antes dos stakeholders): a capa do prêmio dos estagiários →
    o vídeo da turma (quando acaba, segue sozinho) → cada estagiário chega grande e desce para o hoverboard dele →
    a turma toda. Textos, vídeo e a lista (nome | foto) em Agenda e cenas → Reconhecimento.
  - **Recado dos stakeholders** (o fim do bloco, depois dos estagiários): uma carta no telão para cada stakeholder (hoje são cinco; cabem até seis),
    com a foto, o nome, o cargo e a área (Gustavo Niemxeski · Director · Tax Reform, Betania Gattai · Manager · Consumer SAC,
    Renato Shayeb · Director · Logistics, Gabriela Umada · Manager · CMI
    e Marcos Alves · Manager · Ecommerce;
    as fotos ficam em `public/img/stakeholders/`).
    Funciona como os casos do How AI Helped Us: `▶ Abrir vídeo` (ou clicar na carta no telão) toca o vídeo em tela
    cheia; quando ele acaba, a carta fecha e fica marcada como vista. Dá para pausar, terminar ou fechar pelo painel.
    Os vídeos ficam em `public/videos/stakeholder-*.mp4`; os nomes, cargos, áreas e links ficam em Agenda e cenas →
    Reconhecimento. Um arquivo arrastado para a carta no telão fica guardado nele e tem preferência sobre o link.
  - O tributo saiu do bloco.
- **Intervalo:** `▶ Iniciar intervalo`, pausar, ±1 min. O cronômetro segue contando se outro passo for mostrado.
- **Visão 2027 · Estratégia:** a página é clicada **direto na tela do telão** (filtros, pilares). Por padrão ela abre
  no mapa da estratégia, como no deck; há uma opção para começar pela abertura em vídeo da própria página.
- **88 MPH:** `🏎️ Acelerar até 2027`.
- **Encerramento (Claudia, Fermín e Resck):** é só a capa; o passador segue para os créditos. A frase e os nomes ficam em Agenda e cenas.
- **Créditos no DeLorean:** o vídeo da tela multimídia é um endereço em Agenda e cenas → 🏁 Créditos (padrão: `/videos/wrapped.mp4`; vazio = só a tela ligada). Um clique na tela multimídia pausa e continua o vídeo. Enquanto ele toca, a música do Spotify fica baixa.

**Preparar → Agenda e cenas** permite editar os itens da agenda, os textos, os itens do almanaque
(`mês | tipo | departamento | sub-categoria do Consumer | benefício | não soma (RV/EX) | DATE TBC | texto`) e os indicadores do Consumer (`sub-categoria | valor | rótulo`), prêmios (indicados, vencedor, citação), créditos.
`*Asteriscos*` marcam palavras em destaque. Cada seção tem "Restaurar o conteúdo original".

### 🎤 Aplausos carregam o Flux Capacitor (guardado de lado)

> Desde as cartas viradas, a cerimônia vai direto para a revelação, sem aplausos (padrão "Nada" em Preparar → Agenda e
> cenas → Reconhecimento → "Antes de virar a carta…"). Se um dia quiserem a carga de volta, escolha ali os aplausos, os
> toques nos celulares ou os dois; aí vale o que está descrito abaixo.

Na cerimônia de cada prêmio, quem ouve a sala é o **microfone do aparelho em que o Painel do Doc está aberto**
(computador ou celular). Para quem apresenta é **um clique só, uma única vez**:

1. **Liberar o microfone.** No topo do painel há sempre o botão `🎤 liberar microfone` (também em Preparar → Testes
   e no próprio passo Reconhecimento). Clique nele; o navegador pergunta se o site pode usar o microfone: clique em **Permitir**. Precisa de https
   (o endereço do Render serve) e o Chrome/Edge guardam a resposta, então ele não pergunta de novo.
2. **Depois é automático.** O microfone liga sozinho quando o Reconhecimento entra no ar e desliga quando ele sai;
   um aviso "🎤 ouvindo" aparece no topo do painel. Se ainda não tiver sido liberado, o botão principal vira
   `🎤 Liberar o microfone e carregar o Flux Capacitor` e faz as duas coisas no mesmo clique.
3. **Sem calibrar.** O painel descobre sozinho o "silêncio da sala"; acima dele, quanto mais alto, mais rápido a carga
   anda (aplauso forte enche em uns 7 segundos; fala normal carrega devagar; silêncio faz a carga escorrer). Se o
   microfone for fraco ou estiver longe, depois de 5 segundos de carga a régua se ajusta ao barulho mais alto que a
   sala fez, para a cerimônia não empacar. Sensibilidade e "Calibrar com uma salva de palmas" ficam em
   "Ajuste fino (opcional)".

Se o navegador bloquear, o painel abre uma explicação com o caminho para liberar (ícone à esquerda do endereço →
Microfone → Permitir) e o plano B sem microfone (`+15% de carga` ou o modo "toques nos celulares").

O som **não é gravado nem enviado**: só o volume é medido no próprio navegador. No telão, a faixa "FAÇAM BARULHO!"
ganha um medidor de aplausos; nos celulares aparece "aplaudam!". O painel mantém `+15%` e `Raio agora` de reserva.
Em Preparar → Agenda e cenas → Reconhecimento dá para escolher como o capacitor carrega: **aplausos**,
**toques no botão ⚡ CARREGAR dos celulares** (em média, 6 toques por pessoa enchem) ou **os dois**.

Onde o deck dizia uma coisa no slide e outra na agenda, vale a **agenda** (ela é a versão atualizada): intervalo de
15 min (o slide dizia 10) e o Intervalo dentro do Ato III. As notas para quem apresenta ("use apenas destaques
selecionados…", "to confirm") aparecem só no painel, não no telão.

O código está em `server/cenas.js` (conteúdo, estado e comandos), `public/cenas.js` e `public/cenas.css` (telão).
A estratégia é `public/estrategia-2027.html`, cópia byte a byte do arquivo enviado (o teste confere o SHA-256).

## ⚡ Conexões: tempos e perguntas

- **2 minutos** de conversa em cada viagem e **40 segundos** para a dupla se encontrar (Preparar → Ajustes muda).
- **Quem é a sua dupla:** o celular mostra só a **foto grande** e o **nome** da dupla (sem placa). Para duplas que não se
  conhecem, o botão `📣 Nome gigante` deixa o celular **na horizontal, em tela cheia, com o nome da dupla enorme**
  ("PROCURANDO"), como uma placa de aeroporto: é só levantar o celular. No Android a tela trava na horizontal; no iPhone
  (que não deixa travar) a própria tela gira 90°, então basta deitar o celular. Dá para trocar para o próprio nome
  ("EU SOU") e fechar com `✕ Fechar`. A placa só existe nos 40 segundos do encontro: quando os 2 minutos de conversa
  começam, ela **fecha sozinha** e as perguntas aparecem, com uma **vibração** no celular (no Android; no iPhone, a partir do
  iOS 18, um toque leve).
- Banco de perguntas do **Speed Dating** (PDF da organização): 30 perguntas em três categorias,
  🟢 **Quebra-gelo**, 🟡 **Conexão** e 🔵 **Além do óbvio** (10 em cada).
- As perguntas são **sorteadas**: cada dupla recebe a sua própria ordem, ninguém vê a mesma pergunta duas vezes e as
  duplas começam espalhadas por perguntas diferentes. Dois modos (Preparar → Perguntas):
  - **Uma categoria por viagem** (padrão): viagem 1 sorteia do Quebra-gelo, viagem 2 da Conexão e viagem 3 do Além do
    óbvio; se a dupla passar por todas, entram as das outras categorias.
  - **As três categorias misturadas**: em toda viagem, uma pergunta de cada categoria, em ordem sorteada.
- No celular aparece **só a pergunta** (com o nome da categoria): não há "pergunta 2 de 10" nem quantas faltam.
- **❓ Como funciona o match** (página antes da votação). Depois da 3ª viagem, o Doc abre **❓ Como funciona o match**: o telão
  (em inglês) mostra uma simulação com a cara do app: alguém vota, as outras pessoas votam e o match chega no celular (sem placar de pontos). O celular mostra só três passos curtos e já lista as pessoas
  com quem cada um conversou. A votação só abre quando o Doc escolhe o tempo (1, 2, 3 ou 5 min, ou sem tempo).
- **🗳 Votação por pessoa.** Não é por viagem: cada pessoa ordena **todo mundo com quem conversou**. No trio, as duas
  pessoas entram separadas (ex.: Fulano, Ciclano, Ana e João). Quando o tempo acaba, ou o Doc clica em **⏹ Encerrar a
  votação**, ninguém mais vota; o **🔮 Liberar o match** é sempre do Doc, na hora que ele quiser (dá para reabrir a votação).
- **❓ Como funciona o match?** Um botão no celular (na preparação, na votação e no resultado) abre uma mini página
  com o passo a passo: o sorteio, as conversas, a votação (1º = 3 pontos, 2º = 2, 3º = 1, do 4º em diante 0), como o match é calculado,
  a conexão mútua e um exemplo com empate. Em português ou espanhol, como a pessoa escolheu. Ela fecha sozinha quando a
  fase muda (por exemplo, quando a viagem começa).

### 🎥 Grupo Online (Argentina + Brasil), quem mais ficar online e 🚫 quem fica de fora

- **Grupo Online (10 pessoas garantidas, conversas por vídeo).** 5 da Argentina (Fermin, Estela, Liliana, Horacio, Max)
  × 5 do Brasil (Alexandre Soares, Bruno Theodoro, Carol Pasqualin, Fabio Mariani, Francisco Navarrete), com as duplas
  das 3 viagens definidas pela organização (📌 no painel). Elas só fazem duplas entre si, **exatamente** assim:

  | | Fermin (Sala 1) | Estela (Sala 2) | Liliana (Sala 3) | Horacio (Sala 4) | Max (Sala 5) |
  |---|---|---|---|---|---|
  | 🥇 Viagem 1 | Alexandre Soares | Bruno Theodoro | Carol Pasqualin | Fabio Mariani | Francisco Navarrete |
  | 🥈 Viagem 2 | Bruno Theodoro | Fabio Mariani | Alexandre Soares | Francisco Navarrete | Carol Pasqualin |
  | 🥉 Viagem 3 | Fabio Mariani | Alexandre Soares | Francisco Navarrete | Carol Pasqualin | Bruno Theodoro |

- **A Argentina nunca faz dupla entre si.** Cada pessoa da Argentina só conversa com quem está online do Brasil. Isso
  vale em qualquer situação: nem quando alguém falta o app junta duas pessoas da Argentina.
- **🎥 Colinha das salinhas, de qualquer passo.** O botão **🎥 Salinhas** no topo do painel abre a colinha sem colocar as
  Conexões no ar (ex.: durante a agenda). Com o check-in começado, ela é calculada com quem fez check-in e é exatamente o
  que o sorteio vai dar (o sorteio do grupo online é repetível), atualizando a cada check-in. Mostra quantos estão a bordo,
  quem falta, quem do grupo online ainda não fez check-in (com o botão `✔ check-in manual`, para quem está na chamada mas
  não entrou no app) e o reforço do presencial (🔁). Se alguém da Argentina não vier, as salas são renumeradas sem buraco
  (ex.: sem a Liliana, Sala 1 Fermin, 2 Estela, 3 Horacio, 4 Max) e quem faria dupla com ela entra como terceira pessoa
  na sala de outra pessoa da Argentina. Se alguém sair no meio do evento, os números não mudam (a sala dela fica vazia).
- **🧪 Cenários de 5, 4 e 3 salas (para montar as salas do Teams antes do bloco).** Na colinha (🎥 Salinhas), as abas
  `Agora`, `5 salas`, `4 salas · sem …`, `3 salas · sem … e …` e `✏️ Outro cenário`. Cada cenário é exatamente o que o
  sorteio daria se, do grupo online, viessem aquelas pessoas (testado: cenário = sorteio). O plano B de 4 salas é sempre
  sem a Liliana; o de 3 tira também quem da Argentina ainda não fez check-in (ou, com todos a bordo, o último da lista). Quem está online a
  mais (🌐, fora dos 10) entra nas salinhas da Argentina (e, se passar de 2 por sala, ganha sala própria) e já aparece nas salinhas de cada cenário. Em `✏️ Outro cenário`, marque quem vem (✔) e quem não
  vem (✖) do grupo online. Cada aba tem `📋 Copiar este cenário`. Nada disso muda as duplas nem o telão.
- **🌐 Quem está online** (na colinha ou no passo Conexões): marque quem participa de fora, pela chamada; quem não está
  marcado é presencial. A Argentina e o Francisco já vêm marcados como online; o resto a organização define.
- **↩ Se faltar alguém da Argentina:** sobra gente do Brasil no grupo online. Em vez de virar trio, quem está na lista
  `↩ Se faltar alguém da Argentina` (na ordem; já vem com o **Alexandre Soares**) sai do online e faz as duplas no
  presencial, só o necessário (faltou 1, volta 1), e a Argentina segue em duplas. Ex.: sem a Liliana, 4 salas em dupla e o
  Alexandre no presencial. A colinha avisa quem voltou para o presencial. Para os casos pequenos, o app testa todas as
  combinações e fica com a que não repete ninguém e mantém o máximo das duplas definidas.
- **Faltas já conhecidas:** Jesus Regajo vem marcado como ausente (não faz check-in e fica fora de tudo; Preparar →
  Pessoas → `reativar` desfaz).
- **🎥 Salinhas.** Cada pessoa da Argentina tem a sua salinha fixa nas 3 viagens (Sala 1 = Fermin, …, Sala 5 = Max) e
  quem está online do Brasil troca de sala a cada viagem. O quadro **🎥 Salinhas do grupo Online** fica no passo
  Conexões do painel (mesmo antes de ir ao ar): antes do sorteio é a prévia com a lista toda; depois do sorteio
  (`⚡ Sortear as duplas agora (sem começar)` ou `▶ Iniciar viagens`), as salinhas de verdade. `📋 Copiar as salinhas`
  copia a lista em texto para montar as salas da chamada. O celular de cada pessoa do grupo mostra **🎥 SALINHA N**.
- **🌐 Mais alguém online** (Conexões → `🌐 Quem está online` → Editar): a pessoa entra no grupo Online, numa
  salinha da Argentina (como terceira pessoa), com uma pessoa diferente da Argentina a cada viagem. As duplas definidas
  continuam as mesmas. Se alguém do Brasil faltar, quem está a mais online cobre a falta. Marque **antes** do sorteio
  (se já sorteou, sorteie de novo; se as viagens já começaram, recalcule as que faltam).
- **A Argentina nunca fica sem dupla.** Se alguém do Brasil do grupo Online faltar (não fez check-in ou foi marcado
  ausente) e não houver ninguém a mais online para cobrir, o app puxa gente do presencial para o online (🔁 reforço), só o
  necessário: primeiro as **reservas**, na ordem (Conexões → `🔁 Escolher reservas`; marque na ordem 1º, 2º, …), e depois
  quem tem mais afinidade com a Argentina, sem desmontar as regras do presencial. O quadro das salinhas mostra quem é
  reforço (🔁) e o celular dessa pessoa avisa que ela vai para a chamada de vídeo, com a salinha de cada viagem. Se alguém
  for embora no meio do evento, marque como ausente e recalcule as viagens que faltam: quem já era reforço continua e o
  app puxa mais alguém se precisar. Para nunca repetir ninguém, uma dupla definida pode mudar, mas só quando alguém do grupo
  Online faltou. Com todo mundo presente, as duplas são exatamente as definidas.
- **Muita gente a mais online** (mais de 2 do Brasil por pessoa da Argentina presente): as salinhas da Argentina passam a
  ter 4 pessoas e, se ainda sobrar gente, 2 pessoas do Brasil formam uma sala sem a Argentina.
- **🚫 Quem não participa:** Nicolas Kuhnast, Douglas Hamasaki e Mayara Gomes já vêm na lista
  `🚫 Não participam deste bloco` das Conexões: fazem o login, mas ficam fora das duplas e da votação. `Editar` muda a lista.
- Quem faltar no grupo geral (presencial) simplesmente não entra no sorteio: o app só usa quem fez check-in.
- Outros grupos à parte: `＋ Grupo à parte` (só fazem duplas entre si; com 6 pessoas, ninguém repete dupla).

### 📝 Questionário (afinidade) e 👀 prévia das duplas

- As respostas do questionário **"Conexões · CDIO HC & BPC LATAM"** (39 respostas) vêm com o app num pacote
  **criptografado** (`server/seed/respostas.enc`; o repositório é público). O servidor abre com a variável de ambiente
  **`RESPOSTAS_KEY`** (no Render: Environment). Sem a chave, o app funciona igual, só sem a afinidade (o log avisa).
  Também dá para colar a planilha em Preparar → Pessoas → `📝 Importar forms` (o que for importado ali vale mais).
- **Como as respostas são usadas:** para cada par, o app compara as respostas (opções em comum ÷ opções dos dois, por
  pergunta; "Gosto de variar", "Depende…" e "Não tenho preferência" combinam pela metade com qualquer resposta).
  - **No sorteio:** as regras vêm primeiro (área ≠, WL ≠, nunca com o próprio gestor, nunca repetir dupla); entre as
    combinações que cumprem as regras, o app escolhe a com **mais interesses em comum**. Quem não respondeu entra com
    uma afinidade neutra. O painel mostra a afinidade de cada dupla (💬 %).
  - **No match:** a afinidade **não decide** o match. Os pontos da votação decidem; depois, quem te colocou mais alto;
    só se ainda empatar (ex.: ninguém votou), vence quem tem mais interesses em comum (no lugar da sorte).
- **👀 Prévia das duplas** (Conexões → `👀 Prévia das duplas`): as 3 viagens com a lista toda (com ou sem check-in),
  do jeito que o sorteio faria agora. **📌 Fixar este plano** guarda as duplas do grupo geral: no dia, o sorteio usa o
  plano e só encaixa quem faltar ou chegar fora dele (sem repetir ninguém). `Descartar o plano` volta ao sorteio na hora.
- Para trocar as respostas do pacote: `RESPOSTAS_KEY="a chave" node scripts/respostas-pack.js respostas.tsv`
  (a planilha copiada do Excel e colada num arquivo de texto) e publique o `server/seed/respostas.enc` novo.

## ↺ Reiniciar: tudo ou um bloco

O botão **↺ Reiniciar…** (no "Ao vivo", embaixo do roteiro, e em Preparar → Testes) abre uma janela com as duas formas:

- **Reiniciar tudo:** o roteiro volta para o primeiro passo e todos os blocos voltam ao começo de uma vez. A opção
  **Manter os check-ins** deixa as pessoas a bordo (útil para recomeçar com a sala já cheia).
- **Reiniciar um bloco:** cada bloco do roteiro tem o seu botão, com o que ele tem agora ("9 votos", "viagem 1/3",
  "1 de 4 prêmios revelados"). Só o bloco escolhido volta ao começo; quem já está no começo aparece como "✓ no começo".

| Bloco | O que o reinício apaga |
|---|---|
| Chegada · Check-in | os check-ins de todo mundo (cada pessoa escolhe o nome de novo), as respostas da nuvem de palavras, o feedback e, junto, as Conexões |
| Nuvem de palavras | as respostas da pergunta (cada pessoa responde de novo) |
| How AI Helped Us | volta para o primeiro slide |
| Encerramento | as respostas do formulário de feedback |
| Conexões | duplas, perguntas já vistas, avaliações e conexões calculadas (os check-ins ficam) |
| Sucesso 01 a 04 | as respostas de cada dinâmica, o sorteio e a nuvem revelada |
| Visão 2027 · o Doc | a mensagem do Doc e a cena no telão |
| Vídeo de abertura | volta o vídeo para o começo |
| Estratégia 2026 · Jornada 2026 · Reconhecimento · Intervalo · Visão 2027 · 88 MPH | o destaque, o mês do almanaque, os prêmios revelados, o cronômetro e o alerta, a capa (em vez da estratégia aberta), o velocímetro |
| Roteiro | nada: só volta o telão e os celulares para o primeiro passo |

Dentro de cada passo do "Ao vivo" há também o link **↺ Reiniciar este bloco**.

Reiniciar **não mexe no que foi preparado**: lista de pessoas e fotos, perguntas, roteiro, textos e conteúdo das
cenas. Antes de reiniciar depois do evento, baixe os dados em 📊 Dados. No servidor é um endereço só:
`POST /api/admin/reset` com `scope` (`all`, `checkin`, `connections`, `sucesso`, `sucesso:d1`…, `doc`,
`words`, `feedback`, `cenas`, `cena:<nome>`, `roteiro`). Com a senha das dinâmicas só valem `connections`, `sucesso`,
`sucesso:d1`…, `cena:sucfim` e `doc`.

## 📷 Fotos de perfil

Cada pessoa pode ter uma foto, que aparece no lugar das iniciais: na lista e na confirmação do check-in, na polaroid
de boas-vindas, **na foto grande da dupla das Conexões** (ajuda a achar a pessoa na sala), na avaliação e no resultado;
no telão, em quem fala nas boas-vindas, nos indicados, no vencedor e no Hall da Fama dos prêmios; e no Painel do Doc.
Quem não tem foto continua com as iniciais.

- **Preparar → Pessoas → 📷 Importar fotos**: escolha todas as fotos de uma vez. O **nome de cada arquivo** diz de quem
  é a foto, e não precisa ser o nome exato: valem nome completo, só uma parte, apelido e pequenos erros de digitação
  (`claudia guid.jpg`, `will.jpg`, `monse.jpg`, `caio souza.jpg` para Caio Sousa). O painel mostra o que casou, o que
  ficou sem dono e quem segue sem foto. Um arquivo que serve para duas pessoas (só `felipe.jpg` com dois Felipes) fica
  sem dono, para não errar.
- Na linha de cada pessoa: **📷 foto / trocar foto** e **sem foto**.
- JPG, PNG ou WebP, até 400 KB (o painel reduz as grandes para 320 px). As fotos ficam no banco, junto com os check-ins.
- Nas cenas, a foto vem do nome escrito no conteúdo (ex.: o indicado "Caio Souza"). Em duplas ("Giovana & Lucas")
  aparecem as duas. Nomes que servem para mais de uma pessoa (só "Vinicius") ficam com as iniciais: escreva o sobrenome.
- **As fotos acompanham o app, criptografadas.** O arquivo `server/seed/fotos.enc` é um pacote com as fotos de perfil
  (AES-256-GCM). Ele só abre no servidor que tiver a chave na variável de ambiente **`FOTOS_KEY`** (já configurada no
  serviço do Render). Sempre que o banco começa sem fotos, o que no plano gratuito do Render acontece a cada reinício,
  o app abre o pacote e associa cada foto à pessoa certa. O repositório é **público**: nele ficam só dados cifrados,
  sem rostos nem nomes.
  - Sem a chave (ou com a chave errada) o app funciona normalmente, com as iniciais, e o painel avisa em Preparar → Pessoas.
  - Para rodar no seu computador com as fotos: copie o valor de `FOTOS_KEY` do Render (Environment) e rode
    `FOTOS_KEY="…" npm start`.
  - Para trocar as fotos do pacote: `FOTOS_KEY="…" node scripts/fotos-pack.js <pasta com as fotos>` e envie o novo
    `server/seed/fotos.enc`. Quem for adicionado à lista depois ganha a foto se ela já estiver no pacote.
  - A pasta `server/seed/fotos/` (fotos soltas, sem criptografia) também é lida, mas está no `.gitignore`: fotos soltas
    enviadas para um repositório público ficam visíveis para qualquer pessoa.
- Quem abre o app pelo link vê os nomes e as fotos na tela de check-in (como já acontecia com os nomes).

O código está em `server/fotos.js`; as fotos são servidas em `/api/photo/<id>`.

## 🚀 De Volta para o Sucesso (parte 2 do townhall)

As quatro dinâmicas ao vivo do projeto do Lucas
([`LucasBarbosaMelo/de-volta-para-o-sucesso-townhall`](https://github.com/LucasBarbosaMelo/de-volta-para-o-sucesso-townhall))
rodam **dentro deste mesmo app**, no mesmo servidor e com a mesma senha:

| Dinâmica | Pergunta | Depois de encerrar |
|---|---|---|
| 01 · Antes de Partir | O que você considera um sucesso? | nuvem de palavras |
| 02 · Look Back | Olhando para 2026, o que fez você pensar: "isso foi um sucesso"? | nuvem + sorteio em **2 rodadas**, com **1 min** de fala para cada sorteado |
| 03 · Uso de IA | O que você fez (projeto, agente ou aprendizado) em 2026 com a ajuda da IA? | nuvem + sorteio em **2 rodadas**, com **1 min** de fala para cada sorteado (desafio → IA → impacto) |
| 04 · Look Ahead | O que aconteceu para você dizer: "2027 foi um sucesso"? | nuvem + "Destino: 2027" |

Toda resposta vai com o nome do check-in (não há opção de enviar sem nome). A nuvem de cada dinâmica mostra só as respostas daquela pergunta. No sorteio, o telão e o painel mostram "rodada 1 de 2" / "rodada 2 de 2"; quando o minuto de fala acaba, o botão principal do painel já é o sorteio da rodada seguinte.

- **Um login só.** A pessoa escolhe o nome uma vez, no check-in, e esse nome vale para tudo: nas
  dinâmicas do Sucesso ela responde direto no app, sem digitar o nome de novo. Quem cai e volta no
  meio do evento entra de novo pelo nome e cai no momento atual.
- **Painel do Doc**: cada dinâmica é um passo do roteiro. Ao chegar nela, a pergunta entra no telão
  e nos celulares. O painel permite iniciar, pausar e encerrar o recebimento, **revelar as respostas** das
  perguntas 1 a 3 e **sortear viajantes** com tempo de fala nas dinâmicas 2 e 3. Ao fechar a pergunta 4,
  o botão principal avança para o encerramento, onde as respostas aparecem na nuvem do Look Ahead. Em "Mais opções": ver e
  **baixar as respostas** (.txt/Word), reabrir o recebimento e apagar as respostas.
- **Celulares**: pergunta + campo de resposta (até 50 caracteres) + prazo. Depois do envio, a pessoa vê a
  própria resposta. Quem é sorteado recebe o aviso "É você!" com a resposta e o tempo de fala.
- **Telão**: pergunta + contagem + prazo + o carro 3D carregando a cada resposta (sem QR: todo mundo
  já está no app). **Nenhuma resposta aparece enquanto elas chegam.** Ao encerrar, o carro entra no
  portal. Nas perguntas 1 a 3, a nuvem aparece ao clicar em **Revelar respostas no telão** e some ao
  reabrir o recebimento. A pergunta 4 tem sua nuvem no encerramento. No sorteio: roleta de nomes, resposta, guia e
  cronômetro de fala. Os **textos das respostas só aparecem no telão aberto no navegador logado no
  Painel do Doc** (o topo do painel avisa se o telão está aberto e logado).

**Mesmo visual nos dois:** o motor 3D do painel do Lucas virou `public/delorean3d.js` e a nuvem de
palavras virou `public/nuvem.js`; o carro realista está em `public/delorean-model.js` (Three.js).

O código do Lucas está em [`sucesso/`](sucesso/) (API, banco e testes originais; as páginas originais
dele, o painel 3D `/painel` e o formulário `/participar`, saíram do app); a ponte com este servidor está em `server/sucesso.js`. As respostas ficam em
`data/sucesso.db` (SQLite).

## 🧪 Vídeo do Doc (cena legada)

Na cena legada **Vídeo do Doc**, o Doc chega de 2027, lê tudo o que foi escrito nas quatro dinâmicas e conta o que "viu" no futuro. O roteiro atual segue do encerramento do Sucesso para **Visão 2027 · Estratégia**.

1. **Gerar a mensagem** (no Painel do Doc, no passo Visão 2027; dá para gerar antes de colocar no ar).
   - Com a variável **`ANTHROPIC_API_KEY`** no Render, quem escreve o texto é a IA (Claude). Ela recebe
     **só os textos das respostas, sem os nomes**, e devolve: título, abertura, uma fala por dinâmica,
     3 ou 4 manchetes do jornal de 2027 e o encerramento.
   - Sem a chave (ou se a IA falhar), o app monta o texto com as **palavras mais citadas** em cada dinâmica.
   - **✎ Editar o texto**: você revisa e ajusta tudo antes de ir para o telão.
2. **🎬 Começar a cena no telão**, com linguagem de cinema (barras pretas, granulação, névoa, poeira na
   luz, fundo fora de foco, cortes secos entre planos e legendas embaixo), em partes:
   - **Chegada**: os circuitos de tempo marcam 2027, o carro (plano aberto) carrega até 1,21 GW, três raios,
     e a silhueta do Doc sai da fumaça contra a luz do portal.
   - **Abertura** (plano médio, com título de filme), depois **um capítulo por dinâmica** (cartela "CAPÍTULO 01"
     com as palavras mais citadas e o Doc em close ou plano médio), o **jornal de 2027** (Gazeta do Futuro,
     girando como nos filmes) e o **encerramento** com o "2027" em letras do logo.
   - O Doc é um retrato em estilo graphic novel (`public/doc-retrato.js`), com luz quente de um lado e
     contorno azul-turquesa do outro; pisca, mexe a boca, as sobrancelhas e a mão. Dá para trocar por um
     **retrato feito com IA** (Mais opções → Imagem do Doc; o prompt está no kit do vídeo).
   - O telão **lê o texto em voz alta** (voz em português do navegador do telão, de preferência masculina;
     no Windows, o Microsoft Edge tem as vozes mais naturais, como a "Antonio"). As palavras acendem
     enquanto ele fala, a boca e os braços do Doc mexem, e a música abaixa durante a fala.
   - No painel: pausar/retomar, próxima parte, parte anterior, recomeçar, ou clicar numa parte para ir direto.
3. **📱 Enviar a mensagem para os celulares**: cada pessoa recebe a mensagem completa para ler e guardar.
   Enquanto a cena roda, os celulares mostram "olhe para o telão".
4. **⬇ Baixar o .txt**: a mensagem do Doc, as palavras mais citadas e todas as respostas das quatro dinâmicas (com os nomes).

Em "Mais opções" do passo: ligar/desligar a voz, escolher a voz pelo nome, a velocidade da fala e
**🔈 Testar a voz no telão**. O navegador só libera som e voz depois de um clique na tela do telão.

### 🎞 O Doc em vídeo feito com IA: parado e falando (recomendado)

Para o Doc ter cara de filme de verdade, gere com IA **dois vídeos curtos** do mesmo Doc, com o mesmo
enquadramento e a câmera parada: um **parado** (respirando, piscando, olhando em volta) e um **falando**
(gesticulando). Cole os endereços em Mais opções → "Vídeo do Doc parado" e "Vídeo do Doc falando". O telão
alterna sozinho entre os dois no ritmo da voz ao vivo, com as legendas, e os planos viram enquadramentos
(zoom) do mesmo vídeo. A fala continua vindo das respostas do dia. Os prompts estão no kit do vídeo.
Ferramentas: no computador, o MiniMax H3 do tutorial (ComfyUI) ou o InfiniteTalk; online, Hedra, HeyGen,
Kling ou OmniHuman (confira preços e termos). Alternativa em 3D: Meshy, Tripo, Rodin ou Hunyuan3D geram
um modelo com esqueleto e animações a partir do retrato (a boca não sincroniza com a fala).

### 🎙 O Doc com a boca sincronizada: clipes da fala do dia (opcional, pago à parte)

A fala do Doc só existe no dia (ela sai das respostas das dinâmicas). Para o Doc dizer **esse** texto com a
boca no tempo certo, o servidor pede à API de vídeo do Gemini um clipe por trecho da fala, sempre a partir do
mesmo quadro do vídeo da chegada (`public/videos/doc-quadro.jpg`), com a mesma voz e o mesmo lugar.

- Ligar: crie uma chave da API do Gemini no **Google AI Studio**, com o faturamento ativado (o plano Google AI
  Plus/Pro do app **não** cobre a API), e coloque em **`GEMINI_API_KEY`** no Render. Sem a chave, nada muda.
- No dia: gere a mensagem, revise e, no passo Visão 2027, clique **🎙 Gerar os clipes do Doc falando este
  texto**. O painel mostra antes quantos clipes, quantos segundos e o custo estimado (≈ US$ 0,07 por segundo
  em 720p: uma fala de ~1 minuto e meio fica em torno de US$ 6 a 7; confira o preço atual na página da API).
  São 3 clipes de cada vez; leva alguns minutos. As partes prontas já entram no telão, na ordem da cena.
- O telão toca os clipes um atrás do outro, com o som do próprio clipe e as legendas, e corta o enquadramento
  entre eles. Parte sem clipe (ou clipe que não carregar) usa a voz do navegador e os trechos gerais.
- Editou o texto depois? Os clipes antigos deixam de entrar (a fala mudou): gere de novo. Dá para desligar
  ("Usar os clipes sincronizados no telão"), assistir a cada clipe antes e apagar (cancela a geração).
- Modelo: `gemini-omni-1.2-flash` (o Veo 3.1 saiu da API do Gemini em outubro de 2026). Para trocar, use
  `GEMINI_VIDEO_MODEL`. O formato do pedido fica todo em `requestClip()`, em `server/lipsync.js`.

### 🎙 Abertura e encerramento fixos com a boca sincronizada (Higgsfield / MAGI-2)

Sem pagar a API, dá para ter a boca sincronizada nas duas falas que não dependem das respostas: a abertura e o
encerramento. Gere no site do Higgsfield (modelo MAGI-2, a partir de `public/videos/doc-quadro.jpg`) um vídeo do Doc
dizendo cada texto e, em Mais opções do passo Visão 2027, preencha **Abertura fixa** e **Encerramento fixo**: o texto
(exatamente o que o Doc fala no vídeo) e o endereço do .mp4. A mensagem do dia passa a usar esses textos (telão,
celulares e .txt) e o telão toca o vídeo com o som e a legenda. O meio (as dinâmicas e o jornal) continua gerado no dia,
narrado pela voz do telão com o Doc em vídeo. Vídeo vazio ou que não carregar = voz do telão.

### 🎬 Vídeo do Doc feito com IA (opcional)

Para quem quiser um curta "de cinema" do Doc, gerado no próprio computador com o método do tutorial
*"Não gaste dinheiro com IA: fiz um filme 100% grátis no PC"* (vídeo local + ComfyUI + agente de IA):

- **🎬 Baixar o kit do vídeo do Doc (.txt)** (Mais opções do passo): passo a passo do tutorial, prompts das
  imagens de referência (ficha do Doc igual ao personagem do telão, carro, estrada e o jornal de 2027, na
  paleta do app), o curta de ~1 minuto em segmentos de 6 a 8 s com as falas tiradas da mensagem do Doc, e o
  **briefing** para colar no agente de IA com a skill do tutorial.
- Precisa de placa de vídeo com **12 GB de VRAM ou mais** e cada segmento leva minutos: faça antes do evento
  (chegada genérica) ou, com as respostas do dia, só se houver pelo menos 1 hora até o encerramento.
- Pronto o vídeo, cole o endereço em **Vídeo do Doc**. Ele toca na chegada. Se o vídeo já traz a fala
  completa, marque **"O vídeo já traz a fala completa do Doc"**: depois dele o telão vai direto para o jornal
  de 2027 e o "2027" final, sem repetir a fala. Sem vídeo, a cena ao vivo (Doc animado + voz) faz tudo.

O código está em `server/doc.js` (palavras, IA, roteiro automático, .txt e kit do vídeo), `server/lipsync.js`
(clipes com a boca sincronizada), `public/doc-cena.js` e
`public/doc-cena.css` (a cena no telão) e `public/doc-retrato.js` (o personagem).

## 📊 Dados do evento (extração)

A página **`/dados.html`** (mesma senha do Painel do Doc; botão **📊 Dados** no topo do painel)
reúne o que o evento gerou, um bloco por aba. Cada bloco baixa em **um arquivo Excel (.xlsx)** com uma
aba por tabela, e cada tabela também em .csv. O botão "Tudo em Excel" junta todos os blocos. As abas da nuvem de palavras
e do feedback só aparecem para a senha mestra.

| Aba | O que mostra | Arquivo Excel (abas) |
|---|---|---|
| ⚡ Conexões | as **duplas** de cada viagem, as **perguntas que cada dupla pegou**, o **ranking de cada pessoa** (posição que deu e que recebeu em cada conversa, pontos) e os **matches** (conexão sugerida, pontos, se foi mútua) | `Conexoes.xlsx`: Duplas · Perguntas por dupla · Ranking de cada pessoa · Matches |
| 🚀 Sucesso | **todas as respostas de todas as perguntas** em uma tabela só (pergunta, nome, resposta, hora) | `Sucesso.xlsx`: Respostas |
| ☁️ Nuvem de palavras | o que cada pessoa respondeu e os termos da nuvem (com quantas pessoas) | `Nuvem_de_palavras.xlsx`: Respostas · Termos das nuvens |
| 📝 Feedback | nota média, distribuição das notas e todas as respostas (sem o nome de quem pediu) | `Feedback.xlsx`: Feedback |

No plano gratuito do Render os dados somem quando o servidor reinicia: **baixe os arquivos logo
depois do evento**.

## 🚫 Quem não participa de um bloco (coordenação)

O login serve para marcar presença e para o app saber o nome de cada pessoa. Quem **coordena** um
bloco faz o login como todo mundo, mas pode ficar **de fora daquele bloco**:

- **Conexões:** não entra no sorteio das duplas (ninguém fica sem par por causa dela).
- **Sucesso** (as 4 dinâmicas): não envia respostas.

No celular dessa pessoa aparece "Você está na coordenação". A lista é por bloco e fica no botão
**🚫 Fora deste bloco**, em Preparar → Roteiro (na linha de Conexões e Sucesso) e também
dentro de cada um desses passos no "Ao vivo". Nas Conexões, defina a lista **antes** de iniciar as
viagens (depois do sorteio, é preciso sortear de novo).

## ⏱ Bipes dos cronômetros e 🎬 transições

- **Bipes.** Em todos os cronômetros (encontro, conversa e avaliação das Conexões; recebimento e tempo
  de fala do Sucesso) toca um "pi" quando faltam **30 segundos** e um **a cada
  segundo nos últimos 10** (mais agudo nos 3 finais), além do sinal de tempo esgotado. O som sai do
  telão (ou do painel, se o som estiver nele) e segue o volume do painel. O botão **⏱ Bipes** no topo
  do painel liga e desliga; eles tocam mesmo com "Sem áudio". É preciso um clique na tela do telão
  para o navegador liberar o som (o painel avisa quando falta).
- **Transições.** Ao trocar de bloco, o telão faz o **salto relâmpago** de **1,5 segundo**: o nome do bloco chega em letras
  do logo, o rastro de fogo cruza a tela e o clarão revela a cena nova (que já está montada por baixo). De 3 a 6 s entra a
  versão com circuitos de tempo e velocímetro a 88 MPH; de 7 s para cima, a sequência completa. A duração é ajustável de
  1 a 30 s (de meio em meio segundo) em Preparar → Ajustes. Cada passo do roteiro escolhe se entra **com a transição** ou **direto**
  (Preparar → Roteiro, botão `⚡ transição` / `⏭ direto`). No roteiro padrão a transição fica em: Plano de voo, Conexões,
  a **capa da Jornada 2026**, How AI Helped Us, **Visão 2027** e a **capa do Sucesso**. Entram **direto**: Vídeo de abertura, Boas-vindas,
  Nuvem de palavras, Estratégia 2026 e o almanaque (a transição do bloco já aconteceu na capa), Reconhecimento, Intervalo, as
  quatro dinâmicas do Sucesso e o Doc (a transição do bloco acontece na capa), 88 MPH e Encerramento.
  A transição tem quatro atos, para todo mundo olhar para o telão:
  1. **Programando o destino**: os circuitos de tempo digitam o nome do próximo bloco, letra a letra
     (LAST TIME DEPARTED mostra de onde saímos), com uma fala do filme;
  2. **Carregando o Flux Capacitor**: o mostrador sobe até 1,21 gigawatts;
  3. **Acelerando até 88 milhas por hora**: as linhas correm cada vez mais rápido e a tela treme;
  4. **Chegada**: três raios, rastros de fogo e o nome do bloco em letras do logo ("CONTINUA…" na
     conclusão). A tela nova surge do clarão.

  Nos celulares, durante esse tempo, aparece **"👀 Olhe para o telão"** com o velocímetro subindo até
  88 MPH; a tela nova só entra quando o telão termina (no salto relâmpago, o celular também troca em menos de 1 s).
  Avisos rápidos e "olhos no telão" entram sempre no salto rápido.
  Em Preparar → Ajustes dá para mudar a duração (1 a 30 s) ou
  desligar. No telão, a tecla **Esc** pula a transição. Os sons da transição (teclado, zumbido, motor
  e raios) tocam com a música ligada ou com os Bipes ligados.


### Fonte do logo

O título dos blocos imita o logo do filme (maiúsculas largas e inclinadas, gradiente do
vermelho-alaranjado ao amarelo, contorno azul fino e a seta). Por padrão usa a fonte livre Russo One
inclinada, servida pelo próprio app. Para usar a fonte **"Back to the Future 2002"** (Cyril Bourreau), coloque o arquivo
(`.ttf`, `.otf` ou `.woff2`) na pasta `public/fonts/` do repositório: o app passa a usá-la sozinho no
telão e nos celulares. Ela não vem junto porque a licença de uso precisa ser conferida por quem
organiza o evento.

## 🎤 Blocos do evento, telão calmo e som

- **Blocos de fala** (passos do roteiro): cada um tem **nome, tema e quem fala**, editáveis a qualquer
  momento. Quando o bloco entra no ar, os celulares mostram o nome e o tema dele e o telão entra no
  **modo calmo**: fundo bem mais escuro, sem raios, sem carro passando, só o tema.
- **O fundo roda em loop em todos os blocos**, no telão e nos celulares (o céu e a estrada nunca ficam parados).
  O que muda é só o brilho: mais escuro nas telas calmas e na estratégia 2027, um pouco mais escuro nas cenas com
  texto, e vivo nas dinâmicas, no intervalo e nos 88 MPH.
- **Som** (botões no topo do Painel do Doc, sempre à mão): a música vem só do **🎧 Spotify** (a sua conta, veja abaixo),
  com **🔇 Sem música** para silenciar. São dois volumes separados: **🎧** (a música do Spotify) e **🔊** (os efeitos
  sonoros do telão, altos por padrão). Os efeitos são gerados no navegador (`public/trilha.js`, Web Audio), sem arquivos,
  e tocam em todas as cenas (capas, plano de voo, boas-vindas, slides, revelações, sorteios, prêmios, Conexões e créditos) e em cada raio no carro (o choque quando alguém faz o check-in, as faíscas e a arrancada),
  com ou sem música. Exibir um bloco de fala desliga a música; no intervalo, o Spotify entra (dá para mudar em Config).
  - Os efeitos saem do **computador do telão**; na primeira vez é preciso **clicar uma vez na tela do
    telão** (os navegadores só liberam áudio depois de um gesto). O painel avisa se falta esse clique.
    Em "EFEITOS · telão ⇄" dá para trocar para os efeitos saírem do computador do painel.

## 🎞️ Vídeos: como preparar e onde colocar

Há dois jeitos de um vídeo chegar ao telão:

1. **Arquivo carregado no próprio telão (recomendado para vídeos pesados).** Vale para o vídeo de abertura, o recado dos
   stakeholders do Reconhecimento e os casos do How AI Helped Us: arraste o arquivo para a tela do telão (ou clique e escolha). Ele fica
   guardado no navegador daquele computador, toca sem depender da internet do evento e **não pesa no repositório nem no
   servidor**. Carregue com antecedência, no mesmo computador e navegador do dia, e confira no painel o "✔ vídeo carregado".
2. **Endereço (`/videos/...` ou `https://...`).** O arquivo fica em `public/videos/` (vai junto no deploy) ou em outro
   servidor de arquivos. O telão baixa pela rede na hora de tocar, então depende do Wi-Fi do local.

Antes de colocar um vídeo novo no app, passe por `scripts/preparar-video.sh` (precisa do ffmpeg):

```bash
scripts/preparar-video.sh video-original.mov public/videos/nome-do-video.mp4
```

Ele gera H.264 + AAC em .mp4, no máximo 1080p e 30 qps, com o índice no começo do arquivo (começa a tocar antes de
terminar de baixar). Exportações de editores (ProRes, 4K, bitrate alto) costumam cair bastante de tamanho; os vídeos
que já estão no app já estavam nesse formato.

Limites a lembrar:

- **GitHub recusa arquivos acima de 100 MB** (e avisa acima de 50 MB). Vídeo maior que isso: use o jeito 1.
- Tudo o que está em `public/videos/` entra na imagem do servidor a cada deploy. Hoje são ~115 MB.
- A abertura do Sucesso é copiada inteira para o navegador do telão (até 128 MB), para não travar na hora.
- **Vídeos removidos continuam no histórico do Git.** Para o repositório ficar realmente leve é preciso reescrever o
  histórico (é uma operação à parte, que muda o `main`).

## Como rodar

Requisitos: Node.js 22.13 ou mais novo (usa o SQLite embutido do Node, sem dependências nativas).

```bash
npm install
npm start
```

Abre em `http://localhost:3000`. O banco de dados SQLite fica em `data/townhall.db` (mude com `DATA_DIR` ou `DB_PATH`).

Variáveis de ambiente:

| Variável         | Padrão     | Para quê                                  |
|------------------|------------|-------------------------------------------|
| `PORT`           | `3000`     | porta HTTP                                |
| `ADMIN_PASSWORD` | `doc1985`  | senha mestra: o Painel do Doc completo    |
| `RESPOSTAS_KEY` | (vazio) | abre o pacote com as respostas do questionário das Conexões (`server/seed/respostas.enc`); sem ela, as duplas saem sem a afinidade |
| `DINAMICAS_PASSWORD` | (vazio) | senha das dinâmicas: o painel só com Conexões e Sucesso (`/dinamicas`). Sem ela, só a senha mestra entra |
| `DATA_DIR`       | `./data`   | pasta do banco SQLite                     |
| `FOTOS_KEY`      | (vazio)    | chave que abre o pacote de fotos de perfil (`server/seed/fotos.enc`) |

Testes (algoritmo de duplas + fluxo completo do evento + 100 cenários das Conexões (`scripts/test-cenarios.js`: faltas,
reforço do presencial e reservas, gente a mais online, quem não participa, sorteio refeito no meio do evento e 50 sorteios ao acaso; a Argentina nunca entre
si e sempre com o grupo online; `node scripts/test-cenarios.js --relatorio` mostra as salinhas de cada cenário) + sorteio das perguntas + integração com o Sucesso + cenas do deck + os dois níveis de acesso, o modo confidencial, a nuvem de palavras, o feedback e o alerta do intervalo + testes originais do Lucas):

```bash
npm test
```

### Colocar no ar (Render, grátis)

1. Crie uma conta em https://render.com (pode entrar com o GitHub).
2. No painel: **New → Web Service → Public Git Repository** e cole
   `https://github.com/nick-kuh/app-back-to-future-townhall`.
3. Escolha a branch (`claude/nice-ptolemy-l4hnfq` ou `main`), Runtime **Docker**, plano **Free**,
   região **Virginia** e adicione as variáveis de ambiente `ADMIN_PASSWORD` (a senha mestra) e `DINAMICAS_PASSWORD`
   (a senha da equipe das dinâmicas).
4. **Create Web Service**. Em 2 a 3 minutos o app fica em `https://NOME.onrender.com`
   (app dos viajantes na raiz, painel em `/admin.html`). Cada novo push na branch republica sozinho.

Se o arquivo `render.yaml` estiver na branch padrão do repositório, o botão abaixo faz tudo isso em um clique:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nick-kuh/app-back-to-future-townhall)

Para o dia do evento: no plano Free o serviço hiberna após 15 min sem acesso (o primeiro acesso demora
~1 min) e o banco zera quando ele reinicia (todo mundo refaz o check-in). Suba para o plano **Starter**
e, opcionalmente, adicione um **disco** de 1 GB montado em `/app/data` para o banco persistir.

Outras opções: qualquer host com Node 22+ ou Docker (Railway, Fly.io, Cloud Run, VPS) usando o `Dockerfile`;
ou um notebook na própria sala (`npm start` + `http://IP-DO-NOTEBOOK:3000`, se o Wi-Fi permitir acesso
entre dispositivos). O servidor usa WebSocket (Socket.IO) para avisar os celulares em tempo real.

## Páginas

| Página | Para quem | O que mostra |
|---|---|---|
| `/` | viajantes (celular) | check-in pelo nome (a busca acha pelo começo do nome ou de um sobrenome: "ni" traz Nicolas, não Vinicius), blocos, viagens, avaliação, resultado |
| `/telao.html` | projetor | QR do check-in, circuitos de tempo, cronômetros gigantes, 88 MPH, avaliação, conexões, créditos; modo "só o logo" para servir de fundo |
| `/admin.html` | apresentador (notebook) | Painel do Doc: roteiro do evento (Ao vivo) e preparação (senha mestra) |
| `/dinamicas` | equipe das dinâmicas | o mesmo painel, só com Conexões e Sucesso (senha das dinâmicas) |
| `/dados.html` | apresentador | Extração de dados: Conexões e Sucesso (e, com a senha mestra, nuvem e feedback) em tabelas, com download em .csv |

Os viajantes nunca veem área, WL ou time uns dos outros: esses dados ficam só no painel, para o sorteio.

### 🎧 Spotify

Para a música do evento ser a que você escolher **no seu Spotify**. O painel mostra o que está tocando, dá
play/pausa/próxima, troca o aparelho, abre as suas playlists e busca músicas.

Preparação (uma vez, uns 5 minutos; o passo a passo também está em Preparar → Ajustes → Spotify):

1. Em [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard), entre com a sua conta e clique em
   **Create app**. O Spotify exige que o dono do app tenha **conta Premium**.
2. Em **Redirect URIs**, cadastre o endereço do painel: `https://SEU-ENDERECO/admin.html` (o Ajustes mostra o endereço
   exato, com botão de copiar). Tem de ser **https** (ou `http://127.0.0.1:PORTA` em testes; `localhost` não é aceito).
3. Marque **Web API** e **Web Playback SDK**.
4. Copie o **Client ID**, cole em Preparar → Ajustes → Spotify, salve e clique em **Conectar ao Spotify**.
5. Se quem vai conectar não for o dono do app, o dono inclui a pessoa em **User Management** (até 5 pessoas).

No evento:

- Escolha a música no aplicativo do Spotify (celular ou computador) ou na janela do Spotify do painel (o botão com o
  nome da música, na barra de som): playlists, busca e "▶" para tocar.
- **🎧 Spotify** na barra de som: a trilha do app se cala e o Spotify toca. **🔇 Sem áudio** (ou entrar num bloco de
  fala/cena, que desliga o som) pausa o Spotify. Com "No intervalo, tocar o meu Spotify" marcado, o passo Intervalo
  liga o Spotify sozinho.
- **Onde o som sai:** do aparelho em que o Spotify está tocando (celular ligado na caixa, computador…) ou do próprio
  computador do painel, com **🔊 Tocar neste computador** (o navegador vira um aparelho do Spotify).
- **📺 Tocar no telão** (o telão em outro computador): o telão aberto no Chrome ou no Edge e logado com a senha mestra
  vira sozinho o aparelho **"Townhall · Telão"**, sem precisar abrir o Spotify nele. Na janela do Spotify do painel,
  aperte **📺 Tocar no telão** (ou escolha esse aparelho em "Onde toca"): a música passa a sair da caixa do telão. Ali a
  música abaixa sozinha (para 20%) enquanto passa um vídeo de cena ou o Doc fala, e volta depois. O volume é o 🎧 do painel.
  Lembre de clicar uma vez na tela do telão para o navegador liberar o som.

Como funciona por dentro (`public/spotify.js`): login oficial do Spotify com PKCE, direto no navegador; as chaves ficam
só no navegador de quem conectou (o servidor do townhall guarda apenas o Client ID, que não é segredo) e se renovam
sozinhas; os comandos usam a Web API do Spotify. Por isso, no dia, use o mesmo computador e navegador em que conectou.
Para o telão tocar, o painel empresta a ele uma chave de acesso temporária (vale 1 hora; o telão pede outra antes de
vencer): ela passa pelo servidor só na memória, nunca é gravada, e só vai para o telão logado com a senha mestra. A conta
(e a chave que renova as outras) continua só no navegador do painel; ao desconectar o Spotify no painel, o telão deixa de
ser aparelho. Por isso o painel conectado ao Spotify precisa estar aberto durante o evento.
O servidor gratuito do Render esquece os ajustes quando reinicia; por isso o navegador de quem configurou guarda uma
cópia do Client ID e devolve ao servidor sozinho (também dá para fixar com a variável de ambiente `SPOTIFY_CLIENT_ID`).
Limites que são do Spotify, não do app: só contas Premium controlam a reprodução, e alguns aparelhos (celulares) não
aceitam o controle de volume remoto.

## Painel do Doc: como conduzir o evento

**Detalhes do bloco.** No topo do "Ao vivo" fica a barra de detalhes do passo no ar (ou do que estiver aberto): **● NO AR**,
o nome, o que está acontecendo agora, o que vem **a seguir** e as **etapas do bloco** (✓ feitas, a atual acesa). Um clique
numa etapa coloca o passo no telão já naquele ponto. Vale para todos os blocos, inclusive as dinâmicas: nas **Conexões**,
Preparação → Viagem 1 → Viagem 2 → Viagem 3 → Como funciona o match → Votação → Match liberado; no **Sucesso**, Pergunta → Recebendo → Encerrar →
Respostas no telão → Sorteio; no **encerramento do Sucesso**, slides 7 e 8 → primeiro vídeo → nuvem da pergunta 4 → segundo vídeo;
no **How AI Helped Us**, os cinco slides, o AI Framework e cada caso; e ainda cada mês da Jornada 2026, cada parte
da Estratégia 2026, abertura → cada prêmio → Hall da Fama → cada stakeholder no Reconhecimento, o cronômetro do intervalo, a capa
ou a estratégia em tela cheia na Visão 2027 e o 88 MPH. (A linha do tempo dos atos saiu: o roteiro, à esquerda, já mostra
tudo.)

**🎮 Atalhos e passador de slides.** Qualquer passador de slides (ou o teclado) é reconhecido sozinho na primeira tecla,
no computador do painel **ou no do telão**:

| Tecla | O que faz |
|---|---|
| ▶ do passador · `PageDown` · `→` | **Próximo**: o botão principal do bloco no ar (próximo slide, abrir o framework, virar a carta, iniciar a viagem, encerrar o recebimento…). Quando o bloco acaba, coloca o próximo bloco no ar. |
| ◀ do passador · `PageUp` · `←` | **Voltar** dentro do bloco (slide, carta, fase do Reconhecimento, parte do Doc, capa da Visão). No começo do bloco, **dois toques** voltam ao bloco anterior. |
| `B` · `.` | Apaga/acende o telão (tela preta, como no PowerPoint). Com a tela apagada, o próximo ▶ só acende. |
| `F` · `F5` | No telão: tela cheia (o botão "apresentar" do passador não recarrega a página). |
| `Esc` | No telão: pula a transição. |
| `?` | A ajuda dos atalhos (no painel, também no botão 🎮 do topo). |

Com o passador ligado no computador do telão, o telão manda a tecla para o Painel do Doc aberto (o último usado), que faz
exatamente o que o botão principal faria, e o telão mostra um aviso discreto no alto ("▶ Próximo slide → Value creation").
Para não trocar de bloco por engano, ele pede **dois toques** quando o bloco ainda tem algo rodando (um cronômetro, o Doc
falando) e para voltar ao bloco anterior. As confirmações do painel passam direto (o passador já é a intenção) e, com o
modo confidencial ligado, os blocos entram como ensaio. Sem nenhum painel aberto, o próprio servidor resolve: os slides do
How AI Helped Us andam e, nos outros blocos, dois toques trocam de bloco. O botão 🎮 do topo do painel acende quando um
passador foi reconhecido; "⬛ telão apagado" aparece no topo enquanto a tela estiver preta.

O painel tem duas áreas.

**▶ Ao vivo** (é onde você fica durante o evento)

- À esquerda, o **roteiro** em 4 atos: Chegada → Vídeo de abertura → Nuvem de palavras → Boas-vindas → Plano de voo → Conexões → Jornada 2026 →
  How AI Helped Us → UniVoice 2026 → Reconhecimento → Intervalo → capa do Sucesso → roteiro da viagem → Sucesso 01 a 04 → encerramento do Sucesso → Visão 2027 → Créditos.
  O passo que está no ar fica marcado como **NO AR**.
- À direita, **só o passo atual**: o que os celulares e o telão estão mostrando, os números do momento
  e **um botão principal por vez** (iniciar viagens, iniciar/encerrar recebimento, sortear viajante…).
  Quando o passo não pede mais nada, o botão principal vira **Mostrar o próximo ▶**.
- **Clicar em um passo do roteiro não muda o telão**: o passo só abre aqui no painel (borda
  tracejada, "fora do ar"), para você conferir ou editar. O telão e os celulares só mudam quando você
  clica em **📺 Mostrar no telão e nos celulares**. O que é raro fica em "Mais opções".
- **Fora do roteiro**: "Aviso rápido" (intervalo, recado, link) e "Olhos no telão" entram na hora e
  depois é só voltar ao roteiro.
- O topo mostra o que está **no ar**, quantas pessoas embarcaram, se o **telão** está aberto e logado
  e os três botões de **som**.

O que cada passo faz:

| Passo | Celulares | Telão | Você faz |
|---|---|---|---|
| Check-in | cada pessoa escolhe o idioma, digita o nome, embarca e responde a pergunta da nuvem | QR do app + carro carregando + quantos já responderam | acompanha quem falta e as respostas |
| Nuvem de palavras | a nuvem (e a pergunta para quem ainda não respondeu) | a nuvem, já com tudo o que chegou | modera |
| Cena do townhall | "olhe para o telão" (agenda, cronômetro, prêmios e 88 MPH aparecem no celular) | a cena do deck | os botões da cena (ver "Roteiro em 4 atos") |
| Bloco de fala (opcional) | nome e tema do bloco, no estilo do logo do filme | modo calmo: título no estilo do logo (seta, rastros de fogo, placa com quem fala, circuitos de tempo) | nada (som desliga sozinho) |
| Conexões | dupla, perguntas, como funciona o match, votação e resultado | cronômetros, "88 MPH", a animação do match e a votação | **Iniciar viagens**; as viagens andam sozinhas; a votação e o match são liberados pelo Doc |
| Sucesso 01–04 | pergunta e resposta, com o nome do check-in | carro carregando; nuvem só ao revelar; sorteio | **Iniciar / Encerrar recebimento**, **Revelar respostas**, **Sortear**, tempo de fala |
| Aviso / intervalo | o aviso | o aviso | nada |
| Encerramento | agradecimento, o **formulário de feedback** e a conexão de cada um | créditos com todos os nomes e o chamado para o feedback | acompanhar o feedback e baixar os dados |

Sair do passo Conexões no meio das viagens deixa a viagem em pausa; ao voltar, ela continua de onde
parou. A sala das dinâmicas do Sucesso é criada sozinha.

**⚙ Preparar** (antes do evento)

1. **Roteiro** · a ordem dos passos: reordenar, remover, adicionar cenas, blocos de fala e avisos. Pode mudar
   durante o evento. **Agenda e cenas** · o conteúdo de cada cena do deck.
2. **Pessoas** · a lista do townhall já vem carregada (48 pessoas). Dá para editar WL/área, adicionar,
   marcar ausente, fazer check-in manual, importar outra lista (colar do Excel), **importar as fotos de perfil** e **importar as respostas
   do forms** (CSV/planilha), que entram nas exportações (a tela da dupla mostra só a foto e o nome).
3. **Perguntas** · banco com 30 perguntas em três categorias (Quebra-gelo, Conexão, Além do óbvio) e o modo de
   sorteio. Edite, desative ou substitua em massa (uma por linha, com prefixo `[quebra-gelo]`, `[conexão]` ou
   `[além do óbvio]`; `[off]` marca uma desativada).
4. **Ajustes** · tempos das viagens, fluxo automático ou manual, textos, som (onde toca, arquivos
   próprios) e acesso.
5. **Testes** · check-in de todos, modo demo com tempos curtos, avaliações aleatórias e **↺ Reiniciar**
   (tudo ou um bloco: use depois do ensaio).

No check-in, a pessoa digita o próprio nome e a lista aparece já filtrada (ela fica oculta até começar a
digitar). Quem já embarcou e voltou (celular novo, navegador limpo) acha o nome marcado como "já
embarcou" e entra de novo no lugar dele. Quem chegar depois do sorteio das duplas aparece como "sem
dupla" no passo Conexões, com um botão para incluir a pessoa nas próximas viagens.

## Regras da dinâmica

- **Duplas**: área diferente **e** WL diferente (ex.: Estag ↔ WL2/WL3, WL1 ↔ WL3/Estag), nunca com o próprio gestor,
  nunca a mesma dupla em duas viagens; dentro disso, as duplas com mais interesses em comum (questionário). Número ímpar
  de pessoas forma um trio. O grupo Online usa as duplas definidas (a Argentina nunca entre si) e recebe quem mais
  estiver online; quem está em 🚫 fica fora (ver "Grupo Online, quem mais ficar online e quem fica de fora"). Só se for impossível, o app relaxa a regra
  (primeiro libera WL, depois área) e avisa no painel. Com a lista atual (48 pessoas) as três rodadas saem
  sem relaxar nada.
- **Perguntas**: sorteadas para cada dupla (ver "Conexões: tempos e perguntas"); ninguém recebe uma pergunta que
  já viu e as duplas começam por perguntas diferentes enquanto houver perguntas sobrando na categoria.
- **Votação → conexão**: cada pessoa ordena as pessoas com quem conversou (no trio, cada uma separada). 1º lugar vale
  3 pontos, 2º vale 2, 3º vale 1, do 4º em diante 0. Para cada par que conversou, soma-se
  o que cada lado deu ao outro. A conexão sugerida é o par com maior soma (desempate: quem te colocou mais
  alto; se ainda empatar, a afinidade pelo questionário). Se os dois se escolheram, aparece "conexão mútua".

## Estrutura

```
server/index.js      servidor HTTP + Socket.IO + API do admin
server/engine.js     estado do evento: blocos, fases, timer, duplas, filas, ranking, resultados
server/matching.js   algoritmo de pareamento (área ≠, WL ≠, sem o gestor, sem repetição, trio se ímpar, afinidade, duplas definidas)
server/respostas.js  respostas do questionário (pacote criptografado) → afinidade
server/queues.js     filas de perguntas por dupla (três categorias, sorteio por dupla, sem repetir)
server/cenas.js      cenas do deck do townhall: conteúdo em inglês (textos do deck), estado ao vivo e comandos do Doc
server/fotos.js      fotos de perfil: de quem é cada arquivo (pelo nome), validação e armazenamento
server/results.js    ranking → conexões
server/db.js         SQLite (node:sqlite) e esquema
server/seed/         lista de pessoas e banco de perguntas iniciais
server/sucesso.js    ponte com o De Volta para o Sucesso (API do Lucas sem alterações, login do Doc)
public/dados.*       página de extração de dados (Conexões, Sucesso, nuvem, feedback) em .xlsx e .csv
public/              app do viajante (index.html, app.*), telão (telao.*), Painel do Doc (admin.*)
public/cenas.*       as cenas do deck no telão (vídeo de abertura, boas-vindas com a nuvem, plano de voo, almanaque, prêmios, intervalo, estratégia, 88 MPH)
public/estrategia-2027.html  a Estratégia CDIO LATAM 2027 (arquivo original, sem alterações)
public/delorean3d.js motor 3D (céu, estrada, raios, portal) extraído do painel do Sucesso
public/delorean-model.js  DeLorean realista (Three.js) · public/nuvem.js  nuvem de palavras
public/trilha.js     efeitos sonoros gerados no navegador (Web Audio), com volume próprio
public/spotify.js    Spotify de quem está no Painel do Doc (login PKCE, o que está tocando, playlists, busca, aparelhos)
sucesso/             projeto do Lucas: server/api.js, drizzle/, scripts/, tests/
public/videos/       vídeos servidos pelo app (Doc, Sucesso, casos do How AI Helped Us)
scripts/             testes e scripts/preparar-video.sh (comprime um vídeo para o telão)
tools/doc-lipsync/   ferramenta de produção do vídeo do Doc (não vai para o servidor)
```
