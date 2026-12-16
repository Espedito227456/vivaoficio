"use client";

import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  Check,
  Clock3,
  CreditCard,
  FileImage,
  House,
  Laptop,
  MapPin,
  MessageCircle,
  Palette,
  PartyPopper,
  Search,
  ShieldCheck,
  Star,
  Wrench
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useRequestDraft } from "@/components/providers/request-draft-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ActionLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { AppShell } from "@/components/layout/app-shell";
import type { DemoRecord, ScreenDefinition } from "@/lib/screens";
import { validateFields } from "@/lib/validation";

const serviceCategories = [
  { title: "Casa e reparos", summary: "Instalações, manutenção e melhorias", icon: House },
  { title: "Aulas", summary: "Aprendizado para diferentes objetivos", icon: BookOpen },
  { title: "Tecnologia", summary: "Suporte e projetos digitais", icon: Laptop },
  { title: "Eventos", summary: "Organização, música e fotografia", icon: PartyPopper },
  { title: "Design", summary: "Identidade, conteúdo e criação", icon: Palette },
  { title: "Serviços locais", summary: "Conheça opções na sua região", icon: Wrench }
];

function statusTone(status: string): "neutral" | "success" | "warning" | "danger" | "info" {
  const normalized = status.toLocaleLowerCase("pt-BR");
  if (normalized.includes("conclu") || normalized.includes("ativa") || normalized.includes("verificad")) return "success";
  if (normalized.includes("pendente") || normalized.includes("aguard") || normalized.includes("rascunho") || normalized.includes("análise") || normalized.includes("protegid")) return "warning";
  if (normalized.includes("cancel") || normalized.includes("falha") || normalized.includes("rejeitad")) return "danger";
  if (normalized.includes("exemplo") || normalized.includes("demonstr")) return "info";
  return "neutral";
}

function RecordCard({
  record,
  href,
  actionLabel = "Ver detalhes"
}: {
  record: DemoRecord;
  href?: string;
  actionLabel?: string;
}) {
  return (
    <Card className="flex h-full flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-base font-semibold leading-6 text-text">{record.title}</h3>
        <Badge tone={statusTone(record.status)}>{record.status}</Badge>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted">{record.subtitle}</p>
      {record.meta ? <p className="mt-2 text-xs leading-5 text-muted">{record.meta}</p> : null}
      {href ? (
        <div className="mt-auto pt-5">
          <ActionLink className="w-full sm:w-auto" href={href} variant="outline">
            {actionLabel} <ArrowRight aria-hidden="true" className="size-4" />
          </ActionLink>
        </div>
      ) : null}
    </Card>
  );
}

function RecordTarget(screen: ScreenDefinition, index: number) {
  if (screen.id === "C05") return { href: "/pedido/novo", label: "Escolher" };
  if (screen.id === "C12") return { href: index === 0 ? "/profissionais/marina-alves" : "/cliente/comparar", label: "Conhecer perfil" };
  if (screen.id === "C16") return { href: "/cliente/pedidos/demo", label: "Acompanhar" };
  if (screen.id === "P08") return { href: "/profissional/oportunidades/op-demo", label: "Ver prévia" };
  if (screen.id === "P16") return undefined;
  return undefined;
}

function LinkActions({ screen }: { screen: ScreenDefinition }) {
  if (!screen.links?.length) return null;

  return (
    <div className="flex flex-wrap gap-3">
      {screen.links.map((link, index) => (
        <ActionLink href={link.href} key={link.href} variant={index === 0 ? "primary" : "outline"}>
          {link.label} <ArrowUpRight aria-hidden="true" className="size-4" />
        </ActionLink>
      ))}
    </div>
  );
}

