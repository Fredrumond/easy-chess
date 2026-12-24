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
- `feature/<nome>` — sai de `develop` e abre PR para `develop`.

```bash
git checkout develop
git pull origin develop
git checkout -b feature/minha-feature
# ... commits ...
git push -u origin HEAD
gh pr create --base develop
```

Para ir ao ar: PR de `develop` para `main`. Correção urgente em produção: `hotfix/<nome>` a partir de `main`, PR para `main` e depois merge de volta em `develop`.
