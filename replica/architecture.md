# Architecture: marketplace proprio de servicos

Baseado no mapa de recon publico do GetNinjas, sem reutilizar codigo, marca ou dados da referencia.

## Stack

| Camada | Escolha | Motivo / limite |
| --- | --- | --- |
| Web | Next.js App Router + TypeScript; interface responsiva/PWA | SEO para paginas publicas, uma base para telas de cliente, profissional e administrador; tokens/componentes serao definidos em `replica-design`. |
| Backend | Route Handlers do Next.js para regras de aplicacao; Supabase Edge Function para webhook e tarefas confiaveis | Monolito modular, uma API, sem microsservicos. Rotas sensiveis usam JWT validado e RLS; segredo `service_role` somente em processo server-side. |
| Banco | Supabase PostgreSQL com PostGIS | Postgres persistente, transacoes, RLS e busca geoespacial; usar free tier somente em desenvolvimento/piloto dentro das cotas vigentes. |
| Acesso a dados | Supabase JS para chamadas autenticadas e SQL versionado em migrations | Sem ORM nesta fase para manter politicas RLS, SQL PostGIS e funcoes atomicas explicitos. |
| Autenticacao | Supabase Auth (email/senha, verificacao por e-mail e recuperacao) | Nao construir armazenamento de senha. Administrador nao pode se autoatribuir; promover via operacao segura de bootstrap/auditoria. |
| Arquivos | Supabase Storage, buckets privados para pedido/documentos; portfolio publico opt-in | URLs assinadas e de curta duracao; validacao de MIME/tamanho; nenhum documento de verificacao exposto publicamente. |
| Pagamentos | Adapter de provedor com Mercado Pago Checkout Pro como alvo inicial | Fluxo hospedado evita armazenar cartao. Criacao de cobranca indisponivel sem credenciais autorizadas; pagamento so muda para confirmado por webhook validado do provedor. |
| E-mail | Supabase Auth para verificacao e reset; SMTP transacional externo a selecionar | Nao habilitar SMTP ou enviar comunicacoes comerciais nesta etapa; cotas/entregabilidade precisam ser revisadas antes de producao. |
| Jobs | Tabela outbox + Edge Function agendada para matching, notificacoes e expiracao | Eventos idempotentes e retentaveis; manter processamento pequeno no piloto. Cotar limites de cron/functions antes de escalar. |
| Hospedagem | Desenvolvimento local com Supabase CLI; Vercel e alvo de preview | Nao criar projeto nem fazer deploy agora. O plano gratuito pode nao atender uso comercial; validar termos, cotas e custo e obter aprovacao antes de escolher o plano de producao. |
| Mobile | Web responsiva/PWA primeiro | Instalar app nativo Expo depois de validar o piloto; evita manter dois clientes e custos de distribuicao antes da tracao. |

Nenhuma conta, plano, segredo, servico pago ou recurso faturavel foi criado/ativado. Valores e limites de terceiros nao foram assumidos como permanentes. Revisar a pagina oficial de precos/termos no pre-deploy; pedir autorizacao antes de provisionar ou contratar.

## Schema

`replica/schema.sql` define 30 tabelas, enums, indices, triggers, funcoes atomicas e politicas RLS. Banco: um Postgres; sem microsservicos. Acesso primario: RLS no Postgres com `auth.uid()` associado a um perfil interno. Operacoes financeiras e de contato usam funcoes SQL SECURITY DEFINER pequenas, `search_path` vazio, verificacao explicita de papel e validacao de participante.

### Tabelas e ownership

