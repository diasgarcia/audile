# Leitura (TTS), Limpeza de Texto, Compartilhamento e UI

## Tratamento ao colar e importação de `.txt` / `.md` (`text.util.ts`)

Antes de inserir texto colado, importado de arquivo ou devolvido pelo OCR/PDF no editor, [`tratarTexto`](../src/app/core/utils/text/text.util.ts) aplica em sequência:

1. Remoção de caracteres nulos (`\u0000`), soft hyphens (`\u00AD`) e normalização de `\r\n` e espaços não quebráveis (`\u00A0`).
2. Substituição de ligaduras tipográficas (`ﬁ`, `ﬂ`, `ﬀ`, `ﬃ`, `ﬄ`).
3. Remoção de linhas contendo apenas número de página isolado (`42`, `- 42 -`) quando há texto multilinha.
4. União de palavras quebradas por hífen no fim da linha (`pa-\nlavra` → `palavra`).
5. Preservação de quebras após fim de frase (`.`, `!`, `?`, `…`, `:`) ou linhas em branco como parágrafos (`\n\n`), juntando quebras artificiais de coluna em uma única frase.
6. Remoção de espaços sobrando antes de pontuação e dentro de parênteses/colchetes.

Arquivos `.txt` e `.md` são lidos localmente via `arquivo.text()` (com fallback `FileReader`, sem bibliotecas externas). Em `.md`, `limparMarkdown` remove antes títulos `#` (preservando separação de parágrafo), negrito/itálico/riscado, links/imagens `[texto](url)` → `texto`, citações `>`, listas e cercas de código.

## Normalização de pronúncia apenas para a fala (`speech-text.util.ts`)

Sem alterar o texto exibido no editor, `prepararFalaComMapa` expande abreviações comuns em `pt-BR` e `en-US` (ex.: `p. ex.`, `fig.`, `cap.`, `pág.`, `séc.`, `dr.`, `a.C.`, `d.C.`, `e.g.`, `i.e.`, `ch.`, `pp.`), converte numerais romanos contextuais (`Capítulo IV` → `Capítulo 4`, `Canto I` → `Canto 1`) e omite ponto final simples no fim da utterance para evitar pausa dupla do sintetizador. `mapearIntervaloFala` traduz os índices do `onboundary` de volta para o texto original, mantendo o sublinhado alinhado palavra por palavra.

## Estimativa de tempo (`calcularEstatisticas`)

Em vez de usar uma taxa fixa de palavras por minuto, a barra de status estima a duração considerando extensão real das palavras, pausas e velocidade:

$$\text{segundos} = \frac{\text{caracteres}}{13{,}5 \cdot v} + \frac{0{,}45 \cdot N_{\text{fim}} + 0{,}20 \cdot N_{\text{pausa}} + 0{,}60 \cdot N_{\text{parágrafo}}}{\sqrt{v}}$$

## Motor de fala (`SpeechService`)

- **Fragmentação segura com offsets (`dividirEmSegmentos`):** divide parágrafos em sentenças sem cortar abreviações conhecidas (`ehPontoDeAbreviacao`), preservando `[inicio, fim]`; frases acima de `240` caracteres são divididas em vírgulas/ponto e vírgula ou no último espaço útil.
- **Pré-enfileiramento (`BUFFER_PRE_ENFILEIRAMENTO = 2`):** mantém até 2 utterances na fila do `speechSynthesis` para reduzir pausas entre frases.
- **Modo foco, modo páginas, destaque sincronizado e auto-scroll (`EditorComponent` + `PageScrubberComponent`):** durante a leitura, suaviza o contraste do restante do texto (`.modo-leitura`), destaca a frase ativa (`::highlight(audile-frase)`) e sublinha a palavra ativa (`::highlight(audile-leitura)`) via CSS Custom Highlight API sem mutar o DOM, acompanhando automaticamente a rolagem ou a virada de página. O modo páginas usa `CSS Multi-Column` com `scroll-snap` nativo, adaptação responsiva de 1 a 3 páginas em foco, desfoque suave nas bordas laterais clicáveis no desktop, barra inferior interativa discreta para navegação rápida (travada durante a fala) e atalhos `PageUp` / `PageDown`. O editor preserva o histórico nativo de desfazer (`Ctrl + Z`), aceita salto por 1 toque sem abrir teclado no celular e exibe uma adaptação moderna do mito de Tote e Tamus (*Fedro*, de Platão) na primeira visita.
- **Navegação, retomada automática, Wake Lock e Media Session:** salva o offset da frase ativa em `audile:posicao` (`StorageService`) a cada mudança de sentença, reabrindo o texto já no trecho salvo com destaque discreto (`::highlight(audile-marcador)`). Ao apertar reproduzir, retoma automaticamente de onde parou (ignorando cliques soltos acidentais e priorizando seleção real de texto); `Espaço` pausa/retoma durante a fala, `←` / `→` voltam ou avançam frases e `Esc` atua em cascata (para a fala → limpa marcador e volta ao início → limpa o editor). A posição salva também é zerada automaticamente ao concluir a leitura, traduzir, abrir link `#t=` ou limpar/encurtar o texto. `WAKE_LOCK_TOKEN` mantém a tela acesa durante a reprodução e `MEDIA_SESSION_TOKEN` expõe `play`, `pause`, `stop`, `previoustrack` e `nexttrack` + `MediaMetadata` para fones Bluetooth e controles de mídia do sistema.
- **Seleção e persistência de voz por idioma (`atualizarVoz`):** mantém a cascata automática (priorizando *Microsoft Francisca* em `pt-BR`), mas permite escolher e salvar manualmente qualquer voz disponível no idioma atual pelo menu de preferências.

