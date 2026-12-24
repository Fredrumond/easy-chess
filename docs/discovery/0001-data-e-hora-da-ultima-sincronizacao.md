# Discovery: Data e hora da última sincronização

## 1. Resumo

Hoje a sincronização com o Chess.com informa o resultado só no momento em que termina (toast e status temporário). Depois disso, o usuário não tem como consultar quando foi a última sincronização. A demanda é registrar e exibir a data e a hora dessa última sincronia nas telas Início e Dados, para o usuário controlar se as partidas locais estão atualizadas. Falha ou interrupção não conta como sincronização: o app sinaliza o erro e não atualiza a data.

## 2. Objetivo

Dar ao usuário visibilidade persistente de quando as partidas foram sincronizadas pela última vez com o Chess.com, nas telas em que ele sincroniza ou acompanha o estado das partidas.

## 3. Escopo

### Dentro

- Exibir a data e a hora da última sincronização com o Chess.com na tela Dados e na tela Início.
- Manter essa informação disponível para consulta depois que a sincronização termina, inclusive em visitas posteriores.
- Atualizar o valor somente quando a sincronização conclui com sucesso.
- Em falha ou interrupção: não gravar nova data nem hora; sinalizar a falha no lugar da data da tentativa.

### Fora

- Histórico de sincronizações anteriores (apenas a última bem-sucedida).
- Lembrete, alerta ou cobrança para sincronizar de novo.
- Texto relativo (ex.: “há 2 horas”).
- Mudança na regra de quais partidas o Chess.com baixa ou importa.
- Aplicar o mesmo recorte à importação de arquivo PGN.

## Fluxo

1. O usuário dispara a sincronização com o Chess.com (Início ou Dados).
2. Se a sincronização conclui com sucesso, o app registra e exibe a data e a hora absolutas nas duas telas.
3. Se a sincronização falha ou é interrompida, ela não aconteceu: o app sinaliza a falha e não altera a data da última sincronização bem-sucedida.
4. Em acessos seguintes, o usuário continua vendo a última data bem-sucedida até uma nova sincronização concluída.

## 4. Premissas

- A demanda trata da sincronização com o Chess.com, não da importação de PGN.
- A data e a hora aparecem na tela Dados (bloco de sincronizar Chess.com) e na tela Início.
- Formato absoluto, no relógio local do usuário e em português (ex.: 24/12/2026 10:34).
- O valor permanece depois de fechar o navegador; o toast de resultado da sincronização não substitui essa consulta.
- Sincronização concluída sem partidas novas também atualiza a data e a hora (o usuário sincronizou, mesmo que não houvesse novidade).
- Falha ou interrupção não substitui a data anterior; só sucesso conta como última sincronização.

## 5. Considerações de segurança

- Dados sensíveis: carimbo de data e hora gerado localmente; não há dado pessoal novo além do que o app já guarda no navegador.
- Autenticação/Autorização: Não aplicável (app estático, sem conta).
- Exposição de APIs: Não aplicável (nenhum endpoint novo; a chamada ao Chess.com já existe).
- Compliance: Não aplicável para esta demanda.
- Outras considerações: Nenhuma identificada.

Não identificadas considerações de segurança relevantes para esta demanda.

## 6. Dúvidas

- Nenhuma dúvida em aberto.

## 7. Informações ausentes

- Nenhuma.

## 8. Status

**Pronto para Planejamento?** Sim

Objetivo e escopo estão claros, inclusive local de exibição, formato absoluto e o tratamento de falha ou interrupção.