| Grupo | Tabelas | Regra de acesso |
| --- | --- | --- |
| Identidade e privacidade | `profiles`, `private_contacts` | Perfil e contato privado: titular/admin. O id do Auth pode ser desvinculado sem apagar o registro de auditoria; fluxo de exclusao remove/anonimiza PII e arquivos antes de apagar Auth. |
| Taxonomia e localidade | `cities`, `service_categories`, `category_questions` | Leitura publica apenas de registros ativos; escrita administrativa exclusiva. |
| Profissionais | `professional_details`, `professional_categories`, `professional_service_areas`, `professional_media`, `professional_verifications` | Titular/admin; somente campos publicos de perfil/portfolio ficam visiveis publicamente. Area exata e documentos nao sao publicos. O profissional atualiza apenas nome comercial e bio; verificacao e exclusiva do backend/admin. |
| Pedidos e matching | `service_requests`, `request_locations`, `request_media`, `opportunity_matches` | Cliente dono/admin. Profissional le apenas oportunidades atribuidas atraves de RPC de preview sem contato/endereco exato. |
| Creditos/pagamentos | `credit_packages`, `credit_pricing_rules`, `credit_wallets`, `payments`, `credit_transactions`, `contact_unlocks`, `payment_webhook_events` | Pacotes ativos publicos; regras de custo configuraveis por admin; profissional le a propria carteira/transacoes; apenas backend confiavel altera saldo/pagamento; ledger imutavel. |
| Negociacao e seguranca | `proposals`, `conversations`, `messages`, `reviews`, `reports`, `notifications` | Participantes/titular, RLS por pedido/conversa; reviews publicas apenas apos moderacao; notificacoes apenas do titular. |
| Conclusao | `service_completions` | Cliente e profissional selecionado confirmam separadamente; pedido conclui quando ambos confirmam. |
| Operacao | `audit_logs`, `outbox_events` | Administrador le auditoria; apenas backend insere; outbox sem acesso direto de usuario. |

Valores monetarios sao inteiros em centavos e moeda ISO (`BRL`); quantidades de creditos sao inteiros positivos/sinais no ledger. Datas usam `timestamptz` em UTC e sao apresentadas no fuso local do usuario/cidade. Foreign keys e delecoes estao explicitadas no SQL. Indices cobrem FKs, filtros, ordenacoes e busca geoespacial.

O acesso publico a reviews recebe apenas `id`, profissional, nota, comentario e data; identificadores de autor/pedido e campos de moderacao nao sao concedidos. Os papeis Auth devem existir no Supabase, e a extensao PostGIS deve estar disponivel no schema `extensions`.

Validacao atualizada na etapa 5: migrations aplicadas em Supabase local via `npx supabase db reset`; 30 tabelas publicas com RLS, PostGIS e `auth.uid()` confirmados. O lint do banco reporta incompatibilidades nas funcoes da extensao PostGIS em `extensions`; politicas e fluxos selecionados foram testados localmente. A implementacao e parcial, sem validação remota ou aprovação de segurança abrangente; ver `backend.md` e `security.md`.

### Regras de acesso essenciais

- Perfil autenticado e criado por trigger com papel `customer` ou `professional` validado por allowlist; qualquer outra metadata vira `customer`. Administrador nunca e criado por signup. Promocao/admin bootstrap exige procedimento operacional seguro com auditoria.
- RLS ativo nas tabelas acessiveis pela API. `profiles.role/status` nao podem ser alterados pelo proprio usuario. Chaves `service_role` nunca chegam ao browser.
- Dados de endereco e contato ficam separados de `service_requests`. A lista de oportunidades e uma RPC que devolve campos redigidos e sem telefone, e-mail ou endereco exato.
- `unlock_opportunity` verifica perfil profissional ativo, oportunidade ainda aberta, preco imutavel do lead e saldo sob lock de linha; cria debito, ledger e desbloqueio na mesma transacao. Unicidade impede segundo debito.
- `get_unlocked_customer_contact` retorna contato somente se o perfil autenticado tiver desbloqueio correspondente. Chat, propostas e anexos verificam participantes e desbloqueio.
- A conversa tambem verifica que o cliente participante e o dono real do pedido; propostas e reviews sao limitadas ao pedido e a profissionais com desbloqueio.
- Pagamento pendente nao credita carteira. Webhook valida assinatura fora do banco; `provider_event_id` unico, estado monotono e transacao atomica tornam reentregas idempotentes. Nunca guardar PAN, CVV ou dados de cartao.
- Ledger e trilha de auditoria sao append-only; correcoes geram lancamentos compensatorios, nao edicao historica. Ajuste administrativo de saldo exige chave idempotente e gera `audit_logs`; alteracoes de preco/usuario tambem devem ser auditadas pelo backend.
- Exclusao de conta deve passar por fluxo de privacidade: impedir novos logins, remover contato/arquivos e dados desnecessarios, desvincular Auth e reter apenas registros legalmente necessarios de forma minimizada/anonimizada. Validar politica e prazo com assessoria LGPD antes da operacao real.