function HomeContent() {
  const [query, setQuery] = useState("");
  const filteredCategories = useMemo(
    () => serviceCategories.filter((category) => `${category.title} ${category.summary}`.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))),
    [query]
  );

  return (
    <div className="space-y-12">
      <section className="grid items-center gap-8 rounded-xl bg-surface px-5 py-8 shadow-card sm:px-8 sm:py-12 lg:grid-cols-[1.1fr_.9fr] lg:gap-12">
        <div>
          <Badge tone="success">Um marketplace feito para escolhas claras</Badge>
          <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-text sm:text-5xl">
            Encontre quem pode cuidar do que você precisa.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted">
            Descreva seu serviço, organize os detalhes e conheça profissionais com experiência na sua região.
          </p>
          <div className="mt-7 flex flex-col gap-3 rounded-lg border border-border bg-bg p-2 sm:flex-row sm:items-center">
            <label className="sr-only" htmlFor="home-service-search">Buscar uma categoria de serviço</label>
            <span aria-hidden="true" className="hidden pl-2 text-muted sm:block"><Search className="size-5" /></span>
            <input
              className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-surface px-3 text-sm text-text outline-none focus:border-accent focus:ring-2 focus:ring-focus"
              id="home-service-search"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ex.: instalação, aula, design"
              value={query}
            />
            <ActionLink className="w-full sm:w-auto" href="/servicos">
              Explorar serviços <ArrowRight aria-hidden="true" className="size-4" />
            </ActionLink>
          </div>
          {query ? <p aria-live="polite" className="mt-2 text-xs text-muted">{filteredCategories.length} categorias correspondem à busca.</p> : null}
        </div>
        <Card className="bg-surface-muted shadow-none">
          <div className="flex size-12 items-center justify-center rounded-lg bg-accent text-on-accent">
            <ShieldCheck aria-hidden="true" className="size-6" />
          </div>
          <h2 className="mt-5 text-xl font-bold text-text">Informação para decidir melhor</h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Compare escopo, experiência e avaliações disponíveis. Verificações e avaliações serão explicadas com transparência.
          </p>
          <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-accent">
            <Check aria-hidden="true" className="size-4" /> Sem promessas absolutas ou avaliações inventadas
          </div>
        </Card>
      </section>

      <section aria-labelledby="categories-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-accent">Encontre por especialidade</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-text" id="categories-title">Serviços para o dia a dia</h2>
          </div>
          <ActionLink href="/servicos" variant="ghost">Ver todas as categorias</ActionLink>
        </div>
        {filteredCategories.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCategories.map(({ title, summary, icon: Icon }) => (
              <Link className="group rounded-lg border border-border bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" href="/servicos" key={title}>
                <span className="grid size-11 place-items-center rounded-md bg-surface-muted text-accent">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold text-text group-hover:text-accent">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{summary}</p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-surface p-6">
            <p className="font-semibold text-text">Nenhuma categoria encontrada</p>
            <p className="mt-2 text-sm text-muted">Tente outra palavra ou veja o catálogo completo.</p>
            <button className="mt-4 min-h-11 rounded-md px-3 text-sm font-semibold text-accent hover:bg-surface-muted" onClick={() => setQuery("")} type="button">Limpar busca</button>
          </div>
        )}
      </section>

      <section className="grid gap-4 rounded-xl bg-accent p-6 text-on-accent sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
        <div>
          <h2 className="text-xl font-bold">Você oferece serviços?</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-on-accent">Apresente suas especialidades e conheça uma área profissional demonstrativa.</p>
        </div>
        <ActionLink className="w-full bg-surface text-accent hover:bg-surface-muted sm:w-auto" href="/profissional/cadastro" variant="outline">
          Conhecer área profissional <ArrowRight aria-hidden="true" className="size-4" />
        </ActionLink>
      </section>
    </div>
  );
}

