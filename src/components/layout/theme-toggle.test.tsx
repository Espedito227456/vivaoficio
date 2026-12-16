import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { THEME_STORAGE_KEY } from "@/lib/theme";

afterEach(() => {
  cleanup();
  document.documentElement.dataset.theme = "light";
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("ThemeToggle", () => {
  it("alterna para escuro na hora e salva a preferencia", async () => {
    document.documentElement.dataset.theme = "light";
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole("button", { name: "Usar tema escuro" }));

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(
      await screen.findByRole("button", { name: "Usar tema claro" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("volta para claro e atualiza a preferencia salva", () => {
    document.documentElement.dataset.theme = "dark";
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    render(<ThemeToggle />);

    fireEvent.click(screen.getByRole("button", { name: "Usar tema claro" }));

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("hidrata sem erro mesmo com tema escuro salvo", async () => {
    document.documentElement.dataset.theme = "dark";
    const html = renderToString(<ThemeToggle />);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <ThemeToggle />);
    });

    const hydrationErrors = consoleError.mock.calls.filter((call) =>
      String(call[0]).toLowerCase().includes("hydrat")
    );
    expect(hydrationErrors).toHaveLength(0);
    await act(async () => root?.unmount());
    container.remove();
  });
});
