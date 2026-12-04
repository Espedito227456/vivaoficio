# Especificação das telas

As rotas abaixo são propostas de UX para a arquitetura aprovada, não rotas implementadas. Os identificadores C/P/A organizam a lista detalhada desta etapa e referenciam os IDs S existentes no mapa de recon. Vistas autenticadas e de administração são propostas; seus estados reais ainda não foram observados. Todas devem contemplar carregando, erro, vazio, sucesso, sem permissão e conteúdo longo quando aplicável.

## Cliente

| ID | Vista / rota proposta | Hierarquia e componentes | Estados e adaptação |
| --- | --- | --- | --- |
| C01 | Início — `/` (S01) | Proposta de valor curta → busca de serviço → categorias populares → como funciona → entrada de cliente/profissional. CategoryCard e CTA. | Busca sem resultado, categoria indisponível, skeleton. Mobile: busca e CTA em primeiro plano, categorias em grade rolável sem carrossel obrigatório. |
| C02 | Cadastro — `/criar-conta` (S08/S10) | Título e benefícios → nome, email, senha, telefone se necessário → consentimentos → criar conta → login. | Validação inline, email já usado, confirmação pendente, erro de rede, sucesso sem sessão privilegiada. Mobile em coluna; mostrar requisito de senha. |
| C03 | Login — `/entrar` (S10) | Identificação → senha → mostrar/ocultar → recuperar senha → cadastrar. | Credenciais inválidas sem revelar se a conta existe, bloqueio temporário, loading e sessão expirada. Teclado mobile com autocomplete. |
| C04 | Recuperar senha — `/recuperar-senha` (S10) | Instrução → email → enviar link → orientação genérica de confirmação. | Email inválido, limite de envio, sucesso genérico e falha recuperável. Preservar privacidade da existência da conta. |
| C05 | Escolher categoria — `/servicos` (S02/S03) | Busca de categoria → grupos → especialidades → breadcrumb e seleção. | Sem resultado, categoria sem oferta na região, carregando. Mobile: busca fixa no topo e lista em alvos grandes. |
| C06 | Solicitar serviço — `/pedido/novo` (S03/S04/S05) | Contexto do serviço → tipo/local do imóvel → prazo → progresso → continuar/voltar. | Seleção obrigatória, pergunta sem opções, estado salvo, erro. Um grupo por etapa; confirmar saída se houver dados não salvos. |
| C07 | Descrever serviço — `/pedido/novo/descricao` (S06) | Título instrucional → textarea → exemplo neutro → contador opcional → navegação do wizard. | Vazio, mínimo/máximo, texto longo/acentos/emoji, erro preservando rascunho. Contador anunciado sem interromper digitação. |
| C08 | Enviar fotografias — `/pedido/novo/fotos` (requisito novo) | Explicação de privacidade → selecionar imagens → prévias removíveis → continuar/ignorar. | Sem arquivos, carregamento, tipo/tamanho inválido, falha/retry, limite atingido. Mobile: câmera/galeria pelo seletor nativo; teclado também suportado. |
| C09 | Localização — `/pedido/novo/localizacao` (S07) | CEP → endereço aproximado e confirmação → explicação de uso → voltar/continuar. | CEP inválido, busca indisponível, cobertura sem profissionais, sucesso. Não mostrar endereço exato em oportunidades abertas. |
| C10 | Confirmação — `/pedido/[id]/confirmado` (S08/S09) | Confirmação clara → resumo não sensível → próximos passos → acompanhar pedido. | Pedido pendente de verificação, falha de envio, nenhum profissional na região. Nunca afirmar que há propostas antes de existirem. |
| C11 | Acompanhar pedido — `/cliente/pedidos/[id]` (S09/S20) | Estado atual → resumo → linha do tempo → propostas/notificações → ações permitidas. | Aguardando, propostas recebidas, sem resposta, cancelado/concluído, falha/offline. Mobile prioriza status e próxima ação. |
| C12 | Receber propostas — `/cliente/pedidos/[id]/propostas` (S09) | Contagem real → cards de propostas → comparar/abrir perfil → selecionar ou conversar. | Nenhuma proposta, carregamento, proposta retirada, profissional sem avaliações. Não inventar escassez/contagem. |
| C13 | Comparar profissionais — `/cliente/comparar` (S09) | Critérios equivalentes lado a lado: proposta, especialidade, região, avaliações, verificação e disponibilidade informada. | Dados ausentes marcados; zero opções; propostas diferentes/expiradas. Mobile empilha cards, sem tabela horizontal essencial. |
| C14 | Perfil profissional — `/profissionais/[id]` (S17) | Nome/serviços → área geral → portfólio → avaliações → selo explicado → ação contextual. | Perfil incompleto, sem avaliações, mídia indisponível, removido. Imagens com texto alternativo e sem dados privados. |
| C15 | Chat — `/conversas/[id]` (S20) | Identidade/contexto do pedido → mensagens → composer → anexos → denunciar/bloquear. | Conversa vazia, nova mensagem, offline, envio falhou, sem autorização, carregando histórico. Mobile: composer acessível com teclado aberto. |
| C16 | Histórico — `/cliente/pedidos` (S10/S09) | Pedidos ativos → anteriores → busca/filtro por estado/data → acesso ao detalhe. | Primeiro uso, filtro sem resultado, paginação, falha. Mobile: cards com status e data legíveis. |
| C17 | Avaliar profissional — `/cliente/pedidos/[id]/avaliar` (S18) | Elegibilidade → nota com rótulo → comentário opcional → enviar → confirmação. | Pedido não elegível, envio pendente/duplicado, erro, avaliação salva. Nota operável por teclado e sem cor como único sinal. |
| C18 | Configurações — `/cliente/configuracoes` (S10) | Dados pessoais → preferências → segurança/sessões → privacidade/exclusão. | Salvando, validação, sem permissão, exclusão com confirmação e motivo/efeitos claros. Mobile em seções simples. |