function ScreenForm({
  screen,
  values,
  errors,
  onChange,
  onSubmit,
  selectedFiles,
  onFilesChange,
  isSubmitting
}: {
  screen: ScreenDefinition;
  values: Record<string, string>;
  errors: Record<string, string>;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  selectedFiles: string[];
  onFilesChange: (event: ChangeEvent<HTMLInputElement>) => void;
  isSubmitting: boolean;
}) {
  const fields = screen.fields ?? [];
  const formId = `form-${screen.id.toLocaleLowerCase()}`;

  return (
    <Card className="mx-auto max-w-3xl">
      {screen.kind === "wizard" ? (
        <div aria-label={screen.eyebrow} className="mb-6 flex flex-wrap items-center gap-3 text-sm font-semibold text-accent">
          <span className="grid size-9 place-items-center rounded-full bg-surface-muted"><Clock3 aria-hidden="true" className="size-4" /></span>
          <span>{screen.eyebrow}</span>
        </div>
      ) : null}
      <form className="space-y-5" id={formId} method="post" noValidate onSubmit={onSubmit}>
        {errors.form ? <Alert role="alert" tone="danger">{errors.form}</Alert> : null}
        {fields.map((field) => field.kind === "file" ? (
          <div className="grid gap-2" key={field.name}>
            <label className="text-sm font-semibold text-text" htmlFor={`field-${field.name}`}>{field.label}</label>
            <div className="rounded-lg border border-dashed border-input bg-bg p-5">
              <FileImage aria-hidden="true" className="mb-3 size-6 text-accent" />
              <input
                accept={field.accept}
                className="block min-h-11 w-full text-sm text-text file:mr-3 file:min-h-10 file:rounded-md file:border-0 file:bg-accent file:px-3 file:font-semibold file:text-on-accent"
                id={`field-${field.name}`}
                multiple
                onChange={onFilesChange}
                type="file"
              />
              <p className="mt-2 text-xs leading-5 text-muted">{field.hint}</p>
            </div>
            {selectedFiles.length ? (
              <ul aria-label="Arquivos selecionados nesta demonstração" className="space-y-2">
                {selectedFiles.map((name) => <li className="flex items-center justify-between gap-3 rounded-md bg-surface-muted px-3 py-2 text-sm" key={name}><span className="break-all">{name}</span><Check aria-label="Selecionado" className="size-4 shrink-0 text-success" /></li>)}
              </ul>
            ) : null}
          </div>
        ) : (
          <Field
            error={errors[field.name]}
            field={field}
            key={field.name}
            onChange={onChange}
            value={values[field.name] ?? ""}
          />
        ))}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center">
          <Button className="w-full sm:w-auto" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Validando…" : screen.submitLabel ?? "Validar formulário"}
          </Button>
          {screen.kind === "auth" ? <p className="text-xs leading-5 text-muted">A autenticação é feita pelo servidor; cadastros exigem confirmação de email.</p> : null}
        </div>
      </form>
      {screen.kind === "wizard" && screen.id === "C08" ? (
        <p className="mt-4 text-xs leading-5 text-muted">Você pode seguir sem selecionar fotos.</p>
      ) : null}
    </Card>
  );
}

