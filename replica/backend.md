# Backend — etapa 5

## Status

Etapa executada parcialmente em ambiente local. A arquitetura continua sendo Next.js Route Handlers + Supabase Auth/PostgreSQL/PostGIS/Storage, sem projeto hospedado, credenciais de produção, pagamentos reais ou deploy.

### Implementado e validado localmente

- Migrations versionadas para o schema, hardening de perfis/privilégios, Storage privado e limite concorrente de mídia. O schema base define 30 tabelas; as 30 têm RLS habilitado.
- Supabase Auth para cadastro de cliente/profissional, confirmação de e-mail, login, logout global, recuperação e atualização de senha, callback PKCE e sessão em cookies `HttpOnly`, `SameSite=Lax` e `Secure` em produção.
- O papel admin não pode ser escolhido no cadastro. As rotas admin consultam o perfil persistido e não confiam na metadata do cliente.
- Categorias/cidades públicas; criação e listagem de solicitações do próprio cliente via RPC transacional, incluindo localização PostGIS e evento outbox.
- Previews de oportunidades e carteira do profissional; desbloqueio atômico de contato; ajuste administrativo de créditos com chave idempotente e auditoria.
- Quatro buckets privados. A rota de mídia de solicitação valida JPEG/PNG/WEBP, limite individual de 8 MiB, solicitação ativa, acesso do cliente e até cinco itens. Links de leitura são assinados por 60 segundos. Um trigger serializa inserções por solicitação e torna o limite de cinco atômico.
- Seeds com categorias, cidades e pacotes demonstrativos; `.env.example` contém apenas nomes de variáveis.

### Rotas existentes

Consulte [api.md](./api.md) para métodos, autenticação e limitações. Rotas implementadas: autenticação/callback, categorias, cidades, solicitações/mídia, oportunidades, carteira e ajuste administrativo de créditos.

### Segurança e validação

- `npx supabase db reset` aplicou todas as migrations, incluindo Storage e trigger de mídia.
- Consulta local: 30/30 tabelas públicas com RLS, `storage.objects` com RLS, nove políticas de Storage, quatro buckets privados, `auth.uid()` e PostGIS disponíveis.
- Testes locais com usuários distintos: cadastro/login e papéis, isolamento das solicitações, upload negado entre contas e para profissional, máximo de cinco uploads sob concorrência, leitura pelo titular e URL assinada válida. Um cliente diferente e profissional sem desbloqueio receberam zero arquivos.
- Testes anteriores desta etapa: desbloqueio/ajuste financeiro concorrente e idempotente, ledger sem duplicação, conflito de chave e negação a não-admin.
- TypeScript, ESLint, Vitest, build de produção e `npm audit --omit=dev` passaram na execução mais recente antes de eventual atualização documental.
- `npx supabase db lint` reporta problemas de análise em funções da extensão PostGIS instalada em `extensions` (SQL dinâmico e funções opcionais ausentes); o reset confirmou que as migrations do projeto são sintaticamente aplicáveis. Não tratar os avisos da extensão como validação integral do schema da aplicação.
- O Security Advisor local foi limpo após o hardening anterior; a análise não substitui testes de autorização e não foi reexecutada após adicionar Storage. Os testes de policies do Storage estão registrados acima. Nenhuma aprovação de segurança abrangente é declarada.

## Limitações e próximos passos

- A integração de interface está limitada a cadastro/login/recuperação. A maioria das páginas ainda usa dados e interações demonstrativos; solicitações, mídia, oportunidades, carteira e admin não estão conectados às APIs nas telas.
- Propostas, conversas/chat, notificações, relatórios e operações administrativas completas ainda não estão implementados.
- Pagamentos e webhooks assinados não estão implementados. Compras não são marcadas como pagas nem geram créditos.
- A exclusão/portabilidade LGPD, rate limits próprios por endpoint, notificações externas, jobs/retries e reconciliação não estão concluídos. A proteção Auth do Supabase tem seus limites locais configurados, mas isso não substitui proteção de produção.
- Não há backup remoto para verificar. Configurar e confirmar política de backup no projeto hospedado antes de produção.
- Antes da próxima fase, integrar progressivamente as telas, completar o fluxo vertical pedido→matching→proposta→conclusão, e então executar a skill `replica-test` com casos de regressão e abuso entre perfis.