## Profissional

| ID | Vista / rota proposta | Hierarquia e componentes | Estados e adaptação |
| --- | --- | --- | --- |
| P01 | Cadastro profissional — `/profissional/cadastro` (S11/S12) | Benefício sem promessa → nome/contato/senha → aceite → criar perfil profissional. | Campo inválido, duplicado, envio pendente, email/telefone não verificado; indicar passos restantes. |
| P02 | Login — `/profissional/entrar` (S12) | Email e senha → recuperar senha → suporte/cadastro. | Credencial inválida, perfil pendente/suspenso com orientação segura, loading. |
| P03 | Configurar perfil — `/profissional/perfil` (S12/S17) | Nome comercial → apresentação → foto opcional → prévia pública → salvar. | Perfil incompleto, limites e erros, verificação pendente; preview responsivo e informação privada separada. |
| P04 | Especialidades — `/profissional/especialidades` (S12) | Busca → árvore de categorias → seleção → resumo → salvar. | Sem correspondência, limite se definido, categoria indisponível; mudanças preservadas com teclado/mobile. |
| P05 | Área de atendimento — `/profissional/area` (S12) | Cidade/CEP → raio → área aproximada em texto/mapa futuro → salvar. | Localização inválida, sem cobertura, permissão negada; não exigir geolocalização do dispositivo. |
| P06 | Portfólio — `/profissional/portfolio` (S12/S17) | Galeria → adicionar mídia → descrição/alt → ordenar e remover. | Vazio, upload, falha, limite, arquivo inválido; controles sem arrastar obrigatório. |
| P07 | Painel inicial — `/profissional` (S13/S15) | Resumo do perfil → oportunidades novas → saldo/atividade real → próximos passos. | Sem pedidos, sem saldo, onboarding incompleto, falha; métricas somente de dados reais. |
| P08 | Oportunidades — `/profissional/oportunidades` (S13) | Filtros categoria/região → lista de previews → estado e prazo. | Vazio por filtros, sem cobertura, oportunidade expirada, loading/erro. Não expor nome, telefone ou endereço exato. |
| P09 | Detalhe da oportunidade — `/profissional/oportunidades/[id]` (S14) | Categoria/resumo → respostas → região/distance aproximada → prazo → custo em créditos e contato protegido. | Encerrada, indisponível, dados incompletos; custo sempre explícito antes da ação. |
| P10 | Desbloquear contato — diálogo em `/profissional/oportunidades/[id]` (S14) | Custo e saldo → efeito do desbloqueio → confirmar ou cancelar. | Saldo insuficiente, já desbloqueada, pedido encerrado, falha; operação sem duplo envio, confirmação não inicia cobrança. |
| P11 | Enviar proposta — `/profissional/oportunidades/[id]/proposta` (S14/S16) | Valor/escopo → mensagem → revisão → enviar. | Rascunho, campos inválidos, oportunidade encerrada, envio falhou; nenhum preço pré-preenchido como fato. |
| P12 | Chat — `/profissional/conversas/[id]` (S20) | Mesmo padrão do cliente com contexto e identidade explícitos. | Vazio/offline/falha/sem acesso; contato conforme permissão; anexo com limites e alternativa textual. |
| P13 | Carteira de créditos — `/profissional/creditos` (S15) | Saldo atual e data de atualização → aviso de validade/regra aprovada → extrato → pacotes. | Saldo zero, sem transações, consulta falhou; não exibir saldo como dinheiro. |
| P14 | Comprar créditos — `/profissional/creditos/comprar` (S15) | Pacotes aprovados → preço total e condições → checkout hospedado futuro → retorno de status. | Aguardando, aprovado apenas por confirmação do provedor, recusado, cancelado, expirado. Nesta etapa é especificação, sem pagamento implementado. |
| P15 | Histórico financeiro — `/profissional/creditos/extrato` (S15) | Filtros → entradas/saídas com tipo, data e saldo após lançamento → detalhes. | Vazio, paginação, divergência sinalizada, erro. Exportação depende de decisão de privacidade. |
| P16 | Avaliações recebidas — `/profissional/avaliacoes` (S17) | Média e total reais → avaliações individuais → resposta se política permitir. | Sem avaliações, moderada/oculta, filtro vazio; média acompanhada de contagem e contexto. |
| P17 | Configurações — `/profissional/configuracoes` (S12) | Conta → notificações → privacidade/sessões → segurança/exclusão. | Salvando, validação, conta pendente/suspensa e exclusão com confirmação. |

