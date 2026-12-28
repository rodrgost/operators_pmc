# OPERATORS — PMC Command · 0.10.0

Jogo single-player de estratégia e gestão, em português, sobre uma companhia militar privada (PMC) no mundo fictício de Asterra. Você contrata operadores, monta a formação de cada missão, compra equipamento, melhora a sede e administra o caixa. As equipes executam as missões de forma autônoma e só pedem sua decisão em situações excepcionais. Não há combate tático nem multiplayer.

O balanceamento numérico é provisório. Os valores citados aqui vêm de `packages/rules/` e do código em `packages/engine/` e podem mudar.

## Executar localmente

Requisitos: Node.js 24 ou superior e npm.

Há dois modos de jogo, com campanhas separadas:

| Modo | Onde ficam as campanhas | Comandos |
|---|---|---|
| Servidor local | SQLite em `data/online-preview.sqlite` | `npm run build:online` e `npm run dev` |
| Navegador | IndexedDB do navegador, sem login | `npm run build:railway` e `npm run start:railway` |

Antes de qualquer um deles, instale as dependências com `npm ci`.

### Servidor local

```sh
npm ci
npm run build:online
npm run dev
```

Abra http://127.0.0.1:3000. O preview aplica as migrations pendentes e usa a identidade fixa `local-preview`. Ele escuta somente em loopback; não o use como servidor público. Para outra porta: `npm run dev -- --port 3002`.

Para desenvolver com recarga automática da interface Nuxt e da API Fastify:

```sh
npm run dev:local
```

A interface fica na porta 3000 e a API na 3001. `DATABASE_PATH` altera o banco da API e `API_BASE` altera o destino do proxy Nuxt. Por padrão, este modo e o preview compartilham o mesmo banco.

### Navegador

```sh
npm ci
npm run build:railway
npm run start:railway
```

É o modo preparado para o Railway. O servidor apenas entrega arquivos e escuta em `0.0.0.0`, na porta `PORT` (3000 por padrão). No Windows, `iniciar-servidor.bat` instala as dependências, se necessário, e executa este modo.

Limpar os dados do site pode apagar as campanhas, e não há sincronização entre aparelhos. Detalhes em [docs/RAILWAY.md](docs/RAILWAY.md).

### API legada

A API original da fundação permanece em `apps/api/src/app.ts` e pode ser iniciada com `npm run start:legacy`. Usa `data/operators.sqlite` e não oferece os sistemas atuais. Não misture esse banco com o principal.

## Como se joga

### Criar a companhia

Escolha nome, país de registro, dificuldade (Fácil, Normal ou Difícil) e, se quiser, uma semente. País e dificuldade são permanentes. A mesma semente reproduz as condições iniciais. A companhia começa com US$ 100.000 e reputação 10, em 1º de janeiro de 2030.

A dificuldade altera a frequência de crises, complicações em missões, a atividade das rivais e a remuneração dos contratos. O país de registro pode afetar ofertas, conforme as relações diplomáticas.

### Tempo e agenda

Cada turno é um dia. É possível avançar até 31 dias de uma vez; a interface sugere avançar até o próximo compromisso. Com vaga de operação livre, também para na véspera do vencimento das ofertas semanais e na chegada das novas.

Contratações, compras, vendas, melhorias, análises e mobilizações entram na **Agenda** como ações agendadas. Elas só são cobradas e executadas no avanço seguinte e podem ser removidas antes disso. Outras ações valem na hora, como aceitar ou cancelar um contrato, responder a uma decisão, retirar uma equipe, iniciar descanso ou tratamento e dispensar um operador.

Uma decisão crítica sempre interrompe o avanço. A interrupção em outras ocorrências importantes de missão é opcional.

### Operadores

Em **Operadores → Candidatos**, o mercado traz seis candidatos e renova no primeiro dia de cada mês do calendário. Há cinco especialidades: combatente, atirador de precisão, especialista em explosivos, operador de drone e médico. Níveis 2 e 3 só aparecem com reputação maior.

- A contratação cobra um bônus de assinatura e cria um vínculo por prazo indeterminado. O salário vence no primeiro dia de cada mês.
- Sem caixa suficiente, o salário vira dívida e reduz moral e lealdade. A dívida é quitada em um avanço posterior, quando houver caixa. Não há game over financeiro automático.
- O **Alojamento** limita os vínculos ativos: quatro no nível 1 e mais quatro por nível.
- Operadores ganham experiência e sobem de nível, até o 4, somente em missões. O treinamento foi removido.
- Quem está livre recupera fadiga automaticamente. Feridos entram na **Enfermaria** automaticamente, se houver vaga e caixa.
- A ficha mostra missões, entrosamento com cada companheiro e registros administrativos.

### Contratos e formações

O catálogo comercial oferece seis contratos a cada sete dias, um de cada tipo: segurança, escolta, reconhecimento, extração, recuperação e resgate. Acontecimentos do mundo também geram contratos.

Aceitar um contrato não cobra nem reserva recursos, mas inicia um prazo de oito dias para mobilizar. A preparação passa por formação, kits, plano e revisão.

**Não existem equipes permanentes.** Cada missão tem sua própria formação, com 2 a 8 operadores, líder e, se quiser, substituto. O contrato pode exigir um mínimo maior, e o transporte pode reduzir o máximo. **Repetir última formação** recria a seleção anterior e tenta substituir quem estiver indisponível.

O entrosamento é medido por par de operadores e cresce em missões conjuntas. As diretrizes da missão definem postura, prioridade, tolerância a risco e política de retirada.

### Missões

O início cobra US$ 200 por operador e paga um adiantamento de 20% do contrato. A missão passa por mobilização, reconhecimento, execução e retorno. Alguns contratos de segurança acrescentam dias de cobertura do posto.

