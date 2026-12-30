# Trabalhando com agentes de IA

Guia para você, dono do projeto. As regras que os agentes seguem estão no [AGENTS.md](../../AGENTS.md), em inglês; este é o outro lado: como **você** conduz o trabalho.

## A ideia central

O agente é rápido, mas não lê pensamentos, e para quando o trabalho *parece* pronto. Duas coisas definem a qualidade do resultado:

1. **Uma issue precisa:** o que fazer, o que fica de fora e o que conta como pronto.
2. **Uma forma de verificar:** a lista numerada de testes. Com ela, o agente confere o próprio trabalho, e você confere o do agente.

## Os comandos

Todo trabalho em uma issue passa por `/levantar-issue`, `/executar-issue`, `/revisar-issue` e `/concluir-issue`, nesta ordem; o `/triar-issues` decide o destino das issues `triage`, e o `/abrir-milestone` começa cada milestone. O procedimento completo de cada um está em `.claude/skills/<comando>/SKILL.md`, em inglês como as demais instruções para agentes. As issues e os relatórios que eles produzem são em português.

**Peça o comando pelo nome.** Os comandos só rodam quando você diz o nome deles, porque trocam labels e publicam no GitHub. Vale digitar (`/levantar-issue 59`) ou pedir por texto ou por voz ("rode o comando levantar issue 59"), inclusive para rodar em outra conversa. Se você pedir com outras palavras ("levante a issue 59"), o agente não começa: ele responde com o comando a digitar.

**Cuidado na chamada de voz:** uma palavra mal entendida pode iniciar um comando, e o `/concluir-issue` faz o merge. Ele só aceita uma issue já aprovada na revisão, mas diga o número quando quiser ter certeza de qual é.

| Comando | O que o agente faz | O que você faz | Termina com |
|---|---|---|---|
| `/abrir-milestone` | Uma vez por milestone, quando o atual não tem mais issue aberta: pergunta o objetivo e as telas que entram, e divide o trabalho em rascunhos de issue, com dependências e ordem | Decide o objetivo, o que entra e o que fica de fora, e aprova a lista | O milestone anterior fechado e o novo criado no GitHub, com os rascunhos em `status:survey`, os bloqueios e a fila conferida em `queue ok` |
| `/levantar-issue <n>` | Lê a documentação e o código, aponta as lacunas, propõe o escopo e a lista de testes | Responde às perguntas e aprova o rascunho | A issue reescrita no GitHub, em `status:ready` |
| `/executar-issue <n>` | Implementa tudo sem parar: teste antes do código, um teste por vez | Nada, até o relatório chegar | O pull request aberto, com o CI verde, o relatório final publicado no pull request, e a issue em `status:in-review` |
| `/revisar-issue <n>` | Compara o pull request com a issue e com as regras, **sem alterar código** | Lê os achados e decide quais aplicar | O relatório de revisão publicado no pull request, e a issue em `status:approved` ou `status:changes-requested` |
| `/triar-issues [n...]` | Para cada issue `triage`, confere na `main` se o problema ainda existe, procura duplicata e recomenda um destino | Decide o destino de cada uma; o que você não decidir continua em `triage` | Cada destino aprovado aplicado, com um comentário na issue, e a fila conferida em `queue ok` |
| `/concluir-issue <n>` | Confere o pull request aprovado, faz o merge, apaga a branch, tira a issue da fila e diz o próximo passo | Aprova uma nova ordem da fila, se ele propuser uma | A issue concluída na `main`, a fila conferida e o próximo comando |

**O merge vem depois da revisão.** Com o CI verde, o pull request já parece pronto, mas é a revisão que confere se ele faz o que a issue pede. Por isso o `/concluir-issue` só aceita uma issue em `status:approved`.

Use uma **conversa nova para cada comando**. A conversa fica curta, o que gasta menos cota, e a revisão é feita por um agente que não escreveu o código. Como cada conversa começa sem memória, tudo o que um comando conclui fica no GitHub: o estado na label da issue, e os relatórios em comentários do pull request.

## Os estados da issue

Cada issue tem no máximo uma label `status:*`, que diz em que passo ela está. Cada comando confere a label antes de começar e a troca no fim, dizendo a nova label na mensagem final. Ao trocar, ele remove a label `status:*` que encontrou na issue, qualquer que seja, para nunca ficarem duas. A exceção é o `/concluir-issue`: a issue concluída fecha com a label `status:approved` que já tinha.

