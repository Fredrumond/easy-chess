# Discovery: Login de usuário com e-mail e senha

## 1. Resumo

Hoje o Easy Chess não tem conta: qualquer pessoa abre o site e usa tudo, e partidas e estudos ficam só no navegador. A demanda é adicionar, em versão MVP, um login simples com e-mail e senha. A pessoa cria a conta, entra, continua conectada nas próximas visitas e sai quando quiser. O Supabase é o serviço proposto para guardar as contas.

## 2. Objetivo

Permitir que o usuário tenha uma identidade própria no Easy Chess, com o menor conjunto de funções que torne o login utilizável.

Esta versão cria só a base de contas. Levar partidas e estudos para a conta fica para outra demanda.

## 3. Escopo

### Dentro

- Criar conta com e-mail e senha.
- Entrar com e-mail e senha.
- Continuar conectado ao recarregar ou voltar ao site.
- Mostrar no app qual conta está conectada.
- Sair da conta.
- Orientar quem esqueceu a senha a pedir ajuda por um canal de contato.
- Mensagens claras em português para erro de credencial, e-mail inválido, senha fraca e falta de conexão.
- Ajustar os textos que hoje afirmam que o app funciona "sem conta e sem servidor".

### Fora

- Envio de e-mails: recuperação automática de senha e confirmação de cadastro.
- Salvar ou sincronizar partidas e estudos entre dispositivos.
- Login com Google, Apple ou outros provedores.
- Login por link mágico ou código, e verificação em duas etapas.
- Perfil de usuário (foto, nome público, preferências).
- Papéis, permissões e área administrativa.
- Planos pagos ou recursos exclusivos para quem tem conta.

## Fluxo

1. O visitante abre o app e usa normalmente, sem ser obrigado a entrar.
2. Se quiser, cria a conta com e-mail e senha, ou entra em uma conta existente.
3. Conectado, vê o e-mail da conta no app e continua conectado nas próximas visitas.
4. Se esquecer a senha, vê como pedir ajuda, e o responsável pelo app resolve manualmente.
5. Ao sair, volta a usar o app como visitante. Partidas e estudos continuam no navegador.

## 4. Premissas

- O login é opcional: quem já usa o app continua usando sem conta.
- Nesta entrega, partidas e estudos continuam só no navegador. Entrar, sair ou trocar de conta não apaga, move nem separa esses dados.
- O cadastro libera o acesso na hora, sem confirmar o e-mail.
- A conta é independente do nick usado no PGN e do usuário do Chess.com.
- O Supabase foi proposto pelo solicitante e será usado no plano gratuito.
- O app continua publicado como site estático no GitHub Pages.
- Se o serviço de login estiver fora do ar, o restante do app continua funcionando.

## 5. Considerações de segurança

- Dados sensíveis: e-mail (dado pessoal) e senha passam a ser tratados. A senha fica sob responsabilidade do serviço de autenticação; o app não a grava nem a registra. A sessão conectada fica no navegador do usuário.
- Autenticação/Autorização: a entrega cria a autenticação do app. Nenhuma tela existente passa a exigir login.
- Exposição de APIs: o navegador passa a se comunicar com um serviço externo de contas. O repositório e o site são públicos: só a chave pública do serviço pode aparecer neles, nunca a chave administrativa.
- Compliance: LGPD. O app passa a coletar e-mail, então precisa informar a finalidade e oferecer um meio de excluir a conta, ainda que por pedido manual no MVP.
- E-mail não confirmado: alguém pode criar conta com o e-mail de outra pessoa ou com erro de digitação. No pedido manual de nova senha, o e-mail da conta sozinho não prova quem é o dono. O risco é aceito no MVP porque a conta ainda não guarda partidas nem estudos, e precisa ser revisto antes de guardar.
- Outras considerações: nomes, eventos e notas vindos de PGN já são exibidos na página. Com uma sessão guardada no navegador, uma falha no tratamento desses textos poderia expor a conta. Quem compartilha o navegador também vê as mesmas partidas, com qualquer conta.

## 6. Dúvidas

- Nenhuma dúvida que impeça o planejamento.

## 7. Informações ausentes

- Canal de contato para pedidos de nova senha e de exclusão de conta. Não impede o planejamento, mas precisa estar definido antes de publicar.
- Texto curto de privacidade sobre o uso do e-mail. Também precisa estar pronto antes de publicar.

## 8. Status

**Pronto para Planejamento?** Sim

Objetivo e escopo estão claros: login opcional, sem envio de e-mails e com os dados no navegador. O risco do e-mail não confirmado foi registrado e aceito para o MVP.