## API

Auth/password reset usam Supabase Auth; rotas de dominio abaixo nao substituem a API oficial de autenticacao. Respostas publicas nunca incluem identificadores de Auth, contato privado, documentos ou dados de carteira de outros usuarios. Listas usam paginacao limitada e validacao de entrada.

| Metodo / caminho | Funcao | Quem | Entrada principal | Saida | Fluxo |
| --- | --- | --- | --- | --- | --- |
| `GET /api/categories` | Lista categorias/especialidades ativas e perguntas do formulario | publico | filtros/paginacao | lista publica | F01 |
| `GET /api/professionals` | Busca profissionais publicos | publico | categoria, cidade, raio/pagina | perfis publicos sem contato | F02 |
| `GET /api/professionals/:id` | Perfil, portfolio autorizado e reputacao | publico | id | perfil publico | F02 |
| `POST /api/service-requests` | Valida e cria pedido; insere evento outbox | cliente | categoria, respostas, prazo, CEP/local, anexos | id/status | F01 |
| `GET /api/service-requests` | Lista pedidos do proprio cliente | cliente | status/paginacao | pedidos proprios | F01 |
| `GET /api/service-requests/:id` | Detalha pedido proprio e propostas liberadas | cliente dono | id | estado e participantes autorizados | F01/F02 |
| `POST /api/service-requests/:id/publish` | Publica pedido draft de modo idempotente para matching | cliente dono | id | estado publicado | F01 |
| `POST /api/service-requests/:id/cancel` | Cancela pedido se transicao permitida | cliente dono | motivo opcional | status atualizado | F01 |
| `GET /api/pro/opportunities` | Lista previews atribuidos, redigidos pela RPC | profissional ativo | categoria/cidade/pagina | preview sem contato/endereco | F04 |
| `GET /api/pro/opportunities/:id` | Detalha preview permitido | profissional destinatario | id | detalhes permitidos | F04 |
| `POST /api/pro/opportunities/:id/unlock` | Debita creditos e revela contato via RPC | profissional ativo | id + chave idempotente | recibo de desbloqueio/saldo | F04 |
| `GET /api/pro/wallet` | Le saldo e extrato proprio | profissional | cursor | saldo/extrato | F05 |
| `GET /api/credit-packages` | Lista pacotes ativos | autenticado | — | pacote/BRL/creditos | F05 |
| `POST /api/credits/checkout` | Cria checkout pendente no provedor | profissional | package_id + idempotency key | checkout hospedado pendente | F05 |
| `POST /api/webhooks/mercado-pago` | Valida assinatura e processa evento idempotente | provedor (assinatura) | evento oficial | 2xx apos persistencia/duplicata | F05 |
| `PATCH /api/pro/profile` | Atualiza perfil comercial/categorias/area | profissional dono | campos permitidos | perfil atualizado | F03/F06 |
| `POST /api/pro/verification-documents` | Gera upload privado/abre analise | profissional dono | tipo de doc/metadados do arquivo | status pendente | F06 |
| `GET /api/conversations` | Lista conversas do usuario | participante | paginacao | conversas proprias | F02 |
| `POST /api/conversations/:id/messages` | Envia mensagem em conversa autorizada | participante | texto/anexo validado | mensagem criada | F02 |
| `POST /api/service-requests/:id/proposals` | Cria uma proposta por profissional/pedido depois de desbloqueio | profissional desbloqueado | preco centavos, mensagem | proposta | F02 |
| `POST /api/proposals/:id/choose` | Cliente escolhe proposta; demais propostas sao recusadas na mesma transacao | cliente dono | id | conversa criada | F02 |
| `POST /api/service-requests/:id/reviews` | Registra review apos conclusao elegivel | cliente dono | nota 1-5, comentario | review pendente/publicada | F02 |
| `POST /api/service-requests/:id/completion-confirmations` | Registra confirmacao do participante; conclui apos ambas | cliente e profissional escolhido | id | estado/data da conclusao | F02 |
| `POST /api/reports` | Abre denuncia de usuario, pedido, mensagem ou review | autenticado | alvo e categoria | protocolo/status | F07 |
| `GET /api/notifications` | Lista notificacoes do proprio perfil | autenticado | cursor | notificacoes proprias | F01/F04 |
| `PATCH /api/notifications/:id/read` | Marca leitura propria | titular | id | estado de leitura | F01/F04 |
| `GET /api/admin/dashboard` | Agregados operacionais/financeiros | admin | periodo/filtros | contagens e receita confirmada | F07 |
| `GET/PATCH /api/admin/users/:id` | Consulta/suspende/modera perfil | admin | id/acao/motivo | estado auditado | F07 |
| `GET/POST/PATCH/DELETE /api/admin/categories` | Mantem taxonomia e cidades | admin | filtros/dados | registros alterados | F07 |
| `GET/POST/PATCH/DELETE /api/admin/credit-packages` | Configura precos/creditos futuros | admin | centavos, BRL, quantidade, ativo | pacote/versao | F07 |
| `GET/POST/PATCH/DELETE /api/admin/credit-pricing-rules` | Configura custo futuro de oportunidades por categoria/cidade | admin | regra/prioridade/creditos | regra auditada | F07 |
| `POST /api/admin/credits/adjustments` | Ajusta carteira com justificativa, chave idempotente e ledger | admin | profissional, delta, motivo, idempotency key | saldo e lancamento | F07 |
| `GET/PATCH /api/admin/reports` | Fila e decisao de moderacao | admin | filtros/decisao/motivo | caso atualizado | F07 |
| `GET/PATCH /api/admin/reviews` | Fila e decisao de moderacao de avaliacoes | admin | filtros/decisao/motivo | review auditada | F07 |

