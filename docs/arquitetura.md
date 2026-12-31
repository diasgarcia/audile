# Arquitetura

O **audile** roda inteiramente no navegador com **Angular 22** em arquitetura *standalone* e detecção de mudanças `OnPush` (modo zoneless em produção e testes). Não há backend nem envio de texto, PDFs ou imagens para servidores da aplicação.

## Fluxo de componentes e serviços

```mermaid
flowchart LR
  Editor["EditorComponent<br/>(modo foco, destaque, undo, toque)"] --> App["AppComponent<br/>(signals, fila OCR e compartilhamento)"]
  Cropper["ImageCropperComponent<br/>(recorte, rotação 90° e fila)"] --> App
  PdfRange["PdfRangeComponent<br/>(intervalo de páginas)"] --> App
  Toolbar["ToolbarComponent<br/>(sanfona, preferências, tradutor e voz)"] --> App
  App --> StatusBar["StatusBarComponent<br/>(status + tempo)"]

  App --> TextUtil["text.util.ts<br/>(tratarTexto / Markdown / segmentos)"]
  App --> ShareUtil["share-link / share-target<br/>(link #t= / .txt / Share Target)"]
  App --> Storage["StorageService<br/>(localStorage)"]
  App --> Speech["SpeechService<br/>(Web Speech + Wake Lock + Media Session)"]
  Speech --> SpeechText["speech-text.util.ts<br/>(normalização de pronúncia + offsets)"]
  App --> Translation["TranslationService<br/>(Bergamot WASM Worker + Cache API)"]
  Translation --> TranslationUtil["translation.util.ts<br/>(pares / pivô EN / cache HF)"]
  App --> Import["ImportService<br/>(arquivos, clipboard, fila OCR e PDF)"]
  Import --> Pdf["PdfService<br/>(pdfjs-dist v6 lazy + fallback OCR)"]
  Import --> Ocr["OcrService<br/>(Web Worker + PaddleOCR ONNX lazy)"]
  Pdf --> Ocr
  Ocr --> Preproc["image-preprocessor.util.ts<br/>(canvas + flat-field + faixas)"]
  Ocr --> Paddle["paddle-ocr.util.ts<br/>(DBNet + CTC + SHA-256)"]
  App --> Status["StatusService<br/>(toast temporário)"]
```

## Organização de arquivos

```text
.
├── .devcontainer/
│   └── devcontainer.json
├── .github/workflows/
│   ├── ci.yml
│   └── deploy.yml
├── docs/
│   ├── assets/
│   │   ├── demo.gif
│   │   ├── logo-dark.svg
│   │   └── logo-light.svg
│   ├── arquitetura.md
│   ├── pipeline-ocr.md
│   ├── leitura-e-ui.md
│   └── testes-e-deploy.md
├── public/
│   ├── icons/icon.svg
│   ├── manifest.webmanifest
│   └── sw.js
└── src/
    ├── index.html
    ├── main.ts
    ├── styles.scss
    ├── styles/
    │   └── _tokens.scss
    └── app/
        ├── app.config.ts
        ├── app.{ts,html,spec.ts}
        ├── shared/
        │   ├── icon/icon.component.{ts,spec.ts}
        │   └── repo-link/repo-link.component.{ts,html,scss,spec.ts}
        ├── core/
        │   ├── models/reading.model.ts
        │   ├── tokens/browser.tokens.{ts,spec.ts}
        │   ├── workers/ocr.worker.ts
        │   ├── utils/
        │   │   ├── image-crop/image-crop.util.{ts,spec.ts}
        │   │   ├── image-preprocessor/image-preprocessor.util.{ts,spec.ts}
        │   │   ├── ocr-worker-host/ocr-worker-host.util.{ts,spec.ts}
        │   │   ├── paddle-ocr/paddle-ocr.util.{ts,spec.ts}
        │   │   ├── share-link/share-link.util.{ts,spec.ts}
        │   │   ├── share-target/share-target.util.{ts,spec.ts}
        │   │   ├── speech-text/speech-text.util.{ts,spec.ts}
        │   │   ├── text/text.util.{ts,spec.ts}
        │   │   └── translation/translation.util.{ts,spec.ts}
        │   └── services/
        │       ├── import/import.service.{ts,spec.ts}
        │       ├── ocr/ocr.service.{ts,spec.ts}
        │       ├── pdf/pdf.service.{ts,spec.ts}
        │       ├── speech/speech.service.{ts,spec.ts}
        │       ├── status/status.service.{ts,spec.ts}
        │       ├── storage/storage.service.{ts,spec.ts}
        │       └── translation/translation.service.{ts,spec.ts}
        └── features/reader/
            ├── editor/
            │   ├── editor.component.{ts,html,scss,spec.ts}
            │   └── page-scrubber/page-scrubber.component.{ts,html,scss,spec.ts}
            ├── image-cropper/
            │   ├── image-cropper.component.{ts,html,scss,spec.ts}
            │   └── crop-queue/crop-queue.component.{ts,html,scss,spec.ts}
            ├── pdf-range/pdf-range.component.{ts,html,scss,spec.ts}
            ├── status-bar/status-bar.component.{ts,html,scss,spec.ts}
            └── toolbar/
                ├── _toolbar-shared.scss
                ├── toolbar.component.{ts,html,scss,spec.ts}
                ├── toolbar-actions/toolbar-actions.component.{ts,html,scss,spec.ts}
                ├── toolbar-settings/toolbar-settings.component.{ts,html,scss,spec.ts}
                ├── toolbar-translate/toolbar-translate.component.{ts,html,scss,spec.ts}
                └── toolbar-voice-selector/toolbar-voice-selector.component.{ts,html,scss,spec.ts}
```

