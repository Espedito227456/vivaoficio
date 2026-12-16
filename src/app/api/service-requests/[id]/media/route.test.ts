// @vitest-environment node

import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  serverClient: null as unknown,
  adminClient: null as unknown
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.serverClient)
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => mocks.adminClient)
}));

import { POST } from "@/app/api/service-requests/[id]/media/route";

const requestId = "11111111-1111-4111-8111-111111111111";
const profileId = "22222222-2222-4222-8222-222222222222";
const reservationId = "33333333-3333-4333-8333-333333333333";
const mediaId = "44444444-4444-4444-8444-444444444444";
const userId = "55555555-5555-4555-8555-555555555555";

let state: {
  user: { id: string } | null;
  profile: { id: string; display_name: string; is_admin: boolean; status: string } | null;
  serviceRequest: { id: string; status: string } | null;
  reservation: Record<string, unknown> | null;
  reserveError: { code?: string; message: string } | null;
  uploadError: { code?: string; message: string } | null;
  downloadData: Blob | null;
  downloadError: { code?: string; message: string } | null;
  confirmError: { code?: string; message: string } | null;
  committedMedia: { id: string } | null;
  removeCalls: string[][];
  cancelCalls: string[];
  uploadCalls: Array<{ path: string; options: { contentType: string; upsert: boolean } }>;
  confirmCalls: Array<Record<string, unknown>>;
};

function installSupabaseMocks() {
  const serverClient = {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: state.user },
        error: null
      }))
    },
    from: vi.fn((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.profile, error: null })
            })
          })
        };
      }
      if (table === "professional_details") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null })
            })
          })
        };
      }
      if (table === "service_requests") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: state.serviceRequest, error: null })
              })
            })
          })
        };
      }
      if (table === "request_media") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.committedMedia, error: null })
            })
          })
        };
      }
      throw new Error(`Unexpected table ${table}`);
    }),
    rpc: vi.fn(async (name: string) => {
      if (name === "reserve_request_media_upload") {
        return {
          data: state.reserveError ? null : state.reservation ? [state.reservation] : [],
          error: state.reserveError
        };
      }
      throw new Error(`Unexpected server RPC ${name}`);
    })
  };

  const adminClient = {
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(async (path: string, _bytes: Buffer, options: { contentType: string; upsert: boolean }) => {
          state.uploadCalls.push({ path, options });
          return { error: state.uploadError };
        }),
        download: vi.fn(async () => ({
          data: state.downloadData,
          error: state.downloadError
        })),
        remove: vi.fn(async (paths: string[]) => {
          state.removeCalls.push(paths);
          return { error: null };
        })
      }))
    },
    rpc: vi.fn(async (name: string, params: Record<string, unknown>) => {
      if (name === "cancel_request_media_upload") {
        state.cancelCalls.push(String(params.p_reservation_id));
        return { data: true, error: null };
      }
      if (name === "confirm_request_media_upload") {
        state.confirmCalls.push(params);
        return { data: state.confirmError ? null : mediaId, error: state.confirmError };
      }
      throw new Error(`Unexpected admin RPC ${name}`);
    })
  };

  mocks.serverClient = serverClient;
  mocks.adminClient = adminClient;
}

async function makeRequest(
  bytes: Uint8Array,
  mimeType = "image/png",
  headers: Record<string, string> = {}
) {
  const form = new FormData();
  const fileBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(fileBuffer).set(bytes);
  form.set("file", new File([fileBuffer], "upload.png", { type: mimeType }));
  return new Request(`http://localhost/api/service-requests/${requestId}/media`, {
    method: "POST",
    headers,
    body: form
  });
}

async function invokePost(request: Request) {
  return POST(request, { params: Promise.resolve({ id: requestId }) });
}