function TableView({ screen, records, onDemoAction }: { screen: ScreenDefinition; records: DemoRecord[]; onDemoAction: (action: string) => void }) {
  const filtered = records;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
        <div>
          <h2 className="font-semibold text-text">Registros ilustrativos</h2>
          <p className="mt-1 text-xs text-muted">Conteúdo demonstrativo, sem dados pessoais reais.</p>
        </div>
        <Button onClick={() => onDemoAction("Ação administrativa")} type="button" variant="outline">Ação de demonstração</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
          <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
            <tr><th className="px-5 py-3 font-semibold" scope="col">Item</th><th className="px-5 py-3 font-semibold" scope="col">Contexto</th><th className="px-5 py-3 font-semibold" scope="col">Estado</th><th className="px-5 py-3 font-semibold" scope="col"><span className="sr-only">Ações</span></th></tr>
          </thead>
          <tbody>
            {filtered.map((record, index) => (
              <tr className="border-t border-border align-top" key={`${record.title}-${index}`}>
                <th className="px-5 py-4 font-semibold text-text" scope="row">{record.title}</th>
                <td className="px-5 py-4 text-muted">{record.subtitle}</td>
                <td className="px-5 py-4"><Badge tone={statusTone(record.status)}>{record.status}</Badge></td>
                <td className="px-5 py-4 text-right"><button className="min-h-10 rounded-md px-3 font-semibold text-accent hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus" onClick={() => onDemoAction(`A visualização de ${record.title}`)} type="button">Ver</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {screen.id.startsWith("A") ? <p className="border-t border-border px-5 py-3 text-xs leading-5 text-muted">Ações administrativas reais não estão habilitadas; esta área não possui controle de acesso.</p> : null}
    </Card>
  );
}

function DashboardView({ screen, records, onDemoAction }: { screen: ScreenDefinition; records: DemoRecord[]; onDemoAction: (action: string) => void }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(screen.metrics ?? []).map((metric) => (
          <Card className="p-5" key={metric.label}>
            <p className="text-sm font-medium text-muted">{metric.label}</p>
            <p className="mt-3 text-2xl font-bold text-text">{metric.value}</p>
            <p className="mt-2 text-xs text-muted">{metric.note}</p>
          </Card>
        ))}
      </div>
      <Card>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-lg font-semibold text-text">Atividade de exemplo</h2><p className="mt-1 text-sm text-muted">Itens fictícios para testar navegação.</p></div>
          {screen.area === "admin" ? <Badge tone="warning">Sem autenticação</Badge> : <Badge tone="info">Dados de demonstração</Badge>}
        </div>
        <div className="grid gap-3">
          {records.map((record, index) => <RecordCard key={`${record.title}-${index}`} record={record} href={screen.area === "admin" ? "/admin/solicitacoes" : "/profissional/oportunidades/op-demo"} />)}
        </div>
        <button className="mt-5 min-h-11 rounded-md px-3 text-sm font-semibold text-accent hover:bg-surface-muted" onClick={() => onDemoAction("Atualização")} type="button">Atualizar demonstração</button>
      </Card>
    </div>
  );
}

function ScreenBody({
  screen,
  onDemoAction,
  records
}: {
  screen: ScreenDefinition;
  onDemoAction: (action: string) => void;
  records: DemoRecord[];
}) {
  if (screen.kind === "home") return <HomeContent />;

  if (screen.kind === "auth" || screen.kind === "form" || screen.kind === "wizard" || screen.kind === "settings" || screen.kind === "review") {
    return null;
  }

  if (screen.kind === "dashboard") return <DashboardView onDemoAction={onDemoAction} records={records} screen={screen} />;

  if (screen.kind === "chat") {
    return <ChatView onDemoAction={onDemoAction} records={records} />;
  }

  if (screen.kind === "wallet") {
    return (
      <div className="space-y-6">
        {screen.metrics?.length ? <DashboardView onDemoAction={onDemoAction} records={records} screen={screen} /> : null}
        {records.length ? <div className="grid gap-4 md:grid-cols-2">{records.map((record, index) => <RecordCard key={`${record.title}-${index}`} record={record} />)}</div> : null}
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="font-semibold text-text">Nenhuma operação financeira está conectada</h2><p className="mt-2 text-sm text-muted">Créditos, preços e checkout permanecem desativados nesta etapa.</p></div>
          <Button onClick={() => onDemoAction("Compra de créditos")} type="button" variant="outline"><CreditCard aria-hidden="true" className="size-4" /> Verificar disponibilidade</Button>
        </Card>
      </div>
    );
  }

  if (screen.kind === "table") {
    return <TableView onDemoAction={onDemoAction} records={records} screen={screen} />;
  }

  if (screen.kind === "comparison") {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {records.map((record, index) => (
          <Card className="space-y-4" key={`${record.title}-${index}`}>
            <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold text-text">{record.title}</h2><Badge tone="info">Fictício</Badge></div>
            <p className="text-sm text-muted">{record.subtitle}</p>
            <dl className="space-y-3 border-t border-border pt-4 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">Proposta</dt><dd className="font-medium text-text">Não informada</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Avaliações reais</dt><dd className="font-medium text-text">Nenhuma</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Verificação</dt><dd className="font-medium text-text">Não realizada</dd></div>
            </dl>
            <ActionLink className="w-full" href={index === 0 ? "/profissionais/marina-alves" : "/conversas/demo"} variant="outline">Abrir exemplo</ActionLink>
          </Card>
        ))}
      </div>
    );
  }

  if (screen.kind === "profile") {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(16rem,.7fr)]">
        <div className="space-y-4">
          {records.map((record, index) => <RecordCard key={`${record.title}-${index}`} record={record} />)}
        </div>
        <Card className="h-fit bg-surface-muted shadow-none">
          <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-full bg-accent text-on-accent"><BriefcaseBusiness aria-hidden="true" className="size-5" /></span><div><h2 className="font-semibold text-text">Perfil demonstrativo</h2><p className="text-xs text-muted">Sem dados de usuário real</p></div></div>
          <div className="mt-5 flex items-center gap-2 text-sm text-muted"><MapPin aria-hidden="true" className="size-4" /> Região aproximada, sem endereço</div>
          <div className="mt-3 flex items-center gap-2 text-sm text-muted"><Star aria-hidden="true" className="size-4" /> Nenhuma avaliação real</div>
          <button className="mt-5 min-h-11 w-full rounded-md border border-border-input bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-muted" onClick={() => onDemoAction("Contato")} type="button">Solicitar contato (indisponível)</button>
        </Card>
      </div>
    );
  }

  if (screen.kind === "detail") {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          {records.map((record, index) => <RecordCard key={`${record.title}-${index}`} record={record} />)}
        </div>
        {screen.id === "P10" ? (
          <Card className="border-warning bg-warning-surface">
            <h2 className="font-semibold text-text">Confirmação apenas visual</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Não haverá débito, liberação de contato ou atualização de oportunidade.</p>
            <Button className="mt-4" onClick={() => onDemoAction("Desbloqueio")} type="button" variant="outline">Testar confirmação desativada</Button>
          </Card>
        ) : null}
        {screen.id === "C10" ? <DemoRequestSummary /> : null}
      </div>
    );
  }

  if (screen.kind === "collection") {
    return <CollectionView onDemoAction={onDemoAction} records={records} screen={screen} />;
  }

  return (
    <EmptyState
      description={screen.emptyDescription ?? "Esta área será conectada a dados autorizados na etapa de backend."}
      title={screen.emptyTitle ?? "Ainda não há informações"}
    />
  );
}

