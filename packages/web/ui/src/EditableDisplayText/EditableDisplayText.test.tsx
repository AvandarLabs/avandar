import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { EditableDisplayText } from "./EditableDisplayText";
import type { EditableDisplayTextProps } from "./EditableDisplayText.types";

type Props = Partial<Omit<EditableDisplayTextProps, "value" | "onChange">> & {
  initialValue?: string;
};

/** Holds the controlled value the way every caller does. */
function Harness({
  initialValue = "Title",
  onSave = () => {},
  ...props
}: Props): JSX.Element {
  const [value, setValue] = useState(initialValue);
  return (
    <MantineProvider>
      <EditableDisplayText
        name="title"
        value={value}
        onChange={setValue}
        onSave={onSave}
        {...props}
      />
    </MantineProvider>
  );
}

function _startEditing(shownText: string): HTMLElement {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(shownText) }));
  return screen.getByRole("textbox");
}

describe("EditableDisplayText", () => {
  const fontsDescriptor = Object.getOwnPropertyDescriptor(document, "fonts");
  beforeAll(() => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: new EventTarget(),
    });
  });
  afterAll(() => {
    if (fontsDescriptor) {
      Object.defineProperty(document, "fonts", fontsDescriptor);
    } else {
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("shows the text with no pencil, save, or cancel buttons", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: /Title/ })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("names the text as editable for assistive technology", () => {
    render(<Harness />);
    expect(
      screen.getByRole("button", { name: /Edit title/ }),
    ).toBeInTheDocument();
  });

  it("turns into a focused input when clicked", () => {
    render(<Harness />);
    const input = _startEditing("Title");
    expect(input).toHaveFocus();
    expect(input).toHaveValue("Title");
    expect(input).toHaveAccessibleName("title");
  });

  it("saves the edited value with Enter", () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    const input = _startEditing("Title");
    fireEvent.change(input, { target: { value: "New title" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSave).toHaveBeenCalledExactlyOnceWith("New title", "Title");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(
      screen.getByRole("button", { name: /New title/ }),
    ).toBeInTheDocument();
  });

  it("saves the edited value when the input loses focus", () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);
    const input = _startEditing("Title");
    fireEvent.change(input, { target: { value: "Blurred title" } });
    fireEvent.blur(input);
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Blurred title", "Title");
  });

  it("cancels instead of saving when the value did not change", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<Harness onSave={onSave} onCancel={onCancel} />);
    fireEvent.keyDown(_startEditing("Title"), { key: "Enter" });
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("restores the value and cancels with Escape", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<Harness onSave={onSave} onCancel={onCancel} />);
    const input = _startEditing("Title");
    fireEvent.change(input, { target: { value: "Discarded" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: /Title/ })).toBeInTheDocument();
  });

  it("restores the value instead of saving when saving is disabled", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(<Harness isSaveDisabled onSave={onSave} onCancel={onCancel} />);
    const input = _startEditing("Title");
    fireEvent.change(input, { target: { value: "Blocked" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSave).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: /Title/ })).toBeInTheDocument();
  });

  it("keeps a multiline edit open on Enter and saves with mod+Enter", () => {
    const onSave = vi.fn();
    render(<Harness textarea initialValue="Description" onSave={onSave} />);
    const textarea = _startEditing("Description");
    fireEvent.change(textarea, { target: { value: "Line one" } });
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Line one", "Description");
  });

  it("selects a single-line value when editing starts", () => {
    render(<Harness />);
    const input = _startEditing("Title") as HTMLInputElement;
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
  });

  it("puts the cursor at the end of a multiline value without selecting it", () => {
    render(<Harness textarea initialValue="Description" />);
    // Browsers start a new textarea's cursor at 0. The test DOM starts it at
    // the end, so this checks that the component sets it.
    const setSelectionRange = vi.spyOn(
      HTMLTextAreaElement.prototype,
      "setSelectionRange",
    );
    const textarea = _startEditing("Description") as HTMLTextAreaElement;
    expect(setSelectionRange).toHaveBeenCalledWith(11, 11);
    setSelectionRange.mockRestore();
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([11, 11]);
  });

  it("shows the full text on hover when a single line is clipped", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(480);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(160);
    render(<Harness initialValue="A very long title" />);
    fireEvent.mouseEnter(screen.getByText("A very long title"));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "A very long title",
    );
    vi.restoreAllMocks();
  });

  it("shows the empty text when there is no value", () => {
    render(<Harness initialValue="" emptyDisplayText="Untitled dataset" />);
    expect(
      screen.getByRole("button", { name: /Untitled dataset/ }),
    ).toBeInTheDocument();
  });

  it.each([false, true])(
    "shows the empty text for whitespace-only values (textarea: %s)",
    (textarea) => {
      render(
        <Harness
          textarea={textarea}
          initialValue={"  \t  "}
          emptyDisplayText="Untitled dataset"
        />,
      );
      expect(
        screen.getByRole("button", { name: /Untitled dataset/ }),
      ).toHaveAttribute("data-empty", "true");
    },
  );

  it("does not start editing when disabled", () => {
    render(<Harness disabled />);
    fireEvent.click(screen.getByText("Title"));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("shows an error below the text", () => {
    render(<Harness error="Name is taken" />);
    expect(screen.getByText("Name is taken")).toBeInTheDocument();
  });
});
