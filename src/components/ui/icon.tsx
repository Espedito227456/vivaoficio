import { config, type IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

// Font Awesome e a biblioteca oficial de icones (redesign Etapa 1).
// O CSS e importado uma unica vez no layout raiz; autoAddCss desligado
// evita estilo duplicado e divergencia de hidratacao.
config.autoAddCss = false;

export type { IconDefinition };

interface FaIconProps {
  icon: IconDefinition;
  className?: string;
}

// Icone decorativo padrao: o rotulo em texto acompanha o icone nas telas,
// entao ele sai da arvore de acessibilidade.
export function FaIcon({ icon, className = "size-5" }: FaIconProps) {
  return (
    <FontAwesomeIcon
      aria-hidden="true"
      className={className}
      fixedWidth
      focusable="false"
      icon={icon}
    />
  );
}
