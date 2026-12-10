import { createHash } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateAndNormalizeRequestImage } from "@/lib/storage/image";

const requestIdSchema = z.uuid();
const maxImageSize = 8 * 1024 * 1024;
const maxMultipartOverhead = 65536;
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

function getErrorCode(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String(error.code).slice(0, 40);
  }
  return "unknown";
}

function logUploadFailure(operation: string, error: unknown) {
  console.error(`Request media ${operation} failed`, { code: getErrorCode(error) });
}

async function readBoundedBody(request: Request, maxBytes: number) {
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function cancelReservation(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  reservationId: string
) {
  try {
    const { error } = await admin.rpc("cancel_request_media_upload", {
      p_reservation_id: reservationId
    });
    if (error) logUploadFailure("reservation cancellation", error);
  } catch (error) {
    logUploadFailure("reservation cancellation", error);
  }
}

async function removeReservedObject(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  storagePath: string
) {
  try {
    const { error } = await admin.storage.from("request-media").remove([storagePath]);
    if (error) logUploadFailure("storage compensation", error);
  } catch (error) {
    logUploadFailure("storage compensation", error);
  }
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
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
  if (contentLength !== null && (!Number.isFinite(contentLength) || contentLength > maxImageSize + maxMultipartOverhead)) {
    return Response.json({ error: "O envio excede o limite de tamanho permitido." }, { status: 413 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    return Response.json({ error: "Envie uma imagem no formato de formulário multipart." }, { status: 400 });
  }

  let formData: FormData;
  try {
    const boundedBody = await readBoundedBody(request, maxImageSize + maxMultipartOverhead);
    if (!boundedBody) {
      return Response.json({ error: "O envio excede o limite de tamanho permitido." }, { status: 413 });
    }
    formData = await new Response(boundedBody, {
      headers: { "content-type": contentType }
    }).formData();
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

  const image = await validateAndNormalizeRequestImage(
    new Uint8Array(await value.arrayBuffer()),
    value.type
  );
  if (!image) {
    return Response.json({ error: "Use uma imagem JPEG, PNG ou WEBP válida." }, { status: 415 });
  }

  const contentSha256 = createHash("sha256").update(image.bytes).digest("hex");
  const requestedIdempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (requestedIdempotencyKey && !/^[A-Za-z0-9._:-]{16,128}$/.test(requestedIdempotencyKey)) {
    return Response.json({ error: "A chave de idempotência é inválida." }, { status: 400 });
  }

  const idempotencyKey = requestedIdempotencyKey
    ?? createHash("sha256")
      .update(`${access.profile.id}:${id}:${contentSha256}`)
      .digest("hex");

  let admin: ReturnType<typeof createSupabaseAdminClient>;
  try {
    admin = createSupabaseAdminClient();
  } catch (error) {
    logUploadFailure("admin client configuration", error);
    return Response.json({ error: "O serviço de armazenamento não está configurado." }, { status: 503 });
  }

  const { data: reservations, error: reservationError } = await supabase.rpc(
    "reserve_request_media_upload",
    {
      p_request_id: id,
      p_idempotency_key: idempotencyKey,
      p_media_type: image.mimeType,
      p_byte_size: image.bytes.byteLength,
      p_content_sha256: contentSha256
    }
  );

  if (reservationError) {
    const status = reservationError.code === "23505" || /limit|idempotency|unavailable|active|owner|status/i.test(reservationError.message)
      ? 409
      : 503;
    return Response.json({ error: "Não foi possível reservar o envio da imagem." }, { status });
  }

  const reservation = reservations?.[0];
  if (!reservation || !["pending", "completed"].includes(reservation.status)) {
    return Response.json({ error: "A reserva de envio retornou um estado inválido." }, { status: 503 });
  }

  const expectedPath = `${access.profile.id}/${id}/${reservation.reservation_id}.${image.extension}`;
  if (reservation.storage_path !== expectedPath) {
    if (reservation.status === "pending") {
      await cancelReservation(admin, reservation.reservation_id);
    }
    return Response.json({ error: "A reserva de envio retornou um caminho inválido." }, { status: 503 });
  }

  if (reservation.status === "completed") {
    const { data: media, error } = await supabase
      .from("request_media")
      .select("id")
      .eq("storage_path", reservation.storage_path)
      .maybeSingle();
    if (error || !media) {
      logUploadFailure("idempotent media lookup", error);
      return Response.json({ error: "Não foi possível recuperar o envio já concluído." }, { status: 503 });
    }
    return Response.json({ id: media.id, reused: true });
  }

  const fileBytes = Buffer.from(image.bytes);
  let uploadError: unknown = null;
  try {
    const result = await admin.storage
      .from("request-media")
      .upload(reservation.storage_path, fileBytes, {
        contentType: image.mimeType,
        upsert: false
      });
    uploadError = result.error;
  } catch (error) {
    uploadError = error;
  }

  if (uploadError) {
    let existingObject: Blob | null = null;
    let downloadError: unknown = null;
    try {
      const result = await admin.storage
        .from("request-media")
        .download(reservation.storage_path);
      existingObject = result.data;
      downloadError = result.error;
    } catch (error) {
      downloadError = error;
    }

    if (!downloadError && existingObject) {
      const existingBytes = Buffer.from(await existingObject.arrayBuffer());
      const existingHash = createHash("sha256").update(existingBytes).digest("hex");
      if (existingHash !== contentSha256) {
        await removeReservedObject(admin, reservation.storage_path);
        await cancelReservation(admin, reservation.reservation_id);
        return Response.json({ error: "Já existe um objeto incompatível com esta reserva." }, { status: 409 });
      }
    } else {
      logUploadFailure("storage upload", uploadError);
      if (downloadError) logUploadFailure("storage retry lookup", downloadError);
      await removeReservedObject(admin, reservation.storage_path);
      await cancelReservation(admin, reservation.reservation_id);
      return Response.json({ error: "O arquivo não pôde ser armazenado de forma privada." }, { status: 503 });
    }
  }

  let mediaId: string | null = null;
  let confirmationError: unknown = null;
  try {
    const result = await admin.rpc("confirm_request_media_upload", {
      p_reservation_id: reservation.reservation_id,
      p_storage_path: reservation.storage_path,
      p_media_type: image.mimeType,
      p_byte_size: image.bytes.byteLength,
      p_content_sha256: contentSha256
    });
    mediaId = result.data;
    confirmationError = result.error;
  } catch (error) {
    confirmationError = error;
  }

  if (confirmationError || !mediaId) {
    if (confirmationError) logUploadFailure("reservation confirmation", confirmationError);
    const { data: committedMedia, error: lookupError } = await supabase
      .from("request_media")
      .select("id")
      .eq("storage_path", reservation.storage_path)
      .maybeSingle();
    if (!lookupError && committedMedia) {
      return Response.json({ id: committedMedia.id, reused: true });
    }

    if (lookupError) logUploadFailure("confirmation recovery lookup", lookupError);
    await removeReservedObject(admin, reservation.storage_path);
    await cancelReservation(admin, reservation.reservation_id);
    return Response.json({ error: "O envio não foi confirmado." }, { status: 503 });
  }

  return Response.json({ id: mediaId, reused: false }, { status: 201 });
}
