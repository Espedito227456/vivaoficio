import type { ReactNode } from "react";

interface AlertProps {
  children: ReactNode;
  tone?: "info" | "success" | "warning" | "danger";
  role?: "status" | "alert";
}

const toneClasses = {
  info: "border-border bg-info-surface text-text",
  success: "border-border bg-success-surface text-text",
  warning: "border-border bg-warning-surface text-text",
  danger: "border-border bg-danger-surface text-text"
};

export function Alert({ children, tone = "info", role = "status" }: AlertProps) {
  return (
    <div className={`rounded-md border p-4 text-sm ${toneClasses[tone]}`} role={role}>
      {children}
    </div>
  );
}
