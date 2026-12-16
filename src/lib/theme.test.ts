import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyTheme,
  DEFAULT_THEME,
  getStoredTheme,
  persistTheme,
  THEME_STORAGE_KEY,
  themeInitScript
} from "@/lib/theme";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    }
  };
}

describe("tema claro/escuro", () => {
  it("claro e o padrao na primeira visita", () => {
    expect(DEFAULT_THEME).toBe("light");
    expect(getStoredTheme(fakeStorage())).toBe("light");
  });

  it("respeita a preferencia salva no dispositivo", () => {
    expect(getStoredTheme(fakeStorage({ [THEME_STORAGE_KEY]: "dark" }))).toBe("dark");
    expect(getStoredTheme(fakeStorage({ [THEME_STORAGE_KEY]: "light" }))).toBe("light");
  });

  it("valor invalido ou armazenamento quebrado volta ao claro", () => {
    expect(getStoredTheme(fakeStorage({ [THEME_STORAGE_KEY]: "azul" }))).toBe("light");
    expect(
      getStoredTheme({
        getItem: () => {
          throw new Error("bloqueado");
        }
      })
    ).toBe("light");
  });

  it("persiste a escolha e aplica no elemento raiz", () => {
    const storage = fakeStorage();
    persistTheme("dark", storage);
    expect(storage.data[THEME_STORAGE_KEY]).toBe("dark");

    const root = document.createElement("html");
    applyTheme("dark", root);
    expect(root.dataset.theme).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
    applyTheme("light", root);
    expect(root.dataset.theme).toBe("light");
  });

  it("script pre-pintura le a chave salva e tem claro como padrao", () => {
    expect(themeInitScript).toContain(THEME_STORAGE_KEY);
    expect(themeInitScript).toContain('"light"');
    expect(themeInitScript).toContain("dataset.theme");
  });
});

// Contraste WCAG dos pares principais dos dois temas, calculado dos
// tokens reais em replica/design/tokens.css.
function parseTokens(css: string, selector: string): Record<string, string> {
  const block = css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`));
  const tokens: Record<string, string> = {};
  for (const match of block?.[1].matchAll(/(--color-[\w-]+):\s*(#[0-9a-fA-F]{6})/g) ?? []) {
    tokens[match[1]] = match[2];
  }
  return tokens;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a
  );
  return (lighter + 0.05) / (darker + 0.05);
}

describe("contraste dos tokens", () => {
  const css = readFileSync(
    path.resolve(process.cwd(), "replica/design/tokens.css"),
    "utf8"
  );
  const light = parseTokens(css, ":root");
  const dark = { ...light, ...parseTokens(css, '[data-theme="dark"]') };

  const pairs: [string, string][] = [
    ["--color-text", "--color-bg"],
    ["--color-text", "--color-surface"],
    ["--color-text-muted", "--color-bg"],
    ["--color-on-accent", "--color-accent"],
    ["--color-accent", "--color-bg"],
    ["--color-accent", "--color-accent-soft"],
    ["--color-on-secondary", "--color-secondary"],
    ["--color-on-danger", "--color-danger"],
    ["--color-nav-active", "--color-nav-bg"],
    ["--color-nav-text", "--color-nav-bg"],
    ["--color-on-sun", "--color-sun"],
    ["--color-coral-text", "--color-bg"]
  ];

  it.each([
    ["claro", light],
    ["escuro", dark]
  ])("tema %s passa WCAG AA nos pares principais", (_name, tokens) => {
    for (const [foreground, background] of pairs) {
      expect(
        contrast(tokens[foreground], tokens[background]),
        `${foreground} sobre ${background}`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("paleta aprovada esta nos tokens", () => {
    expect(light["--color-bg"]).toBe("#fffaf2");
    expect(light["--color-accent"]).toBe("#0c2d48");
    expect(light["--color-secondary"]).toBe("#ff5a3c");
    expect(light["--color-sun"]).toBe("#ffd166");
    expect(dark["--color-bg"]).toBe("#0a1622");
  });
});
