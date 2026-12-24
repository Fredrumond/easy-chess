---
name: delivery-summary
description: >-
  Gera o corpo do PR (Summary, Contexto/Context, Test plan, Related) fácil de
  copiar e um resumo de negócio estruturado para Slack, e-mail ou card —
  incluindo regras de negócio, segurança e observabilidade quando relevantes —
  com triagem de idioma, de links (card/documentos) e de mudança de regra.
  Quando a entrega cria, altera ou remove regra de negócio, grava só o estado
  atual em docs/rules/<entidade>/<id>.md. Regra removida permanece no
  repositório com status deprecated. Use quando o usuário pedir
  delivery-summary, descrição de PR, handoff de entrega, resumo para negócio,
  ou comunicação pós-implementação da mudança.
disable-model-invocation: true
---

# Skill: Delivery Summary

## Objetivo

Após a implementação, entregar no chat o texto do PR (fácil de copiar e colar) e um resumo de negócio colável — no mesmo idioma escolhido pelo usuário.

Além de registrar **o que foi entregue**, registrar **o que é verdade sobre o produto hoje**: quando a entrega cria, altera ou remove uma regra de negócio, o estado atual vai para `docs/rules/<entidade>/<id>.md` e o resumo de negócio aponta para esse arquivo.

---

## Decisões de design

### Onde cada saída fica

| Ação | Quando | Onde |
|------|--------|------|
| **Entregar Markdown** | Sempre | Resposta do agente |
| **Gravar regra de negócio** | Só quando a triagem de regra não for `nenhuma` | `docs/rules/<entidade>/<id>.md` |
| **Salvar o PR ou o resumo em arquivo** | Nunca | — |
| **Criar PR no GitHub** | Nunca | — |

**Por quê:** o usuário cola o texto no PR, Slack, e-mail ou card; a skill não compete com `gh` nem com templates do repositório. A regra de negócio é a exceção: gravada na mesma branch, ela entra no PR junto com o código que a mudou.

### Corpo do PR colável

O **Bloco A** sai em um único fence Markdown (` ```markdown ` … ` ``` `), **sem prosa dentro do fence**, para um Ctrl+C limpo. O Bloco B fica fora desse fence.

### Idioma único

A triagem de idioma (`português` | `inglês`) vale para **os dois blocos** (corpo do PR e resumo de negócio). Texto e rótulos no mesmo idioma.

### Regras de negócio

- Foco no **comportamento do produto**, não no código.
- Opcional: refatoração, bug técnico, performance e mudanças sem efeito no comportamento do produto não geram regra nem arquivo.
- Aparecem no **Bloco B** e em `docs/rules/`. **Não** entram no corpo do PR.
- Um arquivo por regra, dentro da pasta da entidade (`docs/rules/tarefas/tarefa-arquivada-imutavel.md`). A mesma regra é sempre o mesmo arquivo.
- O arquivo descreve só o que o sistema faz hoje. Comportamento anterior não entra — nem como seção, nem como nota. O histórico fica no Discovery, no `git log` do arquivo e, se a regra deixou de valer, no próprio arquivo com `status: deprecated`.

### Relação com outras skills

Etapa 3 do fluxo (pós-implementação). Se a mudança afetar comando, fluxo ou serviço relevante para onboarding, **sugira** chamar `document-technical-reference` — não execute.

---

## Responsabilidades

- Triar idioma e referências (card / documentos) antes de gerar.
- Montar o corpo do PR a partir do diff/branch/commits, card e Discovery quando existirem.
- Entregar o corpo do PR em formato fácil de copiar e colar.
- Montar o resumo de negócio sem jargão técnico, incluindo regras de negócio, segurança e observabilidade quando relevantes.
- Identificar se a entrega criou, alterou ou removeu regra de negócio e confirmar a classificação com o usuário.
- Criar ou atualizar o documento da regra em `docs/rules/<entidade>/<id>.md` quando houver mudança. Regra removida muda de status; o arquivo permanece.
- Manter Summary simples e objetivo (poucos bullets; agrupar por tema).

---

## Restrições

Nunca:

- abrir ou criar PR no GitHub (`gh pr create` ou equivalente);
- fazer code review;
- escrever referência técnica (skill `document-technical-reference`);
- inventar card, Discovery, ADR, links ou resultados de teste;
- inventar proteções de segurança ou instrumentação que não estejam no diff/contexto;
- inventar regra de negócio ou inferi-la só do código sem confirmação do usuário;
- gravar em `docs/rules/` sem concluir a triagem de regra;
- colocar regras de negócio no corpo do PR (Bloco A);
- gravar em `docs/rules/` comportamento anterior, contraste "antes/agora" ou nota de histórico;
- apagar um arquivo de `docs/rules/` ou criar outro arquivo para uma regra que já tem documento;
- reunir mais de uma regra no mesmo arquivo;
- registrar em `docs/rules/` arquitetura, classes/métodos, infraestrutura, comandos, onboarding técnico ou detalhes de implementação;
- inventar `changed_in`, `deprecated_in`, data ou path de Discovery;
- gerar os blocos sem idioma definido;
- gerar os blocos sem concluir a triagem de referências (exceto quando o usuário já informou ou disse que não há).