function DemoRequestSummary() {
  return (
    <Card className="bg-surface-muted shadow-none">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success-surface text-success"><Check aria-hidden="true" className="size-5" /></span>
        <div><h2 className="font-semibold text-text">Nenhum pedido foi publicado</h2><p className="mt-2 text-sm leading-6 text-muted">Esta confirmação demonstra apenas a interface. O backend deverá validar a conta, salvar o pedido e informar o resultado real.</p></div>
      </div>
    </Card>
  );
}

function CollectionView({
  screen,
  records,
  onDemoAction
}: {
  screen: ScreenDefinition;
  records: DemoRecord[];
  onDemoAction: (action: string) => void;
}) {
  const [query, setQuery] = useState("");
  const filteredRecords = records.filter((record) =>
    `${record.title} ${record.subtitle} ${record.status}`.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <label className="grid gap-2 text-sm font-semibold text-text" htmlFor={`search-${screen.id}`}>Filtrar esta lista</label>
          <div className="relative mt-2">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input className="min-h-11 w-full rounded-md border border-input bg-surface pl-9 pr-3 text-sm text-text outline-none focus:border-accent focus:ring-2 focus:ring-focus" id={`search-${screen.id}`} onChange={(event) => setQuery(event.target.value)} placeholder="Digite para filtrar" value={query} />
          </div>
        </div>
        {screen.id === "P08" ? <Button onClick={() => onDemoAction("Filtros")} type="button" variant="outline">Filtros demonstrativos</Button> : null}
      </div>
      {filteredRecords.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredRecords.map((record, index) => {
            const target = RecordTarget(screen, index);
            return <RecordCard actionLabel={target?.label} href={target?.href} key={`${record.title}-${index}`} record={record} />;
          })}
        </div>
      ) : (
        <EmptyState
          action={<button className="min-h-11 rounded-md px-3 font-semibold text-accent hover:bg-surface-muted" onClick={() => setQuery("")} type="button">Limpar filtro</button>}
          description={screen.emptyDescription ?? "Revise os termos ou limpe a busca para ver os exemplos disponíveis."}
          title={screen.emptyTitle ?? "Nenhum resultado encontrado"}
        />
      )}
      {screen.id === "C17" ? <Button onClick={() => onDemoAction("Avaliação")} type="button" variant="outline">Enviar avaliação demonstrativa</Button> : null}
      {screen.id === "P16" ? <Alert>Não exibimos notas ou comentários de pessoas reais na demonstração.</Alert> : null}
    </div>
  );
}

