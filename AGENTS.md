# Easy Chess

App estático que revisa partidas de xadrez no navegador: PGN, Chess.com, Stockfish, explorador e estudos de repertório. HTML, CSS e módulos ES puros. Não há bundler nem `package.json`. Ver, importar e sincronizar partidas exige conta conectada. Estudos e Como funciona continuam abertos sem login. As partidas ficam na conta; análises, estudos, nick e a última sincronização continuam no navegador. A lista de trabalho é só o que veio do banco, em memória. O Auth e a tabela de partidas do Supabase são o servidor desta entrega. Para o ar vai só o que `scripts/stage-site.sh` copia para `public/` (app, `LICENSE` e `_headers`). Docs, testes, migrations e workflows ficam de fora.

Responda e escreva em português: interface, comentários, commits e PRs. Identificadores no código ficam em inglês.

## Rodar e verificar

```bash
python3 -m http.server 8765   # pasta do repositório, não public/; abra http://localhost:8765 (file:// não funciona)
```

Não há linter. Depois de mexer em JS, confira a sintaxe:

```bash
for f in js/*.js; do node --input-type=module --check < "$f" || echo "FALHOU: $f"; done
```

O cliente de autenticação, o da sessão de partidas e o das partidas da conta têm testes automatizados:

```bash
node --test tests/auth.test.mjs tests/cloud-games.test.mjs tests/store.test.mjs tests/account-session.test.mjs tests/account-copy.test.mjs
```

Não troque por `node --check arquivo.js`: sem `package.json`, ele aprova módulos com erro de sintaxe.

Depois abra a tela alterada no navegador, veja se o console está sem erros e, se mudou CSS, confira os temas claro e escuro e a largura de celular. Se não conseguiu testar no navegador, diga isso na resposta.

## Onde fica cada coisa

- `index.html`: estrutura de todas as telas e scripts globais.
- `js/app.js`: estado, rotas por hash (`PAGES`), importação e a tela Partidas. Liga os outros módulos.
- `js/home.js`, `stats.js`, `explorer.js`, `study.js`, `compare.js`, `account.js`: uma tela cada, no formato `createX(deps)`. Recebem o que precisam por `deps` e não importam `app.js`.
- `js/auth.js`: cadastro, login, sessão e logout. Recebe URL, chave publicável e `createClient` por `deps`. Não importa `app.js`. Recusa chave secreta. Expõe `getClient()` e a sessão pode incluir `userId`.
- `js/auth-config.js`: URL e chave publicável (`sb_publishable_...`) do Supabase. Nunca a chave secreta (`sb_secret_...`) nem a `service_role`.
- `js/cloud-games.js`: listagem e upsert das partidas da conta (`createCloudGames({ getClient })`). Não importa `app.js`. Tabela `account_games` no Supabase, com RLS por `auth.uid()` e campo `source` da origem. Sem DELETE nesta entrega. Qualquer origem importável (Chess.com e arquivo PGN) sobe com fingerprint + PGN. A partida só conta como salva depois do upsert. Duplicata = fingerprint já presente na conta.
- `js/account-session.js`: lista de trabalho da página. `createAccountSession(deps)` busca com `listGames`, anexa análises locais e esvazia ao sair. Status: `signed-out` | `loading` | `error` | `empty` | `ready`. Não importa `app.js`. A lista de trabalho é só o que veio do banco, em memória.
- `js/store.js` e `js/studies.js`: persistência local (nick, âncora, preferências, análises por fingerprint e estudos). `loadStore` não devolve o array `games` do JSON como lista de trabalho; `saveStore` não grava essa lista e não apaga um `games` residual já presente.
- `js/repertoire.js`: livro do explorador, montado a partir dos estudos.
- `js/engine.js` e `js/openings.js`: scripts clássicos, não módulos. Expõem `StockfishClient` e `OpeningBook` em `window`.
- `vendor/`: bibliotecas de terceiros (`chess.min.js`, Stockfish, `@supabase/supabase-js`). Não editar.
- `scripts/stage-site.sh`: monta `public/` com o que vai para o ar. No dia a dia sirva a raiz do repositório, não `public/`.

Código novo de tela vai no módulo dela. `app.js` já é grande: não o use como destino padrão.

## Armadilhas

**Cache por `?v=`.** Todo import e toda tag usa `?v=AAAAMMDD` (com sufixo `b`, `c` para mais de uma mudança no dia). Ao alterar um arquivo:

