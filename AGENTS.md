# Easy Chess

App estático que revisa partidas de xadrez no navegador: PGN, Chess.com, Stockfish, explorador e estudos de repertório. HTML, CSS e módulos ES puros. Não há bundler nem `package.json`. Ver, importar e sincronizar partidas exige conta conectada. Estudos exigem conta. Como funciona continua aberto sem login. As partidas, análises, orientação, nick, última sincronização, preferências da comparação e estudos vêm da conta. A lista de trabalho é só o que veio do banco, em memória. O Auth e as tabelas da conta no Supabase são o servidor das partidas, prefs e estudos. A análise do treinador passa por um segundo serviço Node em `server/` (Railway, container), que não entra em `public/`. Para o ar do site vai só o que `scripts/stage-site.sh` copia para `public/` (app, `LICENSE` e `_headers`). Docs, testes, migrations, `server/` e workflows ficam de fora do Website.

Responda e escreva em português: interface, comentários, commits e PRs. Identificadores no código ficam em inglês.

## Rodar e verificar

```bash
python3 -m http.server 8765   # pasta do repositório, não public/; abra http://localhost:8765 (file:// não funciona)
node server/index.js          # API do treinador em http://localhost:8787; lê server/.env se existir
```

Não há linter. Depois de mexer em JS, confira a sintaxe:

```bash
for f in js/*.js server/*.js; do node --input-type=module --check < "$f" || echo "FALHOU: $f"; done
```

O cliente de autenticação, o da sessão de partidas e o das partidas da conta têm testes automatizados:

```bash
node --test tests/auth.test.mjs tests/cloud-games.test.mjs tests/cloud-prefs.test.mjs tests/cloud-studies.test.mjs tests/cloud-coach.test.mjs tests/coach-server.test.mjs tests/coach.test.mjs tests/store.test.mjs tests/account-session.test.mjs tests/studies.test.mjs tests/account-studies.test.mjs tests/account-copy.test.mjs
```

Não troque por `node --check arquivo.js`: sem `package.json`, ele aprova módulos com erro de sintaxe.

Depois abra a tela alterada no navegador, veja se o console está sem erros e, se mudou CSS, confira os temas claro e escuro e a largura de celular. Se não conseguiu testar no navegador, diga isso na resposta.

## Onde fica cada coisa

- `index.html`: estrutura de todas as telas e scripts globais.
- `js/app.js`: estado, rotas por hash (`PAGES`), importação e a tela Partidas. Liga os outros módulos.
- `js/home.js`, `stats.js`, `explorer.js`, `study.js`, `compare.js`, `account.js`: uma tela cada, no formato `createX(deps)`. Recebem o que precisam por `deps` e não importam `app.js`.
- `js/auth.js`: cadastro, login, sessão e logout. Recebe URL, chave publicável e `createClient` por `deps`. Não importa `app.js`. Recusa chave secreta. Expõe `getClient()` e `getAccessToken()` (JWT lido na hora, fora do objeto de sessão). A sessão continua e-mail + `userId`. `onAuthStateChange` só notifica se e-mail ou `userId` mudarem — `TOKEN_REFRESHED` ao voltar à aba não recarrega partidas nem estudos.
- `js/auth-config.js`: URL e chave publicável (`sb_publishable_...`) do Supabase. Nunca a chave secreta (`sb_secret_...`) nem a `service_role`.
- `js/cloud-games.js`: listagem e upsert das partidas da conta (`createCloudGames({ getClient })`). Não importa `app.js`. Tabela `account_games` no Supabase, com RLS por `auth.uid()`, `source` da origem, `engine`, `orientation` e `account_number` (número estável por conta, trigger de INSERT). Sem DELETE nesta entrega. Qualquer origem importável (Chess.com e arquivo PGN) sobe com fingerprint + PGN; o upsert de importação **não** envia análise, orientação nem número. `saveGameAnalysis` atualiza só análise e orientação. A partida só conta como salva depois do upsert. Duplicata = fingerprint já presente na conta.
- `js/cloud-prefs.js`: `createCloudPrefs({ getClient })` — nick, última sincronização Chess.com e preferências da comparação em `account_prefs`. Não importa `app.js`.
- `js/cloud-studies.js`: `createCloudStudies({ getClient })` — listar, gravar e excluir estudos em `account_studies` (DELETE só nesta tabela). Não importa `app.js`.
- `js/cloud-coach.js`: `createCloudCoach({ getClient })` — `getCoachAnalysis` e `insertCoachAnalysis` em `account_coach_analyses` (uma linha por `(user_id, fingerprint)`, RLS SELECT/INSERT/UPDATE do dono, sem DELETE; o UPDATE só alcança o conteúdo, para gerar de novo). Não importa `app.js`.
- `js/coach-config.js`: `coachApiUrl` pública (vazia = treinador indisponível). Em localhost aponta para `http://localhost:8787`. Não é segredo.
- `js/coach.js`: `createCoach(deps)` — lê análise na conta e pede `POST /coach/analyze` com Bearer. Não importa `app.js`.
- `js/coach-panel.js`: estados do treinador na vista da partida (sem análise, gerando, pronta, falha). Sem motor completo não POST. Texto passa por `escapeHtml`. Aviso de IA visível. `analysis.version` 2 é o formato atual; linha sem versão é o antigo e mostra os textos longos recolhidos.
- `js/coach-moments.js`: diagrama de cada momento-chave (posição **antes** do lance, jogado e melhor), numeração (`12. Cf3`) e SAN em português. O serviço em `server/` também o importa.
- `server/`: API do treinador (`node server/index.js`). `GET /health`, `POST /coach/analyze` (JWT + fingerprint). Allowlist `COACH_ALLOWED_USER_IDS` (esconder o botão não basta), chave `OPENROUTER_API_KEY` só no ambiente do serviço — não é a chave da revisão de PRs. CORS pelas origens em `COACH_CORS_ORIGINS`. Não entra em `public/`. Uma análise por partida; reabrir não chama o modelo. `regenerate: true` no POST gera outra e troca a linha só depois das conferências. `server/moments.js` escolhe os momentos-chave pelo motor e traduz a avaliação em palavras: não mande centipawns, `loss` nem ply solto ao modelo, porque ele os repete no texto. No Railway é o **segundo** serviço do mesmo projeto (`coach-api`): o Website estático sozinho não sobe esta API. A imagem é `server/Dockerfile`, com contexto na raiz; se o servidor passar a importar outra pasta, acrescente-a ali.
- `js/account-studies.js`: sessão de estudos da página. `createAccountStudies(deps)` busca com `listStudies`, grava com `upsertStudy` / `deleteStudy` e esvazia a memória ao sair. Status: `signed-out` | `loading` | `error` | `empty` | `ready`. Não importa `app.js`.
- `js/account-session.js`: lista de trabalho da página. `createAccountSession(deps)` busca partidas com `listGames` (já com análise, orientação e número) e prefs com `getPrefs`, e esvazia jogos e prefs ao sair. Status: `signed-out` | `loading` | `error` | `empty` | `ready`. Não importa `app.js`. A lista de trabalho é só o que veio do banco, em memória. Não anexa análises do `localStorage`.
- `js/store.js` e `js/studies.js`: `loadStore` não devolve nick, análises, âncora, carimbo nem compare como fonte de trabalho. `saveStore` não escreve esses campos e não apaga chaves residuais. `studies.js` guarda a cópia de trabalho em memória (`replaceStudies` / mutações); não lê nem grava `easy_chess_studies_v1`. Funções puras (`clean`, `addMove`, `cutAt`, `promote`, `notesAt`, …) permanecem.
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

