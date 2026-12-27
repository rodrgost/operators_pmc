# Centralização do balanceamento de recuperação — fase 1

A configuração `packages/rules/recovery.json` concentra as regras temporais de
descanso, tratamento, serviços de kits e manutenção de veículos. Um turno atual
equivale a um dia. O relógio e as versões de regras persistidas permanecem
inalterados.

- `active`: parâmetros vigentes na master, preservados nesta fase.
- `planned`: valores-alvo aprovados (12 pontos de fadiga/dia; 15 de reparo e 35
  de reposição de kit/dia; reparo de veículos de 15/10/8 pontos por categoria).
  São apenas configuração para fases futuras, **não consumida pelo motor** nesta fase.
  A enfermaria deverá usar a taxa de descanso para fadiga na fase 2.
- A cura sem logística mantém a taxa legada de 4 pontos/dia, distinta da taxa
  da enfermaria de 5 pontos/dia. A taxa de fadiga não depende mais da duração
  de atividades de pessoal.
- Reparo e reposição têm parâmetros próprios de duração fixa. O serviço
  combinado usa o maior prazo e ainda ocupa duas vagas.
- Os multiplicadores de instalação continuam 100/140/180/240/300%.
- Os campos antigos exportados pelos módulos de motor são derivados da fonte
  central para preservar os contratos das projeções e testes.

O desgaste em missão, os limiares de aptidão, a cobrança, a persistência de
serviços em andamento, a recuperação simultânea e a interface não são alterados.
