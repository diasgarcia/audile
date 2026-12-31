<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.svg" />
    <img src="docs/assets/logo-dark.svg" alt="audile" height="54" />
  </picture>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-8957e5?style=flat-square&labelColor=242428" alt="license AGPL-3.0" /></a>
    <a href="docs/arquitetura.md"><img src="https://img.shields.io/badge/angular-22-dd0031?style=flat-square&labelColor=242428" alt="angular 22" /></a>
    <a href="public/manifest.webmanifest"><img src="https://img.shields.io/badge/offline-PWA-3fb950?style=flat-square&labelColor=242428" alt="offline PWA" /></a>
    <a href="https://sonarcloud.io/summary/new_code?id=diasgarcia_audile"><img src="https://img.shields.io/sonar/quality_gate/diasgarcia_audile?server=https%3A%2F%2Fsonarcloud.io&style=flat-square&labelColor=242428&label=sonar" alt="sonar quality gate" /></a>
  </p>

  <p>
    Leitura em voz alta, tradução local, PDF e OCR minimalista<br />
    que rodam direto no seu navegador.
  </p>

  <p>
    <a href="https://audile.diasgarcia.com/">Abrir app</a> ·
    <a href="docs/arquitetura.md">Arquitetura</a> ·
    <a href="docs/pipeline-ocr.md">Pipeline OCR &amp; PDF</a> ·
    <a href="docs/leitura-e-ui.md">Leitura &amp; UI</a>
  </p>
</div>

<br />

Cole trechos de PDFs e e-books, importe arquivos `.pdf`, `.txt` ou `.md`, jogue prints ou fotografe páginas de um livro. O audile permite selecionar várias fotos com fila de miniaturas para recortar e girar só o que precisar, extrai o texto localmente com PaddleOCR ONNX em Web Worker (com verificação de integridade SHA-256), limpa hifenizações, Markdown e quebras de coluna, lê tudo em voz alta com modo foco, normalização de pronúncia e controles de mídia — sem backend e sem enviar seus arquivos para nenhum servidor.

![Demonstração do audile](docs/assets/demo.gif)

## O que resolve

- **Limpeza automática e importação de textos (`.txt` e `.md`):** junta palavras hifenizadas, corrige ligaduras (`ﬁ`, `ﬂ`), remove números de página isolados, limpa marcações básicas de Markdown (títulos, negrito/itálico, links, listas e cercas de código) e preserva parágrafos naturais com histórico de desfazer (`Ctrl + Z`).
- **OCR local em Web Worker e em lote (PaddleOCR ONNX + `onnxruntime-web`):** carrega o runtime WASM e o modelo único `latin` (`PP-OCRv3_mobile_det` + `latin_PP-OCRv5_mobile_rec`) sob demanda com commit SHA fixo e validação `SHA-256` antes do cache, aceitando múltiplas imagens em fila sequencial com miniaturas no recorte/rotação e pré-processamento calibrado (*flat-field*, dark mode e alinhamento por faixas).
- **Leitura de PDF sob demanda (`pdfjs-dist`):** importa PDFs pesquisáveis diretamente (com seletor de intervalo para documentos longos) e aplica fallback automático para OCR em PDFs escaneados (até 20 páginas por vez).
- **Leitura fluida com modo foco, retomada automática e controles nativos:** player via Web Speech API (`1x` a `2x`) com pré-enfileiramento de frases, omissão de pausa dupla no ponto final, normalização de pronúncia para abreviações e romanos contextuais, retomada automática da última frase lida (`audile:posicao`) com marcador visual discreto e abertura no ponto salvo, modo foco na frase ativa com sublinhado sincronizado palavra por palavra, auto-scroll suave, Screen Wake Lock (tela acesa), controles de mídia em fones Bluetooth/notificação (Media Session API) e interface isolada (`aria-hidden="true"`) para o leitor nativo do Edge (*Microsoft Francisca*).
- **Tradução local 100% no navegador (Bergamot WASM em Web Worker):** traduz textos entre **52 idiomas de origem** e os 6 idiomas de leitura do site (`PT`, `EN`, `ES`, `FR`, `DE`, `IT`) direto no navegador via modelos do Mozilla Firefox Translations baixados sob demanda e cacheados na Cache API (`audile-bergamot-v1`), com pivô automático via inglês, preservação de parágrafos e `Ctrl + Z`, ajustando automaticamente a voz do leitor para o idioma traduzido.
- **Personalização, modo páginas, PWA e compartilhamento sem backend:** modo de leitura em rolagem contínua ou paginado horizontal responsivo (1, 2 ou 3 páginas conforme a resolução, com barra discreta de navegação arrastável e `PageUp`/`PageDown`), tema claro/escuro, botão cíclico de tamanho de fonte (`A-` / `A` / `A+`), tradutor local, seletor de idioma (`PT`, `EN`, `ES`, `FR`, `DE`, `IT`) e de voz por idioma na sanfona de preferências; recebe imagens, PDFs e textos pelo menu **Compartilhar** do Android (Web Share Target) e compartilha textos por link comprimido `#t=...` (até `2.000` caracteres, compatível com Discord e Telegram) ou fallback automático em `.txt`.

