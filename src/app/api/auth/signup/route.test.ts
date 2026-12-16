// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  serverClient: null as unknown
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.serverClient)
}));

import { POST } from "@/app/api/auth/signup/route";

let signUpCalls: Array<Record<string, unknown>>;
let signUpResult: { data: { user: { id: string } | null }; error: { message: string } | null };

function installSupabaseMocks() {
  mocks.serverClient = {
    auth: {
      signUp: vi.fn(async (params: Record<string, unknown>) => {
        signUpCalls.push(params);
        return signUpResult;
      })
    }
  };
}

function makeRequest(body: unknown) {
  return new Request("http://127.0.0.1:3000/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

const validBody = {
  accountType: "customer",
  displayName: "Pessoa de teste",
  email: "test@example.com",
  phone: "(11) 99999-1234",
  password: "senha-de-teste-123"
};

beforeEach(() => {
  signUpCalls = [];
  signUpResult = { data: { user: { id: "user-1" } }, error: null };
  installSupabaseMocks();
});

describe("POST /api/auth/signup", () => {
  it("accepts the payload the signup form sends and asks for email confirmation", async () => {
    const response = await POST(makeRequest(validBody));
    expect(response.status).toBe(201);
    expect(signUpCalls).toHaveLength(1);
    expect(signUpCalls[0]).toMatchObject({
      email: "test@example.com",
      phone: "+5511999991234",
      options: {
        data: { account_type: "customer", display_name: "Pessoa de teste" }
      }
    });
    const options = signUpCalls[0].options as { emailRedirectTo: string };
    expect(options.emailRedirectTo).toContain("/auth/callback");
    expect(options.emailRedirectTo).toContain("next=%2Fcliente%2Fpedidos");
  });

  it("rejects an invalid payload without calling Supabase Auth", async () => {
    const response = await POST(makeRequest({ ...validBody, password: "curta" }));
    expect(response.status).toBe(400);
    expect(signUpCalls).toHaveLength(0);
  });

  it("never echoes the password back in error responses", async () => {
    signUpResult = {
      data: { user: null },
      error: { message: `upstream failure for ${validBody.password}` }
    };
    const response = await POST(makeRequest(validBody));
    const text = await response.text();
    expect(response.status).toBe(400);
    expect(text).not.toContain(validBody.password);
  });
});
