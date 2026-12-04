# Aplicacao frontend VivaOficio — etapa 4

Data do registro: 2026-12-04
Skill principal executada: `replica-build`

## Resultado e limites

O App Router agora registra e renderiza as 47 vistas definidas para cliente (18), profissional (17) e administracao (12). As vistas usam templates reutilizaveis orientados pelo catalogo tipado em `src/lib/screens.ts`; o registro de rota nao significa que cada tela tenha fluxo de negocio completo ou estados de producao. O detalhamento de lacunas por identificador esta em [build-log.md](build-log.md).

Esta entrega e uma aplicacao frontend navegavel para avaliacao. Nao e um marketplace operacional: nao ha Supabase, API, autenticacao, autorizacao, persistencia, notificacoes, matching, cobranca ou deploy. O aviso de demonstracao aparece globalmente e os controles de negocio retornam feedback local, sem afirmar sucesso remoto.

## Estrutura e arquitetura

- Next.js App Router, React e TypeScript.
- `src/app/layout.tsx`: idioma pt-BR, metadados, Inter local, estilos globais e contexto temporario.
- `src/app/page.tsx`: inicio.
- `src/app/[...segments]/page.tsx`: paginas estaticas a partir do registro; rotas desconhecidas retornam 404.
- `src/app/globals.css`: tokens CSS aprovados e base acessivel.
- `src/components/layout/`: navegacao responsiva, shell e banner demonstrativo.
- `src/components/providers/request-draft-provider.tsx`: estado volatil do rascunho do pedido, sem armazenamento no navegador.
- `src/components/ui/`: Button/ActionLink, Card, Badge, Alert, EmptyState e Field.
- `src/components/screens/screen-view.tsx`: templates de inicio, formularios, colecoes, tabelas, dashboard, comparacao, perfil, carteira e chat.
- `src/lib/screens.ts`: definicoes tipadas, navegacao por ambiente e parametros estaticos.
- `src/lib/validation.ts`: validacao de obrigatoriedade, email, telefone, CEP, comprimentos e raio.
- `replica/design/tokens.css` e `replica/design/tailwind.config.ts`: tokens aprovados; nenhuma paleta paralela foi criada.

Inter e carregada localmente por `@fontsource/inter`; os icones sao Lucide. O Tailwind 3 consome os tokens existentes. Nenhum segredo, conta ou servico externo foi criado.

## Ambientes e rotas

### Cliente — 18 vistas

Inclui inicio e busca de categorias; cadastro, login e recuperacao; exploracao; etapas do pedido (categoria/contexto/prazo, descricao, fotos e localizacao); confirmacao demonstrativa; acompanhamento, propostas, comparacao, perfil, chat, historico, avaliacao e configuracoes.

Rotas registradas incluem `/`, `/criar-conta`, `/entrar`, `/recuperar-senha`, `/servicos`, `/pedido/novo/*`, `/cliente/*`, `/profissionais/marina-alves` e `/conversas/demo`.

O fluxo do pedido valida os campos e navega pelas etapas ate a tela de confirmacao. Os dados permanecem somente em memoria durante a sessao e a tela final informa que o pedido nao foi publicado.

### Profissional — 17 vistas

Inclui cadastro/login, perfil, especialidades, area de atendimento, portfolio, dashboard, oportunidades, detalhes, previa de desbloqueio, proposta, chat, carteira, compra ilustrativa, extrato, avaliacoes e configuracoes. Formularios e filtros atuam localmente; desbloqueio e operacoes financeiras estao desativados.

Rotas usam o prefixo `/profissional/*`.

### Administracao — 12 vistas

Inclui dashboard, clientes, profissionais, solicitacoes, categorias, creditos, transacoes, pagamentos, denuncias, avaliacoes, relatorios e configuracoes. Tabelas e indicadores usam registros sinteticos. A inclusao de categoria altera apenas o estado local da pagina.

Rotas usam o prefixo `/admin/*`. O painel e deliberadamente identificado como demonstrativo e **nao** possui autenticacao, autorizacao ou dados reais.

## Componentes e interacoes

- `AppShell`: cabecalho, alternancia entre ambientes, navegacao horizontal em telas pequenas, breadcrumb e rodape.
- `DemoBanner`: comunica ausencia de backend, contas e pagamentos.
- `Button` e `ActionLink`: variantes consistentes, foco visivel e alvos de toque.
- `Card`, `Badge`, `Alert` e `EmptyState`: apresentacao de dados, estados e feedback.
- `Field`: labels associados, dicas, validacao acessivel e suporte a texto, senha, telefone, numero, area de texto, selecao e arquivo.
- Busca e filtros em colecoes, chat local, validacao e navegacao entre etapas.

Fotos sao verificadas por tipo/tamanho no cliente, mas somente nomes ficam visiveis; nenhum arquivo e enviado. Mensagens de chat existem somente no estado da pagina. Campos de acesso nao criam nem autenticam usuarios.

## Dependencias

Dependencias de runtime em `package.json`: Next.js 16.5.0, React 19.3.1, TypeScript, Tailwind CSS 3, Zod 4, `@fontsource/inter` e `lucide-react`. Vitest, Testing Library e jsdom suportam testes focados. ESLint verifica o codigo.

Comandos: `npm run dev`, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Verificacao realizada

- 47 entradas de rota, IDs unicos e agrupamento 18/17/12 verificados por teste.
- 47 rotas requisitadas no servidor local; todas retornaram HTTP 200.
- Fluxo manual no navegador: etapa de pedido, descricao, pular fotos, localizacao, cadastro demonstrativo e confirmacao; sem publicacao.
- Validacao manual no navegador: login vazio apresenta erros nos campos.
- Busca por categoria acessivel por label; naveguei inicio, cliente, profissional e area administrativa.
- Viewports verificadas sem overflow horizontal: 390x844 e 1440x900.
- `npm test`: 7 testes em 3 arquivos passaram.
- `npm run typecheck`: passou.
- `npm run lint`: passou.
- `npm run build`: passou; as 47 paginas (inicio mais 46 rotas registradas) foram pre-renderizadas.
- `git diff --check`: passou.

Os testes automatizados cobrem registro de rotas, validacao e componente Field. O percurso do pedido e as viewports foram verificados manualmente no navegador; nao foi criada uma suite E2E automatizada.

## Pendencias para etapas futuras

1. Etapa 5 (`replica-backend`): integrar Supabase conforme `architecture.md` e `schema.sql`, aplicar RLS e autorizacao; nao reutilizar estado demonstrativo como fonte de verdade.
2. Construir auth, persistencia, upload seguro, matching, propostas, conversas autorizadas e notificacoes.
3. Definir regras comerciais antes de implementar creditos; habilitar pagamentos somente apos revisao e integracao autorizada.
4. Proteger todas as rotas administrativas no servidor e registrar auditoria antes de qualquer operacao real.
5. Completar estados de carregamento/erro/permissao e interacoes especificas; validar teclado e captura visual de cada vista conforme `replica/build-log.md`.
6. Executar a etapa `replica-test` apos o backend. Nao foi realizado deploy ou push nesta etapa.
