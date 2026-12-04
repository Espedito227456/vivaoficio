import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  interactive?: boolean;
}

export function Card({ children, className = "", interactive = false, ...props }: CardProps) {
  return (
    <section
      className={`rounded-lg border border-border bg-surface p-5 shadow-card sm:p-6 ${interactive ? "transition hover:-translate-y-0.5 hover:shadow-pop" : ""} ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}
