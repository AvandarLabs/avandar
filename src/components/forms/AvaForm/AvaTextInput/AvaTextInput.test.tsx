import { describe, expect, it, vi } from "vitest";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { fireEvent, render, screen, waitFor } from "@/test-utils";

describe("AvaTextInput", () => {
  it("waits for the debounce before calling onChange and saving the value", async () => {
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
            debounceMs: 10,
            onChange,
          },
        }}
        formElements={["username"]}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText("Username"), {
      target: { value: "ada" },
    });
    expect(onChange).not.toHaveBeenCalled();

    await waitFor(() => {
      return expect(onChange).toHaveBeenCalledWith("ada");
    });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    await waitFor(() => {
      return expect(onSubmit).toHaveBeenCalledWith(
        { username: "ada" },
        expect.anything(),
      );
    });
  });
});
