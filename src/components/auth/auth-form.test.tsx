import { act, fireEvent } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth/auth-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() })
}));

// Assercoes movidas do antigo screen-view.test.tsx (telas C02/C03 do
// molde demo) para o AuthForm real da conta dual, sem perda de
// cobertura: HTML do servidor e cliente concordam em method="post", a
// hidratacao e limpa e o submit e interceptado e enviado exclusivamente
// como fetch POST JSON, sem tipo de conta e sem dados na URL. fetch e
// mockado; nenhuma autenticacao real acontece aqui.
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("auth form hydration and submission safety", () => {
  it.each([
    ["signup", "form-criar-conta"],
    ["login", "form-entrar"]
  ] as const)("server-renders %s with method=\"post\" in the generated HTML", (mode, formId) => {
    const html = renderToString(<AuthForm mode={mode} />);
    const formTag = html.match(new RegExp(`<form[^>]*id="${formId}"[^>]*>`))?.[0];
    expect(formTag).toBeDefined();
    expect(formTag).toContain('method="post"');
    // Conta dual: nenhum campo de tipo de conta no formulario.
    expect(html).not.toContain("accountType");
  });

  it("hydrates /criar-conta without mismatch and keeps method=post", async () => {
    const html = renderToString(<AuthForm mode="signup" />);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);

    const errors: unknown[][] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args);
    });

    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <AuthForm mode="signup" />);
    });

    const hydrationErrors = errors.filter((args) =>
      args.some(
        (arg) =>
          typeof arg === "string" &&
          (arg.includes("hydrat") || arg.includes("didn't match") || arg.includes("did not match"))
      )
    );
    expect(hydrationErrors).toEqual([]);

    const form = container.querySelector<HTMLFormElement>("#form-criar-conta");
    expect(form).not.toBeNull();
    expect(form?.method).toBe("post");

    await act(async () => root?.unmount());
  });

  it("intercepts submit and sends signup exclusively as fetch POST JSON", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ message: "Conta criada. Confirme seu email para liberar o acesso." })
    }));
    vi.stubGlobal("fetch", fetchMock);

    const html = renderToString(<AuthForm mode="signup" />);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);

    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <AuthForm mode="signup" />);
    });

    const setField = (name: string, value: string) => {
      const input = container.querySelector<HTMLInputElement>(`input[name="${name}"]`);
      if (!input) throw new Error(`field ${name} not found`);
      fireEvent.change(input, { target: { value } });
    };
    setField("name", "Pessoa Teste");
    setField("email", "pessoa@example.com");
    setField("phone", "11999998888");
    setField("password", "senha-de-teste");

    const form = container.querySelector<HTMLFormElement>("#form-criar-conta");
    if (!form) throw new Error("form-criar-conta not found");
    expect(form.method).toBe("post");

    // fireEvent.submit returns false when a handler calls preventDefault,
    // i.e. the browser would NOT perform a native submission.
    let notPrevented = true;
    await act(async () => {
      notPrevented = fireEvent.submit(form);
    });
    expect(notPrevented).toBe(false);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/auth/signup");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(payload).toMatchObject({
      displayName: "Pessoa Teste",
      email: "pessoa@example.com",
      phone: "11999998888"
    });
    expect(payload).not.toHaveProperty("accountType");
    // Credentials travel in the JSON body only — never in the URL.
    expect(url).not.toContain("senha-de-teste");
    expect(window.location.search).toBe("");

    await act(async () => root?.unmount());
    vi.unstubAllGlobals();
  });
});
