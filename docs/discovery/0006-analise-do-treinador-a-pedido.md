# Discovery: Análise do treinador a pedido em cada partida

## 1. Resumo

Hoje o app diz quanto cada lance custou: o Stockfish avalia a partida, dá a precisão de cada lado e aponta o melhor lance. Ele não explica o porquê. A demanda é oferecer, quando o usuário pedir, uma análise escrita por um treinador: planos de cada lado, ideias da abertura, temas táticos, momentos críticos e o que estudar depois. O texto é gerado por um modelo de linguagem (LLM) contratado pela OpenRouter, apoiado nos números do Stockfish. Esta entrega é um MVP: serve para validar se a análise ensina de verdade, com o menor custo e o menor escopo possíveis.

## 2. Objetivo

Validar, com partidas reais e gasto baixo, se a análise do treinador ajuda o jogador a entender as próprias partidas, antes de investir em modelo mais caro ou em mais recursos.

## 3. Escopo

### Dentro do MVP

- Pedir a análise do treinador em uma partida da conta que o Stockfish já analisou por inteiro. Nada é gerado sem o pedido do usuário.
- Entregar um texto curto em português, em tom de conversa com o aluno, com estas partes:
  1. A partida em uma frase e um resumo de poucas linhas.
  2. Momentos-chave, no máximo cinco: o que houve, o que era melhor e a lição.
  3. Abertura.
  4. Plano de cada lado.
  5. O que funcionou.
  6. Três lições.
  7. O que treinar.
- Mostrar em cada momento-chave um diagrama da posição antes do lance, com o lance jogado e o melhor lance marcados, e um atalho para abrir o lance no tabuleiro da partida.
- Escrever para uma pessoa ler: vantagem e erro em palavras, sem número do motor no texto, e lance pela numeração da partida (12. Cf3), nunca pelo meio-lance.
- Mostrar as análises já guardadas no formato antigo também com os diagramas.
- Separar as responsabilidades: avaliação, melhor lance, perda e a escolha dos momentos-chave vêm do Stockfish; o LLM só explica e não cria avaliação.
- Conferir, antes de mostrar, se os lances citados como jogados existem na partida.
- Guardar na conta uma análise por partida, com o texto, os temas táticos, os momentos críticos, os conceitos a estudar, o modelo usado e a data. Reabrir não gera novo custo.
- Gerar de novo uma análise pronta, com confirmação. A nova substitui a atual só depois de pronta e conferida; se falhar, a atual continua. Cada pedido gera novo custo, limitado pelo teto mensal.
- Usar o `deepseek/deepseek-v4.1-flash-1214`, com a possibilidade de trocar o modelo por configuração, sem mudar o app.
- Liberar só para contas escolhidas e aplicar um teto de gasto mensal.
- Mostrar os estados: sem análise, gerando, pronta e falha com nova tentativa.
- Avisar que o texto é gerado por IA e pode conter erros.
- Atualizar o texto de privacidade.

### Fora do MVP

- Abrir para todas as contas e criar limite por conta.
- Apagar uma análise pronta ou guardar as versões anteriores.
- Variações alternativas do motor.
- Telas de estatísticas e indicadores de evolução. O MVP só guarda os dados que elas vão usar.
- Conversa com o treinador, análise automática ou em lote e análise que cruza partidas.
- Um segundo LLM para analisar posições: o Stockfish já cumpre esse papel.
- Escolha do modelo pelo usuário e cobrança pelo uso.
- Comparação com uma base externa de teoria de aberturas.

## Fluxo

1. O usuário abre uma partida já analisada pelo Stockfish e pede a análise do treinador. Sem a análise do motor, o app pede essa etapa primeiro.
2. O treinador recebe os lances e os números do motor e escreve a análise.
3. O app confere os lances citados, guarda a análise na conta e a mostra.
4. Se algo falhar ou o teto de gasto for atingido, o app avisa, e o resto continua funcionando.

## 4. Premissas

