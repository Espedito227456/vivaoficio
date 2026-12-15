# API local — etapa 5

Estas são as Route Handlers presentes no código; a tabela da [arquitetura](./architecture.md) também contém rotas planejadas que ainda não existem. As páginas do produto só consomem os endpoints de autenticação neste momento.

## Implementadas

| Método | Caminho | Acesso | Resultado / limite |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | público | Cadastro de cliente/profissional, confirmação por email; papel admin não é permitido |
| `POST` | `/api/auth/login` | público | Email/senha; valida papel persistido antes de criar a sessão |
| `POST` | `/api/auth/logout` | sessão | Encerra sessões em todos os dispositivos |
| `POST` | `/api/auth/password-reset` | público | Solicita email de recuperação; resposta não revela se a conta existe |
| `POST` | `/api/auth/update-password` | sessão de recuperação | Valida e atualiza senha |
| `GET` | `/auth/callback` | token PKCE | Troca o código de confirmação/recuperação por sessão |
| `GET` | `/api/categories` | público | Categorias ativas e perguntas configuradas |
| `GET` | `/api/cities` | público | Até 250 cidades ativas |
| `GET` | `/api/service-requests` | cliente ativo | Até 50 solicitações próprias |
| `POST` | `/api/service-requests` | cliente ativo | Cria solicitação via RPC transacional; descrição, categoria, cidade, prazo e localização |
| `GET` | `/api/service-requests/:id/media` | titular ou profissional com acesso RLS | Lista anexos permitidos e URLs assinadas por 60 segundos |
| `POST` | `/api/service-requests/:id/media` | cliente titular; solicitação ativa | JPEG/PNG/WEBP, até 8 MiB por arquivo e cinco por solicitação |
| `GET` | `/api/pro/opportunities` | profissional ativo | Previews retornados pela função SQL; sem contato desbloqueado |
| `POST` | `/api/pro/opportunities/:id/unlock` | profissional ativo | Desbloqueio transacional e idempotente |
| `GET` | `/api/pro/wallet` | profissional ativo | Carteira/extrato próprios |
| `POST` | `/api/admin/credits/adjustments` | admin ativo | Ajuste com justificativa, chave idempotente, ledger e auditoria |

Matching/distribuição não é rota HTTP: a geração é função SQL executável apenas por `service_role`, disparada pelo job `npm run matching:worker` a partir da outbox (`request.published`). Detalhes em [backend.md](./backend.md).

Erros de validação são respostas 4xx; erros de serviço não são convertidos em sucesso. Nenhuma rota aceita saldo ou confirmação de pagamento fornecida pelo navegador.

## Ainda não implementadas

Busca pública de profissionais, detalhes completos de pedido, CRUD de perfil/especialidades/área, propostas, seleção de proposta, chat e mensagens, conclusão/avaliações, notificações, denúncias/moderação completa, CRUD/admin de categorias e relatórios, checkout, webhook, reconciliação, jobs e exclusão/exportação LGPD.

## Contratos e uso

- JSON usa nomes camelCase nas entradas de API e os UUIDs do banco.
- Coordenadas precisam ser finitas e estar dentro das faixas de latitude/longitude.
- A sessão usa cookies gerenciados por `@supabase/ssr`; aplicações cliente não recebem chave `service_role`.
- URLs de Storage são temporárias. Não persistir URL assinada como identidade do arquivo.
- A validação manual local está descrita em [backend.md](./backend.md). Os testes unitários de schemas estão em `src/lib/auth/schemas.test.ts`.