**Dados do usuário.** Com a conta conectada, partidas, análises, orientação, número estável, nick, última sincronização Chess.com, preferências da comparação e estudos vêm de `account_games` / `account_prefs` / `account_studies`. A análise do treinador, quando existir, fica em `account_coach_analyses` e é pedida pelo painel da partida. A lista de partidas **não** vai em `easy_chess_store_v2` como lista de trabalho; JSON residual (`games`, `myName`, `gameAnalyses`, âncora, carimbo, compare) e `easy_chess_studies_v1` permanecem intactos e sem uso. `importAnchor` não entra no fluxo; duplicata = fingerprint na conta. Chaves locais: `easy_chess_store_v2`, `easy_chess_studies_v1`, `easy-chess-theme` e `easy-chess-nav-collapsed`. Tema e menu recolhido continuam no aparelho. A sessão do Auth fica no armazenamento do próprio cliente Supabase, **fora** dessas chaves. Não grave a sessão em `easy_chess_store_v2`. Não imprima e-mail, senha, nick, notas, conteúdo das partidas nem a análise do treinador no `console`. No serviço do treinador, logue só status, `reused`, modelo, duração e classe de erro.

- Não renomeie chaves nem mude o formato salvo sem migrar os dados antigos.
- Campo novo precisa de valor padrão na leitura. Não há backup JSON no app.

**HTML montado em string.** Nomes, eventos, aberturas e notas vêm de PGN, API ou do usuário. Passe todos por `escapeHtml` antes de `innerHTML`.

**Caminhos relativos.** O site roda na raiz (Railway). Use `./js/...`, nunca `/js/...`.

**Avaliação do motor.** O Stockfish responde do ponto de vista de quem joga. Converta com `toWhite` (`js/eval.js`) antes de exibir ou comparar.

**Aberturas.** `data/openings.json` e `data/openings-data.js` têm o mesmo conteúdo. Altere os dois juntos.

**Cores.** Use as variáveis de `css/app.css`. Cor nova precisa de valor em `:root` e em `html[data-theme="dark"]`.

## Limites

- Não adicione framework, bundler, dependência ou serviço externo sem o usuário pedir.
- O repositório é público. Nada de segredos ou dados pessoais: a chave publicável do Supabase pode ir no repo; `sb_secret_`, `service_role` e a chave da OpenRouter do treinador são proibidas. Não publique `docs/`, `supabase/`, `tests/`, `server/` nem `.github/` no site.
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
