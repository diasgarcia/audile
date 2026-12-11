# Arquitetura

O **audile** roda inteiramente no navegador com **Angular 22** em arquitetura *standalone* e detecção de mudanças `OnPush` (preparada para modo zoneless em testes). Não há backend nem envio de texto ou imagens para servidores da aplicação.

## Fluxo de componentes e serviços

```mermaid
flowchart LR
  Editor["EditorComponent<br/>(paste, drop, destaque, toque)"] --> App["AppComponent<br/>(signals e orquestração)"]
  Cropper["ImageCropperComponent<br/>(recorte e rotação 90°)"] --> App
  Toolbar["ToolbarComponent<br/>(sanfona e idioma)"] --> App
  App --> StatusBar["StatusBarComponent<br/>(status + tempo)"]

  App --> TextUtil["text.util.ts<br/>(tratarTexto / segmentos / estatísticas)"]
  App --> Storage["StorageService<br/>(localStorage)"]
  App --> Speech["SpeechService<br/>(Web Speech API + buffer)"]
  App --> Ocr["OcrService<br/>(PaddleOCR ONNX lazy)"]
  Ocr --> Preproc["image-preprocessor.util.ts<br/>(canvas + flat-field + faixas)"]
  Ocr --> Paddle["paddle-ocr.util.ts<br/>(DBNet + CTC)"]
  App --> Status["StatusService<br/>(toast temporário)"]
```

## Organização de arquivos

```text
.
├── .devcontainer/
│   └── devcontainer.json
├── .github/workflows/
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
    └── app/
        ├── app.config.ts
        ├── app.{ts,html,spec.ts}
        ├── core/
        │   ├── models/reading.model.ts
        │   ├── tokens/browser.tokens.{ts,spec.ts}
        │   ├── workers/ocr.worker.ts
        │   ├── utils/
        │   │   ├── image-crop/image-crop.util.{ts,spec.ts}
        │   │   ├── image-preprocessor/image-preprocessor.util.{ts,spec.ts}
        │   │   ├── ocr-worker-host/ocr-worker-host.util.{ts,spec.ts}
        │   │   ├── paddle-ocr/paddle-ocr.util.{ts,spec.ts}
        │   │   └── text/text.util.{ts,spec.ts}
        │   └── services/
        │       ├── ocr/ocr.service.{ts,spec.ts}
        │       ├── pdf/pdf.service.{ts,spec.ts}
        │       ├── speech/speech.service.{ts,spec.ts}
        │       ├── status/status.service.{ts,spec.ts}
        │       └── storage/storage.service.{ts,spec.ts}
        └── features/reader/
            ├── editor/editor.component.{ts,html,scss,spec.ts}
            ├── image-cropper/image-cropper.component.{ts,html,scss,spec.ts}
            ├── pdf-range/pdf-range.component.{ts,html,scss,spec.ts}
            ├── status-bar/status-bar.component.{ts,html,scss,spec.ts}
            └── toolbar/toolbar.component.{ts,html,scss,spec.ts}
```

## Isolamento de APIs do navegador (`browser.tokens.ts`)

Todas as dependências globais do ambiente ficam atrás de `InjectionToken` em [`src/app/core/tokens/browser.tokens.ts`](../src/app/core/tokens/browser.tokens.ts):

| Token | Finalidade |
| --- | --- |
| `WINDOW_TOKEN` | Acesso a `navigator.clipboard`, `getSelection`, `userAgent` e `document` |
| `LOCAL_STORAGE_TOKEN` | Proteção contra exceções em abas anônimas restritas |
| `SPEECH_SYNTHESIS_TOKEN` | Desacoplamento da `window.speechSynthesis` |
| `ONNX_RUNTIME_LOADER_TOKEN` | Dynamic `import('onnxruntime-web/wasm')` sob demanda |
| `OCR_ASSET_FETCHER_TOKEN` | Download em stream com Cache API (`audile-paddleocr-latin-v1`) e progresso real |
| `IMAGE_PREPROCESSOR_TOKEN` | Pipeline de canvas antes do reconhecimento |
| `OCR_IDLE_TIMEOUT_MS` | Timeout padrão de `25 minutos` (`OCR_IDLE_TIMEOUT_DEFAULT_MS`) para liberar as sessões ONNX |

Esse desenho permite injetar dublês em todos os testes sem depender de rede, APIs nativas de áudio ou DOM global real.

## Persistência local e PWA

- **`StorageService`:** salva `audile:texto`, `audile:velocidade` e `audile:idioma`, validando valores na leitura (`ehVelocidadeValida` e `ehIdiomaValido`) antes de aplicar no estado. Ao limpar o texto, remove a chave `audile:texto` do `localStorage`.
- **PWA (`public/`):** `manifest.webmanifest`, `icons/icon.svg` e `sw.js` permitem instalar o app no desktop e no celular com carregamento offline da casca estática.
