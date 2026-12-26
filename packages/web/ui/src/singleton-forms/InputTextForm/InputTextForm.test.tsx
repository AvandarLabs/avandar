import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InputTextForm } from "./InputTextForm";

/** Types like a browser: each keystroke extends what the input shows. */
function _typeCharacters(text: string): void {
  const input = screen.getByRole<HTMLInputElement>("textbox");
  [...text].forEach((character) => {
    fireEvent.change(input, { target: { value: input.value + character } });
  });
}

describe("InputTextForm", () => {
  it("enables submit once an input that started empty has valid text", () => {
    render(
      <MantineProvider>
        <InputTextForm
          validateOnChange
          defaultValue=""
          label="Name"
          onSubmit={vi.fn()}
        />
      </MantineProvider>,
    );
    const submitButton = screen.getByRole("button", { name: /Submit/i });
    expect(submitButton).toBeDisabled();

    _typeCharacters("a");

    expect(submitButton).toBeEnabled();
  });

  it("disables submit again when the text becomes invalid", () => {
    render(
      <MantineProvider>
        <InputTextForm
          validateOnChange
          defaultValue="Ada"
          label="Name"
          onSubmit={vi.fn()}
        />
      </MantineProvider>,
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: " " } });

    expect(screen.getByRole("button", { name: /Submit/i })).toBeDisabled();
  });

  it("submits the text as typed", () => {
    const onSubmit = vi.fn();
    render(
      <MantineProvider>
        <InputTextForm defaultValue="" label="Name" onSubmit={onSubmit} />
      </MantineProvider>,
    );

    _typeCharacters("ada ");
    fireEvent.click(screen.getByRole("button", { name: /Submit/i }));

    expect(onSubmit).toHaveBeenCalledWith("ada ");
  });
});