## Isolamento de APIs do navegador (`browser.tokens.ts`)

Todas as dependências globais do ambiente ficam atrás de `InjectionToken` em [`src/app/core/tokens/browser.tokens.ts`](../src/app/core/tokens/browser.tokens.ts):

| Token | Finalidade |
| --- | --- |
| `WINDOW_TOKEN` | Acesso a `navigator.clipboard`, `navigator.share`, `getSelection`, `location`, `history`, `userAgent` e `document` |
| `LOCAL_STORAGE_TOKEN` | Proteção contra exceções em abas anônimas restritas |
| `SPEECH_SYNTHESIS_TOKEN` | Desacoplamento da `window.speechSynthesis` |
| `WAKE_LOCK_TOKEN` | Desacoplamento da Screen Wake Lock API (`navigator.wakeLock`) |
| `MEDIA_SESSION_TOKEN` | Desacoplamento da Media Session API (`navigator.mediaSession`) |
| `ONNX_RUNTIME_LOADER_TOKEN` | Dynamic `import('onnxruntime-web/wasm')` sob demanda |
| `OCR_ASSET_FETCHER_TOKEN` | Download em stream com Cache API (`audile-paddleocr-latin-v2`), validação SHA-256 e progresso real |
| `OCR_WORKER_FACTORY_TOKEN` | Criação do `Worker` de inferência PaddleOCR com fallback para thread principal |
| `IMAGE_PREPROCESSOR_TOKEN` | Pipeline de canvas antes do reconhecimento |
| `OCR_IDLE_TIMEOUT_MS` | Timeout padrão de `25 minutos` (`OCR_IDLE_TIMEOUT_DEFAULT_MS`) para liberar as sessões ONNX |
| `PDF_JS_LOADER_TOKEN` | Dynamic `import('pdfjs-dist')` sob demanda com configuração de `workerSrc` |
| `SHARE_TARGET_CONSUMER_TOKEN` | Leitura e limpeza do cache temporário `audile-share-target` preenchido pelo Service Worker |
| `TRANSLATION_WORKER_FACTORY_TOKEN` | Criação sob demanda do Web Worker Bergamot (`assets/bergamot/translator-worker.js`) |
| `TRANSLATION_ASSET_FETCHER_TOKEN` | Download em stream com Cache API (`audile-bergamot-v1`) e progresso dos modelos Firefox Translations |

Esse desenho permite injetar dublês em todos os testes sem depender de rede, APIs nativas de áudio ou DOM global real.

## Persistência local e PWA

- **`StorageService`:** salva `audile:texto`, `audile:velocidade`, `audile:idioma`, `audile:voz:<idioma>`, `audile:tema` e `audile:fonte`, validando valores na leitura antes de aplicar no estado. Ao limpar o texto, remove a chave `audile:texto` do `localStorage`.
- **PWA (`public/`):** `manifest.webmanifest`, `icons/icon.svg` e `sw.js` (`audile-v2`) permitem instalar o app no desktop e no celular com carregamento offline da casca estática e recebimento de arquivos/textos via **Web Share Target API** (`POST ./share-target` → cache temporário `audile-share-target` → redirecionamento `303` para `./?shared=1`).
