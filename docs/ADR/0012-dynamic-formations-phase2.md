# Formações dinâmicas — fase 2

A preparação de contratos passa a selecionar operadores diretamente do efetivo,
sem equipe permanente e sem separar membros de reforços. O jogador inicia uma
formação vazia para cada contrato; escolhe de 2 a 8 operadores (conforme mínimo
contratual), líder, substituto opcional e diretrizes da missão. As demais etapas
de kits, transporte, plano e mobilização continuam.

A lista prioriza operadores elegíveis e ordena pela compatibilidade de atributos
com a missão. Exibe retrato, especialidade, disponibilidade, os principais
atributos ponderados e o índice de compatibilidade (não uma chance de sucesso).
O entrosamento usa o mesmo cálculo do motor da fase 1, incluindo pares
desconhecidos. Operadores em mobilização agendada não podem ser selecionados;
ao atualizar o efetivo, apenas os que ficaram indisponíveis são retirados e a
revisão é invalidada. A remoção do líder/substituto limpa o respectivo papel.

O novo payload usa somente `memberIds`, líder, substituto, diretrizes e recursos.
O roteiro da primeira missão não exige criar equipe. O cadastro antigo, a
navegação de gestão de equipes e o adaptador da API permanecem nesta fase; não
foram eliminados do domínio nem da persistência. Partidas existentes continuam
fora do escopo.
