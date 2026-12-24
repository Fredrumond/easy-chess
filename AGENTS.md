# Easy Chess

App estático que revisa partidas de xadrez no navegador: PGN, Chess.com, Stockfish, explorador e estudos de repertório. HTML, CSS e módulos ES puros. Não há build, `package.json`, backend nem conta: o que está no repositório é o que vai para o ar.

Responda e escreva em português: interface, comentários, commits e PRs. Identificadores no código ficam em inglês.

## Rodar e verificar

```bash
python3 -m http.server 8765   # abra http://localhost:8765 (file:// não funciona)
```

Não há testes automatizados nem linter. Depois de mexer em JS, confira a sintaxe:

```bash
for f in js/*.js; do node --input-type=module --check < "$f" || echo "FALHOU: $f"; done
```

Não troque por `node --check arquivo.js`: sem `package.json`, ele aprova módulos com erro de sintaxe.

Depois abra a tela alterada no navegador, veja se o console está sem erros e, se mudou CSS, confira os temas claro e escuro e a largura de celular. Se não conseguiu testar no navegador, diga isso na resposta.

## Onde fica cada coisa

- `index.html`: estrutura de todas as telas e scripts globais.
- `js/app.js`: estado, rotas por hash (`PAGES`), importação e a tela Partidas. Liga os outros módulos.
- `js/home.js`, `stats.js`, `explorer.js`, `study.js`, `compare.js`: uma tela cada, no formato `createX(deps)`. Recebem o que precisam por `deps` e não importam `app.js`.
- `js/store.js` e `js/studies.js`: persistência das partidas e dos estudos.
- `js/repertoire.js`: livro do explorador, montado a partir dos estudos.
- `js/engine.js` e `js/openings.js`: scripts clássicos, não módulos. Expõem `StockfishClient` e `OpeningBook` em `window`.
- `vendor/`: bibliotecas de terceiros. Não editar.

Código novo de tela vai no módulo dela. `app.js` já é grande: não o use como destino padrão.

## Armadilhas

**Cache por `?v=`.** Todo import e toda tag usa `?v=AAAAMMDD` (com sufixo `b`, `c` para mais de uma mudança no dia). Ao alterar um arquivo:

1. Troque a versão dele em **todos** os lugares que o importam (`rg "arquivo.js\?v=" js index.html`).
2. Quem importa também mudou, então troque a versão dele também, subindo até `index.html`.

O mesmo módulo com duas versões é carregado duas vezes. Em `studies.js`, que guarda estado, isso cria duas cópias dos dados.

**Dados do usuário.** Só existem no `localStorage` dele, sem cópia em servidor. Chaves: `easy_chess_store_v2`, `easy_chess_studies_v1`, `easy-chess-theme` e `easy-chess-nav-collapsed`.

- Não renomeie chaves nem mude o formato salvo sem migrar os dados antigos.
- Campo novo precisa de valor padrão na leitura e deve entrar na exportação e na restauração do backup, em `app.js`.

**HTML montado em string.** Nomes, eventos, aberturas e notas vêm de PGN, API ou do usuário. Passe todos por `escapeHtml` antes de `innerHTML`.

**Caminhos relativos.** O site roda em `/easy-chess/` no GitHub Pages. Use `./js/...`, nunca `/js/...`.

**Avaliação do motor.** O Stockfish responde do ponto de vista de quem joga. Converta com `toWhite` (`js/eval.js`) antes de exibir ou comparar.

**Aberturas.** `data/openings.json` e `data/openings-data.js` têm o mesmo conteúdo. Altere os dois juntos.

**Cores.** Use as variáveis de `css/app.css`. Cor nova precisa de valor em `:root` e em `html[data-theme="dark"]`.

## Limites

- Não adicione framework, bundler, dependência ou serviço externo sem o usuário pedir.
- O repositório é público e o Pages publica a pasta inteira: nada de segredos ou dados pessoais.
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
