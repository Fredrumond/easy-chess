# Plano do repertório

O Easy Chess ajuda a estudar e preparar um repertório. O ciclo está fechado: o que você decidiu jogar, o que você jogou de fato, onde a partida saiu dessa linha, e treinar esse buraco até entrar.

Londres e Philidor são o único repertório até a fase 5. Cada fase entrega algo usável. A seguinte só começa quando a anterior está fechada.

## Fora deste plano

Não crescer enquanto as fases abaixo não estiverem fechadas:

- Estatísticas (rating, ritmo, gráfico). Desempenho por abertura volta só como coluna na lista do repertório.
- Análise lance a lance da partida inteira. O motor fica no primeiro erro dentro da linha.
- Comparar partidas lado a lado.
- Mais fichas escritas à mão, mais filtros, exportar PGN anotado, tema e navegação.
- Explorador de milhões de partidas, repetição espaçada elaborada, conta e sincronização.

## Fase 1 — O repertório que as outras telas leem

Transformar as fichas num objeto único: cor, linha principal, variantes aceitas e o lance que é seu em cada posição. A ficha continua sendo a tela de leitura. O filtro "Minhas partidas" e o botão "Analisar meus erros" passam a usar esse objeto, não um texto solto em `studyLine` e `filterLine`.

- [x] Modelo do repertório com cor, linha principal, variantes e o lance seu em cada posição
- [x] Londres e Philidor lidos desse modelo
- [x] "Minhas partidas" abre a lista filtrada por essa linha
- [x] "Analisar meus erros" abre o estudo nessa mesma linha, sem digitar a formação

Pronto quando abrir Londres ou Philidor e, dali, a lista de partidas e o estudo abrirem na mesma linha, sem digitar nada.

## Fase 2 — Onde a partida saiu do livro

No explorador, em cada posição do repertório, marcar três estados: ainda na linha, você saiu, o adversário saiu. A lista de partidas que chegou na posição já existe. Esta fase só acrescenta a marca e um filtro para ver as saídas.

- [x] Cada posição do repertório classificada: ainda na linha, você saiu, o adversário saiu
- [x] Lista das partidas de cada saída
- [x] Filtro para ver só as suas saídas ou só as do adversário

Pronto quando, numa linha do repertório, der para listar as partidas em que você abandonou o lance previsto e as em que o adversário jogou outra coisa.

## Fase 3 — O estudo abre na saída

O relatório do motor deixa de nascer de um campo de texto. Ele abre a partir de uma saída da fase 2 e para no primeiro erro seu depois que a preparação acabou. Relatórios salvos e o drill de erros que já existem continuam.

- [x] Uma saída abre o estudo nessa posição, sem preencher a formação
- [x] O motor para no primeiro erro seu depois que a linha do repertório acabou
- [x] O relatório fica salvo como os de hoje

Pronto quando, de uma saída, um clique gerar o relatório dessa posição, sem preencher a formação à mão.

## Fase 4 — Treino do seu lance

Drill curto só nas posições que importam: onde você saiu do livro ou onde o adversário saiu e você precisa do lance do repertório. A tela pede o lance e confere com o que está no repertório.

- [x] A sessão nasce das saídas reais das suas partidas
- [x] A tela pede o lance do repertório na posição
- [x] O acerto é conferido contra o lance previsto

Pronto quando uma sessão de treino sair das saídas reais das suas partidas, não de uma linha decorada inteira.

## Fase 5 — A início mostra o que estudar hoje

A início lista os buracos, com atalho para a ficha, para a saída ou para o treino: linha com saída sua recente, posição em que o adversário saiu e você ainda não treinou, ficha ainda não percorrida. Rating e atalhos atuais ficam como estão.

- [x] Linha com saída sua recente, com atalho
- [x] Posição em que o adversário saiu e você ainda não treinou, com atalho
- [x] Ficha ainda não percorrida, com atalho

Pronto quando, ao abrir o app, a primeira ação possível for estudar um buraco concreto.

## Ordem

1. Fase 1 é a base. Nada das outras começa antes dela.
2. Fase 2 é a maior.
3. Fase 3 liga o estudo ao que a fase 2 marcou.
4. Fase 4 é uma tela nova em cima dos dados da fase 2.
5. Fase 5 é uma vista, e só vale depois que as saídas e o treino existem.