Webhooks de entrada: somente notificacoes oficiais do Mercado Pago para pagamentos; validar assinatura usando segredo de ambiente, correlacao de pagamento e timestamp antes de processar. Webhooks de saida: nenhum no MVP.

Jobs: `match-request` consome outbox e cria matches com chave unica request/profissional; `deliver-notification` grava notificacao e tenta canais opt-in configurados; `expire-open-requests` fecha pedidos vencidos; `expire-credits` aplica expiracao conforme politica aprovada e contabiliza transacao; `reconcile-pending-payments` consulta API oficial para eventos pendentes. Agendamento/retentativas via Supabase Edge Function/cron quando habilitado, sem credenciais nesta fase. Operacoes sao idempotentes e falhas ficam visiveis no painel/log.

## Pontos de risco

- **Fuso e horario de verao:** salvar instantes UTC; manter `cities.time_zone` (IANA) para exibir horarios; nao assumir um fuso unico no Brasil.
- **Idempotencia:** evento de pagamento tem `provider_event_id` unico; checkout e desbloqueio aceitam chave idempotente; nao creditar duas vezes em repeticoes.
- **Concorrencia:** wallet com `SELECT ... FOR UPDATE`, debito condicional e unique constraint de unlock; duas compras/desbloqueios simultaneos nao podem gerar saldo negativo ou contato duplicado.
- **Matching/localizacao:** PostGIS com filtros por categoria, cidade e raio; raio/CEP sao dados sensiveis. Expor apenas cidade e distancia aproximada no preview. Capar candidatos/paginacao e monitorar custo.
- **RLS/API:** tabelas privadas nao ficam disponiveis diretamente ao anon; RPC SECURITY DEFINER tem assinatura pequena, `search_path=''`, checa `auth.uid()` e usa grants minimos. Testar acesso cruzado cliente-profissional-admin.
- **Uploads:** validar tamanho, MIME real e extensao, restringir quantidade, usar bucket privado para pedidos/documentos e URL assinada curta. Excluir arquivos quando titular exercer direito e retencao permitir.
- **Tempo real:** Realtime apenas em conversas/notificacoes com RLS; cliente nao pode assinar canal de outro perfil.
- **Fraude/moderacao:** limite de criacao de pedidos, confirmacao de contato, deduplicacao e fila de denuncia; nao afirmar verificacao sem aprovacao humana.
- **Pagamentos:** nenhuma cobranca real ou modo live; estado pago somente apos assinatura confirmada. Creditos sao unidades internas configuraveis, nao dinheiro reembolsavel por suposicao.
- **LGPD:** minimizacao, consentimento/base legal revisada, politica e retencao proprias, canal do titular, exportacao/exclusao, anonimizar dados e manter documentos fiscais apenas quando obrigatorio. A revisao juridica continua pendente.
- **Disponibilidade/custo:** plano gratuito nao oferece SLA nem capacidade ilimitada; cotas, regras comerciais, backups e precos devem ser confirmados antes de production.
- **Busca sem IA externa:** ranking inicial deterministico (categoria, raio, atividade, verificacao e reputacao); “busca inteligente” significa filtros/ordenacao explicaveis ate haver autorizacao para servico externo.

