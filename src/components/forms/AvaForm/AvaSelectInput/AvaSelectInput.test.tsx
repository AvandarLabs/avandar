import { describe, expect, it, vi } from "vitest";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { fireEvent, render, screen, waitFor } from "@/test-utils";

describe("AvaSelectInput", () => {
  it("submits the option picked in a select field", async () => {
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    render(
      <AvaForm
        fields={{
          role: {
            key: "role",
            type: "select",
            initialValue: "viewer",
            label: "Role",
            data: [
              { value: "viewer", label: "Viewer" },
              { value: "editor", label: "Editor" },
            ],
            onChange,
          },
        }}
        formElements={["role"]}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole("combobox", { name: "Role" }));
    fireEvent.click(
      await screen.findByRole("option", { hidden: true, name: "Editor" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    await waitFor(() => {
      return expect(onSubmit).toHaveBeenCalledWith(
        { role: "editor" },
        expect.anything(),
      );
    });
    expect(onChange).toHaveBeenCalledWith(
      "editor",
      expect.objectContaining({ value: "editor" }),
    );
  });

  it("keeps the field schemas off the select's input element", () => {
    render(
      <AvaForm
        fields={{
          role: {
            key: "role",
            type: "select",
            initialValue: "viewer",
            label: "Role",
            data: [{ value: "viewer", label: "Viewer" }],
          },
        }}
        formElements={["role"]}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Role" })).not.toHaveAttribute(
      "fields",
    );
  });
});
