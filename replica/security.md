# Segurança e privacidade — etapa 5

## Controles implementados

- Supabase Auth com confirmação de email, recuperação, PKCE e cookies `HttpOnly`; atributos `Secure` e `SameSite=Lax` são definidos pelo servidor.
- Papéis são resolvidos do perfil persistido. Cadastro aceita apenas cliente/profissional; admin não é atribuído via metadata do navegador.
- RLS habilitado nas 30 tabelas públicas. Dados internos, ledger e outbox são restritos; operações de saldo passam por funções SQL com locks, idempotência e trilha de auditoria.
- Storage tem quatro buckets privados e policies por titular, solicitação, profissional/admin e desbloqueio. Arquivos de verificação não são públicos. Links de leitura de mídia do pedido duram 60 segundos.
- Upload de mídia verifica autenticação, papel, titularidade, status, tamanho, assinatura MIME e limite de quantidade. Trigger no banco impede que envios concorrentes ultrapassem cinco imagens.
- Entradas de autenticação, solicitação e ajuste administrativo são validadas no servidor. Respostas de recuperação não confirmam existência de email.
- `.env.example` contém só nomes. Não há `.env.local`, credencial remota ou chave de servidor adicionada ao cliente.

## Verificações locais realizadas

- Reset completo das migrations; confirmou Auth `auth.uid()`, PostGIS, 30/30 tabelas com RLS e nove policies em `storage.objects`.
- Solicitação criada pelo cliente A não aparece para cliente B. B não consegue anexar arquivos à solicitação de A. Profissional não consegue usar a rota de upload.
- Sob seis uploads concorrentes para uma mesma solicitação, cinco foram aceitos e o sexto foi recusado (409); o titular listou cinco, outro cliente/profissional sem desbloqueio listaram zero. URL temporária do titular respondeu HTTP 200.
- Ajustes idempotentes concorrentes e desbloqueio foram exercitados localmente em testes anteriores desta etapa; sem evidência de gateway ou pagamento real.
- `npm audit --omit=dev` não reportou vulnerabilidades na execução registrada em `replica/backend.md`.

## Riscos e ações pendentes

- Nenhum teste substitui revisão especializada, monitoramento ou configuração de produção. O Security Advisor não foi reexecutado depois das policies de Storage.
- Não há rate limiting dedicado às APIs do Next, proteção de bot/CAPTCHA, nem configuração de alertas.
- Limite de upload de 8 MiB é aplicado pela API e pelos buckets, mas a infraestrutura de produção também deve impor limite de corpo antes do parsing multipart.
- Pagamentos, assinatura de webhook, deduplicação de eventos do provedor, reconciliação e políticas de retenção ainda não existem.
- Faltam exclusão real e exportação de conta, política de retenção de documentos, revisão LGPD/jurídica, política publicada própria e auditoria abrangente das futuras rotas administrativas.
- As rotas protegidas e SQL devem ser revalidadas com usuários de teste distintos antes de cada lançamento. Não usar dados pessoais reais nos seeds/testes.
- `npx supabase db lint` acusa falsos positivos/incompatibilidades nas funções instaladas do PostGIS (`extensions`); migrations próprias aplicam-se no reset, mas esses resultados precisam ser separados e investigados no ambiente oficial antes de uma aprovação formal.

Não declarar conformidade LGPD ou segurança de produção com base apenas nestes testes locais.