## Ordem de construcao

1. **Fatia vertical:** login/verificacao por e-mail, perfil cliente/pro, pedido com categoria/local/descricao, matching real no banco, preview do pro, carteira e desbloqueio atomico, contato revelado somente apos unlock. Telas S03-S08, S11-S16; tabelas `profiles`, `private_contacts`, `cities`, `service_categories`, `professional_details`, `professional_categories`, `professional_service_areas`, `service_requests`, `request_locations`, `opportunity_matches`, `credit_wallets`, `credit_transactions`, `contact_unlocks`; rotas de auth, pedidos, oportunidades, wallet e unlock. Sem gateway ativo; saldo de teste so em fixture/local claramente identificado, nunca como compra confirmada.
2. **Must-haves:** S01-S18 e S19 parcial; pedido/historico, perfis, propostas, conversas, reviews, verificacao, notificacoes, carteira e painel; tabelas/rotas restantes da matriz. Construir admin com permissao exclusiva e auditoria antes de editar pacotes/usuarios.
3. **Should-haves:** upload de imagens privado, denuncias/moderacao, relatorios, preferencias de notificacao, validações antifraude e recuperacao de conta; nenhuma integracao externa ate autorizacao.
4. **Could-haves:** precificacao dinamica explicavel por demanda, catalogo de preco fechado, PWA instalavel e app nativo; assinatura opcional somente apos pesquisa comercial.
5. **Ajustes:** incorporar as lacunas priorizadas por `replica-entrepreneur`, comparar a matriz com `replica-diff` e corrigir antes da preparacao de producao.

## Proximos bloqueios de decisao

- Confirmar termos/custo do host comercial e servicos free tier antes do deploy.
- Autorizar, separadamente, criacao de projeto Supabase/hosting e configuracao de credenciais de gateway/e-mail.
- Definir politica propria de validade, reembolso, precificacao e consumo de creditos antes de habilitar venda real.
- Obter revisao juridica para termos, LGPD, documentos e fiscalidade.

Proxima skill: `/replica-design`.

Resumo da etapa: 30 tabelas, 34 grupos de rotas e tres riscos principais: autorizacao/RLS e privacidade, atomicidade/idempotencia de credito e webhook, e matching geoespacial/custo operacional. O SQL e um artefato de arquitetura, ainda nao aplicado a banco.
