# Execução local do VivaOfício

## Pré-requisitos

- Node.js compatível com Next.js 16 e npm.
- Docker Desktop em execução para a pilha Supabase local.

## Inicialização

```powershell
npm ci
npx supabase start
npx supabase db reset
Copy-Item .env.example .env.local
npx supabase status -o env
npm run dev
```

Configure `.env.local` com `API_URL` em `NEXT_PUBLIC_SUPABASE_URL`, `ANON_KEY` em `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `http://localhost:3000` em `NEXT_PUBLIC_SITE_URL`. O status local também exibe uma chave privilegiada: não copie essa chave para o app, não a compartilhe e nunca a coloque numa variável `NEXT_PUBLIC_*`.

Abra `http://localhost:3000`. Os emails locais de confirmação e recuperação ficam no Mailpit da stack, em `http://127.0.0.1:54324`; não são enviados a destinatários externos.

## Comandos

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm audit --omit=dev
npx supabase db reset
```

`supabase db reset` apaga e recria **o banco local** e reaplica migrations/seeds; não o execute contra projeto remoto. Não há conexão remota configurada. O reset deve ser usado só quando se deseja reinicializar os dados locais.

## Variáveis

Consulte `.env.example`. Não existe arquivo `.env.local` com credenciais versionado. Em produção, usar projeto Supabase próprio aprovado, URL canônica HTTPS, configuração de Auth/redirects e segredos somente no host; essa etapa não provisionou nem configurou ambientes externos.

Os registros de `supabase/seed.sql` são dados demonstrativos, não profissionais/clientes reais. Pagamentos, email transacional comercial e deploy não estão habilitados.
