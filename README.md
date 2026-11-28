# Audile

> *audīre* (ouvir) + *legere* (ler)

Bloco de notas minimalista em modo escuro para leitura em voz alta (TTS) de textos e prints via OCR (como livros digitais e PDFs protegidos), desenvolvido com **Angular 21 LTS (TypeScript estrito, standalone components, signals e SCSS)**, 100% estático e publicado via GitHub Actions no **GitHub Pages**.

## O que faz

- **Limpeza automática de OCR ao colar (`Ctrl + V`):** junta palavras quebradas por hífen (`-\n`), corrige ligaduras comuns (`ﬁ`, `ﬂ`), remove números de página isolados, corrige espaços antes de pontuação, preserva quebras de parágrafo naturais e elimina espaços duplicados.
- **Colagem contínua de vários trechos:** ao colar novos prints em sequência, separa automaticamente por parágrafo.
- **OCR direto de imagem sob demanda (`tesseract.js`):** ao colar, arrastar ou enviar uma imagem, ela passa por redimensionamento automático (ampliação em prints pequenos e redução para até `2400px` em fotos de câmera), nivelamento automático de iluminação contra sombras em fotos de páginas físicas, alinhamento suave de curvatura e inclinação por faixas horizontais, ajuste de contraste e margem branca antes da leitura no idioma selecionado. Ao colar apenas texto, o módulo de OCR nem sequer é baixado.
- **Limpador automático de memória (25 minutos):** após 25 minutos sem uso de OCR, o Web Worker do Tesseract é encerrado automaticamente (`worker.terminate()`) para liberar memória RAM, mantendo o modelo em cache do navegador.
- **Leitura fluida no Microsoft Edge:** interface limpa com `aria-hidden="true"` e zero nós de texto nos botões da barra, evitando que a voz neural (**Microsoft Francisca**) narre elementos da UI.
- **Player embutido com velocidade (`1x` a `2x`) e idiomas:** dock flutuante para reproduzir, pausar, parar, ajustar a velocidade e escolher o idioma pelo ícone de globo (`Português`, `English`, `Español`, `Français`, `Deutsch`, `Italiano`), trocando simultaneamente o modelo do OCR, a voz do player e o idioma da página para o leitor do Edge.
- **Salvamento local e PWA:** persiste o texto, a velocidade e o idioma no `localStorage` e pode ser instalado como app (PWA) no desktop ou celular.

## Como usar

1. Abra a página no **Microsoft Edge** (Desktop, Android ou iOS) para usar a voz neural **Francisca**, ou em qualquer outro navegador.
2. Capture o texto via OCR (`Win + Shift + S` no Windows 11), tire um print ou fotografe a página de um livro físico.
3. Envie o conteúdo para o editor:
   - **Texto ou print copiado (Desktop):** cole com `Ctrl + V` (ou botão **Colar**).
   - **Print ou foto no iOS / PC:** toque no botão de **Imagem** no dock (no iOS o menu nativo já oferece *Fototeca* e *Tirar Foto*).
   - **Android:** use o botão de **Imagem** para prints da galeria ou o botão dedicado de **Câmera** no dock para fotografar a página do livro direto.
4. Inicie a leitura:
   - **Player da página:** clique em **Ler agora** no dock do canto inferior direito (e ajuste a velocidade entre `1x` e `2x`).
   - **Leitor nativo do Edge (Desktop):** `Ctrl + Shift + U` (ou botão direito > *Ler em voz alta*).
   - **Leitor nativo do Edge (Celular):** Menu (`≡` ou `...`) > *Ler em voz alta*.
5. Pressione `Esc` ou clique na **Lixeira** para limpar e colar o próximo trecho.

## Desenvolvimento e testes

Projeto configurado com DevContainer em `.devcontainer/devcontainer.json`.

```bash
npm install
npm start          # Servidor local em http://localhost:4200
npm run test:ci    # Testes unitários (padrão AAA) + 100% de cobertura obrigatória
npm run build:pages # Build estático com --base-href /audile/
```

## Deploy no GitHub Pages

O workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) executa `npm run test:ci` (exigindo 100% de cobertura) e publica `dist/audile/browser` no GitHub Pages a cada push na `main`. No repositório do GitHub, basta manter **Settings → Pages → Source: GitHub Actions**.

## Estrutura do projeto

```text
.
├── .devcontainer/
│   └── devcontainer.json
├── .github/workflows/
│   └── deploy.yml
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
        │   ├── utils/
        │   │   ├── text.util.{ts,spec.ts}
        │   │   └── image-preprocessor.util.{ts,spec.ts}
        │   └── services/
        │       ├── ocr.service.{ts,spec.ts}
        │       ├── speech.service.{ts,spec.ts}
        │       ├── status.service.{ts,spec.ts}
        │       └── storage.service.{ts,spec.ts}
        └── features/reader/
            ├── editor/editor.component.{ts,html,scss,spec.ts}
            ├── status-bar/status-bar.component.{ts,html,scss,spec.ts}
            └── toolbar/toolbar.component.{ts,html,scss,spec.ts}
```
