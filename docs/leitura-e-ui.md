# Leitura (TTS), Limpeza de Texto e UI

## Tratamento ao colar (`tratarTexto`)

Antes de inserir qualquer texto colado ou devolvido pelo OCR no editor, [`tratarTexto`](../src/app/core/utils/text/text.util.ts) aplica em sequência:

1. Remoção de caracteres nulos (`\u0000`), soft hyphens (`\u00AD`) e normalização de `\r\n` e espaços não quebráveis (`\u00A0`).
2. Substituição de ligaduras tipográficas (`ﬁ`, `ﬂ`, `ﬀ`, `ﬃ`, `ﬄ`).
3. Remoção de linhas contendo apenas número de página isolado (`42`, `- 42 -`) quando há texto multilinha.
4. União de palavras quebradas por hífen no fim da linha (`pa-\nlavra` → `palavra`).
5. Preservação de quebras após fim de frase (`.`, `!`, `?`, `…`, `:`) ou linhas em branco como parágrafos (`\n\n`), juntando quebras artificiais de coluna em uma única frase.
6. Remoção de espaços sobrando antes de pontuação e dentro de parênteses/colchetes.

## Estimativa de tempo (`calcularEstatisticas`)

Em vez de usar uma taxa fixa de palavras por minuto, a barra de status estima a duração considerando extensão real das palavras, pausas e velocidade:

$$\text{segundos} = \frac{\text{caracteres}}{13{,}5 \cdot v} + \frac{0{,}45 \cdot N_{\text{fim}} + 0{,}20 \cdot N_{\text{pausa}} + 0{,}60 \cdot N_{\text{parágrafo}}}{\sqrt{v}}$$

- `13,5` caracteres/segundo reflete a cadência média em `1x` de vozes neurais em português sem subestimar textos técnicos com palavras longas.
- As pausas de fim de frase (`. ! ? …`), pausas curtas (`, ; : ( )`) e quebras de parágrafo escalam por $\sqrt{v}$ porque sintetizadores aceleram a fala mais do que encurtam os intervalos de respiração.

## Motor de fala (`SpeechService`)

- **Fragmentação segura com offsets (`dividirEmSegmentos`):** divide parágrafos em sentenças preservando os índices exatos `[inicio, fim]` no texto original; se alguma frase passar de `240` caracteres, quebra em vírgulas/ponto e vírgula ou no último espaço útil, evitando cortes silenciosos na Web Speech API.
- **Pré-enfileiramento (`BUFFER_PRE_ENFILEIRAMENTO = 2`):** mantém até 2 utterances na fila do `speechSynthesis` para eliminar a pausa artificial entre o `onend` de uma frase e o início da seguinte.
- **Destaque sincronizado e salto por toque:** expõe o signal `segmentoAtual`, atualizado palavra por palavra quando `utterance.onboundary` dispara (Desktop/iOS) e por frase como fallback (Android). O `EditorComponent` desenha um sublinhado minimalista via CSS Custom Highlight API (`::highlight(audile-leitura)`) sem mutar o DOM, entra em modo leitura (`contenteditable="false"`) enquanto o leitor está ativo para permitir pular com 1 toque sem abrir o teclado no celular e inicia a partir do cursor/seleção ao dar Play.
- **Controle de sessão (`sessaoId`):** cada `iniciar`, salto, pausa, troca de velocidade ou mudança de idioma incrementa `sessaoId`, ignorando callbacks `onstart`/`onboundary`/`onend`/`onerror` atrasados de utterances canceladas.
- **Cascata de seleção de voz (`atualizarVoz`):** busca em `speechSynthesis.getVoices()` priorizando nesta ordem:
  1. Idioma exato (`pt-BR`) + voz preferida da língua (ex.: `Francisca`, `Antonio`, `Aria`, `Andrew`, `Jenny`)
  2. Prefixo de idioma (`pt`) + voz preferida
  3. Idioma exato + voz neural (`natural|online|neural|google`)
  4. Prefixo + voz neural
  5. Qualquer voz com idioma exato ou prefixo
- **Sincronização de idioma:** `AppComponent` atualiza `SpeechService`, `StorageService` e `document.documentElement.lang` simultaneamente para alinhar o player embutido e o leitor nativo do Edge (enquanto o OCR usa o modelo único `latin` para os 6 idiomas).

## Engenharia da interface (`ToolbarComponent`)

- **Compatibilidade com o Ler em Voz Alta do Edge:** toda a `.toolbar` leva `aria-hidden="true"` e **nenhum botão contém nós de texto no DOM** — rótulos (`1x`, `PT`, `Português`), tooltips e atalhos são renderizados via atributos `data-*` e pseudo-elementos CSS (`::before`/`::after`). Assim o Edge lê exclusivamente o texto do editor.
- **Sanfona horizontal + vertical no mesmo card:**
  - Fechada, a barra exibe apenas `Play/Pause`, `Stop` (quando ativo), `Velocidade`, divisor e `⋮`.
  - Ao tocar em `⋮`, `.more-toggle` encolhe (`1fr → 0fr`) enquanto `.toolbar-drawer` expande para a esquerda (`0fr → 1fr`), aplicando a animação `drawer-overflow` para liberar os tooltips após o deslize sem vazar durante a transição.
  - Clicar no globo alterna `.lang-drawer` (`grid-template-rows: 0fr → 1fr`) dentro do próprio card da barra, usando `width: 0; min-width: 100%` para preencher exatamente a largura atual da barra aberta em grid responsivo sem criar popup separado.
  - O painel fecha ao acionar qualquer ação ou clicar fora (`document:click`).
