# Especificação de componentes

Primitivas visuais devem ser implementadas uma vez e reutilizadas nas áreas cliente, profissional e administração. A lista complementa os componentes observados em `replica/recon.md`; variantes novas são requisitos do produto. Todos os estados de erro, vazio e carregamento precisam de conteúdo textual, não apenas cor ou animação.

## Button

- **Variantes:** primary, secondary, outline, ghost, danger.
- **Tamanhos:** sm 32px, md 40px, lg 48px; altura de toque preferida 44px.
- **Estados:** default, hover, active, focus-visible (anel 3px), disabled, loading.
- **Tokens:** accent/on-accent, secondary/on-secondary, danger/on-danger, radius md, texto sm/600.
- **A11y:** `<button>` para ações; loading mantém o rótulo acessível e bloqueia envio duplicado. Links são `<a>`, não botões falsos.
- **Uso:** todas as vistas com ações; CTA principal único por região.

## TextField / TextArea

- **Variantes:** texto, email, telefone, busca, CEP, senha; textarea para descrição/comentário.
- **Tamanhos:** md e lg; largura fluida.
- **Estados:** default, hover, focus-visible, filled, disabled, read-only, invalid, success.
- **Tokens:** surface, text, text-muted, border-input, focus, danger; radius md.
- **A11y:** `<label>` persistente, hint/error associado por `aria-describedby`, autocomplete apropriado, contador anunciado quando houver limite.
- **Uso:** autenticação, busca, wizard, chat, perfil, configurações e administração.

## Select / RadioGroup / Checkbox

- **Variantes:** lista pesquisável, seleção única, múltipla, consentimento.
- **Estados:** vazio, selecionado, focus, disabled, invalid, loading de opções.
- **A11y:** controles nativos sempre que possível; grupo com `<fieldset>/<legend>`; checkbox de consentimento não pré-marcado.
- **Uso:** categoria, prazo, contexto, filtro e consentimento.

## FileUpload

- **Variantes:** avatar/portfólio, fotos de pedido, documento privado.
- **Estados:** vazio, arrastável (alternativa de seleção por botão), selecionando, carregando, enviado, erro de tipo/tamanho, remoção confirmada.
- **Tokens:** surface-muted, border-input, accent; feedback textual.
- **A11y:** input de arquivo acessível, tipo/tamanho aceitos descritos, nome e progresso lidos; arrastar não é o único caminho.
- **Uso:** pedido, portfólio profissional e verificação privada.

## Stepper / WizardFooter

- **Variantes:** compacto mobile, trilha desktop; ações voltar/continuar.
- **Estados:** etapa atual, concluída, futura, inválida, salvando.
- **A11y:** texto “Etapa x de y”; `aria-current="step"`; foco vai ao título/erro após navegação.
- **Uso:** pedido do cliente e cadastro/configuração profissional.

## Card / CategoryCard

- **Variantes:** padrão, interativo, destaque, categoria com ícone.
- **Estados:** default, hover, focus, selected, disabled, loading.
- **Tokens:** surface, border, shadow card, radius lg.
- **A11y:** card inteiro somente se houver uma ação; título é link/button real. Ícone decorativo oculto ao leitor de tela.
- **Uso:** início, categoria, histórico, atalhos e painel.

## ProfessionalCard / ProposalCard

- **Conteúdo:** nome comercial, especialidade, região aproximada, nota e quantidade de avaliações verificadas, selo com explicação, proposta/preço quando existente.
- **Variantes:** lista, comparação, seleção.
- **Estados:** sem avaliações, perfil incompleto, proposta enviada, selecionado, indisponível.
- **A11y:** nota também escrita em texto; não usar apenas estrelas/cor. Ações com nomes distintos por profissional.
- **Uso:** acompanhamento, propostas, comparação e perfil.

## OpportunityCard / RequestSummary

- **Conteúdo:** categoria, resumo, cidade/região aproximada, prazo, distância aproximada quando permitida e estado da oportunidade.
- **Variantes:** oportunidade compacta, detalhe, pedido do cliente.
- **Estados:** nova, visualizada, indisponível/expirada, sem contato, desbloqueada.
- **A11y:** separar informação disponível de contato protegido; não renderizar PII antes da autorização.
- **Uso:** painel e oportunidades profissionais; confirmação e histórico do cliente.

## Badge / Rating

- **Variantes:** status, verificação, contagem, prioridade; nota visual e textual.
- **Estados:** neutro, sucesso, atenção, crítico, pendente.
- **A11y:** status não depende apenas de cor; selo explica critério e não sugere garantia.
- **Uso:** todos os painéis, perfis, pedidos, avaliações e filas administrativas.

## Tabs / Navigation

- **Variantes:** navegação primária, subnavegação, tabs de conteúdo.
- **Estados:** atual, hover, foco, desabilitado, contador.
- **A11y:** links para navegação; padrão ARIA de tabs só quando há troca de painel no mesmo contexto. Mobile usa menu rotulado e foco previsível.
- **Uso:** cliente, profissional, detalhe de pedido e administração.

## Table / DataList

- **Variantes:** tabela desktop com ordenação/filtros; lista/cartão mobile; seleção em massa com confirmação.
- **Estados:** carregando, vazio, resultados, erro, sem permissão, paginação.
- **A11y:** cabeçalhos semânticos, estado de ordenação anunciado, ações com rótulos explícitos; não cortar conteúdo sem alternativa.
- **Uso:** administração, transações, histórico, solicitações e oportunidades.

## Dialog / Drawer

- **Variantes:** confirmação, formulário, detalhe contextual; drawer mobile.
- **Estados:** aberto, fechado, validando, submissão, erro.
- **A11y:** foco contido e devolvido ao acionador; Escape fecha se não houver ação em andamento; título e descrição associados; ação destrutiva destacada.
- **Uso:** confirmar desbloqueio, cancelar, moderar, editar dados e filtros.

## Alert / Toast

- **Variantes:** info, success, warning, danger; toast temporário apenas para informação recuperável.
- **Estados:** visível, dispensável, persistente para falha acionável.
- **A11y:** `role="status"` para sucesso/atualização e `role="alert"` para erro urgente; evitar anúncios em excesso.
- **Uso:** formulários, confirmações, pagamentos futuros em test-mode e operações administrativas.

## EmptyState / ErrorState / Skeleton

- **Empty:** explica por que não há dados e oferece próximo passo; nunca apresenta métrica inventada.
- **Error:** informa o que falhou, o que foi preservado e opção de tentar novamente; sem sucesso falso.
- **Skeleton:** reservado a conteúdo previsível; preservar proporções, usar `aria-hidden` e anunciar carregamento no contêiner.
- **A11y:** mensagens em texto, foco recuperável, suporte a redução de movimento.
- **Uso:** listas, painel, histórico, busca, carteira e chat.

## ChatMessage / Composer

- **Variantes:** mensagem recebida/enviada, anexo e sistema.
- **Estados:** rascunho, enviando, enviada, falha com reenvio, anexo indisponível.
- **A11y:** autor e horário em texto, ordem cronológica, anunciar mensagens novas sem mover foco, enviar por botão e atalho documentado.
- **Uso:** chat cliente/profissional.

## AdminAction / AuditEntry

- **Variantes:** ação reversível e ação crítica com motivo obrigatório.
- **Estados:** permitido, sem permissão, confirmado, falha.
- **A11y:** autor, alvo, antes/depois quando apropriado, horário e justificativa legíveis; evitar confiar apenas em cor ou ícone.
- **Uso:** gestão de usuários, categorias, créditos, transações, denúncias, avaliações e configurações.
