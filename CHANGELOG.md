# Changelog

## Não publicado — 2026-12-28

- O mapa identifica países em conflito e países com tensão alta no boletim público. O resumo do país repete o aviso.
- O Comando abre com até três manchetes do último avanço: conflitos que começaram ou terminaram, mudança de controle político, tratamentos concluídos e contratos assumidos por rivais.
- A decisão durante a missão mostra o motivo concreto, os operadores envolvidos, o andamento e o que cada resposta põe em jogo: risco, pagamento, adiantamento e reputação.
- O card do contrato mostra a faixa de risco, a duração sem atrasos e se a equipe disponível está preparada, no limite ou abaixo da dificuldade estimada.
- A lista separa "Posso fazer agora" de "O que falta para fazer". Falta de operadores disponíveis passa a contar como impedimento.
- A imagem da missão ocupa toda a largura do card de contrato, sem o corte vertical de antes. O aviso "Sem kit obrigatório" sai do card; kits exigidos continuam visíveis.
- No celular, a preparação da missão ocupa a tela toda: avanço, navegação e saldo voltam ao sair ou agendar.
- A equipe aparece em vagas com retratos, fixas no topo. As vagas seguem o maior transporte pronto, descontados os lugares reservados.
- Tocar num retrato define o líder. A cada troca, a tela mostra os atributos que a missão pede, o mais fraco e as especialidades que faltam.
- Quando a equipe não cabe no veículo escolhido, a etapa Kits leva de volta à formação. A etapa só recebe ✓ depois de revisada.
- Ao fim de cada missão, uma tela mostra o resultado, o pagamento, a reputação antes e depois, o destaque da equipe, a experiência e os ferimentos.
- Com vaga de operação livre, o avanço sugerido para na véspera do vencimento das ofertas comerciais e na chegada das novas. Períodos maiores continuam na Agenda.
- Sem nada em andamento, o botão de avançar perde o destaque.
- PMCs rivais podem assumir ofertas após 1 dia de exposição, em vez de 4. O ritmo de um contrato a cada 4 dias no Normal não muda.
- O mês do jogo passa a ser o do calendário. Manutenção da sede, vagas de Inteligência, custo mensal das rivais, recursos de governos e empresas, diplomacia e fechamento mensal viram no dia 1º, como salários e candidatos.
- A opção "1 mês" avança até o mesmo dia do mês seguinte, e o limite por avanço sobe de 28 para 31 dias.
- Em campanhas salvas, a sede só volta a cobrar no primeiro dia 1º que esteja a pelo menos 15 dias da última cobrança.

## Não publicado — 2026-12-12

- Compacta a renovação dos candidatos na faixa de vínculos e custo mensal.
- Abre Candidatos ao entrar em Equipes sem vínculos ativos.
- Distribui níveis de candidatos por reputação: apenas nível 1 no início; níveis 2 e 3 aparecem gradualmente.
- Preserva ofertas já persistidas e o nível 4 exclusivo da evolução do efetivo.

## 0.1.0 — 2026-11-08

- Fundação local TypeScript/Fastify/Nuxt/SQLite.
- Partidas persistentes e seed inicial Asterra.
- Motor temporal determinístico, transações por turno e idempotência.
- Histórico, lotes, interrupção por evento importante e recuperação após falha.
- Dashboard, visualização inicial do mundo e capital inicial auditável.
- Documentação de escopo, execução e próximos incrementos.

## 0.1.1 — 2026-11-08

- Edição online privada, com API Worker e D1 por usuário autenticado.
- Compare-and-swap por turno, idempotência e testes de concorrência.
- Padrão visual minimalista preto/cinza, com prioridade para celular em todas as áreas.

## Não publicado — 2026-11-08

- Corrige porta padrão do preview; valida porta e restringe bind a loopback, preservando Origin.
- Compartilha regras puras de resolução temporal entre Node e Worker sem alterar hashes, saves ou versão de regras.
- Registra falhas parciais online e libera locks, inclusive no limite de tamanho do save; mantém retomada explícita.
- Corrige consultas por IDs que coincidem com propriedades herdadas de objetos.
- Preserva requestId de criação na interface após falha de rede ou de atualização da tela.
- Amplia regressões de recuperação, concorrência, 336 turnos, criação e preview.

