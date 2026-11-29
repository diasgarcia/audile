# Pipeline de OCR e Pré-processamento

O reconhecimento de imagem roda localmente no navegador com **PaddleOCR ONNX** via `onnxruntime-web` (`onnxruntime-web/wasm`), sem bloquear o carregamento inicial nem baixar modelos quando o usuário trabalha apenas com texto.

## Recorte e rotação pré-OCR (`ImageCropperComponent` + `image-crop.util.ts`)

Antes de enviar qualquer imagem (câmera, galeria, arrastar arquivo, botão Colar ou `Ctrl + V`) ao OCR, o app abre um overlay minimalista:

- Inicia com a imagem inteira selecionada (`RECORTE_COMPLETO`), permitindo confirmar com 1 toque em **Ler** (`Enter`) quando não há nada para cortar.
- Permite ajustar a área arrastando os **4 cantos**, as **4 bordas** ou o corpo do retângulo via Pointer Events (toque e mouse), além de girar `90°` no sentido horário.
- Ao confirmar sem alterações, envia o `Blob` original diretamente; quando há recorte ou rotação, renderiza em canvas temporário e libera os buffers imediatamente.

## Carregamento sob demanda e ciclo de vida (`OcrService`)

1. **Importação preguiçosa:** `onnxruntime-web/wasm` entra apenas em um *lazy chunk* (~22,5 kB transferidos) carregado pelo `ONNX_RUNTIME_LOADER_TOKEN` na primeira imagem enviada, com binário WASM servido via jsDelivr (`numThreads = 1`).
2. **Modelo único `latin` e Cache API:** baixa uma única vez os três artefatos de `monkt/paddleocr-onnx` — detecção (`detection/v3/det.onnx`, ~2,4 MB), reconhecimento (`languages/latin/rec.onnx`, ~7,5 MB, altura `48px`, `504` classes) e dicionário (`languages/latin/dict.txt`) — cobrindo `PT`, `EN`, `ES`, `FR`, `DE` e `IT` sem trocar de modelo ao alternar o idioma de fala. Os arquivos ficam persistidos na Cache API (`audile-paddleocr-latin-v1`) com progresso real de download (`Baixando OCR… X%` → `Inicializando OCR…`).
3. **Pós-processamento puro em TypeScript (`paddle-ocr.util.ts`):** converte o canvas para tensores CHW BGR, extrai caixas de texto do mapa de probabilidade DBNet por componentes conexos + *unclip*, ordena em ordem natural de leitura, decodifica a saída CTC colapsando repetições/blanks e reconstrói quebras de parágrafo.
4. **Limpeza automática de RAM:** após **25 minutos** sem uso (`OCR_IDLE_TIMEOUT_MS`), um timer encerra as sessões ONNX (`detSession.release()` e `recSession.release()`), liberando RAM WASM e mantendo os pesos em cache no navegador.

## Pipeline de imagem (`image-preprocessor.util.ts`)

```mermaid
flowchart TD
  Blob["Blob / Foto"] --> Crop["ImageCropperComponent<br/>(recorte + rotação 90°)"]
  Crop --> Decode["carregarImagem<br/>(createImageBitmap + fallback Image)"]
  Decode --> Scale["Redimensionamento<br/>(&gt;2400px reduz | &lt;1000x600 amplia 2x)"]
  Scale --> Gray["Canvas offscreen + escala de cinza<br/>(0.299R + 0.587G + 0.114B)"]
  Gray --> Level{"nivelarIluminacao<br/>(grade até 16x16)"}
  Level -- "bgMax - bgMin &gt;= 20 e bgMin &gt;= 25" --> Flat["Normalização flat-field<br/>(interpolação bilinear)"]
  Level -- "Uniforme / pequena / borda escura" --> Fallback["Histograma p2..p98<br/>+ contraste 1.15"]
  Flat --> Skew{"alinharCurvaturaPorFaixas<br/>(4 faixas, -8°..+8°)"}
  Fallback --> Skew
  Skew -- "|ângulo| &gt;= 0.5° e ganho &gt; 5%" --> Shear["Cisalhamento vertical contínuo"]
  Skew -- "Reto / pequeno / branco" --> Margin["Margem branca (PADDING = 20px)"]
  Shear --> Margin
  Margin --> Det["det.onnx (DBNet) + componentes conexos"]
  Det --> Rec["rec.onnx (PP-OCRv5 latin) + CTC"]
  Rec --> Cleanup["liberar() zera dimensões do canvas"]
```

### Etapas principais

- **Decodificação e escala:** `carregarImagem` tenta `createImageBitmap` e cai para `HTMLImageElement` + `URL.createObjectURL` se o browser não suportar. Fotos acima de `MAX_DIM = 2400` são reduzidas proporcionalmente; prints menores (`largura < 1000 || altura < 600`) são ampliados em até `2x`.
- **Nivelamento de iluminação (`nivelarIluminacao`):** divide a imagem em grade de até `16×16` células, estima o tom do papel em cada célula pela média dos pixels `>= média` (separando papel de tinta) e nivela com interpolação bilinear. Quando o fundo já é uniforme (`bgMax - bgMin < 20`), pequeno (`< 4×4`) ou escuro demais (`bgMin < 25`), cai para o ajuste por histograma `[p2, p98]` + contraste `1.15`.
- **Alinhamento de curvatura (`alinharCurvaturaPorFaixas`):** mede a inclinação dominante em 4 faixas horizontais (`10%–30%`, `30%–50%`, `50%–72%`, `72%–92%`) maximizando a concentração horizontal dos pixels escuros entre `-8°` e `+8°` (passo `0,5°`). Só altera a imagem quando alguma faixa supera `0°` em pelo menos `5%`, aplicando cisalhamento vertical suave linha a linha.
- **Liberação determinística:** após o reconhecimento, `imagemPreparada?.liberar()` zera `canvas.width` e `canvas.height` no bloco `finally`.

## Limites conhecidos

Por rodar 100% local no navegador via WASM, a primeira inicialização baixa ~10 MB de pesos + runtime WASM (depois mantidos em cache), e dobras muito agudas ou perspectivas acima de `~8°` ainda fogem do alcance do alinhamento por cisalhamento — nesses casos, o recorte pré-OCR ajuda a isolar apenas o bloco de texto desejado.
