# Design system — MarketplaceServicos

## Direcao visual

Nome de trabalho: **VivaOfício** (provisório; sem pesquisa de marca, domínio ou disponibilidade nesta etapa). A direção combina uma base verde-petróleo, associada a confiança e cuidado, com âmbar para ações secundárias e destaques. A linguagem é direta, acolhedora e profissional; não usa logotipo, ícones, fotos, textos ou elementos visuais da referência.

A paleta é uma proposta original sujeita à validação da etapa `replica-brand`. A família de ícones recomendada é Lucide, licenciada sob ISC; usar somente ícones necessários, com traço consistente e rótulo acessível quando o ícone não for decorativo. A tipografia é Inter com fallbacks de sistema; não depende de fonte remota.

## Artefatos

- Tokens de cor, tipografia, espaçamento, raios, sombras, movimento e layout: [tokens.json](./design/tokens.json).
- Variáveis CSS consumíveis no aplicativo: [tokens.css](./design/tokens.css).
- Mapeamento de tema Tailwind: [tailwind.config.ts](./design/tailwind.config.ts).
- Especificações e estados dos componentes: [components.md](./design/components.md).
- Especificações das 47 vistas solicitadas, com rotas, hierarquia e estados: [screens.md](./design/screens.md).
- Decisões de UX, fluxos, navegação e checklist de acessibilidade: [ux-decisions.md](./design/ux-decisions.md).
- Galeria isolada de primitivas (referência visual, não aplicação funcional): [primitives.html](./design/primitives.html).

## Fundamentos

| Fundamento | Padrão |
| --- | --- |
| Cor de ação | `accent` para ação principal, foco e links; `secondary` para apoio e ênfase não crítica. |
| Superfícies | Fundo verde-neutro claro; conteúdo em branco; superfície-muted para agrupamento e informação contextual. |
| Tipografia | Escala `xs`–`display`; corpo 16/24px; títulos com pesos 600–700 e linhas compactas. |
| Espaçamento | Escala de 4px; usar passos de 8px na maioria dos agrupamentos. |
| Formas | Raio 6px em controles compactos, 12px em inputs, 20px em cards e 28px em painéis destacados. |
| Elevação | Sombra discreta para cards; elevação maior apenas em menus, diálogos e popovers. |
| Movimento | 120–280ms, sem movimento obrigatório; respeitar `prefers-reduced-motion`. |
| Layout | Conteúdo até 1200px; sidebar administrativa/profissional de 256px; header de 72px em desktop. |
| Responsividade | Primeiro mobile; breakpoint de conteúdo 640/768/1024/1280px. A especificação completa requer validação ao integrar no Next.js. |

## Estado desta etapa

Design system e especificações foram documentados; a galeria estática cobre primitivas visuais, não fluxos funcionais nem páginas de produto. Os estados de dados, rotas e navegação ficam preparados para `replica-build`, sem integrar Auth, banco, pagamentos ou APIs. A etapa de marca deverá revisar nome, paleta, voz, marca registrada e uso comercial antes do lançamento.

## Verificação visual da galeria

- `contrast.py` da skill `replica-design`: 33 pares verificados, 0 falhas AA.
- Galeria aberta no navegador integrado em viewport efetiva 1440px e 390px. `document.scrollWidth` permaneceu abaixo da largura do viewport; sem rolagem horizontal.
- Em 390px, cabeçalho, nome e ação não se sobrepõem; o CTA mantém altura de toque de 44px. A inspeção inicial encontrou quebra excessiva no cabeçalho e foi corrigida.
- Árvore acessível confirmou navegação rotulada, títulos, campo de busca com label, campo inválido associado à mensagem, status/alerta e estado vazio. Nenhuma imagem está presente sem texto alternativo.
- Navegação por teclado alcançou link de navegação com foco visível. Não foi feita auditoria automatizada Axe nem teste com leitor de tela.
- Limite: esta é uma galeria HTML isolada. Fluxos, breakpoints e acessibilidade das 47 vistas devem ser testados novamente quando implementados.