function ChatView({ records, onDemoAction }: { records: DemoRecord[]; onDemoAction: (action: string) => void }) {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState(records);
  const [feedback, setFeedback] = useState("");

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = message.trim();
    if (!value) {
      setFeedback("Digite uma mensagem antes de adicionar à demonstração.");
      return;
    }
    setMessages((current) => [...current, {
      title: "Você · demonstração",
      subtitle: value,
      status: "Local",
      meta: "Não enviada"
    }]);
    setMessage("");
    setFeedback("Mensagem adicionada somente a esta página; nada foi enviado.");
  }

  return (
    <Card className="mx-auto flex min-h-[30rem] max-w-4xl flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
        <div><h2 className="font-semibold text-text">Atendimento demonstrativo</h2><p className="mt-1 text-xs text-muted">Nenhuma outra pessoa participa desta conversa.</p></div>
        <Button onClick={() => onDemoAction("Denúncia")} type="button" variant="outline">Denunciar (demo)</Button>
      </div>
      <div aria-label="Mensagens de demonstração" className="flex-1 space-y-3 py-5" role="log">
        {messages.map((item, index) => (
          <div className={`max-w-[90%] rounded-lg p-4 text-sm leading-6 sm:max-w-[75%] ${item.title.startsWith("Você") ? "ml-auto bg-accent text-on-accent" : "bg-surface-muted text-text"}`} key={`${item.title}-${index}`}>
            <p className="font-semibold">{item.title}</p><p className="mt-1 break-words">{item.subtitle}</p><p className="mt-2 text-xs opacity-80">{item.meta}</p>
          </div>
        ))}
      </div>
      {feedback ? <p aria-live="polite" className="mb-3 text-sm text-muted">{feedback}</p> : null}
      <form className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row" method="post" onSubmit={sendMessage}>
        <label className="sr-only" htmlFor="chat-message">Escreva uma mensagem de demonstração</label>
        <input className="min-h-11 flex-1 rounded-md border border-input bg-surface px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-focus" id="chat-message" maxLength={1000} onChange={(event) => setMessage(event.target.value)} placeholder="Escreva uma mensagem" value={message} />
        <Button type="submit"><MessageCircle aria-hidden="true" className="size-4" /> Adicionar localmente</Button>
      </form>
    </Card>
  );
}

