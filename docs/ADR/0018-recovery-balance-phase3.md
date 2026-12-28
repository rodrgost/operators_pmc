# Recuperação de kits — fase 3

- Ativadas taxas de 15 pontos de condição e 35 pontos de suprimentos por dia,
  multiplicadas pela velocidade do depósito (100/140/180/240/300%).
- O prazo é o maior dos dois prazos aplicáveis, arredondado para cima. Reparo
  e reposição executam trabalho independente e simultâneo: uma vaga por kit,
  inclusive no serviço combinado. A melhora de um canal não depende do outro.
- A cobrança diária é a diferença entre o custo do déficit antes e depois do
  trabalho. Mantém as fórmulas de preço anteriores, sem cobrança quando não
  há progresso. O trabalho pausa se o caixa não cobre a etapa ou a sede está
  inadimplente; a previsão é recalculada. Não se cobra pelo desgaste enquanto
  a missão está ativa.
- A automação prioriza kits inaptos e mais desgastados; tenta o serviço
  combinado primeiro, depois o serviço isolado se o caixa não comporta os
  dois. Ordens manuais usam as mesmas taxas e previsão.
- Serviços novos armazenam `mode: "kit-points"` no JSON já persistido.
  Serviços ativos legados (sem marcador) conservam seu orçamento, crédito
  pré-pago e progresso pelo algoritmo anterior até terminar ou serem
  interrompidos. As retomadas são novos serviços proporcionais ao déficit.
  Não há migração de banco nem mudança de versão das regras persistidas.
- Kits aptos continuam disponíveis para envio durante manutenção; ao mobilizar,
  a vaga é liberada sem perder os pontos restaurados. O retorno pode iniciar
  novo atendimento com o déficit atualizado.
- Ajustado somente o contador de vagas da interface, que antes contava duas
  para serviço combinado. A reformulação visual permanece na fase 5.

A duração e os custos de entrega e manutenção de veículos não foram alterados.