1. Troque a versão dele em **todos** os lugares que o importam (`rg "arquivo.js\?v=" js index.html`).
2. Quem importa também mudou, então troque a versão dele também, subindo até `index.html`.

O mesmo módulo com duas versões é carregado duas vezes. Em `studies.js`, que guarda estado, isso cria duas cópias dos dados.

**Dados do usuário.** Estudos, nick, âncora de importação, última sincronização Chess.com e o mapa `gameAnalyses` (análises do motor, marcas e orientação por fingerprint) ficam no `localStorage`. A lista de partidas **não** vai em `easy_chess_store_v2` como lista de trabalho; um array `games` antigo no JSON permanece intacto e sem uso. Com a conta conectada, as partidas também vão para a tabela `account_games` (campo `source` identifica a origem). Nesta versão o envio é das partidas `chess.com`. Chaves locais: `easy_chess_store_v2`, `easy_chess_studies_v1`, `easy-chess-theme` e `easy-chess-nav-collapsed`. A sessão do Auth fica no armazenamento do próprio cliente Supabase, **fora** dessas chaves. Não grave a sessão em `easy_chess_store_v2`. Não imprima e-mail, senha nem o conteúdo das partidas no `console`.

- Não renomeie chaves nem mude o formato salvo sem migrar os dados antigos.
- Campo novo precisa de valor padrão na leitura. Não há backup JSON no app.

**HTML montado em string.** Nomes, eventos, aberturas e notas vêm de PGN, API ou do usuário. Passe todos por `escapeHtml` antes de `innerHTML`.

**Caminhos relativos.** O site pode rodar na raiz (Railway) ou num subcaminho (`/easy-chess/` no Pages). Use `./js/...`, nunca `/js/...`.

**Avaliação do motor.** O Stockfish responde do ponto de vista de quem joga. Converta com `toWhite` (`js/eval.js`) antes de exibir ou comparar.

**Aberturas.** `data/openings.json` e `data/openings-data.js` têm o mesmo conteúdo. Altere os dois juntos.

**Cores.** Use as variáveis de `css/app.css`. Cor nova precisa de valor em `:root` e em `html[data-theme="dark"]`.

## Limites

- Não adicione framework, bundler, dependência ou serviço externo sem o usuário pedir.
- O repositório é público. Nada de segredos ou dados pessoais: a chave publicável do Supabase pode ir no repo; `sb_secret_` e `service_role` são proibidas. Não publique `docs/`, `supabase/`, `tests/` nem `.github/` no site.
- O projeto é GPL-3.0. Código de terceiros precisa ter licença compatível.
- Preserve alterações locais que não são suas. Commit, push, PR, merge e tag só quando o usuário pedir.

## Metodologia

Skills em `.cursor/skills/`. Detalhe na regra `.cursor/rules/metodologia.mdc`.

- Nova demanda de produto (`feat` / `fix` que muda comportamento): siga `discovery` e grave em `docs/discovery/` **antes** do código.
- Revisão: siga `code-review` (BLOQUEADOR / AVISO / SUGESTÃO + veredicto). O workflow `revisao-pr.yml` usa a mesma skill e só comenta; não aprova.
- Corpo do PR: siga `delivery-summary` (Summary, Contexto, Test plan, Related). Título continua Conventional Commits.

Não inicie `problem-qualify`, `plan`, `plan-slice` nem `adr-simplificado` a menos que o usuário peça.

## Git

Nova feature sempre começa a partir de `develop` (`git checkout develop`, `git pull origin develop`, depois crie a branch). Trabalho volta por PR para `develop`. Nunca faça commit nem push direto em `main`: ela é produção. Não ramifique a partir da branch atual nem de outra feature; hotfix de produção sai de `main`.

Todo PR precisa da aprovação de uma pessoa. O workflow `revisao-pr.yml` comenta PRs para `develop` usando este arquivo e a skill `code-review`, mas não aprova. Ele roda com acesso a segredo: nunca faça checkout nem execute código do PR ali.

Antes de criar branch, commit, PR ou release, leia:

- `.cursor/rules/git-flow.mdc`: branches, release e hotfix.
- `.cursor/rules/conventional-commits.mdc`: formato das mensagens.
- `.cursor/rules/metodologia.mdc`: Discovery, revisão e corpo do PR.

## Manutenção

Atualize este arquivo no mesmo PR que tornar algo aqui falso. Inclua só o que um agente erraria sem saber; o que dá para ver no código fica de fora.