Caso o contexto da mudança seja insuficiente, **pare**, faça perguntas e liste o que falta.

---

## Fluxo

### Etapa 1 — Triagem (gate)

**Antes** de gerar qualquer bloco, faça a triagem abaixo (pule só o que o usuário **já** tiver informado na mensagem).

1. **Idioma**

> Em qual idioma gerar o PR e o resumo de negócio? Português ou inglês?

2. **Referências**

> Envie o link do card e de qualquer outro documento que deseje referenciar/anexar no PR (ou diga que não há).

Não invente as respostas. Aguarde.

A escolha de idioma vale para **corpo do PR e resumo de negócio**. Os links informados alimentam **Contexto** e **Related**.

### Etapa 2 — Coletar contexto

Use o que estiver disponível:

- diff, branch e commits da conversa ou do working tree;
- card (link ou id) — da triagem ou da mensagem;
- outros documentos/links da triagem;
- Discovery em `docs/discovery/` ou na conversa;
- Plan na conversa, se houver;
- ADR citado, se relevante;
- regras existentes em `docs/rules/`, se a pasta existir.

Não invente links. Se card ou Discovery não existirem, registre "não informado" / "not provided" (ou omita Discovery quando não houver).

### Etapa 3 — Triagem de regra de negócio (gate)

Com o contexto coletado, responda:

> Essa implementação criou, alterou ou removeu alguma regra de negócio?

