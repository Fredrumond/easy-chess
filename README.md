# Easy Chess

Revisa as suas partidas no navegador: PGN, Chess.com, Stockfish e o explorador da sua base.

Ver partidas e estudos exige conta conectada. Como funciona continua aberto sem login. Toda partida importada fica na conta, inclusive o PGN. Análises do motor, estudos, nick e preferências ficam na conta. A análise escrita do treinador é a pedido, gerada por IA, e nesta versão não está aberta a todas as contas. Tema e menu recolhido ficam neste aparelho. A sessão do login fica no navegador.

Sirva a pasta com `python3 -m http.server 8765` e abra http://localhost:8765

Para o treinador em local: copie `server/.env.example` para `server/.env`, preencha as variáveis e rode `node server/index.js`. Em localhost o app já aponta para `http://localhost:8787`.

Entre na conta, informe o nick como no PGN em Dados e sincronize o Chess.com, ou arraste um arquivo `.pgn`.

O motor é Stockfish 19 lite. Este projeto é GNU GPL-3.0 — veja `LICENSE`.

## Publicar

Produção: [Railway Website](https://docs.railway.com/websites) a partir de `main`. Site estático, sem container.

O que sobe é só o conteúdo de `public/`, montado por `scripts/stage-site.sh`: `index.html`, `css/`, `js/`, `data/`, `vendor/`, `LICENSE` e `_headers`. Docs, testes, migrations e workflows ficam de fora.

### Railway

O projeto no Railway precisa de **dois serviços** no mesmo repositório. Um só Website não sobe a API do treinador.

1. Em [railway.com/new](https://railway.com/new), escolha **Website** e conecte este repositório.
2. Produção na branch `main`. Ative *PR environments* se quiser preview.
3. No serviço do site, em Settings:
   - **Build command:** `sh scripts/stage-site.sh`
   - **Output directory:** `public`
   - **Website type:** Static site
   - Sem start command (senão vira container e deixa de ser grátis)
4. Depois do primeiro deploy, acrescente a URL em *Site URL* e *Redirect URLs* no Auth do Supabase.
5. Crie o segundo serviço (API do treinador) como abaixo. Sem ele o site continua no ar, e o botão do treinador não aparece.

Se tiver domínio próprio, acrescente em Networking e lance já nele.

Para conferir o pacote localmente: `sh scripts/stage-site.sh` e sirva `public/` com `python3 -m http.server 8765`. No dia a dia continue servindo a pasta do repositório, não `public/`. `server/` não entra nesse pacote.

### API do treinador (segundo serviço)

Container Node no mesmo projeto Railway, outro serviço, a partir do mesmo repositório. Não é Website estático. O Railway não cria este serviço sozinho: ele precisa existir no projeto, ligado a este repositório, com start command.

1. No mesmo projeto do Website, crie um serviço **Empty** / container (não Website).
2. Conecte o mesmo repositório `Fredrumond/easy-chess`, branch `main`.
3. Em Variables, defina `RAILWAY_DOCKERFILE_PATH=server/Dockerfile`. A imagem traz o Node 24 e já sobe o servidor: deixe Root Directory, build e start command vazios. Healthcheck: `/health`.
4. Gere um domínio público e confira se é a URL em `js/coach-config.js` (`PRODUCTION_URL`). Em localhost o app usa `http://localhost:8787`.
5. Variáveis (nomes em `server/.env.example`; sem colar segredos no repositório):
   - `PORT` — o Railway preenche
   - `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` — as mesmas do site (chave publicável, nunca `sb_secret_` / `service_role`)
   - `COACH_ALLOWED_USER_IDS` — UUID da conta, separados por vírgula
   - `COACH_CORS_ORIGINS` — origens locais (`http://localhost:8765`, `http://localhost:8766`) e a URL do site
   - `OPENROUTER_API_KEY` — chave **só** deste serviço, com teto de crédito no painel da OpenRouter; não reutilize o segredo `OPENROUTER_API_KEY` da revisão de PRs no GitHub Actions
   - `OPENROUTER_MODEL` — opcional; padrão `deepseek/deepseek-v4.1-flash-1214`
6. A espera do `POST /coach/analyze` pode ser de minutos. Confira `GET /health`.
7. Local: copie `server/.env.example` para `server/.env` e rode `node server/index.js` (porta 8787 se `PORT` estiver vazio). O processo lê `server/.env` se o arquivo existir.

O Website não depende deste container: se a API cair, o restante do app continua.

## Fluxo de branches

O Railway publica **somente** o que está em `main`.

- `main` — produção. Não commitar direto aqui.
- `develop` — integração. Base de todo o trabalho.
- `feat/<nome>`, `fix/<nome>`, `docs/<nome>` — saem de `develop` e abrem PR para `develop`.

Commits e título do PR seguem [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>[scope][!]: <description>
```

Tipos: `feat` `fix` `docs` `style` `refactor` `perf` `test` `build` `ci` `chore` `revert`. Descrição em português, no imperativo.

```bash
git checkout develop
git pull origin develop
git checkout -b feat/minha-feature
# commits: feat(ui): adiciona tema escuro
git push -u origin HEAD
gh pr create --base develop --title "feat(ui): adiciona tema escuro"
```

`feat` e `fix` que mudam o produto começam com Discovery em `docs/discovery/` (skill `discovery`). O corpo do PR segue o template (skill `delivery-summary`).

Preferir squash merge nas features. Correção urgente: `hotfix/<nome>` a partir de `main`, PR para `main` e merge de volta em `develop`.

## Revisão de PR

Todo PR para `develop` ou `main` precisa de uma aprovação. O workflow `Revisão de PR` comenta no formato da skill `code-review` (veredicto + BLOQUEADOR / AVISO / SUGESTÃO), com um modelo da [OpenRouter](https://openrouter.ai), as regras do `AGENTS.md` e o Discovery do PR quando existir. Ele não aprova. Rascunhos ficam de fora até serem marcados como prontos.

```bash
gh secret set OPENROUTER_API_KEY                      # obrigatório; o comando pede a chave
gh variable set OPENROUTER_MODEL --body "<modelo>"    # opcional; troca o modelo padrão
gh workflow run revisao-pr.yml -f pr=<número>         # revisa um PR sob demanda
```

## Release

Leva `develop` para `main`. O merge em `main` publica o site. A tag cria a GitHub Release.

Versão SemVer: `feat` sobe MINOR, `fix` sobe PATCH, `BREAKING CHANGE` sobe MAJOR.

```bash
git checkout develop
git pull origin develop
gh pr create --base main --head develop --title "chore(release): vX.Y.Z"
```

Neste PR use **merge commit** (não squash). Depois:

```bash
git checkout main
git pull origin main
git tag -a vX.Y.Z -m "chore(release): vX.Y.Z"
git push origin vX.Y.Z
```

O workflow `GitHub Release` gera as notas a partir dos Conventional Commits.
