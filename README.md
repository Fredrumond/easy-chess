# Easy Chess

Revisa as suas partidas no navegador: PGN, Chess.com, Stockfish e o explorador da sua base.

Ver, importar e sincronizar partidas exige conta conectada. Estudos e Como funciona continuam abertos sem login. Toda partida importada fica na conta, inclusive o PGN. Análises do motor, estudos e o nick continuam neste navegador.

Sirva a pasta com `python3 -m http.server 8765` e abra http://localhost:8765

Entre na conta, informe o nick como no PGN em Dados e sincronize o Chess.com, ou arraste um arquivo `.pgn`.

O motor é Stockfish 19 lite. Este projeto é GNU GPL-3.0 — veja `LICENSE`.

Site atual: https://fredrumond.github.io/easy-chess/

## Publicar

Produção alvo: [Railway Website](https://docs.railway.com/websites) a partir de `main`. Site estático, sem container. Até o corte, o GitHub Pages continua no ar.

O que sobe é só o conteúdo de `public/`, montado por `scripts/stage-site.sh`: `index.html`, `css/`, `js/`, `data/`, `vendor/`, `LICENSE` e `_headers`. Docs, testes, migrations e workflows ficam de fora.

### Railway

1. Em [railway.com/new](https://railway.com/new), escolha **Website** e conecte este repositório.
2. Produção na branch `main`. Ative *PR environments* se quiser preview.
3. No serviço, em Settings:
   - **Build command:** `sh scripts/stage-site.sh`
   - **Output directory:** `public`
   - **Website type:** Static site
   - Sem start command (senão vira container e deixa de ser grátis)
4. Depois do primeiro deploy, acrescente a URL em *Site URL* e *Redirect URLs* no Auth do Supabase.
5. Desligue o GitHub Pages nas configurações do repositório.

Se tiver domínio próprio, acrescente em Networking e lance já nele.

Para conferir o pacote localmente: `sh scripts/stage-site.sh` e sirva `public/` com `python3 -m http.server 8765`. No dia a dia continue servindo a pasta do repositório, não `public/`.

## Fluxo de branches

O Railway (e, até o corte, o GitHub Pages) publica **somente** o que está em `main`.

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
