"use client";

import {
  faArrowLeft,
  faArrowRight,
  faCamera,
  faChampagneGlasses,
  faCheck,
  faGraduationCap,
  faHammer,
  faLaptopCode,
  faLocationDot,
  faMagnifyingGlass,
  faPenNib,
  faScrewdriverWrench,
  faTrash
} from "@fortawesome/free-solid-svg-icons";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FaIcon, type IconDefinition } from "@/components/ui/icon";
import { publishDraftStorageKey } from "@/lib/publish-draft";

export interface PublishCategory {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
}

export interface PublishCity {
  id: string;
  name: string;
  state_code: string;
}

type Timeframe =
  | "urgent"
  | "within_7_days"
  | "within_15_days"
  | "within_30_days"
  | "undecided";

interface Answers {
  categoryId: string;
  description: string;
  requestedTimeframe: Timeframe | "";
  serviceContext: string;
  cityId: string;
  postalCode: string;
  neighborhood: string;
  latitude: number | null;
  longitude: number | null;
  locationSource: "gps" | "cep" | "";
}

const emptyAnswers: Answers = {
  categoryId: "",
  description: "",
  requestedTimeframe: "",
  serviceContext: "",
  cityId: "",
  postalCode: "",
  neighborhood: "",
  latitude: null,
  longitude: null,
  locationSource: ""
};

const timeframeOptions: { value: Timeframe; label: string; hint: string }[] = [
  { value: "urgent", label: "O quanto antes", hint: "É urgente" },
  { value: "within_7_days", label: "Nos próximos 7 dias", hint: "Nesta semana" },
  { value: "within_15_days", label: "Nos próximos 15 dias", hint: "Sem pressa" },
  { value: "within_30_days", label: "Nos próximos 30 dias", hint: "Planejando" },
  { value: "undecided", label: "Ainda não defini", hint: "Quero orçamentos primeiro" }
];

const contextOptions = ["Casa", "Apartamento", "Espaço comercial", "Outro local"];

const categoryIcons: Record<string, IconDefinition> = {
  "casa-reparos": faHammer,
  aulas: faGraduationCap,
  tecnologia: faLaptopCode,
  eventos: faChampagneGlasses,
  design: faPenNib
};

const stepLabels = [
  "Categoria",
  "Descrição",
  "Prazo",
  "Local do serviço",
  "Localização",
  "Fotos",
  "Revisão"
];

const maxPhotos = 5;
const maxPhotoSize = 8 * 1024 * 1024;
const photoTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

