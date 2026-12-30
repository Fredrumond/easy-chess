# Discovery: Análise do treinador disponível em produção

## 1. Resumo

A análise do treinador (Discovery 0006) já está no código, mas não funciona no site publicado: a API que a gera não está no ar e o app não tem o endereço dela. A demanda é publicar essa API como segundo serviço no mesmo projeto e apontar o site para ela.

## 2. Objetivo

Quem tem a conta liberada consegue pedir a análise do treinador no site publicado.

## 3. Escopo

### Dentro

- Publicar a API do treinador como serviço separado do site.
- Apontar o site publicado para essa API.
- Atualizar as instruções de publicação.

### Fora

- Mudar o conteúdo, as regras de acesso ou o teto de gasto da análise.
- Ambiente separado de homologação para a API.

## 4. Premissas

- O site continua funcionando se a API cair.
- As regras da 0006 continuam valendo.

## 5. Considerações de segurança

- Dados sensíveis: chave da OpenRouter, só no ambiente do serviço da API. Partidas do usuário passam pela API.
- Autenticação/Autorização: sessão da conta e lista de contas liberadas, conferidas pela API.
- Exposição de APIs: `GET /health` e `POST /coach/analyze` passam a ser públicos na internet; o navegador só é aceito a partir da origem do site (e de `http://localhost:8765`).
- Compliance: LGPD, já tratada no texto de privacidade da 0006.
- Outras considerações: o teto de gasto depende do limite configurado na chave da OpenRouter.

## 6. Dúvidas

- A chave da OpenRouter tem limite de crédito configurado? Responde o dono do projeto.

## 7. Informações ausentes

- Nenhuma que impeça a entrega.

## 8. Status

**Pronto para Planejamento?** Sim

O código já existe; falta publicar e apontar o site.