### Persistência normalizada

- Adiciona cinco tabelas relacionais, índices, FKs e checks para a edição online.
- Importa saves legados atomicamente na primeira abertura, preservando dados, IDs, hashes, retry e retomada.
- Usa batch transacional com revisão e token de commit por turno; histórico paginado em SQL.
- Remove limite artificial de 1,5 MB por campanha e regravação integral do histórico.
- Corrige runner de migrations do preview e compartilha adaptador transacional com os testes.
- Validação: 31 testes, typecheck, build e smoke HTTP local aprovados. Não publicado.

## 0.2.0 — 2026-11-08

- Operadores, recrutamento semanal determinístico, vínculos 4/8/12 semanas e renovação.
- Bônus de assinatura, salários, dívidas e quitação com ledger transacional.
- Equipes permanentes, líderes, substitutos, diretrizes e histórico de composição.
- Agenda exclusiva, descanso/recuperação e familiaridade por treino conjunto.
- UI mobile com revisão de custo e retry de comando preservado entre abas.
- API local e Worker compartilham aplicação; fundação original preservada como legado.
- Migration incremental, parâmetros de pessoal em JSON e 47 testes aprovados.

## 0.3.0 — 2026-11-08

- Contratos comerciais semanais em seis tipos, com estimativas de risco/dificuldade.
- Planejamento e início separados, formação congelada e reforços temporários.
- Etapas autônomas, condições de operadores, XP, familiaridade e relatórios.
- Decisões críticas com prazo/fallback e interrupção obrigatória de lote.
- Retirada, devolução de adiantamento, remuneração proporcional e reputação.
- Migração incremental, comandos idempotentes, ledger atômico e interface mobile integrada.

## 0.8.0 — 2026-11-09

- Saldo e previsão de gastos fixos no topo em todas as telas da campanha.
- Controle de turno fixo no rodapé, com agenda expansível e turnos restantes.
- Fila persistente de ordens, removíveis sem custo antes da passagem.
- Cobranças e efeitos das ordens confirmados atomicamente com o primeiro turno.
- Validação conjunta, proteção concorrente, idempotência e rollback.
- Novos testes da API pública deferida; regras e saves anteriores preservados.

## 0.9.0 — 2026-11-10

- Escolha permanente de dificuldade na criação: Fácil, Normal e Difícil.
- Perfis versionados com snapshot persistido e proteção de imutabilidade.
- Multiplicadores para eventos, complicações, frequência de rivais e remuneração.
- Campanhas anteriores identificadas como Normal, preservando a simulação.
- Detalhes dos modificadores na criação e dificuldade visível na campanha.
- Testes de migração, API, determinismo e comparação de várias sementes.

## 0.10.0 — 2026-11-10

- Catálogo content-1: 79 nomes, 80 sobrenomes, 70 codinomes e 40 sugestões de equipes.
- 72 temas de contratos com objetivos e briefings contextualizados; 36 notícias, 54 textos de resultados e 12 introduções de etapas.
- Seleção textual determinística independente dos sorteios da simulação; registros existentes preservados.
- Briefings recolhíveis e codinomes na interface mobile; sugestões ao nomear equipes.

## Exclusão de companhias

Botão na lista inicial com confirmação pelo nome exato. Exclusão imediata, atômica, restrita ao proprietário, incluindo dados dependentes e origem legada. Proteção contra versão desatualizada e avanço em andamento.

## Avisos de ação — 2026-11-22

- Os avisos podem ser fechados e são limpos ao trocar de aba, submenu ou turno.
- Para integrar a correção na pasta principal, foram recuperados do commit `25b7f2e` os componentes `ActionFeedback.vue`, `IntelligencePanel.vue`, `LogisticsPanel.vue` e `OperationsPanel.vue`, que apareciam como excluídos localmente. As demais exclusões locais foram preservadas.