1. Proponha a classificação de cada regra: `criada` | `alterada` | `removida` | `nenhuma`.
2. Baseie a proposta no card (seção de regras, quando houver), no Discovery e no diff — nessa ordem de prioridade. O que só aparece no código é hipótese, não fato.
3. Para cada regra, proponha o arquivo de destino em `docs/rules/<entidade>/<id>.md` (ver [Nome do arquivo](#nome-do-arquivo)). Se a regra já existir, o destino é esse arquivo — não um novo.
4. Apresente a proposta ao usuário e aguarde confirmação ou correção.

Se a classificação for `nenhuma` (refatoração, bug técnico, performance, etc.), pule a Etapa 4 e não crie nem altere nada em `docs/rules/`.

### Etapa 4 — Gravar em `docs/rules/`

Para cada regra confirmada, grave direto no arquivo de destino (ver [Arquivo em docs/rules/](#arquivo-em-docsrules)).

- **Criada:** crie o arquivo com `status: current` e só o comportamento vigente.
- **Alterada:** edite o mesmo arquivo. Atualize `verified_at` e, se o usuário informar, `changed_in`. Se esta entrega tiver Discovery, atualize `source_discovery`. Substitua o corpo pelo comportamento novo; o texto anterior sai do arquivo.
- **Removida:** não apague o arquivo. Mude `status` para `deprecated`, preencha `deprecated_in` quando o usuário informar o PR ou o card, e `superseded_by` se houver regra substituta. O corpo permanece como último estado vigente — sem acrescentar "não se aplica mais".

No chat, informe o caminho e o que foi feito (ex.: "Atualizei `docs/rules/tarefas/tarefa-arquivada-imutavel.md`"). Correções posteriores atualizam o mesmo arquivo.

### Etapa 5 — Entregar os dois blocos

Entregue **somente na resposta**, nesta ordem:

1. **Bloco A — Corpo do PR** (idioma escolhido): um único fence `markdown`, sem prosa dentro do fence.
2. **Bloco B — Resumo de negócio** (mesmo idioma): fora do fence do Bloco A.

Pode haver uma linha curta de orientação **fora** dos fences (ex.: "Cole o bloco abaixo no PR"), mas o conteúdo colável do PR fica só dentro do fence do Bloco A.

Ao construir o Bloco B:

- Aponte as regras confirmadas na Etapa 3. O delta da entrega fica em **O que muda na prática**; a seção **Regras de negócio** descreve o que vale agora e o caminho do arquivo. Não copie o contraste antes/depois para `docs/rules/`.
- Identifique no diff/commits aspectos de segurança implementados (autenticação, validações, criptografia, etc.).
- Identifique instrumentação adicionada (logs, métricas, traces, alertas).
- Consulte o Discovery e o Plan (se disponíveis) para contexto de segurança e observabilidade.
- Omita seções vazias; foque apenas no que foi efetivamente entregue.

Se a mudança afetar comando/fluxo/serviço relevante para onboarding, ao final sugira chamar `document-technical-reference`.

---

## Saída obrigatória

### Bloco A — Corpo do PR

Entregue o Bloco A **dentro** de um fence assim (conteúdo interno = só o Markdown do PR):

````markdown
```markdown
## Summary
…
```
````

**Cabeçalhos em português:** `Summary` / `Contexto` / `Test plan` / `Related`  
**Cabeçalhos em inglês:** `Summary` / `Context` / `Test plan` / `Related`

Conteúdo interno do fence:

```markdown
## Summary

- [Bullets simples e objetivos: o quê mudou e por quê / impacto]
- [Sem limite rígido; preferir poucos — só o necessário para o revisor entender]
- [Se houver muitos pontos, agrupar por tema; não um bullet por arquivo]

## Contexto

- **Card:** [link ou id; ou "não informado" / "not provided"]
- **Discovery:** [path ou link se existir; omitir a linha se não houver]
- **Documentos:** [links informados na triagem; omitir a linha se não houver]

## Test plan

- [ ] [Item acionável: comando, ambiente, o que observar]
- [ ] [Item]

## Related

<!-- Links do card/docs/issues. Use Closes #N quando couber. Omitir a seção se vazia. -->
```

Em inglês, use `## Context` no lugar de `## Contexto`. Marque `[x]` só no que o usuário já confirmou ter testado.

### Bloco B — Resumo de negócio

Bloco separado, colável (Slack, e-mail, card), **no mesmo idioma** do PR.

Título sugerido: `## Resumo de negócio` ou `## Business summary`.

Estrutura (incluir somente seções relevantes):

```markdown
## Resumo de negócio

### O que foi entregue
[2–3 frases em linguagem de negócio sobre a mudança]

### Por que importa
[Impacto no negócio, usuários, eficiência operacional]

### O que muda na prática
[Novos comportamentos, fluxos alterados, experiência do usuário]

### Regras de negócio
[Incluir somente se a triagem de regra não for `nenhuma`:]

#### [Nome da regra]
- **Mudança:** criada | alterada | removida
- **O que vale agora:** comportamento vigente; em regra removida, "não vale mais"
- **Condição:** quando a regra se aplica
- **Exceções:** se houver
- **Impacto:** quem/processo é afetado
- **Restrições:** se houver
- **Registrada em:** `docs/rules/<entidade>/<id>.md`

### Segurança
[Incluir somente se houver aspectos relevantes:]
- Proteções implementadas
- Dados protegidos
- Controles de acesso
- Compliance atendida

### Observabilidade
[Sempre incluir quando houver instrumentação:]
- Métricas disponíveis: [ex.: taxa de sucesso, latência]
- Logs: [o que foi instrumentado]
- Alertas: [condições monitoradas]
- Onde acompanhar: [dashboard, ferramenta, link]

### Próximos passos
[Incluir somente se houver:]
- Fase 2 planejada
- Rollout gradual
- Ativação programada

### Atenção
[Incluir somente se houver:]
- Riscos conhecidos
- Limitações
- Dependências
- Período de observação
```

Em inglês, use os rótulos: `## Business summary`, `### What was delivered`, `### Why it matters`, `### What changes in practice`, `### Business rules`, `### Security`, `### Observability`, `### Next steps`, `### Watch-outs`. Campos da regra: `Change` (`created` | `changed` | `removed`), `What applies now`, `Condition`, `Exceptions`, `Impact`, `Constraints`, `Recorded in`. Em regra removida, `What applies now` fica `no longer applies`.

**Diretrizes:**

- Omita seções vazias ou não aplicáveis.
- Use linguagem de negócio; evite nomes de classes ou detalhes de implementação.
- Priorize clareza sobre completude.
- Seções **O que foi entregue**, **Por que importa** e **O que muda na prática** são sempre obrigatórias.
- **Regras de negócio** é obrigatória quando a triagem de regra confirmar mudança.
- **Observabilidade** é obrigatória quando houver instrumentação.
- **Segurança** é obrigatória quando houver aspectos relevantes de proteção ou compliance.
- **Exceções** e **Restrições** são omitidas quando não houver.
- **Restrições** só traz informação técnica quando ela for necessária para entender um limite do produto — uma frase, sem detalhe de implementação.
- O Bloco B é handoff para pessoa. O contraste do que mudou nesta entrega fica em **O que muda na prática**, não num par antes/agora dentro da regra.

### Arquivo em `docs/rules/`

Um arquivo por regra, na pasta da entidade:

```
docs/rules/<entidade>/<id>.md
```

Exemplo: `docs/rules/tarefas/tarefa-arquivada-imutavel.md`.

O documento descreve o que o sistema faz hoje. Quem recupera um chunk não pode encontrar dois comportamentos da mesma regra. Por isso o corpo não leva "antes", "agora", "anteriormente" nem nota de rodapé.

O histórico fica em três lugares:

- `docs/discovery/` — motivação e o comportamento que esta entrega substituiu;
- `git log` do arquivo — evolução completa;
- o próprio arquivo com `status: deprecated` — regra que deixou de valer, fora do índice.

#### Frontmatter

Chaves e o valor de `status` ficam em inglês, estáveis para o filtro do índice. O corpo segue o idioma do arquivo existente; em arquivo novo, o idioma da triagem.

```yaml
---
id: tarefa-arquivada-imutavel
entity: Tarefas
status: current
verified_at: 2026-10-09
changed_in: "PR #82"
source_discovery: docs/discovery/0014-tarefa-arquivada-edicao-comentario.md
---
```

| Campo | Quando | Valor |
|-------|--------|-------|
| `id` | sempre | igual ao nome do arquivo, sem `.md` |
| `entity` | sempre | entidade do produto, como em `Tarefas` |
| `status` | sempre | `current` ou `deprecated` |
| `verified_at` | sempre | data da gravação, `YYYY-MM-DD` |
| `changed_in` | se o usuário informar | PR ou card desta gravação; omitir se não houver |
| `source_discovery` | se houver Discovery | path em `docs/discovery/`; omitir se não houver |
| `deprecated_in` | `status: deprecated` | PR ou card da remoção, se o usuário informar |
| `superseded_by` | se houver substituta | `id` da regra que passou a valer |

Não invente PR, card, data ou Discovery. `changed_in` e `deprecated_in` esperam o identificador que o usuário passar — a skill não abre o PR, então o número muitas vezes ainda não existe.

#### Corpo

Só o comportamento vigente. Sem campo de mudança e sem o comportamento anterior.

```markdown
# Tarefa arquivada é imutável

Uma tarefa arquivada não pode ser editada nem receber comentário.

- **Condição:** a tarefa está arquivada
- **Exceções:** se houver
- **Impacto:** quem edita ou comenta a tarefa
- **Restrições:** se houver
```

**Exceções** e **Restrições** são omitidas quando não houver. Em inglês, os rótulos do corpo são `Condition`, `Exceptions`, `Impact`, `Constraints`.

#### Ciclo de vida

| Situação | O que fazer |
|----------|-------------|
| Regra nova | Criar `docs/rules/<entidade>/<id>.md` com `status: current` |
| Regra muda | Editar o mesmo arquivo, atualizar `verified_at` e `changed_in`, substituir o corpo pelo comportamento novo |
| Regra some | Manter o arquivo. `status: deprecated`. Preencher `deprecated_in` e, se houver, `superseded_by` |

A mesma regra não ganha arquivo novo — a mesma lógica da skill `discovery`, que não cria outro número para a mesma demanda.

Quem indexa para RAG fica só com `status: current`. O arquivo `deprecated` continua no repositório para não quebrar link nem rastreabilidade, e sai da recuperação.

#### Nome do arquivo

Decida nesta ordem:

1. **Arquivo existente:** liste `docs/rules/`. Se a regra já tem documento, use-o, mesmo que o texto mude. Não renomeie: o `id` é referência estável.
2. **Entidade:** se não houver arquivo, use a pasta que já cobre o assunto. Se não houver pasta, derive do card e do Discovery. O nome é a entidade do produto — `tarefas`, não `ajuste-comentario-tarefa-arquivada`. Nomes de módulo do código são só pista secundária.
3. **Id da regra:** conceito estável do comportamento (`tarefa-arquivada-imutavel`), não a feature nem o card.
4. **Teste:** "se um PM procurasse essa regra, que arquivo abriria?". Se a resposta não for óbvia, o nome está específico demais.
5. **Dúvida:** se houver duas entidades candidatas ou nenhuma clara, pergunte na triagem (ex.: "Registrar em `docs/rules/tarefas/` ou criar `docs/rules/comentarios/`?").

Convenção: kebab-case, sem acento. O título no corpo descreve o comportamento (ex.: "Tarefa arquivada é imutável"), não o nome de uma função ou endpoint.

---

## Regras

- Seja objetivo; não despeje o diff no Summary.
- Faça perguntas quando faltarem informações, em vez de inventar contexto.
- Conclua a triagem de idioma e de referências antes de gerar os blocos.
- Conclua a triagem de regra de negócio antes de gravar em `docs/rules/`.
- O corpo do PR (Bloco A) deve ser fácil de copiar e colar: um fence, sem prosa interna, sem regras de negócio.
- No Bloco B, não invente regras, segurança ou observabilidade ausentes no contexto da entrega.
- Em `docs/rules/`, grave só o estado atual, um arquivo por regra. Regra removida fica com `status: deprecated`; o arquivo não é apagado.
- Esta skill encerra nos dois blocos no chat e, quando houver mudança de regra, no arquivo em `docs/rules/` — não abre PR nem grava o PR ou o resumo em arquivo.
