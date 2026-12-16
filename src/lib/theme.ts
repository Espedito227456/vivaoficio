// Tema claro/escuro do redesign: claro e o padrao na primeira visita;
// a escolha da pessoa fica salva no dispositivo (localStorage) e vence
// nas visitas seguintes. E preferencia de interface apenas: nao carrega
// nenhum valor de autorizacao.
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "vivaoficio-theme";
export const DEFAULT_THEME: Theme = "light";

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export function getStoredTheme(storage: Pick<Storage, "getItem">): Theme {
  try {
    const stored = storage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(theme: Theme, root: HTMLElement): void {
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function persistTheme(theme: Theme, storage: Pick<Storage, "setItem">): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Armazenamento indisponivel (ex.: modo privado): o tema vale para a
    // sessao atual e volta ao padrao claro na proxima visita.
  }
}

// Script minimo executado antes da primeira pintura (inline no <head>)
// para aplicar o tema salvo sem piscar o tema errado e sem erro de
// hidratacao: o servidor renderiza claro e este script corrige o
// atributo data-theme antes de o React hidratar.
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY
)});if(t!=="dark"&&t!=="light"){t=${JSON.stringify(
  DEFAULT_THEME
)};}document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme=${JSON.stringify(
  DEFAULT_THEME
)};}})();`;
