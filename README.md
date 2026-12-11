<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg" />
    <img src="docs/assets/logo-dark.svg" alt="audile" height="54" />
  </picture>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-8957e5?style=flat-square&labelColor=242428" alt="license GPL-3.0" /></a>
    <a href="docs/arquitetura.md"><img src="https://img.shields.io/badge/angular-21%20LTS-dd0031?style=flat-square&labelColor=242428" alt="angular 21 LTS" /></a>
    <a href="public/manifest.webmanifest"><img src="https://img.shields.io/badge/offline-PWA-3fb950?style=flat-square&labelColor=242428" alt="offline PWA" /></a>
    <a href="https://sonarcloud.io/summary/new_code?id=diasgarcia_audile"><img src="https://sonarcloud.io/api/project_badges/measure?project=diasgarcia_audile&metric=alert_status" alt="Quality Gate Status" /></a>
    <a href="https://sonarcloud.io/summary/new_code?id=diasgarcia_audile"><img src="https://sonarcloud.io/api/project_badges/measure?project=diasgarcia_audile&metric=coverage" alt="Coverage" /></a>
  </p>

  <p>
    Leitura em voz alta e OCR minimalista<br />
    que rodam direto no seu navegador.
  </p>

  <p>
    <a href="https://diasgarcia.github.io/audile/">Abrir app</a> ·
    <a href="docs/arquitetura.md">Arquitetura</a> ·
    <a href="docs/pipeline-ocr.md">Pipeline OCR</a> ·
    <a href="docs/leitura-e-ui.md">Leitura &amp; UI</a>
  </p>
</div>

<br />

Cole trechos de PDFs e e-books, jogue um print ou fotografe a página de um livro. O audile permite recortar e girar a imagem antes da leitura, extrai o texto localmente com PaddleOCR ONNX, limpa hifenizações e quebras de coluna, corrige sombras e curvatura em fotos e lê tudo em voz alta direto no navegador — sem backend e sem enviar seus arquivos para nenhum servidor.

![Demonstração do audile](docs/assets/demo.gif)

## O que resolve

- **Limpeza automática ao colar:** junta palavras hifenizadas, corrige ligaduras (`ﬁ`, `ﬂ`), remove números de página isolados e preserva parágrafos naturais ao colar de PDFs, e-books ou OCR.
- **OCR local sob demanda (PaddleOCR ONNX + `onnxruntime-web`):** carrega o runtime WASM e o modelo único `latin` (`PP-OCRv3_mobile_det` + `latin_PP-OCRv5_mobile_rec`) só quando chega uma imagem, cobrindo `PT`, `EN`, `ES`, `FR`, `DE` e `IT` em um único conjunto de pesos em cache local.
- **Recorte, rotação e tratamento de fotos reais:** antes do OCR, um overlay minimalista permite recortar (cantos e bordas) e girar `90°`; depois, o pipeline em canvas redimensiona até `2400px`, nivela sombras (*flat-field*) e alinha inclinação/curvatura por faixas.
- **Leitura fluida com destaque sincronizado:** player embutido via Web Speech API (`1x` a `2x`) com pré-enfileiramento de frases, sublinhado minimalista via CSS Custom Highlight API, salto com 1 toque sem abrir teclado no celular e interface isolada (`aria-hidden="true"`) para o leitor nativo do Edge (*Microsoft Francisca*) narrar só o conteúdo.
- **Multilíngue e PWA:** alterna voz do player e `lang` da página entre `PT`, `EN`, `ES`, `FR`, `DE` e `IT` com persistência local no `localStorage`.

## Uso rápido

| Ação | Atalho / Controle | Comportamento |
| --- | --- | --- |
| Colar texto ou print | `Ctrl + V` ou `⋮ → Colar` | Trata ruídos de texto ou abre o recorte antes do OCR |
| Ler print, foto ou câmera | Arrastar no editor ou `⋮ → Imagem / Câmera` | Abre recorte/rotação, pré-processa e anexa como novo parágrafo |
| Reproduzir / Pausar | `Ctrl + Enter` ou `▶` / `⏸` | Inicia (a partir do cursor/seleção) ou pausa o player embutido |
| Pular durante a leitura | 1 toque / clique no trecho | Pula direto para a frase tocada sem abrir o teclado no celular |
| Velocidade | `1x` .. `2x` | Ajusta o ritmo e reinicia a frase atual na nova taxa |
| Idioma | `⋮ → 🌐` | Expande a grade no próprio card e troca voz TTS + `lang` |
| Parar leitura / Limpar | `Esc` (1º para, 2º limpa) ou `⋮ → Lixeira` | Para a fala mantendo o texto; pressionar `Esc` novamente limpa o editor |
| Ler em voz alta (Edge) | `Ctrl + Shift + U` | Usa a voz neural nativa do Edge direto no texto |

## Desenvolvimento

```bash
npm install
npm start            # Servidor local em http://localhost:4200
npm run test:ci      # Testes Vitest com 100% de cobertura obrigatória
npm run build:pages  # Build estático em dist/audile/browser
```

## Documentação

- [Arquitetura](docs/arquitetura.md) — estrutura modular, estado com Signals, abstrações de DOM/browser e PWA.
- [Pipeline de OCR e Pré-processamento](docs/pipeline-ocr.md) — PaddleOCR ONNX sob demanda, recorte pré-OCR, grade *flat-field*, alinhamento por faixas e gerenciamento de memória.
- [Leitura (TTS), Limpeza de Texto e UI](docs/leitura-e-ui.md) — higienização ao colar, destaque sincronizado, salto por toque, pré-enfileiramento, estimativa de tempo e sanfona sem texto no DOM.
- [Testes, Cobertura e Deploy](docs/testes-e-deploy.md) — Vitest com threshold de 100% por arquivo, DevContainer e publicação no GitHub Pages.
