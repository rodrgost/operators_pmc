# Fase 7 — Validação integrada e balanceamento

## Correção funcional

A preparação de uma missão oferece a ação **Repetir última formação** quando existe uma missão anterior. Ela preserva integrantes aptos, tenta substituir os indisponíveis por profissionais da mesma especialidade e, na falta deles, usa a ordem de compatibilidade com o contrato. Mantém os papéis quando possível, completa o mínimo com operadores aptos e informa se o efetivo é insuficiente. A seleção é apenas uma proposta editável: não cria equipe permanente, não reserva recursos e exige a revisão normal de kits, transporte e mobilização.

## Cenários de aceitação

- Nova campanha: contratação administrativa, compra e entrega reais; duas mobilizações no mesmo turno sem operador duplicado.
- Veículo de quatro lugares rejeita cinco operadores; cancelar ordem libera o operador e o kit para nova seleção.
- Fechamento e reabertura do banco SQLite preservam ordens; a promoção de substituto por ferimento real do líder é persistida, com histórico da formação original.
- Operador livre recupera fadiga sem equipe nem reserva; testes de fases anteriores verificam entrosamento de todos os pares, inclusive desconhecidos, progresso individual e término do roteiro após o envio.
- Reutilização da formação anterior com substituto apto, sem duplicar ou incluir indisponíveis, e mensagem quando não há efetivo suficiente.

## Simulação de campanha

Campanha determinística de 336 dias (semente quality-336), com três operadores, especialidades combatente, atirador de precisão e drone. O teste seleciona os dois aptos com menos participações, desempatando por fadiga e ID; essa é uma política do simulador, não uma decisão automática do jogo. Reprodução em avanços de 1 e 28 dias gerou os mesmos hashes e resultados.

| Indicador | Resultado |
|---|---|
| Missões | 12 (10 concluídas, 2 fracassadas) |
| Participações por operador | 8 / 8 / 8 |
| Fadiga máxima na seleção / retorno | 0 / 32 |
| Entrosamento das três duplas | 12 / 12 / 12 |
| Evolução | todos nível 2 |
| Caixa final | 9.400.922 centavos |
| Reputação final | 26 |
| Estado | ativo |

O caixa reconciliou com o ledger. Todos os recursos permaneceram dentro dos limites e sem violações de chaves estrangeiras. A cadência mensal dá tempo amplo de recuperação; não estabelece o limite de missões em alta frequência nem prova equilíbrio de todas as especialidades ou sementes. Nenhum coeficiente de balanceamento foi alterado com base em uma única campanha.

## Validação

395 testes em 58 arquivos, TypeScript e build online local aprovados. O ambiente contém o lançador Chromium, mas não seu executável; não foi possível executar a inspeção visual em resoluções Android. Nenhum site foi publicado e nenhuma partida existente foi migrada.
