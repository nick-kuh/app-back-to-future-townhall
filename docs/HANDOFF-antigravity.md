# Passagem para o Antigravity · De Volta ao Futuro (townhall)

Resumo do trabalho feito com o Claude Code até 30/11/2026, para continuar em outra ferramenta. A conversa completa
(só texto, sem segredos) foi exportada à parte, em `conversa-claude-townhall.md`.

## Onde está cada coisa

- **Repositório:** `nick-kuh/app-back-to-future-townhall`. **Todo o trabalho novo está na branch
  `claude/affectionate-clarke-0u3zi6`.** A `main` está numa versão antiga (commit `74871c1`): nada do Doc
  cinematográfico, dos vídeos nem dos clipes foi para a `main` ainda.
- **No ar:** Render, serviço `townhall-de-volta-ao-futuro` (https://townhall-de-volta-ao-futuro.onrender.com),
  publica sozinho a cada push na `main` (`render.yaml`). Publicar = juntar a branch na `main`.
- **Rodar e testar:** `npm install`, `npm start` (porta 3000), `npm test` (30 testes + fluxos de servidor, todos passando).
- **Variáveis:** `ADMIN_PASSWORD` (painel), `ANTHROPIC_API_KEY` (opcional: o Claude escreve a fala do Doc),
  `GEMINI_API_KEY` (opcional: clipes pela API do Gemini), `DATA_DIR`. Nenhuma chave vai para o repositório.

## O app

Node 22 + Express + Socket.IO. Três telas: celulares (`/`), telão (`/telao.html`) e Painel do Doc (`/admin.html`).
Duas partes juntas: o townhall do Nicolas (check-in, conexões em duplas, reflexão) e o **"De Volta para o Sucesso"**
(4 dinâmicas com pergunta e nuvem de palavras). O foco recente foi o **encerramento do Sucesso: a "Visão 2027"**.

### Visão 2027 (o Doc)

O Doc (personagem original inspirado no cientista de *De Volta para o Futuro*, estilo 3D Pixar) chega de 2027 e conta
o que "viu", a partir do que as pessoas escreveram nas 4 dinâmicas. **A fala é escrita durante o evento**, com as
respostas do dia (nunca com os nomes).

| Peça | Arquivo |
| --- | --- |
| Mensagem do Doc: Claude API (`claude-opus-5-5`, JSON estruturado) ou roteiro automático pelas palavras mais citadas; .txt; kit de vídeo | `server/doc.js` |
| Clipes com a boca sincronizada pela API do Gemini (`gemini-omni-1.2-flash`, `/v1beta/interactions`) | `server/lipsync.js` |
| Estado (`state.doc`, `doc.lip`), passo `doc` no roteiro, ajustes `doc*` | `server/engine.js` |
| Rotas `/api/admin/doc` (gerar, editar, cena, celulares, clipes), `/doc-clips` | `server/index.js` |
| Cena de cinema no telão: barras, granulação, cortes, capítulos, legendas, jornal "Gazeta do Futuro", final "2027"; editor ao vivo que corta entre vídeos do Doc; voz do navegador | `public/doc-cena.js`, `public/doc-cena.css` |
| Painel: gerar/editar/conduzir a cena, clipes, ajustes | `public/admin.js` |
| Vídeos do Doc (Gemini): chegada com fala, trechos falando/sorrindo/parado | `public/videos/` |

Ajustes do Doc no painel (Mais opções): voz e velocidade; `docVideoUrl` (vídeo da chegada); `docVideoFull` (o vídeo já
traz a fala completa → depois dele, jornal e "2027"); `docIdleVideoUrl`/`docTalkVideoUrl` (listas de trechos);
`docOpenText`/`docOpenVideo` e `docCloseText`/`docCloseVideo` (abertura e encerramento fixos com vídeo próprio).

## O problema em aberto: a boca acompanhar a fala

O pedido: o Doc falando **com a boca acompanhando o texto certinho**. O "loop" de trechos gerais + voz do navegador
foi achado estranho. Caminhos testados:

| Caminho | Situação | Custo |
| --- | --- | --- |
| **API do Gemini** (pronto em `server/lipsync.js`, testado com API falsa) | a chave real chegou na API, mas está no plano gratuito (limite 0 para vídeo). Precisa ativar faturamento | ~US$ 0,07/s em 720p; mínimo de US$ 5 de crédito |
| **Higgsfield** (conector MCP no Claude) | teste MAGI-2 de 4 s ficou ótimo (português, boca certa) em `tools/doc-lipsync/fontes/teste-magi2-higgsfield.mp4`. Saldo: 0 créditos. As 2 gerações grátis do MAGI-2 (30 s cada) só valem no site ou no conector do ChatGPT | MAGI-2 2,5 créditos/s; Wan 2.7 1,5/s; Sync Lipsync 3,6/s |
| **App do Gemini (Veo)** com a assinatura AI Plus | gerou os vídeos atuais do Doc; parou de gerar (limite diário) | já pago |
| **Grátis no computador: Wav2Lip** (`tools/doc-lipsync`) | **funcionando**: `public/videos/doc-completo-v1.mp4` (chegada + 39 s de fala, boca acompanhando, cortes de câmera). O texto foi aprovado | grátis; ~1 min por fala com o rosto já guardado |

### Próximo passo combinado

O usuário gostou do texto do `doc-completo-v1.mp4` e quer **a mesma voz da chegada do começo ao fim**:

1. `tools/doc-lipsync/clonar.py` (Chatterbox Multilingual, MIT) com `fontes/voz-chegada-ref.wav` → `fala-voz-chegada.wav`.
   Ainda não foi rodado (no Claude Code precisava de autorização explícita).
2. Passos 4 a 6 do `tools/doc-lipsync/README.md` → `public/videos/doc-completo.mp4`.
3. No painel: "Vídeo do Doc" = `/videos/doc-completo.mp4` + marcar "O vídeo já traz a fala completa".
4. Conferir a cena inteira no telão e publicar na `main`, **só com o OK do usuário**.

Observação: com o vídeo completo fixo, a fala não muda a cada evento, mas o jornal de 2027 continua com as manchetes
tiradas das respostas do dia. Para a fala do dia com a boca certa, o mesmo pipeline roda no dia: texto → voz → Wav2Lip
(~1 a 2 min na CPU).

## Pendências

- [ ] Rodar a cópia da voz e montar `doc-completo.mp4` (acima).
- [ ] Publicar a branch na `main` (Render publica sozinho), com o OK do usuário.
- [ ] **Apagar no Google AI Studio a chave do Gemini colada no chat** e criar outra, se for usar a API.
- [ ] Opcional: mais vídeos do Doc em ação, de boca fechada, para a narração (`docs/videos-do-doc-gemini.md`, "Prioridade 0").
- [ ] Opcional: abrir o telão no Microsoft Edge (voz "Antonio", a mais natural) e testar com "Testar a voz no telão".

## Cuidados que valeram até aqui

- Não usar fotos nem a aparência do ator do filme. O Doc é um personagem original.
- Não usar engenharia reversa nem contas de terceiros (por exemplo, Higgsfield não oficial). Só APIs e conectores oficiais.
- Nunca colocar chaves no repositório nem pedir que sejam coladas no chat.
- Antes de gastar créditos, dizer quanto vai custar.
