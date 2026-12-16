# Pipeline de OCR e Leitura de PDF

O reconhecimento de imagem roda localmente no navegador com **PaddleOCR ONNX** via `onnxruntime-web` (`onnxruntime-web/wasm`) em **Web Worker**, e a leitura de PDFs usa **`pdfjs-dist` v6** sob demanda — sem bloquear o carregamento inicial nem baixar modelos quando o usuário trabalha apenas com texto.

## Recorte, rotação e fila em lote (`ImageCropperComponent` + `image-crop.util.ts`)

Antes de enviar imagens (câmera, galeria com seleção múltipla, arrastar arquivos, `Ctrl + V` ou Web Share Target) ao OCR, o app abre um overlay minimalista:

- **1 imagem:** inicia selecionada por inteiro (`RECORTE_COMPLETO`), permitindo confirmar com 1 toque em **Ler** (`Enter`).
- **2+ imagens em lote:** exibe uma faixa horizontal rolável de miniaturas acima do dock e botão **`Ler N`**. Cada foto mantém seu próprio estado `{ recorte, rotacao }` em memória (miniaturas editadas exibem um indicador discreto e refletem a rotação), permitindo ajustar só o que for preciso e enviar o lote inteiro em 1 clique.
- Permite ajustar a área arrastando os **4 cantos**, as **4 bordas** ou o corpo do retângulo via Pointer Events, além de girar `90°` no sentido horário.
- Fotos não alteradas enviam o `Blob` original diretamente; fotos recortadas/rotacionadas são exportadas em canvas temporário na confirmação e liberadas em seguida.
- No `AppComponent`, as imagens confirmadas entram em uma **fila sequencial de OCR** que exibe progresso `Imagem X/N • …`, anexa cada texto extraído ao editor conforme termina, aceita novas imagens durante a execução e segue a fila em caso de falha parcial.

## Carregamento sob demanda, integridade e ciclo de vida (`OcrService`)

1. **Importação preguiçosa e Web Worker:** `onnxruntime-web/wasm` (~22,4 kB transferidos) carrega apenas na primeira imagem ou PDF escaneado (`numThreads = 1`). A inferência executa em [`ocr.worker.ts`](../src/app/core/workers/ocr.worker.ts) para manter a interface fluida, com fallback automático para a thread principal caso `Worker` não esteja disponível.
2. **Modelo único `latin` com commit SHA fixo e `SHA-256`:** baixa os três artefatos de `monkt/paddleocr-onnx` fixados no commit `7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65` — detecção (`det.onnx`, ~2,4 MB), reconhecimento (`rec.onnx`, ~7,5 MB, altura `48px`) e dicionário (`dict.txt`) — cobrindo `PT`, `EN`, `ES`, `FR`, `DE` e `IT`. Antes de persistir na Cache API (`audile-paddleocr-latin-v2`), o download valida o hash `SHA-256` via Web Crypto API (`crypto.subtle.digest`, com fallback seguro em contextos HTTP locais sem `crypto.subtle`), rejeitando arquivos corrompidos ou adulterados sem gravar no cache.
3. **Pós-processamento puro em TypeScript (`paddle-ocr.util.ts`):** redimensiona pixels RGBA em TypeScript puro (sem DOM no Worker), converte para tensores CHW BGR, extrai caixas DBNet por componentes conexos + *unclip*, ordena em ordem natural de leitura, decodifica CTC e reconstrói parágrafos.
4. **Limpeza automática de RAM:** após **25 minutos** sem uso (`OCR_IDLE_TIMEOUT_MS`), encerra o Worker/sessões ONNX liberando RAM WASM e mantendo os pesos em cache.

## Pipeline de imagem (`image-preprocessor.util.ts`)

```mermaid
flowchart TD
  Blob["Blob / Foto"] --> Crop["ImageCropperComponent<br/>(recorte, rotação 90° e fila)"]
  Crop --> Decode["carregarImagem<br/>(createImageBitmap + fallback Image)"]
  Decode --> Scale["Redimensionamento<br/>(&gt;2400px reduz | &lt;1000x600 amplia 2x)"]
  Scale --> Dark{"Fundo escuro<br/>(dark mode)?"}
  Dark -- "Sim" --> Invert["Inversão de luminância"]
  Dark -- "Não" --> Level{"nivelarIluminacao<br/>(grade até 16x16)"}
  Invert --> Level
  Level -- "Sombra / gradiente" --> Flat["Normalização flat-field<br/>(interpolação bilinear)"]
  Level -- "Uniforme / print limpo" --> Fallback["Preservação RGB / contraste"]
  Flat --> Skew{"alinharCurvaturaPorFaixas<br/>(4 faixas, -8°..+8°)"}
  Fallback --> Skew
  Skew -- "|ângulo| &gt;= 0.5° e ganho &gt; 5%" --> Shear["Cisalhamento vertical contínuo"]
  Skew -- "Reto / pequeno / branco" --> Margin["Margem branca (PADDING = 20px)"]
  Shear --> Margin
  Margin --> Det["det.onnx (DBNet) no Web Worker"]
  Det --> Rec["rec.onnx (PP-OCRv5 latin) + CTC"]
  Rec --> Cleanup["liberar() zera dimensões do canvas"]
```

## Leitura de PDF sob demanda (`PdfService` + `PdfRangeComponent`)

- **`pdfjs-dist` v6 sob demanda:** entra em *lazy chunk* separado (~112 kB transferidos) somente quando o usuário importa um `.pdf` (via seletor, drag-and-drop na janela inteira ou Web Share Target).
- **Inspeção rápida:** PDFs pesquisáveis curtos (até `15` páginas) são extraídos diretamente; PDFs longos ou escaneados abrem o `PdfRangeComponent` com stepper minimalista para escolher o intervalo inicial e final.
- **Fallback para OCR:** páginas sem camada de texto são renderizadas em canvas (`escala 2x`) e enviadas automaticamente ao `OcrService`, com limite de **20 páginas** por importação em PDFs escaneados e encerramento explícito via `loadingTask.destroy()`.

## Limites conhecidos

Por rodar 100% local no navegador via WASM, a primeira inicialização do OCR baixa ~10 MB de pesos + runtime WASM (depois mantidos em cache), dobras muito agudas ou perspectivas acima de `~8°` fogem do alcance do alinhamento por cisalhamento, e PDFs escaneados ficam limitados a 20 páginas por importação para manter memória e responsividade sob controle.
