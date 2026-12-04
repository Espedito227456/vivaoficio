# VivaOfício

Frontend Next.js do marketplace de serviços VivaOfício. A identidade e os fluxos são próprios; esta etapa entrega interfaces navegáveis e interações locais, sem autenticação, API ou persistência.

## Requisitos

- Node.js 20.9 ou superior
- npm

## Executar localmente

```bash
npm install
npm run dev
```

Abra `http://localhost:3000`.

## Verificações

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Estrutura

- `src/app/`: App Router, layout, estilos e rotas.
- `src/components/layout/`: shell de navegação e aviso do ambiente demonstrativo.
- `src/components/screens/`: renderização das vistas registradas.
- `src/components/ui/`: componentes reutilizáveis.
- `src/lib/screens.ts`: catálogo das 47 vistas e conteúdo sintético.
- `src/lib/validation.ts`: validações de formulário.
- `replica/`: arquitetura, schema e especificações anteriores preservados.

As rotas são geradas a partir de `src/lib/screens.ts`: 18 vistas de cliente, 17 de profissional e 12 administrativas. Os ambientes administrativos são somente ilustrativos e não possuem controle de acesso.

## Limites desta versão

- Dados e perfis são fictícios.
- Formulários validam localmente; contas, solicitações, mensagens, avaliações e configurações não são enviados nem persistidos.
- O rascunho do pedido existe apenas no estado React da sessão.
- Arquivos não são enviados para armazenamento.
- Créditos, desbloqueios, checkout e pagamentos estão desativados.
- Supabase, APIs, notificações e deploy não foram configurados.

Consulte [replica/app-implementation.md](replica/app-implementation.md) para a matriz de rotas, arquitetura, testes e pendências da etapa 4.
