# Manutenção proporcional de veículos — fase 4

- A configuração central ativa 15/10/8 pontos de condição por dia para
  carros/helicópteros/aviões, respectivamente. Os multiplicadores da garagem
  continuam 100/140/180/240/300%, inclusive quando uma melhoria termina durante
  o serviço. Prazo = teto(déficit / (taxa base × multiplicador)).
- Os dez pontos de desgaste de uma missão completa com ida e retorno permanecem
  inalterados. No primeiro nível elegível, esse desgaste é recuperado em um dia
  nas três categorias. Danos acumulados exigem mais dias.
- A condição é calculada em décimos para preservar taxas fracionárias, sem
  alterar a persistência. A aptidão mínima continua 20 pontos.
- O preço mantém a fórmula anterior (preço de compra × maior de 2% ou
  déficit/200, arredondado em centavos), para serviços com déficit positivo.
  Veículos sem desgaste não precisam de serviço. O orçamento é distribuído
  proporcionalmente aos pontos recuperados, com o último dia parcial cobrando
  somente o saldo do orçamento; falta de caixa ou inadimplência pausa o
  progresso. O mínimo de 2% pode incidir novamente se um serviço for
  interrompido e outro contratado; revisão econômica fica fora desta fase.
- Serviços novos usam `mode: "vehicle-points"` no JSON existente. Serviços
  legados em andamento conservam o orçamento, eventual crédito pré-pago e
  algoritmo anterior até conclusão/interrupção. Uma nova manutenção considera
  o déficit atualizado, incluindo eventual desgaste adicional da missão.
- A manutenção manual e automática usam a mesma previsão e cobrança. Vagas,
  prioridade automática, interrupção para missão e entregas são preservadas.
- O catálogo exibe taxa base de reparo no lugar do prazo fixo. A revisão
  abrangente das projeções e interface de recuperação fica para a fase 5.
