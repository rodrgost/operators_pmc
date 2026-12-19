# Formações dinâmicas — fase 1

A formação pertence à missão, não exige equipe permanente. O planejamento e o envio
aceitam `memberIds` (2–8, respeitando o mínimo contratual), `leaderId`, substituto
opcional, diretrizes, kits e veículo. A formação e os recursos são validados
novamente no envio, inclusive no processamento de ordens agendadas.

- Os operadores são elegíveis pelas regras de vínculo, saúde, fadiga e reservas.
- O líder e o substituto precisam integrar a formação; não há especialidade líder.
- As diretrizes padrão são equilibrada, segurança da equipe, risco médio e retirada normal.
- O snapshot de cada participante é gravado como `member`; o papel de líder,
  substituto ou membro continua independente.
- A média de entrosamento considera todos os pares únicos, atribuindo zero
  aos desconhecidos. O cálculo de capacidade conserva o divisor e o teto anteriores;
  a projeção arredonda a média para exibição.
- O entrosamento aumenta ao encerrar a missão, inclusive em retirada ou falha,
  como antes. Descanso automático passa a atender todo operador elegível livre,
  sem criar uma reserva e sem conferir XP ou entrosamento.
- A migração 0017 permite `squad_id` nulo. O cadastro de equipes, os campos antigos
  `squadId` e `reinforcementIds` e o vínculo legado continuam disponíveis
  temporariamente para a interface atual, mas não são necessários para o novo fluxo.
  A retirada desses elementos e a atualização visual ficam para etapas posteriores.

Escopo de validação: partidas novas; migração de partidas existentes não faz parte
desta fase. Não há mudança de custos, limite total de operadores, capacidade de
operações, transporte, kits ou bônus de entrosamento.
