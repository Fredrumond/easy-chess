# Easy Chess

Revisa as suas partidas no navegador: PGN, Chess.com, Stockfish e o explorador da sua base.

O login com e-mail e senha é opcional: nenhuma tela exige conta. Com a conta conectada, as partidas ficam na conta e acompanham você em outro dispositivo. Nesta versão entram as sincronizadas com o Chess.com. Estudos e análises do motor continuam neste navegador.

Sirva a pasta com `python3 -m http.server 8765` e abra http://localhost:8765

Em Dados, informe o nick como no PGN e sincronize o Chess.com, ou arraste um arquivo `.pgn`.

O motor é Stockfish 19 lite. Este projeto é GNU GPL-3.0 — veja `LICENSE`.

Site: https://fredrumond.github.io/easy-chess/

## Fluxo de branches

GitHub Pages publica **somente** o que está em `main`.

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

Leva `develop` para `main`. O merge em `main` publica o GitHub Pages. A tag cria a GitHub Release.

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
