import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SyncApplyError } from "$/RdbCrudClient/SyncApplyError";
import { act, fireEvent, render, screen } from "@/test-utils";
import { DataDictionaryNameField } from "@/views/DataManagerApp/DataDictionaryView/DataDictionaryHeader/DataDictionaryNameField/DataDictionaryNameField";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    updateDictionary: vi.fn(),
    useUpdate: vi.fn<(options: { onError: (error: Error) => void }) => void>(),
    notifyError: vi.fn(),
    loggerError: vi.fn(),
  };
});
const { updateDictionary } = mocks;

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notifyError };
});

vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.loggerError } };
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
        useUpdate: (options: { onError: (error: Error) => void }) => {
          mocks.useUpdate(options);
          return [mocks.updateDictionary, false];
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
    vi.resetAllMocks();
  });

  it("goes back to the last saved name when a later edit is cancelled", () => {
    _renderNameField();
    fireEvent.keyDown(_type("Renamed"), { key: "Enter" });
    fireEvent.keyDown(_type("Discarded"), { key: "Escape" });
    expect(screen.getByRole("button", { name: /Renamed/ })).toBeInTheDocument();
  });

  /** Fails the rename as the save hook reports it. */
  const _failRename = (error: Error): void => {
    _renderNameField();
    act(() => {
      mocks.useUpdate.mock.lastCall?.[0].onError(error);
    });
  };

  it("logs a failed rename and says that the name was not saved", () => {
    const error = new Error("TypeError: Failed to fetch");

    _failRename(error);

    expect(mocks.loggerError).toHaveBeenCalledWith(error, {
      devMsg: "Renaming a dictionary failed",
    });
    expect(mocks.notifyError).toHaveBeenCalledWith(
      "The name could not be saved. Please try again or reach out to support.",
    );
  });

  it("says why the server refused a rename", () => {
    _failRename(
      new SyncApplyError({
        code: "operation_refused",
        reason: "forbidden",
        message: "new row violates a database rule",
        operationId: "11111111-1111-4111-8111-111111111111",
        table: "data_dictionaries",
      }),
    );

    expect(mocks.notifyError).toHaveBeenCalledWith({
      title: "The name was not saved",
      message:
        "You do not have permission to make this change. Ask a workspace admin for access.",
    });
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
