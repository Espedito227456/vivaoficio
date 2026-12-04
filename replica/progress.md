# Progresso das etapas replica-*

Projeto: MarketplaceServicos
Repositorio: `C:\Users\DELL\Development\MarketplaceServicos`
Data de inicio autorizado: 2026-12-03

## Etapas

| Ordem | Skill | Estado | Resultado / pendencia |
| --- | --- | --- | --- |
| 1 | `replica-recon` | concluida | `replica/recon.md` e `replica/features.csv`; pesquisa de fontes publicas, inventario de 20 telas, 7 fluxos e modelo inferido. Limitacoes de estados autenticados e imagens registradas. |
| 2 | `replica-architect` | concluida com validacao de banco pendente | `replica/architecture.md` e `replica/schema.sql`: Next.js/TypeScript + Supabase Postgres/PostGIS, 30 tabelas com RLS, ledger e desbloqueio atomicos, API de 34 grupos e build order. SQL nao executado: `psql` e Supabase CLI indisponiveis. |
| 3 | `replica-design` | pendente | A iniciar depois de apresentar os resultados e pendencias da etapa 2. |
| 4 | `replica-build` | pendente | A iniciar somente depois do checkpoint da etapa 3. |
| 5 | `replica-backend` | pendente | A iniciar somente depois do checkpoint da etapa 4. |
| 6 | `replica-test` | pendente | A iniciar somente depois do checkpoint da etapa 5. |
| 7 | `replica-diff` | pendente | A iniciar somente depois do checkpoint da etapa 6. |
| 8 | `replica-entrepreneur` | pendente | A iniciar somente depois do checkpoint da etapa 7. |
| 9 | `replica-brand` | pendente | A iniciar somente depois do checkpoint da etapa 8. |
| 10 | `replica-launch` | pendente | A iniciar somente depois do checkpoint da etapa 9. |
| 11 | `replica-deploy` | pendente | Preparacao apenas; deploy em producao continua bloqueado ate aprovacao expressa. |

## Checkpoint da etapa 1

- Fontes examinadas: site, categoria/funil, pagina profissional, Central de Ajuda e artigos, termos, privacidade, mapa de categorias e lojas Android/iOS.
- Confirmado: pedido gratuito, distribuicao regional, ate quatro orcamentos, moedas para liberar contatos, custo variavel, validade indicada publicamente, avaliacao e verificacao documental.
- Requisitos ainda sem evidencia publica: upload de fotos, chat interno, painel administrativo, administracao de pacotes/precos, relatorios e fluxo completo autenticado.
- Nenhum usuario foi criado, dado real inserido, pedido enviado, pagamento feito, servico pago contratado ou deploy realizado.
- Capturas da galeria das lojas nao foram baixadas. A referencia e a galeria publica da Play Store; nenhum asset protegido sera incorporado ao produto.
- Proxima acao: etapa 2 autorizada e concluida; revisar o checkpoint abaixo antes de avancar.

## Checkpoint da etapa 2

- Stack escolhida: Next.js App Router/TypeScript, Supabase PostgreSQL/PostGIS/Auth/Storage e funcoes Edge para webhook/jobs; Vercel somente como possivel preview. Sem provisionamento, servicos externos ou credenciais.
- O schema descreve 30 tabelas e RLS para todas; inclui perfis, contatos privados, pedidos, matching, propostas/chat, moderacao, carteira, ledger append-only, pacotes/regras de precificacao, webhooks idempotentes e outbox.
- Regras financeiras: desbloqueio debita sob lock em transacao atomica; pagamento so credita apos confirmacao do provedor; ajuste administrativo tem justificativa, chave idempotente e auditoria. Dados de cartao nao sao armazenados.
- Revisao de acesso adicionou restricao de campos editaveis em perfil profissional, visibilidade limitada para reviews e verificacao de que conversa associa o cliente real do pedido.
- API documentada em 34 grupos, incluindo fluxos administrativos de precos, ajustes de credito e moderacao.
- Validacoes estaticas: 30 tabelas, 30 comandos de RLS, 34 grupos de rotas; nenhuma conta ou ambiente foi conectado.
- Pendencia: SQL nao foi aplicado nem analisado por parser/servidor PostgreSQL, pois `psql` e Supabase CLI nao estao disponiveis. Antes de operacoes sensiveis, validar em banco Supabase local/staging, especialmente RLS, triggers de Auth, funcoes `SECURITY DEFINER`, storage e grants.
- Proxima etapa proposta: ler e executar `replica-design`, apos apresentacao deste checkpoint.
