# Decisões de UX e UI

## Objetivos

1. Fazer a pessoa entender o próximo passo sem precisar conhecer o marketplace.
2. Deixar claros os limites entre pedido gratuito, proposta e desbloqueio de contato; não sugerir que a plataforma garante o serviço.
3. Dar aos profissionais uma visão útil da oportunidade antes de qualquer desbloqueio.
4. Tornar tarefas administrativas rastreáveis e reduzir ações irreversíveis acidentais.
5. Priorizar leitura, toque e navegação por teclado em telas estreitas.

## Navegação e fluxos

- **Cliente sem sessão:** início → categoria → pedido em etapas → conta/verificação → confirmação → acompanhamento e propostas. Salvar rascunho localmente somente depois de decidir privacidade e comportamento de sessão; não reter endereço em armazenamento compartilhado.
- **Cliente recorrente:** painel → pedido ativo → comparar perfis/propostas → conversa → conclusão → avaliação; histórico e configurações acessíveis pelo menu de conta.
- **Profissional:** cadastro → perfil/especialidades/área de atendimento → painel → oportunidades → detalhe redigido → saldo e confirmação de desbloqueio → proposta/conversa → avaliação.
- **Administração:** painel autenticado → navegação lateral por domínio → tabela/fila → detalhe contextual → ação com confirmação e motivo → registro de auditoria visível.

## Decisões de interação

- Wizard do cliente usa uma pergunta principal por etapa, progresso em texto e barra, com voltar preservando respostas válidas. A etapa atual e o total são anunciados por tecnologia assistiva.
- CEP/endereço aparece apenas quando necessário para estimar cobertura; não exibir endereço exato em oportunidades abertas.
- Ação financeira de créditos é apresentada como estado/visualização na etapa de design: nenhuma compra real, promessa de saldo ou cobrança nesta fase. Desbloqueio mostra custo e saldo antes da confirmação.
- Perfil diferencia claramente avaliação pública, selo de verificação e dados fornecidos pelo profissional. Selo nunca aparece como garantia de qualidade ou segurança.
- Erros ficam junto ao campo e em resumo focável no topo do formulário; mensagens explicam correção sem apagar os dados já inseridos.
- Confirmações são exigidas para cancelar pedido, enviar denúncia, moderar conteúdo e executar alterações administrativas críticas. A confirmação descreve o efeito.
- Busca e filtros têm botão de limpar, contagem de resultados e estado vazio com alternativa útil.
- Chat prioriza contexto do pedido, identidade do interlocutor e denúncia/bloqueio visíveis, sem revelar dados privados não autorizados.

## Conteúdo e tom

Usar português brasileiro simples, frases curtas e verbos específicos. Não usar claims de volume, avaliações, verificação, cobertura nacional ou garantia sem comprovação. Texto provisório de interface deve ser original e sujeito a revisão editorial na construção.

## Acessibilidade e responsividade

- HTML semântico, um H1 por vista, rótulos persistentes e mensagens de erro ligadas aos controles.
- Todos os controles têm foco visível, ordem de tabulação previsível e operação por teclado; nunca depender somente de cor, hover, arrastar ou ícone.
- Alvo de toque preferencial de 44×44px; contraste WCAG AA mínimo documentado em `tokens.json`.
- No mobile, navegação secundária pode recolher; funções principais continuam com rótulo, fluxo e contexto preservados. Tabelas administrativas viram cartões/listas rotuladas ou usam rolagem horizontal anunciada apenas quando inevitável.
- Respeitar zoom/reflow, orientação e `prefers-reduced-motion`; evitar informação essencial em hover.

## Pendências para decisão antes da implementação

- Confirmar nome/marca com `replica-brand`; o nome de trabalho e a paleta não são liberados para lançamento.
- Definir se cadastro é exigido antes ou depois do rascunho do pedido; recon pública não confirmou o fluxo pós-CEP/SMS.
- Definir duração e política de retenção de rascunhos e anexos.
- Aprovar regras próprias de créditos, cancelamento, expiração, reembolso e contestação antes de exibir condições comerciais.
- Definir política de estados de pedido, seleção de proposta, conclusão bilateral e elegibilidade de avaliação.
- Definir perfis e permissões administrativos por ação; esta especificação não concede acesso.
- Revisar textos, privacidade e acessibilidade com usuários e assessoria apropriada antes de produção.