describe("request media upload API", () => {
  let validPng: Buffer;

  beforeEach(async () => {
    state = {
      user: { id: userId },
      profile: { id: profileId, display_name: "Pessoa", is_admin: false, status: "active" },
      serviceRequest: { id: requestId, status: "open" },
      reservation: {
        reservation_id: reservationId,
        storage_path: `${profileId}/${requestId}/${reservationId}.png`,
        status: "pending",
        reused: false
      },
      reserveError: null,
      uploadError: null,
      downloadData: null,
      downloadError: { code: "404", message: "not found" },
      confirmError: null,
      committedMedia: null,
      removeCalls: [],
      cancelCalls: [],
      uploadCalls: [],
      confirmCalls: []
    };
    installSupabaseMocks();
    validPng = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: 40, g: 80, b: 120 }
      }
    }).png().toBuffer();
  });

  it("rejects an unauthenticated user", async () => {
    state.user = null;
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(401);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("rejects a suspended account", async () => {
    state.profile = { id: profileId, display_name: "Pessoa", is_admin: false, status: "suspended" };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(403);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("rejects requests not owned by the authenticated customer", async () => {
    state.serviceRequest = null;
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(404);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("rejects requests in a disallowed state", async () => {
    state.serviceRequest = { id: requestId, status: "cancelled" };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(409);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("rejects files larger than 8 MiB", async () => {
    const oversized = Buffer.alloc(8 * 1024 * 1024 + 1);

    const response = await invokePost(await makeRequest(oversized));

    expect(response.status).toBe(413);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("rejects a declared MIME that differs from the file signature", async () => {
    const response = await invokePost(await makeRequest(validPng, "image/jpeg"));

    expect(response.status).toBe(415);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("rejects truncated image data after server-side decoding", async () => {
    const response = await invokePost(await makeRequest(
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ));

    expect(response.status).toBe(415);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("returns a conflict when the database rejects a reservation", async () => {
    state.reserveError = { code: "23514", message: "image limit exceeded" };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(409);
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("uploads through the server admin client and confirms the reservation", async () => {
    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ id: mediaId, reused: false });
    expect(state.uploadCalls).toHaveLength(1);
    expect(state.uploadCalls[0].path).toBe(
      `${profileId}/${requestId}/${reservationId}.png`
    );
    expect(state.confirmCalls).toHaveLength(1);
    expect(state.confirmCalls[0].p_content_sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("removes the object and cancels the reservation when storage upload fails", async () => {
    state.uploadError = { code: "storage_failure", message: "upload failed" };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(503);
    expect(state.removeCalls).toEqual([[
      `${profileId}/${requestId}/${reservationId}.png`
    ]]);
    expect(state.cancelCalls).toEqual([reservationId]);
    expect(state.confirmCalls).toHaveLength(0);
  });

  it("reuses a matching object after an interrupted request and confirms it", async () => {
    state.uploadError = { code: "already_exists", message: "object already exists" };
    const fileBuffer = new ArrayBuffer(validPng.byteLength);
    new Uint8Array(fileBuffer).set(validPng);
    state.downloadData = new Blob([fileBuffer], { type: "image/png" });
    state.downloadError = null;
    state.reservation = {
      reservation_id: reservationId,
      storage_path: `${profileId}/${requestId}/${reservationId}.png`,
      status: "pending",
      reused: true
    };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(201);
    expect(state.confirmCalls).toHaveLength(1);
    expect(state.removeCalls).toHaveLength(0);
    expect(state.cancelCalls).toHaveLength(0);
  });

  it("removes an object with content that does not match the reservation", async () => {
    state.uploadError = { code: "already_exists", message: "object already exists" };
    state.downloadData = new Blob(["different object"], { type: "image/png" });
    state.downloadError = null;
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(409);
    expect(state.removeCalls).toEqual([[
      `${profileId}/${requestId}/${reservationId}.png`
    ]]);
    expect(state.cancelCalls).toEqual([reservationId]);
    expect(state.confirmCalls).toHaveLength(0);
  });

  it("compensates storage and reservation when confirmation fails", async () => {
    state.confirmError = { code: "database_failure", message: "confirmation failed" };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(503);
    expect(state.removeCalls).toEqual([[
      `${profileId}/${requestId}/${reservationId}.png`
    ]]);
    expect(state.cancelCalls).toEqual([reservationId]);
  });

  it("returns the existing media record when an idempotency key is replayed", async () => {
    state.reservation = {
      reservation_id: reservationId,
      storage_path: `${profileId}/${requestId}/${reservationId}.png`,
      status: "completed",
      reused: true
    };
    state.committedMedia = { id: mediaId };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng, "image/png", {
      "Idempotency-Key": "replay-test-key-0001"
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ id: mediaId, reused: true });
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("returns 429 when the database rate limit rejects the reservation", async () => {
    state.reserveError = { code: "54000", message: "rate_limit_exceeded" };
    installSupabaseMocks();

    const response = await invokePost(await makeRequest(validPng));

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toEqual({
      error: "Limite de uploads excedido. Tente novamente em alguns minutos."
    });
    expect(state.uploadCalls).toHaveLength(0);
  });

  it("returns 429 consistently for simultaneous uploads over the limit", async () => {
    state.reserveError = { code: "54000", message: "rate_limit_exceeded" };
    installSupabaseMocks();

    const responses = await Promise.all(
      Array.from({ length: 5 }, async () => invokePost(await makeRequest(validPng)))
    );

    expect(responses.map((response) => response.status)).toEqual([429, 429, 429, 429, 429]);
    expect(state.uploadCalls).toHaveLength(0);
  });
});
