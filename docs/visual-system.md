# Sistema visual do OPERATORS

## Princípios

A sede é a referência da interface de comando, sem obrigar todas as telas a terem o mesmo layout.
Fichas de operadores (papel) e Banco Vértice (aplicativo bancário) mantêm identidades próprias.
Não se alteram regras, estados, rotas, API ou partidas neste trabalho de apresentação.

## Base compartilhada

- `apps/web/assets/design-tokens.css`: cores, tipografia, espaçamento, tamanho de toque, bordas, foco, espessura de indicadores e tons semânticos de status.
- `apps/web/assets/visual-primitives.css`: superfícies (`visual-panel`), área de ilustração (`visual-artwork`) e foco (`visual-focus`). Aplicar apenas em elementos que precisam dessas características; sem impor layout.
- `MetricBar.vue`: indicador de valor conhecido, com rótulo e valor textual, escala limitada apenas para a barra, tons normal/alerta/perigo e duas espessuras. `CapacityBar` e `ConditionIndicator` preservam APIs próprias.
- `LevelIndicator.vue`: níveis discretos. `EstimateBar.vue` continua apresentando intervalos de incerteza, não valores exatos.
- `StateBadge.vue`: estado semântico com texto e ícone; cores centralizadas sem modificar o mapeamento de estados.
- `ResourceArtwork.vue`, `MissionThumbnail.vue`: enquadramento de imagens consistente, mantendo variantes, recorte, carregamento e fallback próprios.
- `FacilityCard.vue`, `FacilityHeader.vue`, `ResourceCard.vue`: superfícies e foco compartilhados com slots e comportamento específicos.
- `FacilityUpgradeDrawer.vue`, `ResourceViewTabs.vue`: controles reutilizáveis quando o fluxo pede expansão ou separação de catálogo/estoque.

## Próximas telas

1. Operações: miniaturas e `StateBadge` no resumo; indicadores somente quando há métrica conhecida; abrir detalhes sem misturar as ações de uma operação com o cartão.
2. Comando: manter mapa; compartilhar resumo operacional, sem recriar a lista de missões.
3. Mundo: reaproveitar superfícies e ilustrações. Preservar as faixas estimadas e a diferença entre confiança e condição real.
4. Operadores/contratos: preservar fichas e dossiês, harmonizar interfaces externas.
5. Android: testar resoluções estreitas, toque, foco, rolagem, textos longos e estados vazios.

Evitar cores literais em novos componentes do comando enquanto houver token correspondente.
Não usar indicadores de apresentação para determinar elegibilidade, custo ou resultado de uma ação.

## Fase 2 — Operações

- `OperationOverviewCard.vue` é uma superfície ilustrada reutilizável: status, prazo conhecido, progresso por etapas, contagem de operadores e recursos vinculados. O histórico usa uma miniatura compacta.
- `OperationsPanel.vue` conserva decisões urgentes e ordens pendentes no cartão, e abre um dossiê com resumo/formação e relatórios. Os atalhos de histórico continuam abrindo diretamente os relatórios.
- `assignedMissionResources` só apresenta os recursos efetivamente vinculados a uma missão em andamento; não usa o inventário atual para reconstruir uma missão encerrada.
- O resumo do dossiê usa os dados de formação, kits, frota e boletim já disponibilizados pela API. A solicitação de retirada exige confirmação e usa a mesma fila de ordens/versão da partida.
- Contratos, preparação, motor, cálculos e API não foram modificados.

## Fase 3 — Comando

- Mapa horizontal e expansão preservados; os contadores são atalhos para as telas de origem.
- Resumo das operações com miniatura, estado semântico e prazo real; até três operações rotineiras, sem ocultar decisões urgentes. Duas mobilizações agendadas no resumo.
- Recursos mobilizáveis usam barras do sistema visual, distinguindo ressalvas, recursos indisponíveis, ocupados e comprometidos. Os motivos detalhados ficam recolhidos.
- Pendências com prazo e ordens agendadas ficam visíveis, preservando a agenda e ações originais; alertas gerais permanecem no resumo da companhia.

