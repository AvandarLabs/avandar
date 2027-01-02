import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@/test-utils";
import { DataDictionaryNameField } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryHeader/DataDictionaryNameField/DataDictionaryNameField";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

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

const DICTIONARY: DataDictionary.T = Model.make("DataDictionary", {
  id: "dictionary-1" as DataDictionary.Id,
  name: "Original",
  description: undefined,
  workspaceId: "workspace-1" as Workspace.Id,
  ownerId: "user-1" as User.Id,
  ownerProfileId: "profile-1" as UserProfile.Id,
  createdFromDatasetIds: [],
  version: 1,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

function _renderNameField(): void {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DataDictionaryNameField dictionary={DICTIONARY} />
    </QueryClientProvider>,
  );
}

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
    _renderNameField();
    fireEvent.keyDown(_type("Renamed"), { key: "Enter" });
    fireEvent.keyDown(_type("Discarded"), { key: "Escape" });
    expect(screen.getByRole("button", { name: /Renamed/ })).toBeInTheDocument();
  });

  it("goes back to the saved name when the save fails", () => {
    _renderNameField();
    fireEvent.keyDown(_type("Not saved"), { key: "Enter" });
    expect(updateDictionary).toHaveBeenCalledWith(
      { from: DICTIONARY, data: { name: "Not saved" } },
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