## Uso rápido

| Ação | Atalho / Controle | Comportamento |
| --- | --- | --- |
| Colar texto ou print | `Ctrl + V` ou `⋮ → Colar` | Trata ruídos de texto ou abre o recorte antes do OCR |
| Importar imagens, PDF ou texto | Arrastar na janela ou `⋮ → Imagem / Câmera` | Aceita 1 ou várias imagens (com fila no recorte), `.pdf`, `.txt` e `.md` |
| Reproduzir / Pausar | `Ctrl + Enter`, `Espaço` (durante a fala) ou `▶` / `⏸` | Retoma do último trecho salvo (ou da seleção de texto) e pausa/retoma o player |
| Navegar entre frases | `←` / `→` ou 1 toque no trecho | Volta/avança frase (também via botões do fone/teclado multimídia) |
| Velocidade | `⋮ → 1x` .. `2x` | Ajusta o ritmo e reinicia a frase atual na nova taxa |
| Preferências | `⋮ → ⚙` | Alterna modo páginas/rolagem, tamanho da fonte, tradução local, tema, idioma e voz TTS |
| Virar página (modo páginas) | Roda do mouse, deslize, barra inferior ou `PageUp` / `PageDown` | Navega entre páginas quando a narração está pausada ou parada |
| Compartilhar | `⋮ → Compartilhar` | Gera/copia link `#t=...` (≤ 2.000 chars) ou compartilha/baixa `.txt` |
| Parar / Reiniciar posição / Limpar | `Esc` ou `⋮ → Lixeira` | 1º `Esc` para a fala; próximo remove o marcador e volta ao início; seguinte limpa o editor |
| Ler em voz alta (Edge) | `Ctrl + Shift + U` | Usa a voz neural nativa do Edge direto no texto |

## Desenvolvimento

```bash
npm install
npm start            # Servidor local em http://localhost:4200
npm run test:ci      # Testes Vitest com 100% de cobertura obrigatória
npm run build:pages  # Build estático em dist/audile/browser
npm run typecheck:e2e && npm run test:e2e  # Suíte Playwright E2E (Desktop + Mobile)
```

## Documentação

- [Arquitetura](docs/arquitetura.md) — estrutura modular, estado com Signals, abstrações de DOM/browser e PWA.
- [Pipeline de OCR e PDF](docs/pipeline-ocr.md) — PaddleOCR ONNX em Web Worker com integridade SHA-256, recorte em lote, pré-processamento e leitura de PDF sob demanda.
- [Leitura (TTS), Limpeza de Texto e UI](docs/leitura-e-ui.md) — higienização de texto/Markdown, normalização de pronúncia, modo foco, Media Session, compartilhamento e sanfona sem texto no DOM.
- [Testes, Cobertura e Deploy](docs/testes-e-deploy.md) — Vitest com threshold de 100% por arquivo, SonarQube Cloud, DevContainer e publicação no GitHub Pages.