## Fase 4 — Mundo e dossiês
- Cabeçalho compacto com emblema, identidade e contexto; as relações, notícias e conflitos continuam consultáveis em seções recolhíveis.
- Indicadores públicos visíveis por padrão no mesmo componente de faixas de inteligência, com variante compacta. O histórico conserva os limites de cada boletim e a tendência só indica alta ou queda quando não há sobreposição entre a primeira e a última faixa.
- PMCs rivais ordenadas por reputação com empates, capacidade operacional em barras e condição financeira qualitativa. A projeção pública não expõe o saldo real; não é criado um ranking monetário artificial.
- Organizações com os emblemas existentes, objetivo, relação com a companhia e relações diplomáticas estimadas.
- Sem mudança de API, regras de jogo, economia ou persistência.

## Fase 5 — Operadores e contratos
- Resumo externo do efetivo com capacidade de vínculos, folha mensal, renovação do mercado e alerta de salários em atraso. Fichas em papel, ações, histórico com gesto e comparação de candidatos são preservados.
- Seleção de formação utiliza as mesmas barras de capacidade, entrosamento e compatibilidade de atributos. A variante de rótulo visualmente oculto mantém o nome da métrica disponível ao leitor de tela; não altera os valores nem a elegibilidade.
- Contratos mantêm miniaturas, acesso ao dossiê e avisos de impedimento; pagamento, prazo, mínimo de operadores, kits e situação têm hierarquia explícita. Dossiê preserva briefing, faixas de inteligência, condições de aceite e preparação.
- Superfícies, foco, tipografia e CTA do dossiê utilizam os tokens do comando, sem interferir no papel das fichas. Nenhuma mudança de regras, ações, API ou persistência.

## Fase 6 — Revisão de responsividade e acessibilidade
- Alinhamento da área de comando à margem móvel compartilhada, mantendo o mapa horizontal intacto.
- Dossiês de mundo e operadores passam a encaixar pelo início; filtros, histórico e seções diplomáticas abertas não forçam encaixe. Removida a área de preenchimento artificial de meia tela ao fim do mundo.
- Em até 360 px, os quatro passos de preparação são distribuídos em duas colunas, os cards de contrato ganham espaço para o texto e o botão de missão da ficha pode ocupar a linha inteira. Navegação e dock mantêm áreas de toque e rótulos legíveis.
- Diálogos preservam rolagem independente, foco de retorno, margens de área segura e ação de fechar; em alturas de até 420 px reduzem margens/padding. Histórico de operador permite rolagem em orientação horizontal.
- Testes de estrutura responsiva verificam os estilos, compilação de componentes e preservação do scrollport. Não equivalem a testes de renderização.

### Checklist de conferência em dispositivo
A compilação online foi preparada localmente e a campanha de teste foi criada no preview isolado. A tentativa de emulação Chromium ficou bloqueada porque o executável do navegador não estava instalado no ambiente; nenhuma captura visual em Android foi validada. Antes de publicar:
- 320 × 640, 360 × 800 e 412 × 915 CSS px em retrato; 800 × 360 em paisagem.
- Comando: mapa, expansão e país selecionado; navegar até as operações e retornar.
- Sede: módulos, estoques, garagem e diálogos de melhoria; valores com nomes longos.
- Contratos: lista com impedimentos e rivais, briefing, preparação, seleção da formação e retorno sem perder ordens.
- Operadores: efetivo, candidatos, comparação, gesto e botão de histórico; nenhuma ficha cortada ou texto sobreposto.
- Mundo: faixas estimadas, histórico e relações expansíveis; rolagem sem salto e sem área vazia artificial.
- Agenda e avanço: rodapé não cobre conteúdo; diálogos abrem, rolam e fecham por toque e teclado. Finanças e fichas mantêm suas identidades.
- Conferir ausência de rolagem horizontal involuntária, foco visível, rótulos e controles nas bordas seguras, inclusive quando o teclado Android está aberto.
