# Recuperação de operadores — fase 2

- A taxa ativa de descanso é de 12 pontos de fadiga por dia, tanto automática
  quanto em uma reserva de descanso. O alojamento mantém a escala de velocidade
  100/140/180/240/300%, resultando em 12/16,8/21,6/28,8/36 pontos.
- Tratamento também reduz fadiga pela mesma taxa do alojamento; a cura continua
  dependente do nível da enfermaria (ou 4 pontos/dia no fluxo legado).
- O cálculo trabalha com décimos de ponto, evitando resíduos de ponto flutuante.
- Alta ocorre quando a saúde atinge 100 e o prazo mínimo de tratamento grave
  (oito dias) é cumprido. Fadiga restante não ocupa vaga: o descanso automático
  prossegue a partir do próximo avanço. O dia de alta não gera descanso duplo.
- Admissões automáticas continuam ocorrendo após as atividades do dia; o paciente
  não recebe uma segunda recuperação no mesmo avanço.
- Os limiares de aptidão, custos, duração da cura, vagas e regras de interrupção
  não mudam. A persistência SQLite existente aceita os décimos sem migração.
- Reparo, reposição de kits e manutenção de veículos permanecem nas regras da fase 1.