- Decisões críticas têm prazo de dois dias. Sem resposta, vale a política automática.
- O pagamento final depende dos resultados. Falha ou retirada devolve o adiantamento, mantém o custo de mobilização e reduz a reputação.
- Um substituto apto assume se o líder ficar inapto. Sem líder apto, a equipe inicia o retorno.
- Relatórios explicam cada etapa, incluindo ferimentos, uso de kits e fatores do resultado.

### Sede, kits e veículos

A sede tem seis instalações, com nível máximo 5: Enfermaria, Depósito, Centro de operações, Alojamento, Garagem e Inteligência. A Inteligência começa no nível 0, e as demais no nível 1. A manutenção é cobrada no primeiro dia de cada mês, junto com os salários. Se ficar em atraso, impede compras de kits e veículos, melhorias e novas missões.

- **Kits:** seis categorias (combate, precisão, explosivos, drone, médico e comunicação), cada uma em três níveis. Eles se desgastam e consomem suprimentos em missão. Reparo e reposição são automáticos, limitados pelas vagas do Depósito e pelo caixa. A maioria dos contratos apenas recomenda kits; recuperações com ameaça explosiva exigem o de explosivos.
- **Veículos:** nove modelos, entre carros, helicópteros e aviões, liberados pelo nível da Garagem. Definem lugares, carga e acesso. Alguns contratos exigem um tipo de transporte, e outros incluem o do cliente.
- **Venda:** kits e veículos podem ser vendidos por metade do preço, ajustada à condição.

### Mundo e inteligência

Asterra tem cinco países, com indicadores de estabilidade, segurança, economia e tensão, além de organizações, conflitos e notícias com origem consultável. Os dossiês ficam no mapa de **Comando**. Missões do jogador alteram o país onde ocorrem. Três PMCs rivais disputam ofertas ainda não aceitas.

Risco e dificuldade aparecem como estimativas, com fonte e confiança que diminui com o tempo. Uma análise operacional do contrato fica pronta em um dia. Custa US$ 500 ou usa uma vaga da instalação de Inteligência. A análise melhora a informação, não reduz o risco real.

### Finanças

O saldo no topo da tela abre o **Banco Vértice**, com resumo, previsão de caixa e extrato. A previsão considera compromissos conhecidos e não inclui receitas futuras de missões.

## Verificar

```sh
npm run build:online
npm test
npm run typecheck
```

Em uma instalação limpa, execute `npm run build:online` antes dos testes e da checagem de tipos, porque ele gera arquivos de que essas etapas precisam.

`npm run simulate:difficulty` compara as dificuldades em várias sementes e sobrescreve `docs/DIFFICULTY_BALANCE.json`.

## Organização do código

| Pasta | Conteúdo |
|---|---|
| `packages/engine/` | Regras e simulação determinística |
| `packages/rules/` | Parâmetros de balanceamento e catálogo de textos |
| `worker/` | API do jogo, planejamento e persistência |
| `apps/web/` | Interface Nuxt/Vue |
| `apps/api/` | Servidor Fastify local |
| `db/` e `drizzle/` | Schema e migrations SQLite |
| `scripts/` | Builds, preview e motor no navegador |
| `tests/` | Testes Vitest |

O mesmo motor e a mesma API atendem os modos de servidor e de navegador. Cada turno é confirmado em uma transação, e repetir um comando não duplica seus efeitos.

## Fluxo de desenvolvimento

O fluxo acordado em 11/11/2026 concentra o desenvolvimento no **Codex**, na pasta `C:\Users\rodrg\DEV\operators_pmc`:

1. Atualizar a cópia local a partir do [GitHub](https://github.com/rodrgost/operators_pmc), preservando alterações locais existentes.
2. Implementar e validar as mudanças no Codex.
3. Registrar as mudanças no Git e sincronizar com a branch `master` do GitHub.
4. Publicar essa mesma versão no site do ChatGPT usando Sites, quando solicitado ou autorizado.

A preferência é trabalhar localmente, sem Codex Cloud e sem manter uma versão independente em conversas do ChatGPT. Não há sincronização automática em segundo plano. A cópia em `.sites-runtime` serve apenas à integração de publicação.

## Publicação

- **Railway:** usa o `Dockerfile` e `railway.json`, com campanhas no navegador. Ver [docs/RAILWAY.md](docs/RAILWAY.md).
- **Sites (ChatGPT):** usa `build:online`, banco D1 e identidade ChatGPT. O site é privado: https://operators-pmc-command.rodrgost.chatgpt.site/. O projeto e o binding do banco ficam em `.openai/hosting.json`. As publicações registradas estão em [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

O responsável autorizou publicar melhorias validadas no site existente, sem contratar serviços adicionais. Bancos locais, backups e credenciais não devem integrar o pacote de publicação.

## Referências

- [docs/ADR](docs/ADR): decisões técnicas por tema. As ADRs 0011 a 0015 tratam das formações por missão.
- [docs/visual-system.md](docs/visual-system.md): sistema visual da interface.
- [docs/WORLD-COUNTRIES.md](docs/WORLD-COUNTRIES.md): modelo do mundo por país.
- [CHANGELOG.md](CHANGELOG.md): histórico de versões, com lacunas.
- [docs/SPEC.md](docs/SPEC.md): especificação original do MVP. Descreve recursos que mudaram, como equipes permanentes e treinamento.
- [docs/STATUS.md](docs/STATUS.md), [docs/VALIDATION.md](docs/VALIDATION.md) e [docs/QUALITY-REPORT.md](docs/QUALITY-REPORT.md): registros de entregas anteriores, não do estado atual.