## Compartilhamento sem backend (`share-link.util.ts` e `share-target.util.ts`)

- **Enviar (`⋮ → Compartilhar`):** comprime o texto com `CompressionStream('deflate-raw')` + Base64URL no fragmento `#t=...` (nunca enviado a servidor) quando a URL couber no teto seguro de `2.000` caracteres (compatível com Discord, Telegram e WhatsApp), acionando `navigator.share` no celular ou copiando para a área de transferência no desktop. Acima desse limite, compartilha ou baixa `audile-texto.txt` automaticamente.
- **Abrir link `#t=`:** substitui o conteúdo do editor apenas pelo texto compartilhado (em nova aba ou na mesma aba via `hashchange`/`popstate`) e limpa o `#t=` do histórico.
- **Receber no Android (Web Share Target):** com o PWA instalado, o audile aparece no menu **Compartilhar** para imagens, PDFs, textos e arquivos `.txt`/`.md`.

## Tradução local no navegador (`TranslationService` e `translation.util.ts`)

- **Motor Bergamot em Web Worker:** usa os binários WASM do `@mkljczk/bergamot-translator` servidos sob demanda em `assets/bergamot/` (sem impactar o bundle inicial) e os modelos do Mozilla Firefox Translations fixados em commit SHA do Hugging Face (`midudev/firefox-translations`), cacheados na Cache API (`audile-bergamot-v1`).
- **52 idiomas de origem e pivô automático:** aceita qualquer idioma suportado na origem (nomes localizados via `Intl.DisplayNames('pt-BR')`) para os 6 idiomas de leitura do site, usando pivô automático via inglês (`translateViaPivoting`) quando não há modelo direto.
- **Integração com o editor:** traduz os parágrafos em lote preservando quebras de linha e o histórico nativo de desfazer (`Ctrl + Z`), e atualiza o idioma de leitura do `SpeechService` para o idioma traduzido.

## Engenharia da interface (`ToolbarComponent`)

- **Compatibilidade com o Ler em Voz Alta do Edge:** toda a `.toolbar` leva `aria-hidden="true"` e **nenhum botão contém nós de texto no DOM** — rótulos, tooltips e opções são renderizados via atributos `data-*` e pseudo-elementos CSS (`::before`/`::after`).
- **Sanfona horizontal + preferências (`⚙`):** ao tocar em `⋮`, a barra expande para a esquerda revelando Velocidade (`1x`..`2x`), Preferências, Colar, Imagem/PDF/Texto, Câmera (Android), Compartilhar e Limpar. A engrenagem abre a sanfona vertical no próprio card agrupando o botão cíclico de tamanho da fonte (`A-` / `A` / `A+`), alternância de modo páginas/rolagem, tradução local (com gaveta expansível `[Origem] → [Destino] [✓]`), tema claro/escuro, lista rolável expansível de vozes e grade de idiomas (mantendo o painel aberto ao trocar idioma até clicar fora).