## Matching e distribuição de oportunidades (consolidação local)

Implementado localmente, **não aplicado em nenhum ambiente remoto** e sem deploy:

- Função canônica `public.generate_opportunity_matches(p_request_id, p_max_professionals default 5)`: custo exclusivamente de `credit_pricing_rules` (especificidade subcategoria+cidade > categoria+cidade > subcategoria > categoria > cidade > global; depois `priority`); sem regra ativa aplicável, nenhuma oportunidade é gerada. O custo é copiado para o match e não muda depois.
- Elegíveis: profissional ativo, verificação não rejeitada (verificados primeiro, pendentes participam), categoria/subcategoria compatível, área ativa e distância real PostGIS (`extensions.st_dwithin`/`st_distance`) dentro do raio. Limite inicial de 5 profissionais por pedido, configurável no job (`MATCHING_MAX_PROFESSIONALS_PER_REQUEST`, 1..100).
- Idempotência: lock por pedido + `unique(request_id, professional_profile_id)` + `ON CONFLICT DO NOTHING`; matches existentes nunca são atualizados pela geração (unlocked/expired/withdrawn não ressuscitam). Expiração é `update status='expired'`, preservando histórico.
- Outbox: `process_matching_outbox` reivindica eventos `request.published` com `FOR UPDATE SKIP LOCKED`, tentativas com teto de 5, backoff exponencial (teto de 60 min) e recuperação de eventos presos em `processing` há mais de 10 min. `sweep_open_requests_for_matching` reprocessa pedidos abertos sem matches (ex.: regra de preço criada depois). Todas as funções de geração/processamento são executáveis apenas por `service_role`; a consulta oficial do profissional continua `list_my_opportunities`.
- Job sem serviço pago: `npm run matching:worker` (`scripts/matching-worker.mjs`), agendável por cron/systemd timer do próprio servidor, ex. a cada minuto. Variáveis: `SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (só no ambiente do job), `MATCHING_MAX_PROFESSIONALS_PER_REQUEST`, `MATCHING_BATCH_SIZE`. Ordem: expirar, processar outbox, sweep.
- Histórico de migrations: a migration `20261209220000_matching_and_opportunities.sql`, originalmente inválida, foi corrigida no lugar mantendo nome/versão; a corretiva idempotente `20261215193000_matching_hardening.sql` reaplica o mesmo estado final. Sem presumir o estado de bancos remotos: se a original nunca foi aplicada, a corretiva é no-op seguro; se uma versão antiga foi aplicada manualmente em parte, a corretiva remove as funções inseguras e converge; se já consta aplicada, a corretiva ainda garante o estado final. Tipos órfãos `match_source`/`match_status`, se existirem, são deixados intactos.
- Limitação: o SQL novo ainda não foi executado em Postgres/Supabase real neste ambiente (sem `psql`/Docker disponíveis); a validação atual é estrutural (testes Vitest) e deve ser confirmada em ambiente local de banco antes de qualquer aplicação.

## Lista de segurança

| Controle | Estado |
| --- | --- |
| Segredos de produção fora do repositório; nenhum `service_role` no cliente | Parcial: `.env.example` sem valores; nenhum projeto remoto conectado |
| Validação Zod no servidor | Implementada nas rotas de auth, pedidos, ajustes e validação dos uploads |
| RLS em todas as tabelas públicas | Habilitado em 30/30; acesso cruzado exercitado localmente para pedidos e mídia |
| Sessões e recuperação | Implementadas e verificadas localmente com confirmação de email |
| Autorização admin pelo papel persistido | Implementada nas operações disponíveis; teste de não-admin negado |
| Upload privado, tipo, tamanho e quantidade | Implementado e testado; limite de cinco serializado no banco |
| Rate limiting de aplicação | Parcial: limites de Auth do Supabase; sem limiter dedicado às Route Handlers |
| Assinatura/idempotência de webhook de pagamento | Não implementada; gateway não configurado |
| Ledger imutável/desbloqueio atômico | Funções SQL implementadas; concorrência/idempotência testadas localmente |
| Auditoria de toda operação administrativa sensível | Parcial: ajuste de crédito auditado; gestão admin restante não implementada |
| Política de privacidade, retenção, exclusão e exportação | Pendente de implementação e revisão jurídica |
