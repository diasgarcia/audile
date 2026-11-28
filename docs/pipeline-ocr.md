# Pipeline de OCR e Pré-processamento

O reconhecimento de imagem roda localmente no navegador via `tesseract.js` sem bloquear o carregamento inicial nem baixar modelos quando o usuário trabalha apenas com texto.

## Carregamento sob demanda e ciclo de vida (`OcrService`)

1. **Importação preguiçosa:** `tesseract.js` entra apenas no `chunk` dinâmico carregado pelo `TESSERACT_LOADER_TOKEN` na primeira imagem enviada.
2. **Modelos e cache:** os workers usam `TESSDATA_BEST_LANG_PATH` (`https://tessdata.projectnaptha.com/4.0.0_best`) com cache local em `tessdata-best`, `preserve_interword_spaces: '1'` e `user_defined_dpi: '300'`.
3. **Troca de idioma:** ao mudar de idioma, se já houver um worker ativo para outra língua, `encerrarWorker()` finaliza o anterior antes de subir o novo.
4. **Limpeza automática de RAM:** após **25 minutos** sem uso (`OCR_IDLE_TIMEOUT_MS`), um timer encerra o Web Worker (`worker.terminate()`), mantendo os pesos em cache no navegador.

## Pipeline de imagem (`image-preprocessor.util.ts`)

```mermaid
flowchart TD
  Blob["Blob / Foto"] --> Decode["carregarImagem<br/>(createImageBitmap + fallback Image)"]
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
  Margin --> Tesseract["worker.recognize(canvas)"]
  Tesseract --> Cleanup["liberar() zera dimensões do canvas"]
```

### Etapas principais

- **Decodificação e escala:** `carregarImagem` tenta `createImageBitmap` e cai para `HTMLImageElement` + `URL.createObjectURL` se o browser não suportar. Fotos acima de `MAX_DIM = 2400` são reduzidas proporcionalmente; prints menores (`largura < 1000 || altura < 600`) são ampliados em até `2x`.
- **Nivelamento de iluminação (`nivelarIluminacao`):** divide a imagem em grade de até `16×16` células, estima o tom do papel em cada célula pela média dos pixels `>= média` (separando papel de tinta) e nivela com interpolação bilinear. Isso corrige sombras laterais comuns em fotos de páginas físicas sem depender de binarização fixa. Quando o fundo já é uniforme (`bgMax - bgMin < 20`), pequeno (`< 4×4`) ou escuro demais (`bgMin < 25`), cai para o ajuste por histograma `[p2, p98]` + contraste `1.15`.
- **Alinhamento de curvatura (`alinharCurvaturaPorFaixas`):** mede a inclinação dominante em 4 faixas horizontais (`10%–30%`, `30%–50%`, `50%–72%`, `72%–92%`) maximizando a concentração horizontal dos pixels escuros entre `-8°` e `+8°` (passo `0,5°`). Só altera a imagem quando alguma faixa supera `0°` em pelo menos `5%`, aplicando cisalhamento vertical suave linha a linha para não misturar linhas adjacentes em páginas curvadas.
- **Liberação determinística:** após `recognize()`, `imagemPreparada?.liberar()` zera `canvas.width` e `canvas.height` no bloco `finally`.

## Limites conhecidos

Por rodar 100% local com `tesseract.js`, ilustrações na margem ainda podem gerar ruído isolado quando ficam coladas ao texto, e dobras muito agudas ou perspectivas acima de `~8°` fogem do alcance do alinhamento por cisalhamento.
