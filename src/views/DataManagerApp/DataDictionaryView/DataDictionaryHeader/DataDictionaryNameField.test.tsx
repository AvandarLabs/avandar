import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import { DataDictionaryNameField } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryHeader/DataDictionaryNameField";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";

const { updateDictionary } = vi.hoisted(() => {
  return { updateDictionary: vi.fn() };
});

vi.mock(
  "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient",
  () => {
    return {
      DataDictionaryClient: {
        QueryKeys: {
          getAll: () => {
            return ["dictionaries"];
          },
        },
        useUpdate: () => {
          return [updateDictionary, false];
        },
      },
    };
  },
);

const DICTIONARY = { id: "dictionary-1", name: "Original" } as DataDictionary.T;

function _type(name: string): HTMLElement {
  fireEvent.click(screen.getByRole("button", { name: /Edit dictionary name/ }));
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: name } });
  return input;
}

describe("DataDictionaryNameField", () => {
  beforeEach(() => {
    updateDictionary.mockReset();
  });

  it("goes back to the last saved name when a later edit is cancelled", () => {
    render(<DataDictionaryNameField dictionary={DICTIONARY} />);
    fireEvent.keyDown(_type("Renamed"), { key: "Enter" });
    fireEvent.keyDown(_type("Discarded"), { key: "Escape" });
    expect(screen.getByRole("button", { name: /Renamed/ })).toBeInTheDocument();
  });

  it("goes back to the saved name when the save fails", () => {
    render(<DataDictionaryNameField dictionary={DICTIONARY} />);
    fireEvent.keyDown(_type("Not saved"), { key: "Enter" });
    expect(updateDictionary).toHaveBeenCalledWith(
      { id: "dictionary-1", data: { name: "Not saved" } },
      { onError: expect.any(Function) },
    );
    act(() => {
      updateDictionary.mock.calls[0]?.[1].onError();
    });
    expect(
      screen.getByRole("button", { name: /Original/ }),
    ).toBeInTheDocument();
  });
});
