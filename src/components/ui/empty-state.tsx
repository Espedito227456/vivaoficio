import { faInbox } from "@fortawesome/free-solid-svg-icons";
import { FaIcon } from "@/components/ui/icon";
import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-border-input bg-surface-muted px-5 py-10 text-center">
      <span aria-hidden="true" className="mb-3 grid size-14 place-items-center rounded-full bg-accent-soft text-accent"><FaIcon className="size-6" icon={faInbox} /></span>
      <h3 className="text-lg font-semibold text-text">{title}</h3>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
