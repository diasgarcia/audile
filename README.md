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

Cole trechos de PDFs e e-books, jogue um print ou fotografe a página de um livro. O audile limpa hifenizações e quebras de coluna, corrige sombras e curvatura em fotos e prepara tudo para você ouvir direto no navegador — sem backend e sem enviar seus arquivos para nenhum servidor.

![Demonstração do audile](docs/assets/demo.gif)

## O que resolve

- **Limpeza automática ao colar:** junta palavras hifenizadas, corrige ligaduras (`ﬁ`, `ﬂ`), remove números de página isolados e preserva parágrafos naturais ao colar de PDFs, e-books ou OCR.
- **OCR local sob demanda (`tesseract.js`):** carrega o motor de OCR só quando você cola, arrasta ou envia uma imagem, mantendo texto puro instantâneo.
- **Tratamento automático de fotos reais:** redimensiona até `2400px`, nivela sombras de páginas físicas (*flat-field*) e corrige inclinação/curvatura progressiva por faixas antes de enviar ao Tesseract.
- **Leitura fluida e sem ruído de UI:** player embutido via Web Speech API (`1x` a `2x`) e interface isolada com `aria-hidden="true"` sem nós de texto nos botões para o leitor nativo do Edge (*Microsoft Francisca*) narrar só o conteúdo.
- **Multilíngue sincronizado e PWA:** alterna simultaneamente OCR, voz do player e `lang` da página entre `PT`, `EN`, `ES`, `FR`, `DE` e `IT`, com persistência local no `localStorage`.

## Uso rápido

| Ação | Atalho / Controle | Comportamento |
| --- | --- | --- |
| Colar texto ou print | `Ctrl + V` ou `⋮ → Colar` | Trata ruídos de texto ou extrai texto da imagem |
| Ler print, foto ou câmera | Arrastar no editor ou `⋮ → Imagem / Câmera` | Pré-processa localmente e anexa como novo parágrafo |
| Reproduzir / Pausar | `▶` / `⏸` | Inicia ou pausa o player embutido |
| Velocidade | `1x` .. `2x` | Ajusta o ritmo e reinicia a frase atual na nova taxa |
| Idioma | `⋮ → 🌐` | Expande a grade no próprio card e troca OCR + TTS + `lang` |
| Limpar editor | `Esc` ou `⋮ → Lixeira` | Para a fala e zera o conteúdo |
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
- [Pipeline de OCR e Pré-processamento](docs/pipeline-ocr.md) — carregamento sob demanda, grade *flat-field*, alinhamento por faixas e gerenciamento de memória.
- [Leitura (TTS), Limpeza de Texto e UI](docs/leitura-e-ui.md) — higienização ao colar, estimativa de tempo por caracteres/pausas, seleção de vozes e sanfona sem texto no DOM.
- [Testes, Cobertura e Deploy](docs/testes-e-deploy.md) — Vitest com threshold de 100% por arquivo, DevContainer e publicação no GitHub Pages.
