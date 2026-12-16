import type { ChangeEvent } from "react";
import type { FieldSpec } from "@/lib/screens";

interface FieldProps {
  field: FieldSpec;
  value: string;
  error?: string;
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
}

export function Field({ field, value, error, onChange }: FieldProps) {
  const inputId = `field-${field.name}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [field.hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined;
  const controlClasses = `min-h-12 w-full rounded-md border bg-surface px-4 py-2 text-base text-text shadow-sm outline-none transition placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-focus ${error ? "border-danger" : "border-input"}`;

  return (
    <div className="grid gap-2">
      <label className="text-sm font-semibold text-text" htmlFor={inputId}>
        {field.label}
        {field.required ? <span aria-hidden="true" className="ml-1 text-danger">*</span> : null}
      </label>
      {field.kind === "textarea" ? (
        <textarea
          id={inputId}
          name={field.name}
          value={value}
          onChange={onChange}
          required={field.required}
          minLength={field.minLength}
          maxLength={field.maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${controlClasses} min-h-32 resize-y`}
        />
      ) : field.kind === "select" ? (
        <select
          id={inputId}
          name={field.name}
          value={value}
          onChange={onChange}
          required={field.required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={controlClasses}
        >
          <option value="">Selecione uma opção</option>
          {(field.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={inputId}
          name={field.name}
          type={field.kind === "search" ? "search" : field.kind}
          value={value}
          onChange={onChange}
          required={field.required}
          minLength={field.minLength}
          maxLength={field.maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={controlClasses}
        />
      )}
      {field.hint ? <p className="text-xs leading-5 text-muted" id={hintId}>{field.hint}</p> : null}
      {error ? <p className="text-sm text-danger" id={errorId}>{error}</p> : null}
    </div>
  );
}