function ScreenContent({ screen }: { screen: ScreenDefinition }) {
  const router = useRouter();
  const { draft, selectedFiles, updateDraft, updateSelectedFiles } = useRequestDraft();
  const initialValues = Object.fromEntries(
    (screen.fields ?? [])
      .filter((field) => field.kind !== "file")
      .map((field) => [field.name, draft[field.name] ?? ""])
  );
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [records, setRecords] = useState(screen.records ?? []);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localFiles, setLocalFiles] = useState<string[]>([]);

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[event.target.name];
      return next;
    });
  }

  function handleFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const invalidFile = files.find((file) => !allowedTypes.has(file.type) || file.size > 8 * 1024 * 1024);
    if (invalidFile) {
      setStatus(`O arquivo ${invalidFile.name} não atende aos formatos ou limites desta demonstração.`);
      event.target.value = "";
      return;
    }
    if (files.length > 5) {
      setStatus("Selecione até cinco imagens por vez.");
      event.target.value = "";
      return;
    }
    if (screen.id === "C08") updateSelectedFiles(files.map((file) => file.name));
    else setLocalFiles(files.map((file) => file.name));
    setStatus(files.length ? `${files.length} arquivo(s) selecionado(s) apenas nesta sessão.` : "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validateFields(screen.fields ?? [], values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setStatus("Revise os campos destacados.");
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }

    if (screen.kind === "auth") {
      setIsSubmitting(true);
      setStatus("");

      const isSignup = screen.id === "C02" || screen.id === "P01";
      const isLogin = screen.id === "C03" || screen.id === "P02";
      const endpoint = isSignup
        ? "/api/auth/signup"
        : isLogin
          ? "/api/auth/login"
          : "/api/auth/password-reset";
      const body = isSignup
        ? {
          accountType: screen.id === "P01" ? "professional" : "customer",
          displayName: values.name ?? values.businessName,
          businessName: values.businessName,
          email: values.email,
          phone: values.phone,
          password: values.password
        }
        : isLogin
          ? {
            accountType: screen.id === "P02" ? "professional" : "customer",
            email: values.email,
            password: values.password
          }
          : { email: values.email };

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        const result = await response.json() as { error?: string; message?: string; redirectTo?: string };

        if (!response.ok) throw new Error(result.error ?? "Não foi possível concluir a solicitação.");
        if (isLogin) {
          router.replace(result.redirectTo ?? "/entrar");
          router.refresh();
          return;
        }
        setStatus(result.message ?? "Solicitação concluída.");
      } catch (submissionError) {
        setStatus(submissionError instanceof Error ? submissionError.message : "Não foi possível concluir a solicitação.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    updateDraft(values);
    setIsSubmitting(true);

    if (screen.nextPath) {
      router.push(screen.nextPath);
      return;
    }

    if (screen.id === "C02" && draft.category && draft.postalCode) {
      router.push("/pedido/demo/confirmado");
      return;
    }

    if (screen.id === "A05" && values.categoryName?.trim()) {
      setRecords((current) => [...current, {
        title: values.categoryName.trim(),
        subtitle: "Incluída somente no estado desta página",
        status: "Rascunho local"
      }]);
      setValues((current) => ({ ...current, categoryName: "" }));
      setStatus("Categoria adicionada apenas à demonstração; nada foi salvo no servidor.");
    } else {
      setStatus("Validação local concluída. Esta alteração não foi persistida.");
    }

    window.setTimeout(() => setIsSubmitting(false), 350);
  }

  function onDemoAction(action: string) {
    setStatus(`${action}: ação apenas demonstrativa. Nenhum dado foi alterado no servidor.`);
    window.setTimeout(() => setIsSubmitting(false), 250);
  }

  const hasForm = ["auth", "form", "wizard", "settings", "review"].includes(screen.kind)
    || screen.id === "P03"
    || screen.id === "A05";

  return (
    <AppShell screen={screen}>
      <div className="space-y-6">
        {status ? <Alert role="status">{status}</Alert> : null}
        {screen.kind === "home" ? <HomeContent /> : null}
        {hasForm ? (
          <div className="space-y-5">
            {screen.id.startsWith("A") ? <Alert tone="warning">Área administrativa de demonstração: acesso real não está implementado.</Alert> : null}
            <ScreenForm
              errors={errors}
              isSubmitting={isSubmitting}
              onChange={handleChange}
              onFilesChange={handleFilesChange}
              onSubmit={handleSubmit}
              screen={screen}
              selectedFiles={screen.id === "C08" ? selectedFiles : localFiles}
              values={values}
            />
            {screen.id === "P03" || screen.id === "A05" ? (
              <ScreenBody onDemoAction={onDemoAction} records={records} screen={screen} />
            ) : null}
          </div>
        ) : screen.kind !== "home" ? <ScreenBody onDemoAction={onDemoAction} records={records} screen={screen} /> : null}
        <LinkActions screen={screen} />
      </div>
    </AppShell>
  );
}

export function ScreenView({ screen }: { screen: ScreenDefinition }) {
  return <ScreenContent key={screen.id} screen={screen} />;
}
