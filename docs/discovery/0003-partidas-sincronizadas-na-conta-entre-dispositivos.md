# Discovery: Partidas sincronizadas na conta entre dispositivos

## 1. Resumo

Hoje a sincronização com o Chess.com grava as partidas só no navegador. Em outro aparelho o histórico local está vazio, e o usuário precisa sincronizar de novo o arquivo inteiro. A demanda é: quem está conectado passa a ter as partidas na conta, e elas acompanham o usuário noutro dispositivo. A persistência na conta é **genérica** (partida importada: PGN, metadados e origem). Nesta versão a origem que grava é a sincronização com o Chess.com; depois entram PGN manual e outros lugares de jogar. O Como funciona descreve isso. A seção de backup em JSON sai do app.

## 2. Objetivo

Fazer as partidas da conta acompanharem o usuário entre dispositivos, sem amarrar o armazenamento a um único site de xadrez, para ele não depender de um único navegador nem repetir a sincronização completa ao trocar de aparelho.

## 3. Escopo

### Dentro

- Com a conta conectada, persistir na conta as partidas importadas (PGN, metadados da importação e um campo de origem). O armazenamento na conta não leva o nome nem a forma de um site específico.
- Nesta versão, a origem que **grava** na conta é a sincronização com o Chess.com (incluindo partidas Chess.com que já estavam só naquele navegador).
- Ao entrar na mesma conta em outro dispositivo, as partidas já persistidas na conta aparecerem no app, sem nova sincronização com o Chess.com.
- Sem conta conectada, a sincronização continua como hoje: só no navegador.
- Atualizar a tela Como funciona: com a conta conectada, as partidas ficam na conta e acompanham o usuário; nesta versão entram as sincronizadas com o Chess.com; o login continua opcional.
- Remover da tela Dados a seção Backup (exportar JSON e restaurar JSON) e os textos que ainda apontam para esse backup.

### Fora

- Gravar nesta versão a importação de arquivo PGN na conta (fica para uma origem futura).
- Ligar nesta versão Lichess ou outro site como origem que grava.
- Estudos de repertório.
- Análise do motor, marcas e qualquer outro dado derivado da partida.
- Trazer de volta o backup em JSON nesta entrega.
- Apagar partidas da conta ou do navegador: o histórico só acumula.
- Sincronizar partidas entre contas diferentes.
- Obrigar login para usar o app ou para sincronizar.
- Alterar quais partidas o Chess.com entrega (variantes, filtros, recorte de data escolhido pelo usuário).
- Confirmação de e-mail: permanece desligada, como já está no serviço de contas.

## Fluxo

1. O usuário conectado dispara a sincronização com o Chess.com (Início ou Dados).
2. Se a sincronização conclui com sucesso, as partidas dessa origem passam a existir na conta, identificadas como origem Chess.com. Nada além da partida é gravado lá.
3. Noutro dispositivo, o usuário entra na mesma conta e vê as partidas já persistidas, sem sincronizar de novo o Chess.com.
4. Se sincronizar o Chess.com nesse dispositivo, o app só busca o que ainda não está na conta.
5. Sem conta, ou se a persistência na conta falhar, o uso local no navegador daquele aparelho não é apagado.

## 4. Premissas

- A conta guarda partidas de forma genérica (PGN + metadados + origem). Chess.com é a primeira origem que grava; PGN manual e outros sites são origens futuras, sem exigir outra tabela.
- “Sincronizar” **nesta versão** é a sincronização com o Chess.com, não a importação de PGN (mesmo recorte da demanda 0001 para o que dispara a gravação).
- A identidade da conta é a do login com e-mail e senha (demanda 0002). Sem conta conectada, nada vai para o banco.
- Login continua opcional. Quem usa o app sem conta não perde o fluxo atual.
- A persistência na conta nesta versão acontece como consequência de uma sincronização bem-sucedida com o Chess.com enquanto o usuário está conectado. Partidas Chess.com que já estavam só naquele navegador sobem na próxima sincronização bem-sucedida com a conta conectada, inclusive se não houver partida nova no Chess.com.
- No outro dispositivo, entrar na conta basta para ver o que já está nela; sincronizar o Chess.com não é passo obrigatório para consultar o histórico já persistido.
- Nesta entrega só as partidas vão para a conta. Análise do motor, marcas, recorte de importação, data da última sincronização, nick, estudos e preferências continuam no navegador de cada dispositivo.
- Falha ou interrupção da sincronização com o Chess.com não conta como sincronização concluída (mesmo critério da demanda 0001).
- O app não apaga partidas: nem da conta, nem do navegador, nesta demanda.
- O cadastro continua sem confirmar o e-mail. A confirmação já está desligada no serviço de contas e não bloqueia esta entrega.
- O nick do Chess.com continua sendo o informado pelo usuário na tela Dados; a conta de e-mail não substitui esse nick.
- Exportar e restaurar backup em JSON deixam de existir nesta entrega. Importar PGN e exportar PGN anotado continuam.
- A tela Como funciona é o lugar em que o usuário lê essa regra; os textos não devem afirmar que partidas existem só no navegador nem que a conta serve apenas ao Chess.com para sempre.

## 5. Considerações de segurança

- Dados sensíveis: a conta passa a guardar partidas (PGN e metadados: nomes dos jogadores, datas, ratings, evento, resultado, origem). Isso é dado pessoal e de atividade do usuário, além do e-mail já tratado no login. Senha continua só no serviço de autenticação.
- Autenticação/Autorização: só a conta conectada lê e grava as partidas dela. Nenhuma tela passa a exigir login. Quem compartilha o navegador com a sessão aberta vê as mesmas partidas da conta.
- Exposição de APIs: o app passa a enviar e receber o histórico de partidas de um serviço associado à conta. O repositório e o site continuam públicos: só a chave pública do serviço pode aparecer neles.
- Compliance: LGPD. Finalidade: disponibilizar o histórico de partidas na conta, entre dispositivos. Esta demanda não cria exclusão de partidas. Pedido de exclusão de conta continua o fluxo manual já previsto no login.
- E-mail não confirmado: risco aceito, como no login. A confirmação permanece desligada. Alguém que cadastre o e-mail de outra pessoa pode, em tese, associar partidas a essa conta se a dona real do e-mail nunca tiver cadastro.
- Outras considerações: nomes e textos vindos do PGN continuam sendo exibidos na página e precisam do mesmo cuidado já existente contra interpolação. Não imprimir e-mail, senha nem o conteúdo das partidas no `console`.

## 6. Dúvidas

- Nenhuma dúvida que impeça o planejamento.

## 7. Informações ausentes

- Canal de contato e texto de privacidade já pendentes no login: o texto precisa deixar de afirmar que partidas existem só no navegador. Não impede o planejamento.

## 8. Status

**Pronto para Planejamento?** Sim

Objetivo e escopo estão claros: a conta guarda partidas de forma genérica; nesta versão a origem que grava é o Chess.com; PGN manual e outros sites ficam para depois, sem nova tabela; o histórico não é apagado; o Como funciona descreve isso; o backup em JSON sai do app.
