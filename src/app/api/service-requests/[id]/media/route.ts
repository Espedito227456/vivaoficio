import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { detectRequestImageType } from "@/lib/storage/image";

const requestIdSchema = z.uuid();
const maxImageSize = 8 * 1024 * 1024;
const signedUrlLifetimeSeconds = 60;

async function getCustomerRequest(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  requestId: string
) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return { error: "Entre na sua conta para acessar os arquivos.", status: 401 as const };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();

  if (profileError) return { error: "Não foi possível validar o perfil da conta.", status: 503 as const };
  if (!profile || profile.role !== "customer" || profile.status !== "active") {
    return { error: "Somente clientes ativos podem enviar arquivos de solicitação.", status: 403 as const };
  }

  const { data: serviceRequest, error } = await supabase
    .from("service_requests")
    .select("id, status")
    .eq("id", requestId)
    .eq("customer_profile_id", profile.id)
    .maybeSingle();

  if (error) return { error: "Não foi possível validar a solicitação.", status: 503 as const };
  if (!serviceRequest) return { error: "A solicitação não existe ou não pertence à sua conta.", status: 404 as const };
  if (serviceRequest.status !== "draft" && serviceRequest.status !== "open") {
    return { error: "Arquivos só podem ser adicionados a solicitações em andamento.", status: 409 as const };
  }
  return { profile, serviceRequest };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!requestIdSchema.safeParse(id).success) {
    return Response.json({ error: "O identificador da solicitação é inválido." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return Response.json({ error: "Entre na sua conta para acessar os arquivos." }, { status: 401 });
  }

  const { data: media, error } = await supabase
    .from("request_media")
    .select("id, storage_path, media_type, created_at")
    .eq("request_id", id)
    .order("created_at")
    .limit(5);

  if (error) {
    return Response.json({ error: "Não foi possível carregar os arquivos autorizados." }, { status: 503 });
  }
  if (!media.length) return Response.json({ media: [] });

  const { data: signedUrls, error: signedUrlError } = await supabase.storage
    .from("request-media")
    .createSignedUrls(media.map((item) => item.storage_path), signedUrlLifetimeSeconds);

  if (signedUrlError || !signedUrls) {
    return Response.json({ error: "Não foi possível gerar links temporários para os arquivos." }, { status: 503 });
  }

  return Response.json({
    media: media.map((item, index) => ({
      id: item.id,
      mediaType: item.media_type,
      createdAt: item.created_at,
      signedUrl: signedUrls[index]?.signedUrl ?? null
    }))
  });
}

async function checkRateLimit(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  profileId: string,
  endpoint: string
) {
  const now = new Date();
  // Window: 5 minutes (300000 ms)
  const fiveMinAgo = new Date(now.getTime() - 300000);

  const { count, error } = await supabase
    .from("rate_limit_logs")
    .select("*", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("endpoint", endpoint)
    .gt("created_at", fiveMinAgo.toISOString());

  if (error) {
    console.error("Rate limit check error:", error);
    return { allowed: true, count: 0 }; // Allow on error
  }

  const LIMIT = 10; // 10 uploads per 5 minutes per user
  if ((count ?? 0) >= LIMIT) {
    return { allowed: false, count: count ?? 0 };
  }

  return { allowed: true, count: (count ?? 0) };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!requestIdSchema.safeParse(id).success) {
    return Response.json({ error: "O identificador da solicitação é inválido." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const access = await getCustomerRequest(supabase, id);
  if ("error" in access) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  // Rate limit check
  const rateLimit = await checkRateLimit(supabase, access.profile.id, "upload_request_media");
  if (!rateLimit.allowed) {
    return Response.json({ error: "Limite de uploads excedido. Tente novamente em alguns minutos." }, { status: 429 });
  }

  // Log the rate limit attempt (best-effort; failure does not block the operation)
  try {
    await supabase.from("rate_limit_logs").insert({
      profile_id: access.profile.id,
      endpoint: "upload_request_media"
    })
  } catch {
    // logging failure is non-fatal; execution continues
  }

  const contentLengthHeader = request.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : Number.NaN;
  if (!Number.isFinite(contentLength) || contentLength > maxImageSize + 65536) {
    return Response.json({ error: "O envio excede o limite de tamanho permitido." }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Envie uma imagem no formato de formulário multipart." }, { status: 400 });
  }

  const value = formData.get("file");
  if (!(value instanceof File)) {
    return Response.json({ error: "Selecione um arquivo de imagem." }, { status: 400 });
  }
  if (value.size < 1 || value.size > maxImageSize) {
    return Response.json({ error: "A imagem deve ter até 8 MB." }, { status: 413 });
  }

  const detected = detectRequestImageType(new Uint8Array(await value.arrayBuffer()));
  if (!detected || detected.mimeType !== value.type) {
    return Response.json({ error: "Use uma imagem JPEG, PNG ou WEBP válida." }, { status: 415 });
  }

  const { count, error: countError } = await supabase
    .from("request_media")
    .select("id", { count: "exact", head: true })
    .eq("request_id", id);

  if (countError) {
    return Response.json({ error: "Não foi possível verificar o limite de imagens." }, { status: 503 });
  }
  if ((count ?? 0) >= 5) {
    return Response.json({ error: "Cada solicitação pode conter até cinco imagens." }, { status: 409 });
  }

  const path = `${access.profile.id}/${id}/${randomUUID()}.${detected.extension}`;
  const { error: uploadError } = await supabase.storage
    .from("request-media")
    .upload(path, value, { contentType: detected.mimeType, upsert: false });

  if (uploadError) {
    return Response.json({ error: "O arquivo não pôde ser armazenado de forma privada." }, { status: 403 });
  }

  const { data: media, error: insertError } = await supabase
    .from("request_media")
    .insert({
      request_id: id,
      uploader_profile_id: access.profile.id,
      storage_path: path,
      media_type: detected.mimeType,
      byte_size: value.size
    })
    .select("id")
    .single();

  if (insertError) {
    const { error: cleanupError } = await supabase.storage.from("request-media").remove([path]);
    if (cleanupError) {
      console.error("Unable to clean up an unregistered request image", { code: cleanupError.name });
    }
    if (insertError.code === "23514") {
      return Response.json({ error: "Cada solicitação pode conter até cinco imagens em andamento." }, { status: 409 });
    }
    return Response.json({ error: "O arquivo foi enviado, mas seu registro não foi salvo." }, { status: 503 });
  }

  return Response.json({ id: media.id }, { status: 201 });
}