| Label | Significa | Quem põe |
|---|---|---|
| `status:survey` | Aguarda `/levantar-issue` | `/abrir-milestone`, nos rascunhos que cria; você, ao priorizar uma issue |
| `status:ready` | Levantada e aprovada; aguarda `/executar-issue` | `/levantar-issue`, depois que você aprova o rascunho |
| `status:in-progress` | Em execução | `/executar-issue`, ao começar |
| `status:in-review` | Pull request aberto, com CI verde; aguarda `/revisar-issue` | `/executar-issue`, ao entregar |
| `status:changes-requested` | A revisão pediu mudanças; aguarda `/executar-issue` | `/revisar-issue` |
| `status:approved` | Revisão aprovada; aguarda `/concluir-issue` | `/revisar-issue` |
| `status:blocked` | Parada à espera de uma resposta sua | O comando que parou; você, ao responder, põe a label do passo seguinte |

O caminho normal é `survey` → `ready` → `in-progress` → `in-review` → `approved` → `/concluir-issue` (merge). Quando a revisão pede mudanças, a issue volta: `in-review` → `changes-requested` → `in-progress` → `in-review`, até a revisão aprovar.

- **Comando na fase errada.** Se a issue não está na label de entrada do comando, ele diz o estado atual e qual comando cabe, e para. Ele só segue se você mandar explicitamente na conversa, e registra a ordem num comentário na issue. A exceção é o `/concluir-issue`: sem `status:approved`, ele não conclui, nem por ordem sua.
- **Uma issue por vez.** Se outra issue tem trabalho fora da `main` (`in-progress`, `in-review`, `changes-requested` ou `approved`), `/levantar-issue` e `/executar-issue` lembram a regra e perguntam se você quer seguir.
- **Dependências.** Toda issue, mesmo em rascunho e em qualquer milestone, já nasce com a seção "Dependências" e com os bloqueios registrados; a verificação da fila avisa quando falta a seção. O registro oficial é a relação "Blocked by" do GitHub, e a seção só explica o motivo. O `/levantar-issue` confirma ou corrige os dois. Com uma dependência aberta, `/levantar-issue` avisa, e `/executar-issue` se recusa a começar.
- **Parada.** Quando o agente para à espera de uma resposta sua, ele explica o motivo num comentário na issue (`/executar-issue` também deixa o trabalho parcial na branch, sem abrir pull request) e põe `status:blocked`. Responda e troque a label para a do passo seguinte: `status:survey` se a parada foi no levantamento; `status:ready` se foi na primeira execução, e o agente retoma na branch citada no comentário; `status:changes-requested` se foi numa reexecução, e o pull request continua aberto. Se o bloqueio foi por CI vermelho com o pull request aberto, corrija a causa (ou espere a correção na `main`), atualize a branch e, com o CI verde, ponha `status:in-review`.
- **Label errada.** Se um comando recusa começar por causa de uma label esquecida, corrija a label no GitHub e rode o comando de novo.

## A fila de issues

A ordem do trabalho fica na descrição do milestone aberto: depois da linha `Queue:`, uma issue por linha, na ordem de execução. O formato e todas as regras estão em [issue-queue.md](workflows/issue-queue.md).

