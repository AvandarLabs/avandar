import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { act, fireEvent, render, screen } from "@/test-utils";
import { typeCharacters } from "@/test-utils/typeCharacters";

/**
 * A form with a name field, and a slug field that follows it in lower case.
 * It shows only the fields in `shownFields`.
 */
function _renderNameAndSlug(shownFields: ReadonlyArray<"name" | "slug">): {
  onSlugChange: ReturnType<typeof vi.fn>;
  onSubmit: ReturnType<typeof vi.fn>;
} {
  const onSlugChange = vi.fn();
  const onSubmit = vi.fn();
  render(
    <AvaForm
      fields={{
        name: { key: "name", type: "text", initialValue: "", label: "Name" },
        slug: {
          key: "slug",
          type: "text",
          initialValue: "",
          label: "Slug",
          debounceMs: 300,
          onChange: onSlugChange,
          syncWhileUntouched: {
            syncFrom: "name",
            transform: (name: string) => {
              return name.toLowerCase();
            },
          },
        },
      }}
      formElements={shownFields}
      onSubmit={onSubmit}
    />,
  );
  return { onSlugChange, onSubmit };
}

describe("AvaTextFieldWatchers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("syncs a field from another one until the user focuses it", () => {
    _renderNameAndSlug(["name", "slug"]);
    const nameInput = screen.getByLabelText<HTMLInputElement>("Name");
    const slugInput = screen.getByLabelText<HTMLInputElement>("Slug");
    typeCharacters(nameInput, "ADA");
    expect(slugInput).toHaveValue("ada");

    fireEvent.focus(slugInput);
    typeCharacters(nameInput, " L");

    expect(slugInput).toHaveValue("ada");
  });

  it("calls a synced field's own onChange with the synced value", () => {
    const { onSlugChange } = _renderNameAndSlug(["name", "slug"]);

    typeCharacters(screen.getByLabelText<HTMLInputElement>("Name"), "ADA");
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onSlugChange.mock.calls).toEqual([["ada"]]);
  });

  it("shows every character typed in a field that is synced and debounced", () => {
    _renderNameAndSlug(["name", "slug"]);
    typeCharacters(screen.getByLabelText<HTMLInputElement>("Name"), "ADA");
    const slugInput = screen.getByLabelText<HTMLInputElement>("Slug");

    fireEvent.focus(slugInput);
    typeCharacters(slugInput, "-lab");

    expect(slugInput).toHaveValue("ada-lab");
  });

  it("syncs a field that the form does not show", () => {
    const { onSubmit } = _renderNameAndSlug(["name"]);

    typeCharacters(screen.getByLabelText<HTMLInputElement>("Name"), "ADA");
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      { name: "ADA", slug: "ada" },
      expect.anything(),
    );
  });
});
