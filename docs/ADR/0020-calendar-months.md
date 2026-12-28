# ADR 0020 — Mês do calendário

Status: aceito em 28/12/2026.

## Contexto

Salários, mercado de candidatos e resumo do banco já seguiam o mês do calendário. As demais regras mensais usavam ciclos de 28 dias, o que dava 13 cobranças da sede em 364 dias, em datas que recuavam a cada mês.

## Decisão

- Toda regra mensal ocorre no primeiro turno de um mês do calendário. As funções ficam em `packages/rules/campaign-time.ts` e usam a data inicial e a transição para turnos diários da campanha.
- Aplica-se a manutenção da sede, vagas de Inteligência, custo mensal das PMCs rivais, recursos de governos e empresas, diplomacia entre Solmar e Norvik e fechamento mensal.
- A opção "1 mês" vai ao mesmo dia do mês seguinte, ou ao último dia dele. O máximo por avanço passa a 31 dias; a migração 0019 atualiza a restrição de `online_commands` e preserva os registros.
- Agenda, previsão e cobrança da sede usam a mesma função, `nextHeadquartersBill`.

## Campanhas salvas

A última cobrança pode ter ocorrido poucos dias antes do dia 1º. A sede só cobra em um dia 1º que esteja a pelo menos 15 dias da anterior (`minimumBillingDays`). O histórico não é recalculado.

## Prazos que continuam em 28 dias

São durações, não ciclos: ofertas geradas por eventos, ofertas reabertas por rivais, duração máxima de conflitos, validade da informação econômica e janela do histórico público de indicadores.

## Consequências

- A sede passa a 12 cobranças por ano e vence no mesmo dia que os salários, o que concentra a saída de caixa.
- Os valores mensais não foram alterados.
- Relatórios de simulação anteriores refletem o ciclo de 28 dias.