// Funil real de publicacao: uma pergunta por tela, opcoes grandes,
// progresso visual e Voltar sem perder respostas. Publica pela API
// existente POST /api/service-requests (que grava e dispara a outbox
// de matching no backend) e envia fotos pela API de midia existente.
// Sucesso so aparece depois da confirmacao do servidor.
export function PublishFunnel({
  categories,
  cities,
  isAuthenticated,
  initialCategorySlug
}: {
  categories: PublishCategory[];
  cities: PublishCity[];
  isAuthenticated: boolean;
  initialCategorySlug: string | null;
}) {
  const [answers, setAnswers] = useState<Answers>(() => ({
    ...emptyAnswers,
    categoryId:
      categories.find((category) => category.slug === initialCategorySlug)?.id ?? ""
  }));
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationMethod, setLocationMethod] = useState<"gps" | "cep" | "">("");
  const [cepLookup, setCepLookup] = useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "found"; city: string; state: string }
    | { status: "no-coordinates"; city: string; state: string }
    | { status: "error"; message: string }
  >({ status: "idle" });
  const restoredRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Restaura o rascunho da sessao (ex.: depois de entrar na conta).
  useEffect(() => {
    // Sistema externo (sessionStorage): restauracao apos a hidratacao,
    // fora do corpo sincrono do efeito.
    const timer = window.setTimeout(() => {
    try {
      const raw = window.sessionStorage.getItem(publishDraftStorageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { answers?: Partial<Answers>; step?: number };
        if (saved.answers) {
          setAnswers((current) => ({ ...current, ...saved.answers }));
        }
        if (typeof saved.step === "number") {
          setStep(Math.min(Math.max(saved.step, 0), stepLabels.length - 1));
        }
      }
    } catch {
      // Rascunho ilegivel nao bloqueia o funil.
    }
    restoredRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!restoredRef.current || publishedId) return;
    try {
      window.sessionStorage.setItem(
        publishDraftStorageKey,
        JSON.stringify({ answers, step })
      );
    } catch {
      // Sem armazenamento disponivel, o funil segue na memoria.
    }
  }, [answers, step, publishedId]);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [step, publishedId]);

  const category = useMemo(
    () => categories.find((item) => item.id === answers.categoryId) ?? null,
    [categories, answers.categoryId]
  );
  const city = useMemo(
    () => cities.find((item) => item.id === answers.cityId) ?? null,
    [cities, answers.cityId]
  );

  function update(patch: Partial<Answers>) {
    setAnswers((current) => ({ ...current, ...patch }));
    setError("");
  }

  function validateStep(current: number): string {
    if (current === 0 && !answers.categoryId) {
      return categories.length
        ? "Escolha uma categoria para continuar."
        : "As categorias não carregaram. Recarregue a página e tente de novo.";
    }
    if (current === 1 && answers.description.trim().length < 10) {
      return "Conte um pouco mais: pelo menos 10 caracteres ajudam o profissional a entender.";
    }
    if (current === 2 && !answers.requestedTimeframe) {
      return "Escolha quando você precisa do serviço.";
    }
    if (current === 4) {
      if (!answers.cityId) return "Escolha a cidade do serviço.";
      if (answers.postalCode.replace(/\D/g, "").length !== 8) {
        return "Informe o CEP com 8 números.";
      }
      if (answers.latitude === null || answers.longitude === null) {
        return "Escolha usar sua localização ou informar o CEP para calcularmos a distância dos profissionais. Seu endereço exato não fica público.";
      }
    }
    return "";
  }

  function next() {
    const problem = validateStep(step);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setStep((current) => Math.min(current + 1, stepLabels.length - 1));
  }

  function back() {
    setError("");
    setStep((current) => Math.max(current - 1, 0));
  }

  function locate() {
    setError("");
    if (!("geolocation" in navigator)) {
      setError("Este aparelho não oferece localização pelo navegador. Informe seu CEP para continuar sem GPS.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        update({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          locationSource: "gps"
        });
      },
      (positionError) => {
        setLocating(false);
        setError(
          positionError.code === positionError.PERMISSION_DENIED
            ? "A permissão de localização foi negada. Você pode permitir no navegador e tentar de novo, ou informar seu CEP."
            : "Não conseguimos sua localização agora. Tente de novo ou informe seu CEP."
        );
      },
      { enableHighAccuracy: false, timeout: 15000 }
    );
  }

  async function lookupCep() {
    const cep = answers.postalCode.replace(/\D/g, "");
    if (cep.length !== 8) {
      setCepLookup({ status: "error", message: "Informe o CEP com 8 números." });
      return;
    }
    setError("");
    setCepLookup({ status: "loading" });
    try {
      const response = await fetch(`/api/cep/${cep}`);
      const result = (await response.json().catch(() => ({}))) as {
        city?: string;
        state?: string;
        neighborhood?: string;
        latitude?: number | null;
        longitude?: number | null;
        error?: string;
      };
      if (!response.ok) {
        setCepLookup({
          status: "error",
          message:
            result.error ??
            "Não conseguimos consultar o CEP agora. Tente de novo ou use sua localização."
        });
        return;
      }
      const cityLabel = result.city ?? "";
      const stateLabel = result.state ?? "";
      const normalize = (value: string) =>
        value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const matchedCity = cities.find(
        (item) =>
          normalize(item.name) === normalize(cityLabel) &&
          item.state_code === stateLabel
      );
      const patch: Partial<Answers> = {};
      if (matchedCity) patch.cityId = matchedCity.id;
      if (result.neighborhood) patch.neighborhood = result.neighborhood;
      if (
        typeof result.latitude === "number" &&
        typeof result.longitude === "number"
      ) {
        patch.latitude = result.latitude;
        patch.longitude = result.longitude;
        patch.locationSource = "cep";
        update(patch);
        setCepLookup({ status: "found", city: cityLabel, state: stateLabel });
      } else {
        // CEP encontrado nao e localizacao pronta: sem coordenadas
        // validas nao avancamos nem inventamos um ponto.
        update(patch);
        setCepLookup({
          status: "no-coordinates",
          city: cityLabel,
          state: stateLabel
        });
      }
    } catch {
      setCepLookup({
        status: "error",
        message:
          "A conexão falhou ao consultar o CEP. Tente de novo ou use sua localização."
      });
    }
  }

  function onPhotos(files: FileList | null) {
    setError("");
    const selected = Array.from(files ?? []);
    const invalid = selected.find(
      (file) => !photoTypes.has(file.type) || file.size > maxPhotoSize
    );
    if (invalid) {
      setError(`“${invalid.name}” não serve: use JPG, PNG ou WEBP de até 8 MB.`);
      return;
    }
    setPhotos((current) => {
      const merged = [...current, ...selected];
      if (merged.length > maxPhotos) {
        setError(`No máximo ${maxPhotos} fotos por pedido.`);
        return current;
      }
      return merged;
    });
  }

  async function uploadPhotos(requestId: string, files: File[]): Promise<string> {
    for (const file of files) {
      const formData = new FormData();
      formData.append("file", file);
      try {
        const response = await fetch(`/api/service-requests/${requestId}/media`, {
          method: "POST",
          body: formData
        });
        if (!response.ok) {
          const result = (await response.json().catch(() => ({}))) as { error?: string };
          return result.error ?? "Uma foto não foi enviada.";
        }
      } catch {
        return "A conexão falhou ao enviar uma foto.";
      }
    }
    return "";
  }

  async function publish() {
    for (let index = 0; index < stepLabels.length - 1; index += 1) {
      const problem = validateStep(index);
      if (problem) {
        setStep(index);
        setError(problem);
        return;
      }
    }
    setIsSubmitting(true);
    setError("");
    setPhotoError("");
    try {
      const response = await fetch("/api/service-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: answers.categoryId,
          cityId: answers.cityId,
          description: answers.description.trim(),
          requestedTimeframe: answers.requestedTimeframe,
          serviceContext: answers.serviceContext || undefined,
          postalCode: answers.postalCode,
          latitude: answers.latitude,
          longitude: answers.longitude,
          neighborhood: answers.neighborhood.trim() || undefined
        })
      });
      const result = (await response.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!response.ok || !result.id) {
        throw new Error(
          response.status === 401
            ? "Sua sessão expirou. Entre novamente; suas respostas ficam guardadas nesta sessão."
            : result.error ?? "Não foi possível publicar agora. Confira os dados e tente de novo."
        );
      }
      setPublishedId(result.id);
      try {
        window.sessionStorage.removeItem(publishDraftStorageKey);
      } catch {
        // Limpeza do rascunho e opcional.
      }
      if (photos.length) {
        const problem = await uploadPhotos(result.id, photos);
        if (problem) setPhotoError(problem);
        else setPhotos([]);
      }
    } catch (publishError) {
      setError(
        publishError instanceof Error
          ? publishError.message
          : "Não foi possível publicar agora. Tente de novo."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function retryPhotos() {
    if (!publishedId || !photos.length) return;
    setIsSubmitting(true);
    const problem = await uploadPhotos(publishedId, photos);
    setPhotoError(problem);
    if (!problem) setPhotos([]);
    setIsSubmitting(false);
  }

  if (publishedId) {
    return (
      <section className="mx-auto grid w-full max-w-2xl gap-5">
        <span
          aria-hidden="true"
          className="grid size-16 place-items-center rounded-[1.25rem] bg-success-surface text-success"
        >
          <FaIcon className="size-7" icon={faCheck} />
        </span>
        <h1
          className="font-display text-4xl font-bold leading-tight tracking-tight text-text"
          ref={headingRef}
          tabIndex={-1}
        >
          Pedido publicado!
        </h1>
        <p className="text-base leading-7 text-muted">
          Seu pedido de {category?.name ?? "serviço"} em{" "}
          {city ? `${city.name}/${city.state_code}` : "sua cidade"} já está
          aberto. Profissionais compatíveis serão avisados e poderão enviar
          propostas gratuitas; o tempo de resposta depende deles.
        </p>
        {photoError ? (
          <Alert role="alert" tone="warning">
            O pedido foi publicado, mas as fotos não: {photoError}
          </Alert>
        ) : null}
        <div className="grid gap-3 sm:flex">
          {photoError && photos.length ? (
            <Button disabled={isSubmitting} onClick={retryPhotos} variant="secondary">
              {isSubmitting ? "Enviando fotos…" : "Tentar enviar as fotos de novo"}
            </Button>
          ) : null}
          <Link
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-accent px-5 font-bold text-on-accent"
            href="/cliente/propostas"
          >
            Ver propostas recebidas
          </Link>
          <Link
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-border-input bg-surface px-5 font-bold text-text"
            href="/"
          >
            Voltar ao início
          </Link>
        </div>
      </section>
    );
  }

  const questions = [
    "O que você precisa?",
    "Conte o que aconteceu",
    "Quando você precisa?",
    "Onde será o serviço?",
    "Em qual região?",
    "Tem fotos do problema?",
    "Confira antes de publicar"
  ];

  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5">
      <div>
        <p className="text-sm font-bold text-muted" aria-live="polite">
          Passo {step + 1} de {stepLabels.length} · {stepLabels[step]}
        </p>
        <div
          aria-label={`Progresso: passo ${step + 1} de ${stepLabels.length}`}
          className="mt-2 flex gap-1.5"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={stepLabels.length}
          aria-valuenow={step + 1}
        >
          {stepLabels.map((label, index) => (
            <span
              aria-hidden="true"
              className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-secondary" : "bg-border"}`}
              key={label}
            />
          ))}
        </div>
      </div>

      <h1
        className="font-display text-4xl font-bold leading-tight tracking-tight text-text"
        ref={headingRef}
        tabIndex={-1}
      >
        {questions[step]}
      </h1>

      {error ? (
        <Alert role="alert" tone="danger">
          {error}
        </Alert>
      ) : null}

      {step === 0 ? (
        categories.length ? (
          <div className="grid gap-3" role="radiogroup" aria-label="Categoria do serviço">
            {categories.map((item) => {
              const selected = answers.categoryId === item.id;
              return (
                <button
                  aria-checked={selected}
                  className={`flex min-h-16 items-center gap-4 rounded-3xl border-2 p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                    selected
                      ? "border-secondary bg-secondary-soft"
                      : "border-border bg-surface hover:border-border-input"
                  }`}
                  key={item.id}
                  onClick={() => update({ categoryId: item.id })}
                  role="radio"
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-text"
                  >
                    <FaIcon
                      className="size-5"
                      icon={categoryIcons[item.slug ?? ""] ?? faScrewdriverWrench}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold text-text">{item.name}</span>
                    {item.description ? (
                      <span className="block text-sm leading-6 text-muted">{item.description}</span>
                    ) : null}
                  </span>
                  {selected ? <FaIcon className="size-5 text-coral-text" icon={faCheck} /> : null}
                </button>
              );
            })}
          </div>
        ) : (
          <Alert tone="warning">
            As categorias reais não carregaram agora. Recarregue a página em
            instantes; não inventamos categorias para preencher a tela.
          </Alert>
        )
      ) : null}

      {step === 1 ? (
        <div className="grid gap-2">
          <label className="text-base font-bold text-text" htmlFor="publish-description">
            Descreva com suas palavras
          </label>
          <textarea
            className="min-h-40 rounded-3xl border border-border-input bg-surface p-4 text-base leading-7 text-text outline-none focus:border-accent focus:ring-2 focus:ring-focus"
            id="publish-description"
            maxLength={5000}
            onChange={(event) => update({ description: event.target.value })}
            placeholder="Ex.: está vazando água embaixo da pia da cozinha desde ontem…"
            value={answers.description}
          />
          <p className="text-sm text-muted">
            {answers.description.trim().length} caracteres · não inclua telefone,
            endereço completo nem dados de pagamento.
          </p>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-3" role="radiogroup" aria-label="Prazo do serviço">
          {timeframeOptions.map((option) => {
            const selected = answers.requestedTimeframe === option.value;
            return (
              <button
                aria-checked={selected}
                className={`flex min-h-16 items-center justify-between gap-3 rounded-3xl border-2 p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                  selected
                    ? "border-secondary bg-secondary-soft"
                    : "border-border bg-surface hover:border-border-input"
                }`}
                key={option.value}
                onClick={() => update({ requestedTimeframe: option.value })}
                role="radio"
                type="button"
              >
                <span>
                  <span className="block text-base font-bold text-text">{option.label}</span>
                  <span className="block text-sm text-muted">{option.hint}</span>
                </span>
                {selected ? <FaIcon className="size-5 text-coral-text" icon={faCheck} /> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {step === 3 ? (
        <div className="grid gap-3">
          <p className="text-base leading-7 text-muted">
            Opcional, mas ajuda o profissional a se preparar.
          </p>
          <div className="grid gap-3" role="radiogroup" aria-label="Local do serviço">
            {contextOptions.map((option) => {
              const selected = answers.serviceContext === option;
              return (
                <button
                  aria-checked={selected}
                  className={`flex min-h-16 items-center justify-between gap-3 rounded-3xl border-2 p-4 text-left text-base font-bold text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                    selected
                      ? "border-secondary bg-secondary-soft"
                      : "border-border bg-surface hover:border-border-input"
                  }`}
                  key={option}
                  onClick={() => update({ serviceContext: selected ? "" : option })}
                  role="radio"
                  type="button"
                >
                  {option}
                  {selected ? <FaIcon className="size-5 text-coral-text" icon={faCheck} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {step === 4 ? (
        <div className="grid gap-5">
          <p className="text-base leading-7 text-muted">
            Para encontrar profissionais perto de você, precisamos das
            coordenadas do local. Elas ficam privadas: o endereço exato não
            é exibido publicamente. Escolha como informar:
          </p>
          <div className="grid gap-3" role="radiogroup" aria-label="Como informar a localização">
            {(
              [
                {
                  value: "gps" as const,
                  title: "Usar localização do aparelho",
                  hint: "Pede permissão só quando você tocar no botão"
                },
                {
                  value: "cep" as const,
                  title: "Informar meu CEP",
                  hint: "Sem GPS: localizamos pelo CEP digitado"
                }
              ]
            ).map((option) => {
              const selected = locationMethod === option.value;
              return (
                <button
                  aria-checked={selected}
                  className={`flex min-h-16 items-center justify-between gap-3 rounded-3xl border-2 p-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                    selected
                      ? "border-secondary bg-secondary-soft"
                      : "border-border bg-surface hover:border-border-input"
                  }`}
                  key={option.value}
                  onClick={() => {
                    setLocationMethod(option.value);
                    setError("");
                  }}
                  role="radio"
                  type="button"
                >
                  <span>
                    <span className="block text-base font-bold text-text">{option.title}</span>
                    <span className="block text-sm text-muted">{option.hint}</span>
                  </span>
                  {selected ? <FaIcon className="size-5 shrink-0 text-coral-text" icon={faCheck} /> : null}
                </button>
              );
            })}
          </div>

          {locationMethod === "gps" ? (
            <div className="rounded-3xl bg-surface-muted p-4">
              <Button
                className="w-full sm:w-auto"
                disabled={locating}
                onClick={locate}
                variant={answers.locationSource === "gps" ? "outline" : "primary"}
              >
                <FaIcon className="size-4" icon={faLocationDot} />
                {locating
                  ? "Buscando localização…"
                  : answers.locationSource === "gps"
                    ? "Localização registrada — atualizar"
                    : "Usar minha localização"}
              </Button>
              {answers.locationSource === "gps" && answers.latitude !== null ? (
                <p className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-success" role="status">
                  <FaIcon className="size-4" icon={faCheck} /> Coordenadas prontas
                </p>
              ) : null}
            </div>
          ) : null}

          {locationMethod === "cep" ? (
            <div className="grid gap-3 rounded-3xl bg-surface-muted p-4">
              <div className="grid gap-2">
                <label className="text-base font-bold text-text" htmlFor="publish-postal-lookup">
                  CEP do local
                </label>
                <div className="flex gap-2">
                  <input
                    autoComplete="postal-code"
                    className="min-h-14 min-w-0 flex-1 rounded-2xl border border-border-input bg-surface px-4 text-base text-text outline-none focus:border-accent focus:ring-2 focus:ring-focus"
                    id="publish-postal-lookup"
                    inputMode="numeric"
                    maxLength={9}
                    onChange={(event) => {
                      const value = event.target.value;
                      // Trocar o CEP invalida coordenadas vindas dele.
                      if (answers.locationSource === "cep") {
                        update({ postalCode: value, latitude: null, longitude: null, locationSource: "" });
                        setCepLookup({ status: "idle" });
                      } else {
                        update({ postalCode: value });
                      }
                    }}
                    placeholder="00000-000"
                    value={answers.postalCode}
                  />
                  <Button
                    disabled={cepLookup.status === "loading"}
                    onClick={lookupCep}
                    variant="primary"
                  >
                    <FaIcon className="size-4" icon={faMagnifyingGlass} />
                    {cepLookup.status === "loading" ? "Buscando…" : "Buscar CEP"}
                  </Button>
                </div>
              </div>
              {cepLookup.status === "found" ? (
                <p className="inline-flex items-center gap-2 text-sm font-bold text-success" role="status">
                  <FaIcon className="size-4" icon={faCheck} />
                  CEP localizado: {cepLookup.city}/{cepLookup.state}. Confira a
                  cidade e o bairro abaixo.
                </p>
              ) : null}
              {cepLookup.status === "no-coordinates" ? (
                <Alert tone="warning">
                  Encontramos o CEP em {cepLookup.city}/{cepLookup.state}, mas
                  ele não tem coordenadas para calcularmos a distância. Tente
                  outro CEP ou use a localização do aparelho.
                </Alert>
              ) : null}
              {cepLookup.status === "error" ? (
                <Alert tone="warning">{cepLookup.message}</Alert>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-2">
            <span className="text-base font-bold text-text" id="publish-city-label">
              Cidade atendida
            </span>
            {cities.length ? (
              <div className="grid gap-3" role="radiogroup" aria-labelledby="publish-city-label">
                {cities.map((item) => {
                  const selected = answers.cityId === item.id;
                  return (
                    <button
                      aria-checked={selected}
                      className={`flex min-h-16 items-center justify-between gap-3 rounded-3xl border-2 p-4 text-left text-base font-bold text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus ${
                        selected
                          ? "border-secondary bg-secondary-soft"
                          : "border-border bg-surface hover:border-border-input"
                      }`}
                      key={item.id}
                      onClick={() => update({ cityId: item.id })}
                      role="radio"
                      type="button"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FaIcon className="size-4 text-coral-text" icon={faLocationDot} />
                        {item.name}/{item.state_code}
                      </span>
                      {selected ? <FaIcon className="size-5 text-coral-text" icon={faCheck} /> : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <Alert tone="warning">
                As cidades atendidas não carregaram agora. Recarregue a página
                em instantes.
              </Alert>
            )}
          </div>

          {locationMethod !== "cep" ? (
            <div className="grid gap-2">
              <label className="text-base font-bold text-text" htmlFor="publish-postal">
                CEP do local
              </label>
              <input
                autoComplete="postal-code"
                className="min-h-14 rounded-2xl border border-border-input bg-surface px-4 text-base text-text outline-none focus:border-accent focus:ring-2 focus:ring-focus"
                id="publish-postal"
                inputMode="numeric"
                maxLength={9}
                onChange={(event) => update({ postalCode: event.target.value })}
                placeholder="00000-000"
                value={answers.postalCode}
              />
            </div>
          ) : null}

          <div className="grid gap-2">
            <label className="text-base font-bold text-text" htmlFor="publish-neighborhood">
              Bairro <span className="font-semibold text-muted">(opcional)</span>
            </label>
            <input
              className="min-h-14 rounded-2xl border border-border-input bg-surface px-4 text-base text-text outline-none focus:border-accent focus:ring-2 focus:ring-focus"
              id="publish-neighborhood"
              maxLength={120}
              onChange={(event) => update({ neighborhood: event.target.value })}
              placeholder="Ex.: Centro"
              value={answers.neighborhood}
            />
          </div>
        </div>
      ) : null}

      {step === 5 ? (
        <div className="grid gap-4">
          <p className="text-base leading-7 text-muted">
            Fotos ajudam no orçamento. Até {maxPhotos} imagens JPG, PNG ou WEBP
            de até 8 MB. Pode pular esta etapa.
          </p>
          <label className="grid min-h-36 cursor-pointer place-items-center gap-2 rounded-3xl border-2 border-dashed border-border-input bg-surface p-6 text-center focus-within:outline focus-within:outline-2 focus-within:outline-focus">
            <FaIcon className="size-8 text-coral-text" icon={faCamera} />
            <span className="text-base font-bold text-text">Adicionar fotos</span>
            <span className="text-sm text-muted">Toque para escolher do aparelho</span>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              multiple
              onChange={(event) => {
                onPhotos(event.target.files);
                event.target.value = "";
              }}
              type="file"
            />
          </label>
          {photos.length ? (
            <ul className="grid gap-2">
              {photos.map((file, index) => (
                <li
                  className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2"
                  key={`${file.name}-${index}`}
                >
                  <span className="min-w-0 truncate text-sm font-semibold text-text">{file.name}</span>
                  <button
                    aria-label={`Remover ${file.name}`}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-danger focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
                    onClick={() => setPhotos((current) => current.filter((_, i) => i !== index))}
                    type="button"
                  >
                    <FaIcon className="size-4" icon={faTrash} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {step === 6 ? (
        <div className="grid gap-4">
          <dl className="grid gap-0 overflow-hidden rounded-3xl border border-border bg-surface">
            {[
              ["Categoria", category?.name ?? "—"],
              ["Descrição", answers.description.trim()],
              [
                "Prazo",
                timeframeOptions.find((option) => option.value === answers.requestedTimeframe)?.label ?? "—"
              ],
              ["Local do serviço", answers.serviceContext || "Não informado"],
              [
                "Localização",
                `${city ? `${city.name}/${city.state_code}` : "—"} · CEP ${answers.postalCode}${answers.neighborhood.trim() ? ` · ${answers.neighborhood.trim()}` : ""}`
              ],
              ["Fotos", photos.length ? `${photos.length} foto(s)` : "Nenhuma"]
            ].map(([label, value]) => (
              <div className="grid gap-1 border-b border-border p-4 last:border-b-0" key={label}>
                <dt className="text-xs font-bold uppercase tracking-wide text-muted">{label}</dt>
                <dd className="text-base leading-7 text-text">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm leading-6 text-muted">
            Publicar é grátis. Profissionais compatíveis serão avisados e
            poderão enviar propostas; você compara e escolhe sem compromisso.
          </p>
          {!isAuthenticated ? (
            <Alert tone="info">
              Falta só entrar na sua conta para publicar. Suas respostas ficam
              guardadas nesta sessão e você volta direto para esta revisão.
            </Alert>
          ) : null}
        </div>
      ) : null}

      <div className="sticky bottom-28 grid grid-cols-[auto_1fr] gap-3 bg-bg/95 py-2 backdrop-blur sm:bottom-32">
        <Button disabled={step === 0 || isSubmitting} onClick={back} variant="outline">
          <FaIcon className="size-4" icon={faArrowLeft} />
          Voltar
        </Button>
        {step < stepLabels.length - 1 ? (
          <Button onClick={next} variant="secondary">
            {step === 5 && !photos.length ? "Pular fotos" : "Próximo"}
            <FaIcon className="size-4" icon={faArrowRight} />
          </Button>
        ) : isAuthenticated ? (
          <Button disabled={isSubmitting} onClick={publish} variant="secondary">
            {isSubmitting ? "Publicando…" : "Publicar pedido grátis"}
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-border-input bg-surface px-4 font-bold text-text"
              href="/entrar"
            >
              Entrar
            </Link>
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-secondary px-4 font-bold text-on-secondary"
              href="/criar-conta"
            >
              Criar conta
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
