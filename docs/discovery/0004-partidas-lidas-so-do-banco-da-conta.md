# Discovery: Partidas lidas só do banco da conta

## 1. Resumo

Hoje o app trabalha sobre uma cópia das partidas guardada no navegador. Mesmo com a conta conectada, as partidas da conta são somadas a essa cópia, e todas as telas leem dela. O resultado pode misturar partidas da conta, partidas que só existem naquele aparelho e partidas de quem usou o navegador antes. A demanda é inverter isso: o banco de dados da conta passa a ser a única fonte das partidas, e nenhuma tela lê nem grava partida no navegador. Por isso, importar, sincronizar e ver partidas passa a exigir conta conectada.

## 2. Objetivo

Fazer com que o usuário veja sempre as partidas reais da conta dele, iguais em qualquer aparelho, sem cópia local que possa divergir do banco.

## 3. Escopo

### Dentro

- Ler do banco as partidas usadas em todas as telas: Início, Partidas (lista, filtros, visualização e comparação), Estatísticas, Explorador e a contagem do menu.
- Exigir conta conectada para importar, sincronizar e ver partidas. Sem conta, essas telas convidam a entrar.
- Gravar no banco as partidas novas de qualquer origem que o app já importa: sincronização com o Chess.com e arquivo PGN.
- Decidir se a partida é nova ou repetida comparando com o que está no banco. Partida antiga que não está na conta pode entrar, mesmo que a conta já tenha partidas mais recentes.
- Deixar de ler e de gravar partidas no armazenamento do navegador.
- Remover o botão Limpar lista.
- Mostrar os estados que passam a existir: sem conta, carregando, conta sem partidas e falha ao buscar ou gravar.
- Corrigir os textos que falam em partidas no navegador ou em login sempre opcional: Como funciona, Conta, privacidade, Dados, mensagens de erro e README.

### Fora

- Enviar para a conta as partidas que hoje só existem no navegador. Vale o que já está no banco.
- Levar para a conta análises do motor, estudos, notas, nick, data da última sincronização e preferências de comparação. Continuam no navegador.
- Apagar partidas da conta.
- Exigir login nas telas que não dependem de partidas, como Estudos e Como funciona.
- Usar partidas sem conexão com a internet.
- Compartilhar partidas entre contas.
- Ligar Lichess ou outro site como origem de sincronização. Arquivo PGN exportado de lá continua aceito.
- Tema, menu recolhido e sessão do login: continuam no navegador.
- Confirmação de e-mail e recuperação automática de senha.

## Fluxo

1. Sem conta conectada, as telas de partidas convidam a entrar. O resto do app continua aberto.
2. O usuário entra, e o app busca as partidas no banco, mostrando que está carregando.
3. As telas trabalham só com o que veio do banco.
4. Ao sincronizar com o Chess.com ou importar um PGN, as partidas novas são gravadas no banco e só então contam como salvas.
5. Se a busca ou a gravação falhar, o app avisa e permite tentar de novo. Ele não recorre a uma cópia local.
6. Ao sair da conta, as partidas deixam de aparecer naquele navegador.

## 4. Premissas

- "Base real do banco de dados" é a base de partidas da conta, criada na demanda 0003.
- Manter as partidas em memória com a página aberta é permitido. O que acaba é a cópia que sobrevive ao fechar ou recarregar a página.
- Esta demanda substitui decisões anteriores: partidas utilizáveis sem conta (0002 e 0003), sincronização só no navegador para quem não está conectado (0003), PGN de arquivo fora da conta (0003) e uso da cópia local quando a conta falha (0003).
- Uma partida só é anunciada como salva depois de o banco confirmar.
- Partidas que só existem no navegador deixam de aparecer no app. O usuário as recupera sincronizando de novo ou importando o arquivo original. Quem não tem mais o arquivo perde o acesso a elas pelo app. O responsável pelo produto aceitou essa perda.
- Hoje o app recusa partidas anteriores à mais recente já importada. Mantida essa regra, a recuperação acima não funcionaria; por isso a comparação com o banco está no escopo.
- As análises do motor hoje ficam guardadas junto da cópia local das partidas. Elas continuam no navegador e precisam seguir aparecendo nas partidas correspondentes da conta.
- As partidas antigas que sobrarem no navegador não são lidas nem apagadas pelo app, salvo decisão contrária (ver Dúvidas).

## 5. Considerações de segurança

- Dados sensíveis: partidas (PGN, nomes, datas, ratings) são dado pessoal e de atividade. O app deixa de criar novas cópias delas no navegador, o que reduz a exposição em aparelho compartilhado. As cópias antigas continuam lá enquanto não forem apagadas.
- Autenticação/Autorização: importar, sincronizar e ver partidas passa a exigir conta. Cada conta continua lendo e gravando só as próprias partidas. Ao sair ou trocar de conta, as partidas da conta anterior não podem continuar na tela.
- Exposição de APIs: nenhum serviço novo e nenhuma permissão nova. O serviço de contas passa a ser indispensável para ver partidas.
- Compliance: LGPD. O texto de privacidade precisa dizer que toda partida importada fica na conta, inclusive PGN com nomes de outras pessoas. O pedido de exclusão de conta continua manual.
- E-mail não confirmado: o risco aceito nas demandas 0002 e 0003 pesa mais, porque a conta passa a ser o único lugar das partidas e a nova senha depende de pedido manual.
- Outras considerações: nomes e textos vindos do PGN continuam exigindo o cuidado atual na exibição. Não imprimir e-mail, senha nem conteúdo das partidas no `console`.

## 6. Dúvidas

- As partidas antigas que sobrarem no navegador devem ser apagadas? — responsável pelo produto. Não impede o planejamento: sem resposta, elas ficam intactas e sem uso. Apagar melhora a privacidade, mas elimina a última cópia do que nunca foi para a conta.

## 7. Informações ausentes

- Nenhuma que impeça o planejamento.

## 8. Status

**Pronto para Planejamento?** Sim

O escopo está fechado: partidas só no banco e só com conta, PGN incluído, demais dados no navegador. A perda de acesso às partidas que só existem localmente foi aceita.
