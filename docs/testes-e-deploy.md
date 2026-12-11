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

## Scripts e ambiente

- **DevContainer:** configurado em [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json).
- **Budgets de build (`production`):** bundle inicial limitado a `500kB` (aviso) / `1MB` (erro) e estilos por componente limitados a `8kB` (aviso) / `16kB` (erro).
- **Comandos:**
  - `npm start` — servidor local de desenvolvimento (`ng serve`).
  - `npm run test:ci` — executa toda a suíte uma única vez com verificação dos thresholds de 100%.
  - `npm run build:pages` — gera o build estático com `--base-href /audile/` em `dist/audile/browser`.

## CI e análise estática (SonarQube Cloud)

O workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) executa em toda `pull_request` direcionada à `main`:

1. Roda `npm run test:ci`, validando o threshold de 100% e gerando o relatório `coverage/audile/lcov.info`.
2. Envia a análise estática e a cobertura `lcov` para o **SonarQube Cloud** (`diasgarcia_audile`) via `SonarSource/sonarqube-scan-action@v5` usando [`sonar-project.properties`](../sonar-project.properties) e o secret `SONAR_TOKEN` (pulando apenas em PRs de forks externos onde o secret não está disponível).

## Deploy contínuo (GitHub Pages)

O workflow [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) dispara a cada `push` em `main` (ou `workflow_dispatch`):

1. Executa `npm ci` e `npm run test:ci` (falha o deploy se qualquer arquivo cair abaixo de 100% de cobertura).
2. Atualiza o painel da `main` no **SonarQube Cloud** (evitando rodar a suíte de testes em duplicidade no merge).
3. Gera o artefato estático com `npx ng build --base-href "/${{ github.event.repository.name }}/"`.
4. Publica apenas `dist/audile/browser` no GitHub Pages via `actions/upload-pages-artifact@v3` e `actions/deploy-pages@v4`.

Arquivos em `docs/` ficam versionados apenas no repositório como documentação técnica e não entram no bundle publicado.
