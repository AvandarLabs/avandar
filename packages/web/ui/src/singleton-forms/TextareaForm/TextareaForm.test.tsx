import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TextareaForm } from "./TextareaForm";

describe("TextareaForm", () => {
  it("rejects whitespace for a required textarea in field mode", () => {
    const onSubmit = vi.fn();
    render(
      <MantineProvider>
        <TextareaForm
          asField
          required
          validateOnChange
          defaultValue="   "
          label="Notes"
          onSubmit={onSubmit}
        />
      </MantineProvider>,
    );

    const submitButton = screen.getByRole("button", { name: /Submit/i });
    expect(submitButton).toBeDisabled();

    fireEvent.keyDown(screen.getByRole("textbox"), {
      key: "Enter",
      ctrlKey: true,
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("This field cannot be empty")).toBeInTheDocument();
  });

  it("allows submitting non-empty text in a required field-mode textarea", () => {
    const onSubmit = vi.fn();
    render(
      <MantineProvider>
        <TextareaForm
          asField
          required
          validateOnChange
          defaultValue="Valid notes"
          label="Notes"
          onSubmit={onSubmit}
        />
      </MantineProvider>,
    );

    const submitButton = screen.getByRole("button", { name: /Submit/i });
    expect(submitButton).toBeEnabled();

    fireEvent.click(submitButton);
    expect(onSubmit).toHaveBeenCalledWith("Valid notes", undefined);
  });
});
