import { createServiceRequestSchema } from "@/lib/marketplace/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isRateLimitExceededError } from "@/lib/rate-limit";
import { getSessionProfile } from "@/lib/auth/session-profile";
import { distanceKm, lookupCep, normalizeCityName } from "@/lib/location/cep";

// Tolerancia generosa entre o ponto do aparelho (GPS) e o ponto do CEP:
// municipios grandes tem dezenas de km de extensao. Acima disso, GPS e
// CEP provavelmente nao sao do mesmo local e recusamos sem gravar.
const gpsCepCoherenceKm = 100;

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const session = await getSessionProfile(supabase);
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
  }

  const { data, error } = await supabase
    .from("service_requests")
    .select("id, category_id, city_id, status, description, requested_timeframe, created_at, published_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return Response.json({ error: "Não foi possível carregar suas solicitações." }, { status: 503 });
  }

  return Response.json({ requests: data });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = createServiceRequestSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: "Revise os dados da solicitação e tente novamente." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const session = await getSessionProfile(supabase);
  if ("error" in session) {
    return Response.json({ error: session.error }, { status: session.status });
  }

  const input = parsed.data;

  // Revalidacao independente no servidor: cidade/UF (e as coordenadas no
  // caminho CEP) derivam da fonte confiavel, nunca do navegador. Um
  // cliente forjando cidade ou coordenadas e simplesmente ignorado.
  const cepOutcome = await lookupCep(input.postalCode);
  if (!cepOutcome.ok) {
    return Response.json({ error: cepOutcome.error }, { status: cepOutcome.status });
  }
  const place = cepOutcome.result;
  const cepPoint =
    place.latitude !== null && place.longitude !== null
      ? { latitude: place.latitude, longitude: place.longitude }
      : null;

  let point: { latitude: number; longitude: number };
  if (input.locationSource === "gps") {
    // Schema garante latitude/longitude neste caminho.
    point = { latitude: input.latitude!, longitude: input.longitude! };
    if (cepPoint && distanceKm(point, cepPoint) > gpsCepCoherenceKm) {
      return Response.json(
        {
          error: `A localização do aparelho não confere com o CEP de ${place.city}/${place.state}. Confira o CEP do local do serviço ou publique só pelo CEP.`
        },
        { status: 422 }
      );
    }
  } else if (cepPoint) {
    point = cepPoint;
  } else {
    return Response.json(
      {
        error: `Encontramos o CEP em ${place.city}/${place.state}, mas ele não tem coordenadas para calcularmos a distância. Tente outro CEP ou use a localização do aparelho.`
      },
      { status: 422 }
    );
  }

  // Referencia a cidade catalogada, quando ela existe: resolvida aqui,
  // pelo nome/UF identificados na fonte. Nenhuma cidade e criada.
  const { data: catalogCities, error: citiesError } = await supabase
    .from("cities")
    .select("id, name, state_code")
    .eq("active", true)
    .eq("state_code", place.state)
    .limit(250);
  if (citiesError) {
    return Response.json(
      { error: "Não foi possível confirmar a cidade agora. Tente de novo em instantes." },
      { status: 503 }
    );
  }
  const catalogCity = (catalogCities ?? []).find(
    (item: { name: string }) =>
      normalizeCityName(item.name) === normalizeCityName(place.city)
  );

  if (!catalogCity) {
    // Dependencia de banco conhecida: service_requests.city_id e NOT NULL
    // com FK e a RPC exige p_city_id. Sem a etapa de banco (snapshot
    // cidade/UF no pedido), nao ha como gravar sem atribuir cidade errada
    // ou ficticia. Erro claro e honesto; nada e gravado e o funil mantem
    // as respostas para tentar de novo depois da etapa de banco.
    return Response.json(
      {
        error: `Identificamos ${place.city}/${place.state} pelo seu CEP e suas respostas estão guardadas, mas a gravação de pedidos em cidades ainda não cadastradas depende da próxima etapa do banco de dados. Nada foi publicado ainda; tente novamente quando ela estiver pronta.`,
        code: "city_not_cataloged",
        city: place.city,
        state: place.state
      },
      { status: 422 }
    );
  }

  const { data: requestId, error } = await supabase.rpc("create_service_request", {
    p_category_id: input.categoryId,
    p_city_id: catalogCity.id,
    p_description: input.description,
    p_requested_timeframe: input.requestedTimeframe,
    p_service_context: input.serviceContext ?? null,
    p_postal_code: input.postalCode,
    p_latitude: point.latitude,
    p_longitude: point.longitude,
    p_street: input.street ?? null,
    p_street_number: input.streetNumber ?? null,
    p_complement: input.complement ?? null,
    p_neighborhood: input.neighborhood ?? (place.neighborhood || null)
  });

  if (isRateLimitExceededError(error)) {
    return Response.json({ error: "Limite de solicitações excedido. Tente novamente em alguns minutos." }, { status: 429 });
  }
  if (error || !requestId) {
    return Response.json({ error: "Não foi possível publicar a solicitação com os dados informados." }, { status: 400 });
  }

  return Response.json({ id: requestId, status: "open" }, { status: 201 });
}
