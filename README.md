# Easy Chess

Revisa as suas partidas no navegador: PGN, Chess.com, Stockfish e o explorador da sua base.

Tudo fica no seu browser. Não há conta nem servidor.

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

Preferir squash merge. Para ir ao ar: PR de `develop` para `main`. Correção urgente: `hotfix/<nome>` a partir de `main`, PR para `main` e merge de volta em `develop`.