- A demanda depende da 0005, que leva a análise do motor para a conta e ainda não está em `develop`.
- O responsável pelo produto escolheu o DeepSeek pelo custo-benefício, para validar a ideia.
- **Padrões propostos por este documento, ainda não confirmados:** acesso só para contas escolhidas e teto de US$ 5 por mês. Eles limitam o risco sem exigir controle de uso por conta.
- O nível da linguagem vem do Elo registrado na partida. Sem Elo, o texto é escrito para iniciante a intermediário.
- O foco dos aprendizados é o lado do usuário, definido pelo nick. Sem nick reconhecido, valem os dois lados.
- O texto usa notação em português (Cf3). A lista de lances do app continua em inglês (Nf3), e essa diferença ficará visível.
- O prompt enviado no pedido é o ponto de partida e será ajustado durante a validação.
- **Primeiro ajuste (30/12/2026):** na primeira partida real, o texto com nove partes ficou travado e difícil de entender: repetia os números do motor, recontava os mesmos lances em várias partes, tratava meio-lance como lance e não tinha diagrama. O escopo acima já reflete a correção.

### Modelo e custo

Preços da OpenRouter em 30/12/2026, em dólar por milhão de tokens. "Problemas" é a pontuação em problemas táticos da [Dubesor](https://dubesor.de/chess/chess-leaderboard-llm.txt). O custo é **estimativa, não medição**: vai de 12 mil tokens de entrada e 6 mil de saída até 15 mil e 15 mil.

| Modelo | Papel | Entrada / saída | Problemas | Custo por análise |
|--------|-------|-----------------|-----------|-------------------|
| `deepseek/deepseek-v4.1-flash-1214` | MVP | 0,15 / 0,60 | 1789 | US$ 0,005 a 0,011 |
| `google/gemini-helium` | Alternativa se a qualidade não bastar | 1,50 / 7,50 | 2525 | US$ 0,06 a 0,14 |

- O DeepSeek custa cerca de 12 vezes menos e foi o melhor em problemas entre os modelos baratos comparados.
- Nos problemas ele gastou em média 32 mil tokens e 156 segundos em cada um. O custo e a espera reais podem passar da estimativa, e a tela precisa suportar uma espera de minutos.
- Resolver problemas não é o mesmo que explicar bem. O estudo [ACT-Eval](https://arxiv.org/html/2608.04240v2) testou outro modelo da família, o DeepSeek V4 Pro: 37% das afirmações estavam erradas sem ferramentas de xadrez e 15% com elas. Por isso os números do motor são obrigatórios no MVP.

### Como validar

Gerar a análise de cerca de 10 partidas reais e anotar, em cada uma: afirmações erradas, clareza em português, utilidade do aprendizado, custo e espera. Se os erros atrapalharem o aprendizado, repetir as mesmas partidas com o `gemini-helium` antes de abrir para mais contas.

## 5. Considerações de segurança

- Dados sensíveis: a partida passa a ser enviada à OpenRouter e ao provedor do modelo. O treinador não precisa dos nomes: basta enviar "brancas" e "pretas", e o app mostra os nomes. E-mail e identificador da conta não devem ser enviados.
- Autenticação/Autorização: só contas escolhidas, conectadas, e só para partidas da própria conta. A restrição não pode depender apenas de esconder o botão.
- Exposição de APIs: a chave da OpenRouter é secreta e não pode aparecer no navegador nem no repositório, que é público. O app hoje é um site estático, sem lugar próprio para guardá-la, e o planejamento precisa resolver isso. O pedido de análise passa a ser um ponto de entrada novo que gera gasto.
- Custo: usar uma chave só para o treinador, com teto próprio, para que um problema não pare a revisão automática de PRs, que usa a mesma conta da OpenRouter.
- Compliance: LGPD. O texto de privacidade precisa dizer que a partida é enviada a um serviço externo de IA quando o usuário pede a análise. A exclusão de conta precisa abranger as análises do treinador.
- Outras considerações: o PGN pode conter texto de terceiros com instruções para enganar o modelo; ele deve ser tratado como dado. A resposta do modelo exige na exibição o mesmo cuidado dado a nomes e notas. Não imprimir a análise nem a partida no `console`.

## 6. Dúvidas

Nenhuma impede o planejamento; sem resposta, vale o padrão indicado.

- Quais contas participam da validação? — responsável pelo produto. Padrão: só a dele.
- O teto de US$ 5 por mês serve? — responsável pelo produto. Padrão: sim. Pela estimativa, paga cerca de 450 análises ou mais.

## 7. Informações ausentes

- Qualidade, custo e espera reais do DeepSeek nas partidas do app. A validação do MVP responde.
- Política de retenção e de uso para treinamento do provedor que atende o modelo, para o texto de privacidade. Precisa ser levantada antes de publicar.

## 8. Status

**Pronto para Planejamento?** Sim

O MVP está fechado em um modelo barato, uma análise por partida e acesso restrito com teto de gasto, o que limita o risco enquanto a qualidade é validada.
