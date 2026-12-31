# Testes, Cobertura e Deploy

## Estratégia de testes e cobertura obrigatória

O projeto usa **Vitest 5** com `jsdom` e `TestBed` (`provideZonelessChangeDetection()`). Os testes seguem o padrão comportamental **Arrange / Act / Assert** (separados por linhas em branco, sem depender de layout/pixels) e usam os tokens em [`browser.tokens.ts`](../src/app/core/tokens/browser.tokens.ts) para simular `Window`, `localStorage`, `speechSynthesis`, `onnxruntime-web` e Cache API.

O [`angular.json`](../angular.json) impõe **100% de cobertura por arquivo** (`perFile: true`) via `@vitest/coverage-v8`:

```json
"coverageThresholds": {
  "perFile": true,
  "statements": 100,
  "branches": 100,
  "functions": 100,
  "lines": 100
}
```

A exclusão de cobertura se restringe apenas ao bootstrap (`src/main.ts`, `src/app/app.config.ts`) e aos próprios arquivos `*.spec.ts`.

## Testes E2E (Playwright)

Além dos testes unitários no Vitest, o projeto mantém uma suíte **Playwright E2E** em [`e2e/`](../e2e/) estruturada com Page Objects (`e2e/pages/`), Sections por domínio (`e2e/sections/reader/`), Services de suporte (`e2e/services/mocks/speech.service.ts`), Fixture única (`e2e/fixtures/e2e.fixture.ts` com `_e2eConfig` automático por tag e factories de massa por domínio) e massas sintéticas (`e2e/data/*.data.ts` + `e2e/data/files/`). Cada spec importa exclusivamente da fixture.

- **Contrato de `data-testid`:** todos os controles, regiões e saídas observáveis expõem `data-testid` em inglês `kebab-case` (preservando `aria-hidden="true"` e ausência de nós de texto na toolbar).
- **4 jornadas combinatórias offline (`@e2e`) + 2 testes de runtime WASM real (`@external-dependency`, `@wasm`, `@ocr`, `@translation`):** as 4 jornadas padrão rodam em paralelo (`workers: 2`) nos projetos `desktop` (`1440×900`) e `mobile` (`Pixel 5`) contra `dist/audile/browser` servido por [`scripts/serve-dist.ts`](../scripts/serve-dist.ts), usando arquivos reais em `e2e/data/files/` (`sample-16-pages.pdf` e `ocr-sample.png`). Os testes em `e2e/tests/external-dependencies/` validam inferência real do PaddleOCR ONNX e do Bergamot WASM sob demanda (`npm run test:e2e:models`), fora do CI de deploy.
- **Artefatos:** grava `screenshot: 'on'` e `video: 'on'` com relatório HTML em `playwright-report/` e `test-results/`.

## Scripts e ambiente

- **DevContainer:** configurado em [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json).
- **Budgets de build (`production`):** bundle inicial limitado a `500kB` (aviso) / `1MB` (erro) e estilos por componente limitados a `8kB` (aviso) / `16kB` (erro).
- **Comandos:**
  - `npm start` — servidor local de desenvolvimento (`ng serve`).
  - `npm run test:ci` — executa toda a suíte Vitest uma única vez com verificação dos thresholds de 100%.
  - `npm run build:pages` — gera o build estático com `--base-href /` em `dist/audile/browser`.
  - `npm run typecheck:e2e` — valida tipagem TypeScript de `playwright.config.ts` e `e2e/**/*.ts`.
  - `npm run test:e2e` — executa a suíte Playwright padrão (`desktop` + `mobile`, excluindo `@external-dependency`).
  - `npm run test:e2e:models` — executa os testes E2E com modelos reais (`@external-dependency`, `@wasm`, `@ocr`, `@translation`) no Chromium Desktop.
  - `npm run test:e2e:report` — abre o relatório HTML com screenshots e vídeos gravados.

## CI e análise estática (SonarQube Cloud)

O workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) executa em toda `pull_request` direcionada à `main` (ou via `workflow_dispatch`):

1. Roda `npm run test:ci`, validando o threshold de 100% e gerando o relatório `coverage/audile/lcov.info`.
2. Envia a análise estática e a cobertura `lcov` para o **SonarQube Cloud** (`diasgarcia_audile`) via `SonarSource/sonarqube-scan-action` usando [`sonar-project.properties`](../sonar-project.properties) e o secret `SONAR_TOKEN` (pulando apenas em PRs de forks externos onde o secret não está disponível).
3. Gera o build estático (`npm run build:pages`), instala o Chromium e executa **todos os testes E2E** (`npm run typecheck:e2e && npm run test:e2e && npm run test:e2e:models`), publicando relatório, vídeos e screenshots como artefato.

## Deploy contínuo (Cloudflare Pages)

O workflow [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) dispara a cada `push` em `main` (ou `workflow_dispatch`):

1. Executa `npm ci` e `npm run test:ci` (falha o deploy se qualquer arquivo cair abaixo de 100% de cobertura).
2. Atualiza o painel da `main` no **SonarQube Cloud**.
3. Gera o artefato estático com `npm run build:pages`.
4. Instala o Chromium e executa `npm run typecheck:e2e && npm run test:e2e` (Desktop + Mobile, 4 workers no CI), limpando artefatos `playwright-e2e-artifacts` antigos e publicando relatório, vídeos e screenshots (`if: always()`, retenção de 7 dias).
5. Publica `dist/audile/browser` no **Cloudflare Pages** (`audile`).

## Release manual (GitHub Releases)

O workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) é acionado manualmente via `workflow_dispatch` escolhendo `patch`, `minor` ou `major`: valida testes e build, atualiza `package.json`/`package-lock.json`, cria e envia a tag `vX.Y.Z` na `main` e publica a GitHub Release com notas geradas automaticamente.

Arquivos em `docs/` e `e2e/` ficam versionados apenas no repositório e não entram no bundle publicado.
