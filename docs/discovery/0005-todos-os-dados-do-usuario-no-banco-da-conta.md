# Discovery: Todos os dados do usuário no banco da conta

## 1. Resumo

Desde a demanda 0004 as partidas vêm só do banco da conta. O resto do que o usuário produz ou configura continua preso ao navegador: estudos e notas, análises do motor, orientação do tabuleiro, nick, data da última sincronização e preferências da comparação. Em outro aparelho nada disso aparece, e limpar os dados do navegador apaga tudo. A demanda é levar todos esses dados para o banco da conta, que passa a ser a única fonte, sem cópia no navegador. Ficam no navegador só a sessão do login, o tema e o menu recolhido.

## 2. Objetivo

Fazer com que o usuário encontre o app igual em qualquer aparelho em que entrar na conta, e que nada do que ele criou dependa de um navegador específico.

## 3. Escopo

### Situação atual

| Dado | Onde fica hoje | Se perder o navegador |
|------|----------------|-----------------------|
| Estudos: nome, cor, linhas e notas por posição | Navegador | Perda definitiva: foi escrito à mão |
| Análises do motor por partida | Navegador | Precisa analisar de novo, partida por partida |
| Orientação do tabuleiro escolhida em cada partida | Navegador | Volta ao padrão |
| Nick usado para saber cor e resultado | Navegador | Precisa informar de novo |
| Data e hora da última sincronização com o Chess.com | Navegador | Aparece como nunca sincronizado |
| Preferências da comparação: quantidade de lances e mover juntas | Navegador | Volta ao padrão |
| Tema claro ou escuro e menu recolhido | Navegador | Volta ao padrão |
| Número da partida (`#12`) | Só na página aberta | Já muda hoje: é recalculado a cada carregamento |
| Recorte de importação e marcas antigas por partida | Navegador | Nenhum efeito: nada no app usa mais |

### Dentro

- Guardar na conta e ler dela: estudos com linhas e notas, análises do motor, orientação do tabuleiro por partida, nick, data da última sincronização e preferências da comparação.
- Dar a cada partida um número estável na conta, igual em qualquer aparelho e depois de recarregar.
- Exigir conta conectada para ver, criar e editar estudos, já que eles deixam de existir fora da conta.
- Permitir excluir estudo da conta. O app já exclui estudos hoje, e isso precisa continuar funcionando.
- Começar do zero na conta: os estudos, análises e preferências que já estão no navegador não são enviados.
- Deixar de ler e de gravar esses dados no navegador, e descartar o recorte de importação e as marcas antigas, que não têm mais uso.
- Mostrar os estados que passam a existir nesses dados: sem conta, carregando, vazio, salvando e falha ao buscar ou gravar.
- Corrigir os textos que dizem que estudos, análises e nick ficam no navegador ou que Estudos abre sem login: Início, Como funciona, Conta, privacidade e README.

### Fora

- Enviar para a conta os dados que hoje só existem no navegador.
- Tema claro ou escuro e menu recolhido: continuam no navegador, por serem do aparelho e não do usuário.
- Sessão do login: continua no navegador. Sem ela o usuário teria de entrar a cada visita.
- Estado passageiro da tela com a página aberta: partida selecionada, lance atual, filtros, seleção para comparar, posição do Explorador e resultados intermediários do motor.
- Dados calculados a partir do que está no banco: estatísticas, livro do Explorador e índice de posições.
- Base de aberturas e arquivos do próprio app: são iguais para todos e não são dado do usuário.
- Usar o app sem conexão com a internet.
- Apagar partidas da conta.
- Compartilhar estudos ou análises entre contas.
- Histórico de versões de estudos.
- Trazer de volta o backup em JSON.

## Fluxo

1. Sem conta conectada, as telas de partidas e de Estudos convidam a entrar. Como funciona continua aberta.
2. O usuário entra, e o app busca na conta as partidas, as análises, os estudos e as preferências.
3. Dados antigos que ainda estejam naquele navegador são ignorados.
4. Cada alteração é gravada na conta e só conta como salva depois da confirmação do banco.
5. Se a gravação falhar, o app avisa, mantém na tela o que o usuário escreveu e permite tentar de novo.
6. Ao sair ou trocar de conta, os dados da conta anterior somem da tela e não ficam no navegador.

## 4. Premissas

- "Nada em memória" significa que nenhum dado do usuário depende do navegador ou da página aberta para existir. Manter na página uma cópia de trabalho do que veio do banco continua necessário e permitido, como na 0004.
- Esta demanda substitui as decisões da 0003 e da 0004 que mantinham análises, estudos, nick, última sincronização e preferências no navegador, e a que deixava Estudos aberto sem login.
- A análise pertence à partida dentro da conta. A mesma partida em duas contas tem análises independentes.
- Uma análise interrompida guarda as posições já avaliadas, como hoje, e pode ser continuada em outro aparelho.
- O nick passa a ser da conta. Hoje ele é do navegador e permanece ali mesmo depois de sair ou trocar de conta.
- Se o mesmo estudo for editado em dois aparelhos, vale a última gravação.
- Os estudos e notas que só existem no navegador deixam de aparecer e o usuário precisa escrevê-los de novo. As análises precisam ser refeitas partida por partida, e o nick, informado de novo. O responsável pelo produto aceitou essa perda.
- Os dados antigos do navegador não são lidos nem apagados pelo app, como na 0004, salvo decisão contrária (ver Dúvidas).

## 5. Considerações de segurança

- Dados sensíveis: a conta passa a guardar também o nick, os estudos e as notas. As notas são texto livre e podem conter qualquer informação pessoal que o usuário escreva.
- Autenticação/Autorização: cada conta lê, grava e exclui só os próprios dados. A exclusão é uma permissão nova: hoje a conta não apaga nada.
- Exposição de APIs: o serviço de contas passa a receber e devolver estudos, análises e preferências. Só a chave pública pode aparecer no app.
- Compliance: LGPD. O texto de privacidade precisa listar os novos dados guardados na conta. A exclusão de conta, ainda manual, precisa abranger todos eles.
- Navegador compartilhado: os estudos e as análises antigos não registram de quem são. Como não são enviados, não há risco de irem para a conta de outra pessoa, mas continuam legíveis naquele navegador enquanto não forem apagados.
- E-mail não confirmado: o risco aceito nas demandas 0002 a 0004 aumenta, porque a conta passa a ser o único lugar de tudo o que o usuário criou.
- Outras considerações: nomes e notas de estudos continuam exigindo o cuidado atual na exibição. Não imprimir no `console` e-mail, senha, notas nem conteúdo das partidas.

## 6. Dúvidas

- Os dados antigos que sobrarem no navegador devem ser apagados? — responsável pelo produto. Não impede o planejamento: sem resposta, ficam intactos e sem uso. Apagar melhora a privacidade, mas elimina a última cópia dos estudos escritos à mão.
- Os usuários devem ser avisados antes de os estudos atuais deixarem de aparecer? — responsável pelo produto. Não impede o planejamento: sem resposta, a mudança acontece sem aviso.

## 7. Informações ausentes

- Nenhuma que impeça o planejamento.

## 8. Status

**Pronto para Planejamento?** Sim

O escopo está fechado: tudo o que o usuário cria ou configura vai para a conta, exceto tema e menu; Estudos passa a exigir conta; e a perda do que hoje só existe no navegador foi aceita.
