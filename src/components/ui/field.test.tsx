import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Field } from "@/components/ui/field";

describe("Field", () => {
  it("associates labels, hints, and validation messages with the input", () => {
    render(
      <Field
        error="Digite um email válido."
        field={{ name: "email", label: "Email", kind: "email", hint: "Usaremos seu email." }}
        onChange={vi.fn()}
        value=""
      />
    );

    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Usaremos seu email. Digite um email válido.");
  });

  it("forwards changes and renders selects with explicit options", () => {
    const onChange = vi.fn();
    render(
      <Field
        field={{ name: "state", label: "Estado", kind: "select", required: true, options: ["SP", "RJ"] }}
        onChange={onChange}
        value=""
      />
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Estado" }), { target: { value: "RJ" } });
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByRole("option", { name: "RJ" })).toBeInTheDocument();
  });
});
