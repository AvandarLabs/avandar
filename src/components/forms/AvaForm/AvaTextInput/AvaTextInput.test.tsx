import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { act, fireEvent, render, screen } from "@/test-utils";
import { typeCharacters } from "@/test-utils/typeCharacters";

/** A form with one "Username" field whose `onChange` is debounced. */
function _renderDebouncedForm(): {
  onChange: ReturnType<typeof vi.fn>;
  onSubmit: ReturnType<typeof vi.fn>;
} {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  render(
    <AvaForm
      fields={{
        username: {
          key: "username",
          type: "text",
          initialValue: "",
          label: "Username",
          debounceMs: 300,
          onChange,
        },
      }}
      formElements={["username"]}
      onSubmit={onSubmit}
    />,
  );
  return { onChange, onSubmit };
}

describe("AvaTextInput", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows every typed character while the field's onChange is debounced", () => {
    _renderDebouncedForm();
    const input = screen.getByLabelText<HTMLInputElement>("Username");

    typeCharacters(input, "ada");

    expect(input).toHaveValue("ada");
  });

  it("calls a debounced onChange once, with the last value typed", () => {
    const { onChange } = _renderDebouncedForm();

    typeCharacters(screen.getByLabelText<HTMLInputElement>("Username"), "ada");
    expect(onChange).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onChange.mock.calls).toEqual([["ada"]]);
  });

  it("submits the value as typed when the debounce is still pending", () => {
    const { onSubmit } = _renderDebouncedForm();

    typeCharacters(screen.getByLabelText<HTMLInputElement>("Username"), "ada");
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      { username: "ada" },
      expect.anything(),
    );
  });

  it("calls onChange on every keystroke without a debounce", () => {
    const onChange = vi.fn();
    render(
      <AvaForm
        fields={{
          username: {
            key: "username",
            type: "text",
            initialValue: "",
            label: "Username",
            onChange,
          },
        }}
        formElements={["username"]}
      />,
    );

    typeCharacters(screen.getByLabelText<HTMLInputElement>("Username"), "ad");

    expect(onChange.mock.calls).toEqual([["a"], ["ad"]]);
  });
});
