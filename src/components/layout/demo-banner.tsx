import { faFlask } from "@fortawesome/free-solid-svg-icons";
import { FaIcon } from "@/components/ui/icon";

export function DemoBanner() {
  return (
    <div className="border-b border-border bg-surface-muted px-4 py-2 text-center text-xs font-medium text-text sm:text-sm">
      <span className="inline-flex items-center justify-center gap-2">
        <FaIcon className="size-4 text-accent" icon={faFlask} />
        Backend em desenvolvimento — contas e solicitações usam Supabase; outras telas ainda são demonstrativas e pagamentos reais estão desativados.
      </span>
    </div>
  );
}