## Administração

Painel interno com autenticação reforçada, sidebar desktop e navegação móvel com rótulo. Toda mutação crítica requer autorização server-side, confirmação adequada, justificativa e trilha de auditoria.

| ID | Vista / rota proposta | Hierarquia e componentes | Estados e adaptação |
| --- | --- | --- | --- |
| A01 | Dashboard — `/admin` (S19) | Indicadores operacionais com período/fonte → filas urgentes → atividade recente. | Sem dados, atualização, erro, sem permissão. Indicadores sempre datados e sem agregados inventados. |
| A02 | Gestão de clientes — `/admin/clientes` (S19) | Busca/filtros → lista minimizada → detalhe → ações administrativas com motivo. | Nenhum cliente, acesso negado, suspenso/anonimizado, erro. Evitar PII na listagem e URL. |
| A03 | Gestão de profissionais — `/admin/profissionais` (S19) | Busca/status/verificação → perfil e documentos privados com acesso restrito → ação/auditoria. | Pendente/aprovado/reprovado, mídia ausente, acesso insuficiente. Não tratar verificação como endosso. |
| A04 | Gestão de solicitações — `/admin/solicitacoes` (S19) | Filtros por estado/cidade/categoria/data → resumo redigido → detalhe/ações. | Sem solicitações, dado sensível omitido, pedido encerrado, erro. |
| A05 | Gestão de categorias — `/admin/categorias` (S19) | Árvore → busca → editar/ativar/desativar → prévia de impacto. | Vazia, conflito, categoria em uso; mudança crítica exige confirmação e auditoria. |
| A06 | Gestão de créditos — `/admin/creditos` (S19) | Regras/pacotes publicados → validade → versão e histórico → ação administrativa. | Nenhuma regra, versão futura, conflito. Não editar ledger histórico nem vender pacote nesta fase. |
| A07 | Gestão de transações — `/admin/transacoes` (S19) | Filtros → ledger append-only → detalhe de referência → ajuste compensatório autorizado. | Sem registros, pendência de reconciliação, item duplicado, erro. Não há edição/exclusão direta de lançamento. |
| A08 | Gestão de pagamentos — `/admin/pagamentos` (S19) | Estado do provedor → referência e eventos → conciliação/consulta → auditoria. | Pendente, confirmado por webhook, falha, duplicado, divergência. Sem dados de cartão. |
| A09 | Denúncias — `/admin/denuncias` (S19) | Fila por prioridade/estado → alvo contextualizado → decisão, motivo e histórico. | Fila vazia, alvo removido, conflito de interesse, sem permissão. Ação proporcional e auditável. |
| A10 | Avaliações — `/admin/avaliacoes` (S19) | Fila → critérios/política → conteúdo → publicar/ocultar com justificativa. | Sem fila, revisão pendente, recurso/contestação, falha. Não editar texto para alterar sentido. |
| A11 | Relatórios — `/admin/relatorios` (S19) | Métricas agregadas → período/filtros → definições e exportação controlada. | Sem amostra, atraso, export indisponível. Exibir limitações e evitar exposição de grupos pequenos. |
| A12 | Configurações administrativas — `/admin/configuracoes` (S19) | Operadores/perfis → permissões → parâmetros não financeiros → auditoria e sessão. | Acesso negado, alteração crítica, sessão expirada. Least privilege; reautenticação em ação sensível. |

## Cobertura e limites

- Cliente: 18 vistas; profissional: 17; administração: 12; total: 47 vistas especificadas.
- Identificadores S01–S20 do recon permanecem estáveis; C/P/A são detalhamentos de produto, não substituições dos IDs de evidência.
- Cadastro, login, recuperação, upload, comparação, chat interno e administração são requisitos propostos, não observações da interface de referência.
- Nenhuma tela conecta a Supabase, envia SMS/email, compra créditos ou processa pagamento nesta etapa.
