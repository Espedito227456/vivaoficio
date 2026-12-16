"use client";

import { faMoon, faSun } from "@fortawesome/free-solid-svg-icons";
import { useSyncExternalStore } from "react";
import { FaIcon } from "@/components/ui/icon";
import {
  applyTheme,
  DEFAULT_THEME,
  isTheme,
  persistTheme,
  type Theme
} from "@/lib/theme";

// O tema vive no atributo data-theme do <html> (aplicado antes da
// pintura pelo script do layout). useSyncExternalStore le esse valor sem
// divergencia de hidratacao: o servidor assume claro e o cliente
// sincroniza com o tema salvo logo apos hidratar.
function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-theme"],
    attributes: true
  });
  return () => observer.disconnect();
}

function getThemeSnapshot(): Theme {
  const current = document.documentElement.dataset.theme;
  return isTheme(current) ? current : DEFAULT_THEME;
}

function getServerThemeSnapshot(): Theme {
  return DEFAULT_THEME;
}

// Botao lua/sol do cabecalho: alterna na hora, sem recarregar, e salva a
// preferencia no dispositivo. Os dois icones sao renderizados e o CSS
// mostra o certo conforme data-theme, entao nao ha flash de icone.
export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );
  const isDark = theme === "dark";

  function toggleTheme() {
    const next: Theme = isDark ? "light" : "dark";
    applyTheme(next, document.documentElement);
    persistTheme(next, window.localStorage);
  }

  return (
    <button
      aria-label={isDark ? "Usar tema claro" : "Usar tema escuro"}
      aria-pressed={isDark}
      className="grid size-12 shrink-0 place-items-center rounded-full bg-nav-bg text-sun transition-colors hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      onClick={toggleTheme}
      type="button"
    >
      <span className="theme-icon-moon">
        <FaIcon className="size-5" icon={faMoon} />
      </span>
      <span className="theme-icon-sun">
        <FaIcon className="size-5" icon={faSun} />
      </span>
    </button>
  );
}
