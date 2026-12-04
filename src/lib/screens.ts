export type ScreenArea = "customer" | "professional" | "admin";

export type ScreenKind =
  | "home"
  | "auth"
  | "form"
  | "wizard"
  | "collection"
  | "detail"
  | "comparison"
  | "profile"
  | "chat"
  | "dashboard"
  | "wallet"
  | "table"
  | "settings"
  | "review";

export type FieldKind =
  | "text"
  | "email"
  | "password"
  | "tel"
  | "number"
  | "textarea"
  | "select"
  | "file"
  | "search";

export interface FieldSpec {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  hint?: string;
  minLength?: number;
  maxLength?: number;
  options?: string[];
  accept?: string;
}

export interface DemoRecord {
  title: string;
  subtitle: string;
  status: string;
  meta?: string;
}

export interface PageLink {
  label: string;
  href: string;
}

export interface MetricSpec {
  label: string;
  value: string;
  note: string;
}

export interface ScreenDefinition {
  id: string;
  path: string;
  area: ScreenArea;
  title: string;
  description: string;
  kind: ScreenKind;
  eyebrow: string;
  records?: DemoRecord[];
  links?: PageLink[];
  metrics?: MetricSpec[];
  fields?: FieldSpec[];
  submitLabel?: string;
  nextPath?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

const customerLinks: PageLink[] = [
  { label: "Explorar serviços", href: "/servicos" },
  { label: "Meus pedidos", href: "/cliente/pedidos" },
  { label: "Minha conta", href: "/cliente/configuracoes" }
];

const professionalLinks: PageLink[] = [
  { label: "Visão geral", href: "/profissional" },
  { label: "Oportunidades", href: "/profissional/oportunidades" },
  { label: "Perfil", href: "/profissional/perfil" },
  { label: "Especialidades", href: "/profissional/especialidades" },
  { label: "Área", href: "/profissional/area" },
  { label: "Portfólio", href: "/profissional/portfolio" },
  { label: "Avaliações", href: "/profissional/avaliacoes" },
  { label: "Créditos", href: "/profissional/creditos" },
  { label: "Configurações", href: "/profissional/configuracoes" }
];

const adminLinks: PageLink[] = [
  { label: "Visão geral", href: "/admin" },
  { label: "Clientes", href: "/admin/clientes" },
  { label: "Profissionais", href: "/admin/profissionais" },
  { label: "Solicitações", href: "/admin/solicitacoes" },
  { label: "Categorias", href: "/admin/categorias" },
  { label: "Créditos", href: "/admin/creditos" },
  { label: "Transações", href: "/admin/transacoes" },
  { label: "Pagamentos", href: "/admin/pagamentos" },
  { label: "Denúncias", href: "/admin/denuncias" },
  { label: "Avaliações", href: "/admin/avaliacoes" },
  { label: "Relatórios", href: "/admin/relatorios" },
  { label: "Configurações", href: "/admin/configuracoes" }
];

export const screens: ScreenDefinition[] = [
  {
    id: "C01",
    path: "/",
    area: "customer",
    title: "Serviços bem escolhidos começam com clareza",
    description: "Conte o que você precisa e conheça profissionais com experiência na sua região.",
    kind: "home",
    eyebrow: "Marketplace de serviços"
  },
  {
    id: "C02",
    path: "/criar-conta",
    area: "customer",
    title: "Crie sua conta",
    description: "Prepare seu perfil para acompanhar pedidos e conversar com profissionais.",
    kind: "auth",
    eyebrow: "Cadastro de cliente",
    fields: [
      { name: "name", label: "Nome completo", kind: "text", required: true, minLength: 2, maxLength: 100 },
      { name: "email", label: "Email", kind: "email", required: true },
      { name: "phone", label: "Celular", kind: "tel", required: true, minLength: 10, hint: "Formato com DDD." },
      { name: "password", label: "Senha", kind: "password", required: true, minLength: 8, hint: "Use pelo menos 8 caracteres." }
    ],
    submitLabel: "Continuar",
    links: [{ label: "Já tenho conta", href: "/entrar" }]
  },
  {
    id: "C03",
    path: "/entrar",
    area: "customer",
    title: "Entre na sua conta",
    description: "Acesse seus pedidos e conversas em um só lugar.",
    kind: "auth",
    eyebrow: "Cliente",
    fields: [
      { name: "email", label: "Email", kind: "email", required: true },
      { name: "password", label: "Senha", kind: "password", required: true }
    ],
    submitLabel: "Entrar",
    links: [
      { label: "Esqueci minha senha", href: "/recuperar-senha" },
      { label: "Criar conta", href: "/criar-conta" }
    ]
  },
  {
    id: "C04",
    path: "/recuperar-senha",
    area: "customer",
    title: "Recupere o acesso",
    description: "Informe o email da conta. Em uma integração real, enviaremos as instruções de recuperação.",
    kind: "auth",
    eyebrow: "Segurança da conta",
    fields: [{ name: "email", label: "Email cadastrado", kind: "email", required: true }],
    submitLabel: "Solicitar instruções",
    links: [{ label: "Voltar para entrar", href: "/entrar" }]
  },
  {
    id: "C05",
    path: "/servicos",
    area: "customer",
    title: "O que você precisa resolver?",
    description: "Busque uma especialidade ou escolha uma área para começar.",
    kind: "collection",
    eyebrow: "Explorar serviços",
    records: [
      { title: "Casa e reparos", subtitle: "Manutenção, instalação e melhorias", status: "10 especialidades" },
      { title: "Aulas", subtitle: "Aprendizado para diferentes objetivos", status: "8 especialidades" },
      { title: "Tecnologia", subtitle: "Suporte e projetos digitais", status: "6 especialidades" },
      { title: "Eventos", subtitle: "Planejamento, produção e fotografia", status: "7 especialidades" },
      { title: "Design", subtitle: "Criação visual e conteúdo", status: "5 especialidades" },
      { title: "Bem-estar", subtitle: "Serviços para rotina e cuidado", status: "4 especialidades" }
    ],
    links: [{ label: "Começar solicitação", href: "/pedido/novo" }]
  },
  {
    id: "C06",
    path: "/pedido/novo",
    area: "customer",
    title: "Vamos organizar seu pedido",
    description: "Escolha o tipo de serviço, o contexto e quando gostaria de realizá-lo.",
    kind: "wizard",
    eyebrow: "Solicitação · etapa 1 de 4",
    fields: [
      { name: "category", label: "Qual serviço você procura?", kind: "select", required: true, options: ["Instalação elétrica", "Reparo hidráulico", "Pintura", "Montagem de móveis", "Outro"] },
      { name: "serviceContext", label: "Onde será realizado?", kind: "select", required: true, options: ["Casa", "Apartamento", "Espaço comercial", "Outro local"] },
      { name: "timeframe", label: "Quando precisa do serviço?", kind: "select", required: true, options: ["O quanto antes", "Nos próximos 7 dias", "Nos próximos 15 dias", "Nos próximos 30 dias", "Ainda não defini"] }
    ],
    submitLabel: "Continuar",
    nextPath: "/pedido/novo/descricao"
  },
  {
    id: "C07",
    path: "/pedido/novo/descricao",
    area: "customer",
    title: "Conte um pouco mais",
    description: "Uma descrição objetiva ajuda profissionais a entenderem o que você precisa.",
    kind: "wizard",
    eyebrow: "Solicitação · etapa 2 de 4",
    fields: [{ name: "description", label: "Descreva o serviço", kind: "textarea", required: true, minLength: 10, maxLength: 1200, hint: "Não inclua dados pessoais ou informações de pagamento." }],
    submitLabel: "Continuar",
    nextPath: "/pedido/novo/fotos",
    links: [{ label: "Voltar à etapa anterior", href: "/pedido/novo" }]
  },
  {
    id: "C08",
    path: "/pedido/novo/fotos",
    area: "customer",
    title: "Adicione fotos, se quiser",
    description: "Imagens podem ajudar a explicar o serviço. Os arquivos ficam apenas nesta demonstração e não são enviados.",
    kind: "wizard",
    eyebrow: "Solicitação · etapa 3 de 4",
    fields: [{ name: "photos", label: "Fotografias do serviço", kind: "file", accept: "image/jpeg,image/png,image/webp", hint: "JPG, PNG ou WEBP; até 8 MB por arquivo." }],
    submitLabel: "Continuar",
    nextPath: "/pedido/novo/localizacao",
    links: [
      { label: "Pular por enquanto", href: "/pedido/novo/localizacao" },
      { label: "Voltar à descrição", href: "/pedido/novo/descricao" }
    ]
  },
  {
    id: "C09",
    path: "/pedido/novo/localizacao",
    area: "customer",
    title: "Em qual região será o serviço?",
    description: "Usaremos a cidade para organizar a busca. O endereço completo não é exibido em oportunidades públicas.",
    kind: "wizard",
    eyebrow: "Solicitação · etapa 4 de 4",
    fields: [
      { name: "postalCode", label: "CEP", kind: "text", required: true, minLength: 8, maxLength: 9, hint: "Digite oito números; o hífen é opcional." },
      { name: "city", label: "Cidade", kind: "text", required: true, minLength: 2, maxLength: 100 },
      { name: "state", label: "Estado", kind: "select", required: true, options: ["SP", "RJ", "MG", "PR", "RS", "Outro"] }
    ],
    submitLabel: "Continuar cadastro",
    nextPath: "/criar-conta",
    links: [{ label: "Voltar às fotos", href: "/pedido/novo/fotos" }]
  },
  {
    id: "C10",
    path: "/pedido/demo/confirmado",
    area: "customer",
    title: "Sua solicitação de demonstração está pronta",
    description: "Nenhum pedido foi enviado. A publicação real depende da integração de backend e da confirmação da sua conta.",
    kind: "detail",
    eyebrow: "Demonstração",
    records: [
      { title: "Rascunho de serviço", subtitle: "Dados temporários desta sessão", status: "Não publicado" },
      { title: "Próximo passo", subtitle: "Conectar autenticação e persistência segura", status: "Pendente" }
    ],
    links: [
      { label: "Ver pedidos", href: "/cliente/pedidos" },
      { label: "Voltar ao início", href: "/" }
    ]
  },
  {
    id: "C11",
    path: "/cliente/pedidos/demo",
    area: "customer",
    title: "Acompanhe sua solicitação",
    description: "Veja as etapas e atualizações de um pedido fictício de demonstração.",
    kind: "detail",
    eyebrow: "Pedido de demonstração",
    records: [
      { title: "Pedido preparado", subtitle: "Descrição e categoria preenchidas", status: "Exemplo" },
      { title: "Busca de profissionais", subtitle: "Disponível após integração", status: "Aguardando backend" }
    ],
    links: [
      { label: "Ver propostas demonstrativas", href: "/cliente/pedidos/demo/propostas" },
      { label: "Histórico", href: "/cliente/pedidos" }
    ]
  },
  {
    id: "C12",
    path: "/cliente/pedidos/demo/propostas",
    area: "customer",
    title: "Propostas para comparar",
    description: "Exemplos fictícios de como as informações podem ser apresentadas.",
    kind: "collection",
    eyebrow: "Propostas · demonstração",
    records: [
      { title: "Marina Alves", subtitle: "Manutenção residencial · região central", status: "Proposta de exemplo", meta: "Perfil demonstrativo · sem avaliações reais" },
      { title: "Caio Nogueira", subtitle: "Instalações e pequenos reparos", status: "Proposta de exemplo", meta: "Valor não definido" }
    ],
    links: [
      { label: "Comparar profissionais", href: "/cliente/comparar" },
      { label: "Abrir perfil de exemplo", href: "/profissionais/marina-alves" }
    ]
  },
  {
    id: "C13",
    path: "/cliente/comparar",
    area: "customer",
    title: "Compare com calma",
    description: "Informações fictícias para ilustrar uma comparação clara entre profissionais.",
    kind: "comparison",
    eyebrow: "Comparação demonstrativa",
    records: [
      { title: "Marina Alves", subtitle: "Manutenção residencial", status: "Perfil ilustrativo", meta: "Proposta não informada" },
      { title: "Caio Nogueira", subtitle: "Instalações e reparos", status: "Perfil ilustrativo", meta: "Proposta não informada" }
    ]
  },
  {
    id: "C14",
    path: "/profissionais/marina-alves",
    area: "customer",
    title: "Perfil de profissional demonstrativo",
    description: "Conteúdo fictício para mostrar como especialidades, portfólio e reputação podem aparecer.",
    kind: "profile",
    eyebrow: "Perfil público · demonstração",
    records: [
      { title: "Especialidades", subtitle: "Manutenção residencial e instalações", status: "Exemplo" },
      { title: "Área geral", subtitle: "Região central — endereço não exibido", status: "Exemplo" },
      { title: "Avaliações", subtitle: "Ainda não há avaliações reais nesta demonstração.", status: "Sem avaliações reais" }
    ],
    links: [{ label: "Iniciar conversa demonstrativa", href: "/conversas/demo" }]
  },
  {
    id: "C15",
    path: "/conversas/demo",
    area: "customer",
    title: "Conversa de demonstração",
    description: "Mensagens ficam apenas no estado desta página; nenhuma comunicação é enviada.",
    kind: "chat",
    eyebrow: "Chat · demonstração",
    records: [
      { title: "Profissional demonstrativo", subtitle: "Olá! Posso ajudar a detalhar o escopo do serviço.", status: "Mensagem fictícia", meta: "Hoje · 10:15" }
    ]
  },
  {
    id: "C16",
    path: "/cliente/pedidos",
    area: "customer",
    title: "Seus pedidos",
    description: "Consulte solicitações e acompanhe o que precisa de atenção.",
    kind: "collection",
    eyebrow: "Área do cliente",
    records: [
      { title: "Revisão de instalação elétrica", subtitle: "Pedido fictício · São Paulo, SP", status: "Rascunho", meta: "Demonstração" },
      { title: "Montagem de estante", subtitle: "Pedido fictício · Campinas, SP", status: "Concluído", meta: "Demonstração" }
    ],
    links: [{ label: "Criar pedido", href: "/pedido/novo" }],
    emptyTitle: "Ainda não há pedidos",
    emptyDescription: "Quando você iniciar uma solicitação, ela aparecerá nesta lista."
  },
  {
    id: "C17",
    path: "/cliente/pedidos/demo/avaliar",
    area: "customer",
    title: "Conte como foi a experiência",
    description: "Esta avaliação não será publicada; a demonstração apenas valida o formulário.",
    kind: "review",
    eyebrow: "Avaliação demonstrativa",
    fields: [
      { name: "rating", label: "Nota de 1 a 5", kind: "select", required: true, options: ["1", "2", "3", "4", "5"] },
      { name: "comment", label: "Comentário (opcional)", kind: "textarea", maxLength: 600 }
    ],
    submitLabel: "Validar avaliação"
  },
  {
    id: "C18",
    path: "/cliente/configuracoes",
    area: "customer",
    title: "Configurações da conta",
    description: "Preferências demonstrativas. Alterações não são armazenadas em uma conta.",
    kind: "settings",
    eyebrow: "Área do cliente",
    fields: [
      { name: "displayName", label: "Nome de exibição", kind: "text", maxLength: 100 },
      { name: "email", label: "Email", kind: "email" },
      { name: "notifications", label: "Preferência de avisos", kind: "select", options: ["Avisos importantes", "Todos os avisos", "Não receber avisos demonstrativos"] }
    ],
    submitLabel: "Salvar preferências"
  },
  {
    id: "P01",
    path: "/profissional/cadastro",
    area: "professional",
    title: "Comece seu perfil profissional",
    description: "Prepare as informações que ajudarão clientes a entender seus serviços.",
    kind: "auth",
    eyebrow: "Cadastro profissional",
    fields: [
      { name: "businessName", label: "Nome profissional", kind: "text", required: true, minLength: 2, maxLength: 140 },
      { name: "email", label: "Email", kind: "email", required: true },
      { name: "phone", label: "Celular", kind: "tel", required: true, minLength: 10 },
      { name: "password", label: "Senha", kind: "password", required: true, minLength: 8 },
      { name: "terms", label: "Confirmo que li as informações de demonstração", kind: "select", required: true, options: ["Sim"] }
    ],
    submitLabel: "Preparar perfil",
    links: [{ label: "Já tenho acesso", href: "/profissional/entrar" }]
  },
  {
    id: "P02",
    path: "/profissional/entrar",
    area: "professional",
    title: "Acesse seu espaço profissional",
    description: "O acesso abaixo é demonstrativo e não autentica uma conta.",
    kind: "auth",
    eyebrow: "Profissional",
    fields: [
      { name: "email", label: "Email", kind: "email", required: true },
      { name: "password", label: "Senha", kind: "password", required: true }
    ],
    submitLabel: "Validar formulário",
    links: [{ label: "Criar perfil", href: "/profissional/cadastro" }]
  },
  {
    id: "P03",
    path: "/profissional/perfil",
    area: "professional",
    title: "Seu perfil profissional",
    description: "Revise a apresentação pública e mantenha informações claras.",
    kind: "profile",
    eyebrow: "Perfil",
    fields: [
      { name: "businessName", label: "Nome profissional", kind: "text", required: true, maxLength: 140 },
      { name: "bio", label: "Apresentação", kind: "textarea", maxLength: 1200 }
    ],
    submitLabel: "Salvar rascunho",
    records: [
      { title: "Apresentação", subtitle: "Explique sua experiência sem incluir dados pessoais.", status: "Rascunho" },
      { title: "Verificação", subtitle: "Nenhum documento foi enviado.", status: "Não verificado" }
    ]
  },
  {
    id: "P04",
    path: "/profissional/especialidades",
    area: "professional",
    title: "Escolha suas especialidades",
    description: "Selecione serviços que você realmente oferece.",
    kind: "form",
    eyebrow: "Configuração profissional",
    fields: [{ name: "specialties", label: "Especialidades", kind: "select", required: true, options: ["Instalação elétrica", "Reparo hidráulico", "Pintura", "Montagem de móveis", "Suporte de informática"] }],
    submitLabel: "Salvar seleção",
    records: [
      { title: "Casa e reparos", subtitle: "Instalação elétrica · Pintura · Reparos", status: "Categorias de exemplo" },
      { title: "Tecnologia", subtitle: "Suporte de informática", status: "Categoria de exemplo" }
    ]
  },
  {
    id: "P05",
    path: "/profissional/area",
    area: "professional",
    title: "Defina sua área de atendimento",
    description: "Indique uma cidade e um raio aproximado. A localização precisa não é exibida publicamente.",
    kind: "form",
    eyebrow: "Configuração profissional",
    fields: [
      { name: "city", label: "Cidade", kind: "text", required: true, minLength: 2 },
      { name: "state", label: "Estado", kind: "select", required: true, options: ["SP", "RJ", "MG", "PR", "RS", "Outro"] },
      { name: "radius", label: "Raio aproximado (km)", kind: "number", required: true, hint: "Demonstração: até 500 km." }
    ],
    submitLabel: "Salvar área"
  },
  {
    id: "P06",
    path: "/profissional/portfolio",
    area: "professional",
    title: "Seu portfólio",
    description: "Adicione imagens demonstrativas com autorização para divulgação.",
    kind: "form",
    eyebrow: "Perfil profissional",
    fields: [{ name: "portfolio", label: "Imagens do portfólio", kind: "file", accept: "image/jpeg,image/png,image/webp", hint: "JPG, PNG ou WEBP; até 8 MB por arquivo." }],
    submitLabel: "Guardar seleção"
  },
  {
    id: "P07",
    path: "/profissional",
    area: "professional",
    title: "Visão geral",
    description: "Resumo fictício para explorar a experiência do profissional.",
    kind: "dashboard",
    eyebrow: "Espaço profissional",
    metrics: [
      { label: "Oportunidades", value: "3", note: "Dados de demonstração" },
      { label: "Créditos", value: "0", note: "Saldo fictício; sem compra" },
      { label: "Perfil", value: "Em edição", note: "Nenhum perfil publicado" }
    ],
    records: [
      { title: "Instalação em residência", subtitle: "Região central · prazo flexível", status: "Oportunidade fictícia" },
      { title: "Montagem de móveis", subtitle: "Região norte · serviço pontual", status: "Oportunidade fictícia" }
    ]
  },
  {
    id: "P08",
    path: "/profissional/oportunidades",
    area: "professional",
    title: "Oportunidades para avaliar",
    description: "Prévia demonstrativa sem nome, contato ou endereço preciso do cliente.",
    kind: "collection",
    eyebrow: "Oportunidades",
    records: [
      { title: "Ajuste em instalação elétrica", subtitle: "São Paulo, SP · região aproximada", status: "Prévia fictícia", meta: "Prazo: próximos dias · 4 créditos demonstrativos" },
      { title: "Reparo hidráulico", subtitle: "Osasco, SP · região aproximada", status: "Prévia fictícia", meta: "Prazo: a combinar · 3 créditos demonstrativos" }
    ],
    links: [{ label: "Ver detalhes de exemplo", href: "/profissional/oportunidades/op-demo" }]
  },
  {
    id: "P09",
    path: "/profissional/oportunidades/op-demo",
    area: "professional",
    title: "Detalhes da oportunidade",
    description: "Conteúdo fictício com dados de contato protegidos.",
    kind: "detail",
    eyebrow: "Oportunidade · demonstração",
    records: [
      { title: "Serviço", subtitle: "Ajuste de instalação elétrica", status: "Exemplo" },
      { title: "Região", subtitle: "São Paulo, SP · distância aproximada", status: "Sem endereço exato" },
      { title: "Contato", subtitle: "Disponível apenas após fluxo real autorizado", status: "Protegido" }
    ],
    links: [{ label: "Ver desbloqueio demonstrativo", href: "/profissional/oportunidades/op-demo/desbloquear" }]
  },
  {
    id: "P10",
    path: "/profissional/oportunidades/op-demo/desbloquear",
    area: "professional",
    title: "Revisar desbloqueio de contato",
    description: "Nenhum crédito será debitado e nenhum contato será revelado nesta demonstração.",
    kind: "detail",
    eyebrow: "Confirmação demonstrativa",
    records: [
      { title: "Custo demonstrativo", subtitle: "4 créditos ilustrativos", status: "Sem cobrança" },
      { title: "Antes de continuar", subtitle: "O sistema real verificará saldo e disponibilidade no servidor.", status: "Backend pendente" }
    ],
    links: [{ label: "Voltar à oportunidade", href: "/profissional/oportunidades/op-demo" }]
  },
  {
    id: "P11",
    path: "/profissional/oportunidades/op-demo/proposta",
    area: "professional",
    title: "Prepare uma proposta",
    description: "Este formulário não envia valores a clientes nem cria compromisso comercial.",
    kind: "form",
    eyebrow: "Proposta demonstrativa",
    fields: [
      { name: "amount", label: "Valor estimado (R$)", kind: "number", minLength: 1, hint: "O valor é apenas local; nenhuma cobrança será iniciada." },
      { name: "scope", label: "O que está incluído?", kind: "textarea", required: true, minLength: 10, maxLength: 1200 }
    ],
    submitLabel: "Validar proposta"
  },
  {
    id: "P12",
    path: "/profissional/conversas/demo",
    area: "professional",
    title: "Conversa de demonstração",
    description: "Mensagens permanecem no navegador e não são entregues a outra pessoa.",
    kind: "chat",
    eyebrow: "Chat · demonstração",
    records: [
      { title: "Cliente demonstrativo", subtitle: "Você consegue confirmar a descrição do serviço?", status: "Mensagem fictícia", meta: "Hoje · 09:40" }
    ]
  },
  {
    id: "P13",
    path: "/profissional/creditos",
    area: "professional",
    title: "Carteira de créditos",
    description: "Saldo e pacotes são apenas demonstrativos. Nenhuma compra ou débito é possível.",
    kind: "wallet",
    eyebrow: "Créditos",
    metrics: [{ label: "Saldo de demonstração", value: "0", note: "Não representa saldo real" }],
    records: [
      { title: "Pacotes", subtitle: "Condições comerciais ainda não definidas", status: "Indisponível" }
    ],
    links: [
      { label: "Ver compra demonstrativa", href: "/profissional/creditos/comprar" },
      { label: "Histórico de demonstração", href: "/profissional/creditos/extrato" }
    ]
  },
  {
    id: "P14",
    path: "/profissional/creditos/comprar",
    area: "professional",
    title: "Pacotes de créditos",
    description: "A compra está desativada. Preços e regras dependem de decisão comercial e integração futura.",
    kind: "wallet",
    eyebrow: "Sem pagamentos nesta etapa",
    records: [
      { title: "Pacote inicial", subtitle: "Exemplo de apresentação; sem preço definido", status: "Não disponível" },
      { title: "Pacote avançado", subtitle: "Exemplo de apresentação; sem preço definido", status: "Não disponível" }
    ],
    links: [{ label: "Voltar à carteira", href: "/profissional/creditos" }]
  },
  {
    id: "P15",
    path: "/profissional/creditos/extrato",
    area: "professional",
    title: "Histórico de créditos",
    description: "Nenhuma transação real existe nesta demonstração.",
    kind: "table",
    eyebrow: "Extrato demonstrativo",
    records: [
      { title: "Ajuste de saldo", subtitle: "Linha fictícia para demonstrar a tabela", status: "Exemplo", meta: "Sem valor financeiro" }
    ],
    emptyTitle: "Sem movimentações reais",
    emptyDescription: "O extrato será preenchido quando houver integração autorizada."
  },
  {
    id: "P16",
    path: "/profissional/avaliacoes",
    area: "professional",
    title: "Avaliações recebidas",
    description: "Avaliações apresentadas nesta página são apenas estruturas de exemplo.",
    kind: "collection",
    eyebrow: "Reputação",
    records: [
      { title: "Ainda não há avaliações", subtitle: "Avaliações reais aparecem depois de um serviço concluído e validado.", status: "Sem avaliações" }
    ],
    emptyTitle: "Sua reputação começa com experiências reais",
    emptyDescription: "Não exibimos notas ou comentários inventados."
  },
  {
    id: "P17",
    path: "/profissional/configuracoes",
    area: "professional",
    title: "Configurações profissionais",
    description: "Preferências locais de demonstração; sem alterações persistentes.",
    kind: "settings",
    eyebrow: "Conta profissional",
    fields: [
      { name: "businessName", label: "Nome profissional", kind: "text", maxLength: 140 },
      { name: "email", label: "Email de contato", kind: "email" },
      { name: "alerts", label: "Notificações", kind: "select", options: ["Oportunidades e mensagens", "Somente mensagens", "Pausar avisos demonstrativos"] }
    ],
    submitLabel: "Salvar preferências"
  },
  {
    id: "A01",
    path: "/admin",
    area: "admin",
    title: "Painel de operação",
    description: "Indicadores e filas são dados fictícios; esta interface não possui autenticação administrativa.",
    kind: "dashboard",
    eyebrow: "Administração demonstrativa",
    metrics: [
      { label: "Contas de exemplo", value: "12", note: "Valor fictício" },
      { label: "Solicitações", value: "4", note: "Valor fictício" },
      { label: "Revisões pendentes", value: "2", note: "Valor fictício" }
    ],
    records: [
      { title: "Revisar categoria de serviço", subtitle: "Amostra de fila administrativa", status: "Demonstração" },
      { title: "Revisar denúncia fictícia", subtitle: "Nenhuma ação será executada", status: "Demonstração" }
    ]
  },
  {
    id: "A02",
    path: "/admin/clientes",
    area: "admin",
    title: "Gestão de clientes",
    description: "Registros sintéticos e campos minimizados para demonstrar a listagem.",
    kind: "table",
    eyebrow: "Administração · clientes",
    records: [
      { title: "Conta de demonstração 001", subtitle: "Identificador fictício", status: "Ativa", meta: "Sem email ou telefone" },
      { title: "Conta de demonstração 002", subtitle: "Identificador fictício", status: "Pendente", meta: "Sem PII" }
    ]
  },
  {
    id: "A03",
    path: "/admin/profissionais",
    area: "admin",
    title: "Gestão de profissionais",
    description: "Estado e verificação são exemplos; não há documentos ou contas reais.",
    kind: "table",
    eyebrow: "Administração · profissionais",
    records: [
      { title: "Perfil profissional 001", subtitle: "Registro fictício", status: "Em análise", meta: "Sem documento anexado" },
      { title: "Perfil profissional 002", subtitle: "Registro fictício", status: "Ativo", meta: "Verificação não realizada" }
    ]
  },
  {
    id: "A04",
    path: "/admin/solicitacoes",
    area: "admin",
    title: "Gestão de solicitações",
    description: "Pedidos ilustrativos sem localização exata ou dados de contato.",
    kind: "table",
    eyebrow: "Administração · solicitações",
    records: [
      { title: "Reparo residencial", subtitle: "Cidade de exemplo · detalhes redigidos", status: "Rascunho" },
      { title: "Instalação de equipamento", subtitle: "Cidade de exemplo · detalhes redigidos", status: "Em andamento" }
    ]
  },
  {
    id: "A05",
    path: "/admin/categorias",
    area: "admin",
    title: "Categorias e especialidades",
    description: "Gerencie a taxonomia de demonstração sem persistir alterações.",
    kind: "table",
    eyebrow: "Administração · catálogo",
    records: [
      { title: "Casa e reparos", subtitle: "Grupo de exemplo", status: "Ativa" },
      { title: "Aulas", subtitle: "Grupo de exemplo", status: "Ativa" },
      { title: "Tecnologia", subtitle: "Grupo de exemplo", status: "Rascunho" }
    ],
    fields: [{ name: "categoryName", label: "Nome da categoria", kind: "text", maxLength: 100 }],
    submitLabel: "Adicionar rascunho local"
  },
  {
    id: "A06",
    path: "/admin/creditos",
    area: "admin",
    title: "Configuração de créditos",
    description: "Preços, validade e regras comerciais não foram definidos e não podem ser publicados.",
    kind: "table",
    eyebrow: "Administração · sem venda",
    records: [
      { title: "Pacotes", subtitle: "Aguardando política comercial aprovada", status: "Não configurados" },
      { title: "Regras de custo", subtitle: "Aguardando definição e auditoria no backend", status: "Não ativas" }
    ]
  },
  {
    id: "A07",
    path: "/admin/transacoes",
    area: "admin",
    title: "Transações de demonstração",
    description: "Ledger não conectado. Nenhum lançamento pode ser criado ou alterado nesta tela.",
    kind: "table",
    eyebrow: "Administração · créditos",
    records: [
      { title: "Sem lançamentos reais", subtitle: "A estrutura abaixo é ilustrativa", status: "Vazio" }
    ]
  },
  {
    id: "A08",
    path: "/admin/pagamentos",
    area: "admin",
    title: "Pagamentos",
    description: "Não há gateway conectado, checkout ou processamento real.",
    kind: "table",
    eyebrow: "Administração · pagamentos",
    records: [
      { title: "Nenhum pagamento", subtitle: "Eventos só serão confirmados após integração e validação no servidor.", status: "Sem dados" }
    ]
  },
  {
    id: "A09",
    path: "/admin/denuncias",
    area: "admin",
    title: "Fila de denúncias",
    description: "Amostra sem nomes, mensagens ou denúncias reais.",
    kind: "table",
    eyebrow: "Administração · segurança",
    records: [
      { title: "Nenhuma denúncia real", subtitle: "Os casos precisam de autorização e trilha de auditoria.", status: "Fila vazia" }
    ]
  },
  {
    id: "A10",
    path: "/admin/avaliacoes",
    area: "admin",
    title: "Moderação de avaliações",
    description: "Nenhum comentário de usuário real está armazenado nesta demonstração.",
    kind: "table",
    eyebrow: "Administração · reputação",
    records: [
      { title: "Fila vazia", subtitle: "Avaliações reais exigirão critérios e processo de contestação.", status: "Sem pendências" }
    ]
  },
  {
    id: "A11",
    path: "/admin/relatorios",
    area: "admin",
    title: "Relatórios operacionais",
    description: "Visão ilustrativa sem métricas de negócio reais.",
    kind: "dashboard",
    eyebrow: "Administração · relatórios",
    metrics: [
      { label: "Período", value: "Exemplo", note: "Nenhuma métrica real" },
      { label: "Pedidos", value: "—", note: "Sem integração" },
      { label: "Pagamentos", value: "—", note: "Sem integração" }
    ],
    records: [{ title: "Relatórios indisponíveis", subtitle: "Conectar somente após revisão de acesso e privacidade.", status: "Demonstração" }]
  },
  {
    id: "A12",
    path: "/admin/configuracoes",
    area: "admin",
    title: "Configurações administrativas",
    description: "Esta tela não concede ou altera permissões; acesso real requer autenticação e autorização no servidor.",
    kind: "settings",
    eyebrow: "Administração demonstrativa",
    fields: [
      { name: "supportEmail", label: "Email de suporte", kind: "email" },
      { name: "locale", label: "Idioma da interface", kind: "select", options: ["Português (Brasil)"] }
    ],
    submitLabel: "Validar alterações"
  }
];

export const customerNavigation = customerLinks;
export const professionalNavigation = professionalLinks;
export const adminNavigation = adminLinks;

export function getScreen(path: string): ScreenDefinition | undefined {
  const normalizedPath = path === "/" ? "/" : path.replace(/\/+$/, "");
  return screens.find((screen) => screen.path === normalizedPath);
}

export function getStaticScreenParams(): { segments: string[] }[] {
  return screens
    .filter((screen) => screen.path !== "/")
    .map((screen) => ({ segments: screen.path.split("/").filter(Boolean) }));
}
