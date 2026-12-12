# Comando com mapa horizontal e resumo contextual

Esta revisão substitui a gaveta permanente e as listas de contratos do comando introduzidas nas fases anteriores. Base: Site versão 40, commit 636c06aed534fe2d8b872526b3867ee7343bd1e2.

## Composição

- Novo mapa fornecido pelo usuário: WebP horizontal 1536×1152, preservado integralmente, com áreas dos cinco países recalibradas em coordenadas relativas.
- Mapa sem moldura de card, sem barra permanente, seletor ou etiquetas sobre os nomes já impressos na imagem. Os pequenos contadores indicam contratos disponíveis e operações em curso; quantidades e categorias completas estão no resumo acessível do país.
- Ícone discreto para ampliar. Visão global aparece apenas durante seleção/zoom; controles +/− aparecem somente no modo ampliado. Gestos e teclado permanecem disponíveis.
- Tocar no país aproxima o mapa e mostra um resumo curto com quantidades e atalhos Ver contratos e Consultar país. Pode ser fechado por botão, Escape ou arrasto para baixo no cabeçalho.
- O comando contém linhas de resumo global e decisões urgentes. Consultar contratos abre a página existente de missões; pelo painel do país, abre a mesma página com o país filtrado.
- Sem lista de contratos, cards de missão, filtros de status ou histórico duplicados no comando. A gaveta de três alturas e seu código específico foram removidos.
- O roteiro inicial permanece acessível sem moldura de card. Informações adicionais ficam recolhidas em Resumo da companhia. Agenda e avanço de tempo continuam acessíveis.

## Validação

- 329 testes passaram; as áreas horizontais, fronteira Karsen/Norvik, enquadramentos e limites de zoom foram recalibrados e verificados. Os quatro testes exclusivos da gaveta removida foram retirados.
- Build online e checagem de tipos passaram.
- Prévia real mobile de 390 px: mapa inteiro e proporção, seleção de Karsen/Arken, painel curto, dispensa por gesto, navegação para somente os contratos de Arken, fechamento, expansão, zoom e redução.
- Corrigida a detecção de controles SVG flutuantes: tocar no ícone de ampliar não inicia o arrasto do mapa.

As caixas de toque são aproximações e podem incluir áreas de oceano ou territórios cinzentos. A simulação continua usando os mesmos países e regras; não há migração ou alteração das partidas.

## Verificação para o PR no GitHub

Na base master d31311ed8d1dc3ed1c5060c67eacb932f69913c3, a suíte completa executa 330 testes: 327 passam e três falhas de recrutamento já existentes na base permanecem em navigation-news.test.ts, normalization.test.ts e operator-names.test.ts. Essas falhas foram reproduzidas na base sem as alterações do mapa. A suíte da instância Sites usa uma base anterior e seus 329 testes passam.