- **Sem número.** `/levantar-issue` e `/executar-issue` podem ser chamados sem número: cada um pega a primeira issue da fila que está no estado de entrada dele. O `/concluir-issue` também: ele pega a issue da fila em `status:approved`, mas só se houver uma única. Com mais de uma, ele lista e para, porque um merge é difícil de desfazer. O `/revisar-issue` pega a issue em `status:in-review`; com mais de uma, ele pergunta qual.
- **Fora da fila.** Uma issue sem milestone precisa da label `triage` (esperando você priorizar) ou `postponed` (adiada de propósito). Uma issue que você abrir direto no GitHub deve nascer com `triage`: o modelo "Finding", em "New issue", já põe essa label.
- **Problemas fora do escopo.** Quando um comando vê um problema que não pertence à issue dele, não o corrige: registra uma issue `triage` no modelo "Finding", depois de procurar uma parecida, sem pedir sua confirmação. Se já existe uma aberta, ele comenta nela; se você já descartou uma parecida ("not planned"), ele só cita o número. O procedimento está em [issue-queue.md](workflows/issue-queue.md#recording-an-out-of-scope-finding).
- **Triagem.** Rode `/triar-issues` quando a conferência avisar `warning: N issue(s) waiting for triage`. Ele mostra uma tabela com a recomendação para cada issue e espera a sua decisão: priorizar (entra na fila em `status:survey`), deixar em `triage`, adiar, ou fechar como resolvida, duplicata ou descartada. Para pular a triagem, rode `/levantar-issue <n>` direto na issue `triage`.
- **Conferência.** Antes de começar, `/levantar-issue`, `/executar-issue` e `/triar-issues` rodam um script que compara a fila com o GitHub (o `/concluir-issue` roda o mesmo script no fim). Se houver diferença, o agente propõe a correção e só a faz depois da sua aprovação.
- **Depois de cada merge,** o `/concluir-issue` tira a linha da issue concluída sem pedir aprovação. Uma nova ordem da fila, ao contrário, sempre espera a sua decisão; os critérios estão em [issue-queue.md](workflows/issue-queue.md#proposing-an-order). Se o merge foi feito sem o comando, a conferência acusa a issue fechada: rode `/concluir-issue <n>`.
- **Milestones.** Só um fica aberto. Fechar é mecânico, quando todas as issues dele estão fechadas. Abrir o próximo é uma decisão sua sobre o produto: rode `/abrir-milestone` numa conversa nova. Ele não cria nem fecha nada antes da sua aprovação, e não levanta as issues: isso continua sendo uma por vez, com o `/levantar-issue`.

Para conferir você mesmo, na raiz do repositório:

```powershell
powershell.exe -NoProfile -File scripts/check-issue-queue.ps1
```

## A lista de testes

Cada issue tem uma lista numerada: `T01`, `T02`, ... Fora da issue, o teste 3 da issue 10 é o `#10-T03`.

- A mesma lista, com os mesmos números, aparece na issue, no pull request e no relatório final.
- No código, cada teste tem um comentário com o seu ID (`// #10-T03`). Para achar um teste, procure por esse texto.
- Os números não mudam depois que você aprova a issue. Um teste descoberto durante a execução entra no fim da lista.

É no `/levantar-issue` que você garante que nenhuma regra ficou de fora. Se faltar um caso, diga "acrescente um teste para...".

## Como ler o relatório de execução

O relatório chega na conversa e fica publicado como comentário no pull request. Depois da linha das skills, ele tem sempre as mesmas cinco partes, e uma sexta nas issues que alteram o front-end:

| Parte | O que conferir |
|---|---|
| **Skills carregadas** | A linha no começo do relatório: quais skills instaladas o agente usou, e quais faltaram |
| **Implementação** | O resumo bate com o escopo da issue? |
| **Testes** | Cada ID aparece com PASSOU, FALHOU ou PULADO. Leia os motivos das falhas e de qualquer teste alterado, adicionado ou pulado |
| **Regressões** | Algum teste antigo precisou mudar? Por quê? |
| **Arquitetura** | Surgiu alguma classe, interface, camada ou padrão novo? A justificativa convence? |
| **Conceitos de React** | Só nas issues de front-end: cada conceito que aparece pela primeira vez, para que serve e onde está no código, ou "nenhum conceito novo". Abra o arquivo e confira se você consegue explicar o conceito |
| **Observações** | Problemas fora do escopo, cada um com o número da issue `triage` criada, comentada ou já descartada. O destino delas você decide no `/triar-issues` |

Para conferir um teste, abra o método indicado na tabela e compare o que ele afirma com o "Resultado esperado" da issue.

## Como as decisões são explicadas

Sempre que houver uma decisão técnica relevante, o agente a explica em seis pontos:

1. O que está sendo proposto.
2. Que problema isso resolve.
3. O que acontece se não fizermos.
4. Qual é o custo.
5. Quais são as alternativas mais simples.
6. O que ele recomenda para este projeto, e por quê.

Se alguma explicação não ficar clara, peça outra, com um exemplo do próprio projeto. Você não deve aceitar uma recomendação que não consegue explicar com as suas palavras: o objetivo é que você saiba defender cada decisão numa entrevista.

O agente também não deve acrescentar complexidade "porque é boa prática". Se aparecer algo que você não pediu, pergunte: "o projeto precisa disso agora?".

## Fazendo o merge

O agente abre o pull request e para. **Quem decide o merge é você:** quando a revisão deixa a issue em `status:approved`, digite `/concluir-issue <n>` numa conversa nova (ou só `/concluir-issue`, se ela for a única aprovada na fila). Digitar o comando é o seu pedido explícito para juntar aquele pull request.

Antes do merge, o comando confere que nada além da `main` entrou depois da revisão, que o título e os commits estão certos, que não há conversa de revisão pendente e que o CI está verde. Com conflito ou CI vermelho, ele não faz o merge: explica a causa e, se você aprovar, devolve a issue ao `/executar-issue`. Se a verificação automática do Claude Code recusar o merge, faça-o pelo link que ele der e rode o mesmo comando de novo.

A revisão só relata: ela não altera código. Se ela deixou a issue em `status:changes-requested`:

1. Diga quais achados aplicar, num comentário do pull request ou no começo da próxima conversa. Por exemplo: "Aplique os achados 1 e 3; o 2 fica para uma issue futura."
2. Rode `/executar-issue <n>` numa conversa nova. O agente lê o último relatório de revisão e as suas escolhas, corrige na mesma branch, teste antes do código, e comenta no pull request o que mudou, achado por achado. Achado que você não escolheu não é aplicado.
3. Rode `/revisar-issue <n>` de novo, numa conversa nova. A correção também passa por um segundo olhar antes de chegar à `main`.

Uma revisão aprovada também pode trazer achados que você queira aplicar antes do merge. Nesse caso, diga quais, troque a label de `status:approved` para `status:changes-requested` e siga os passos 2 e 3 acima.

O relatório de revisão tem também a seção **Fora do escopo**: problemas que não pertencem à issue, já registrados como issues `triage`, com os números. Eles não são achados e não impedem o merge; o destino deles você decide no `/triar-issues`. Um achado "Sugestão", ao contrário, é sobre o código da própria issue: você decide se ele entra antes do merge.

Se o pull request já foi mesclado quando a revisão rodou, o relatório fica no pull request e os achados que você escolher viram uma issue nova, pelo `/levantar-issue`.

## Modelos e cota

| Comando | Modelo | Esforço | Motivo |
|---|---|---|---|
| `/abrir-milestone` | Opus | Alto | Exige julgamento: a divisão e a ordem das issues valem para o milestone inteiro |
| `/levantar-issue` | Opus | Alto | Exige julgamento: um erro no escopo passa para todas as etapas seguintes |
| `/executar-issue` | Sonnet | Médio | É trabalho guiado por uma lista de testes detalhada |
| `/revisar-issue` | Opus, em conversa nova | Alto | É a última barreira antes da `main`, com olhos frescos |
| `/triar-issues` | Opus | Médio | Exige análise, mas cada issue já descreve o problema e a decisão é sua |
| `/concluir-issue` | Sonnet | Médio | Segue uma lista fixa de conferências, mas o merge é difícil de desfazer |

O **esforço** é quanto o modelo pensa antes de responder: mais esforço gasta mais cota. O modelo e o esforço ficam fixados no cabeçalho de cada `SKILL.md`, então você não precisa escolher nada ao digitar o comando. Dois limites:

- **Vale só até o fim da resposta.** Na mensagem seguinte, como a aprovação do rascunho no `/levantar-issue`, volta a valer o que está selecionado na conversa.
- **Não vale para o comando pedido por voz ou com outras palavras em volta,** porque o agente só lê o arquivo. Quando você pede para rodar numa sessão nova, o agente passa o modelo e o esforço da tabela ao abri-la, mas pode não conseguir um esforço maior que o da conversa atual: para o levantamento e a revisão, deixe-a em esforço alto.

Se a execução travar numa decisão de desenho, troque para o modelo mais forte na mesma conversa, só para aquele passo.

## O que o agente nunca faz, e por quê

| O agente não... | Porque |
|---|---|
| Envia direto para a `main` nem faz merge sem o seu pedido | Toda mudança passa pela sua revisão e pelo CI |
| Marca certificados como confiáveis | É uma configuração de segurança do seu Windows: só você decide |
| Inventa regra de negócio | Você é quem conhece o negócio; ele pergunta |
| Apaga o volume `controlservice-postgres-data` | São os dados do banco |
| Usa o seu e-mail pessoal nos commits | Privacidade: o repositório é público |

No Claude Code, algumas dessas regras são **travas de verdade**, configuradas em `.claude/settings.json`: mesmo que o agente tente, o comando é bloqueado.

## Quando o agente erra algo que vale para o projeto todo

Corrija e diga: "isso vale sempre, atualize o AGENTS.md". O agente propõe a mudança no mesmo pull request.
