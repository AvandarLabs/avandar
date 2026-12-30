/**
 * Integration tests verifying `CodeListPopover` and `useUnlabeledValueCount`
 * isolate raw count caching per `LocationReadScope`, abort in-flight queries
 * on access loss, and withhold counts when `DictionaryBindingClient` errors.
 */

import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { CodeListPopover } from "@/components/dataDictionaries/CodeListPopover/CodeListPopover";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@/test-utils";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => {
  return {
    runQuery: vi.fn(),
    bindingsByColumnId: new Map<string, DictionaryBinding.T[]>(),
    bindingsIsError: false,
  };
});

vi.mock("@avandar/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@avandar/ui")>();
  return {
    ...actual,
    Link: ({ children }: { children: ReactNode }) => {
      return createElement("a", { href: "#dictionary" }, children);
    },
  };
});
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: WORKSPACE_ID, slug: "demo" };
    },
  };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mocks.runQuery } };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: {
      useGetAll: (options: {
        where?: { dataset_column_id?: { eq?: string } };
      }) => {
        const columnId = options.where?.dataset_column_id?.eq ?? "";
        return [
          mocks.bindingsByColumnId.get(columnId) ?? [],
          false,
          { isLoadingError: false, isError: mocks.bindingsIsError },
        ] as const;
      },
    },
  };
});

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const USER_A = "00000000-0000-4000-8000-000000000001" as User.Id;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const STREET_ID = "44444444-4444-4444-8444-444444444401" as DatasetColumn.Id;
const DICT_ID = "55555555-5555-4555-8555-555555555555" as DataDictionary.Id;
const ENTRY_ID =
  "66666666-6666-4666-8666-666666666666" as DataDictionaryEntry.Id;
const LIST_ID =
  "77777777-7777-4777-8777-777777777777" as DataDictionaryCodeList.Id;

function _makeDataset(): Dataset.T {
  return Model.make("Dataset", {
    id: DATASET_ID,
    name: "Field sites",
    sourceType: "csv_file",
    workspaceId: WORKSPACE_ID,
    ownerId: USER_A,
    ownerProfileId:
      "99999999-9999-4999-8999-999999999999" as Dataset.T["ownerProfileId"],
    isRestricted: false,
    description: undefined,
    dateOfLastSync: undefined,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

function _makeConvertBinding(columnId: DatasetColumn.Id): DictionaryBinding.T {
  return Model.make("DictionaryBinding", {
    id: "88888888-8888-4888-8888-888888888888" as DictionaryBinding.Id,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_ID,
    datasetColumnId: columnId,
    dictionaryId: DICT_ID,
    entryId: ENTRY_ID,
    codeListId: LIST_ID,
    mode: "convert",
    direction: "decode",
    keepsOriginal: false,
    appliedDictionaryVersion: 1,
    pinnedIsOrdered: undefined,
    pinnedPairs: undefined,
    replacedDataType: "varchar",
    valueOverrides: [],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

function _makeCodes(datasetColumnId: DatasetColumn.Id): ColumnCodes.T {
  return {
    datasetColumnId,
    dictionaryId: DICT_ID,
    dictionaryName: "NYS codes",
    entryName: "street_codes",
    codeListName: "Street codes",
    isOrdered: false,
    mode: "convert",
    direction: "decode",
    pairs: [
      { code: "1", label: "Main", acceptedSpellings: [], isMissing: false },
    ],
    isPinned: false,
    appliedDictionaryVersion: 1,
    currentDictionaryVersion: 1,
    isSourceDeleted: false,
    keepsOriginal: false,
  };
}

function _triggerAccessLoss(
  kind: "sign-out" | "membership-revocation" | "owner-switch",
): void {
  if (kind === "sign-out") {
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    return;
  }
  if (kind === "membership-revocation") {
    LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    return;
  }
  LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
}

let queryClient: QueryClient;
let getBindingMock: ReturnType<typeof vi.fn>;

function _renderPopover() {
  const rendered = render(
    <CodeListPopover
      columnName="street"
      datasetId={DATASET_ID}
      codes={_makeCodes(STREET_ID)}
    />,
    {
      wrapper: ({ children }) => {
        return createElement(
          QueryClientProvider,
          { client: queryClient },
          children,
        );
      },
    },
  );
  fireEvent.focus(screen.getByRole("button", { name: "Code list for street" }));
  return rendered;
}

beforeEach(() => {
  mocks.runQuery.mockReset().mockResolvedValue({
    data: [{ unlabeled_count: 3n }],
  });
  mocks.bindingsByColumnId.clear();
  mocks.bindingsByColumnId.set(STREET_ID, [_makeConvertBinding(STREET_ID)]);
  mocks.bindingsIsError = false;
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 6 * 60 * 1000 },
    },
  });
  getBindingMock = vi.fn(async () => {
    return undefined;
  });
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetById: async () => {
      return _makeDataset();
    },
    getGeocodingBindingByDatasetId: getBindingMock,
    assertMembershipFn: async () => {
      return LocationReadScope.getAuthenticatedUserId() ?? USER_A;
    },
    assertRelationsFn: async ({ referencedDatasetIds }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
});

afterEach(async () => {
  cleanup();
  await LocationReadScope.flushPendingCleanups();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  queryClient.clear();
});

describe("CodeListPopover unlabeled value count scope isolation", () => {
  it.each(["sign-out", "membership-revocation", "owner-switch"] as const)(
    "aborts an in-flight raw count query and drops its delayed result on %s",
    async (transition) => {
      let resolveCount!: (value: {
        data: ReadonlyArray<{ unlabeled_count: bigint }>;
      }) => void;
      mocks.runQuery.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveCount = resolve;
        }),
      );

      _renderPopover();
      const dialog = await screen.findByRole("dialog");
      await waitFor(() => {
        expect(mocks.runQuery).toHaveBeenCalledTimes(1);
      });
      const capturedSignal = mocks.runQuery.mock.calls[0]?.[0]
        ?.signal as AbortSignal;
      expect(capturedSignal).toBeInstanceOf(AbortSignal);
      expect(capturedSignal.aborted).toBe(false);

      act(() => {
        _triggerAccessLoss(transition);
      });
      expect(capturedSignal.aborted).toBe(true);

      await act(async () => {
        resolveCount({ data: [{ unlabeled_count: 3n }] });
      });
      expect(dialog).not.toHaveTextContent(
        "values in the data have no target value",
      );
      expect(mocks.runQuery).toHaveBeenCalledTimes(1);
    },
  );

  it("never serves User A's cached unlabeled count to User B under non-zero staleTime", async () => {
    const first = _renderPopover();
    const firstDialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(firstDialog).toHaveTextContent(
        "3 values in the data have no target value.",
      );
    });
    expect(mocks.runQuery).toHaveBeenCalledTimes(1);
    first.unmount();

    let resolveUserB!: (value: {
      data: ReadonlyArray<{ unlabeled_count: bigint }>;
    }) => void;
    mocks.runQuery.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUserB = resolve;
      }),
    );

    act(() => {
      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    });
    _renderPopover();
    const secondDialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(mocks.runQuery).toHaveBeenCalledTimes(2);
    });
    expect(secondDialog).not.toHaveTextContent(
      "3 values in the data have no target value.",
    );

    await act(async () => {
      resolveUserB({ data: [{ unlabeled_count: 7n }] });
    });
    await waitFor(() => {
      expect(secondDialog).toHaveTextContent(
        "7 values in the data have no target value.",
      );
    });
  });

  it("withholds raw count queries when DictionaryBindingClient reports an error", async () => {
    mocks.bindingsIsError = true;

    _renderPopover();
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(getBindingMock).toHaveBeenCalledTimes(1);
    });

    expect(mocks.runQuery).not.toHaveBeenCalled();
    expect(dialog).not.toHaveTextContent(
      "values in the data have no target value",
    );
  });

  it.each(["SIGNED_IN", "mirror-refresh", "onReconnect"] as const)(
    "recovers location settings and count state cleanly after same-user %s",
    async (trigger) => {
      _renderPopover();
      const dialog = await screen.findByRole("dialog");
      await waitFor(() => {
        expect(dialog).toHaveTextContent(
          "3 values in the data have no target value.",
        );
      });
      mocks.runQuery.mockResolvedValueOnce({
        data: [{ unlabeled_count: 5n }],
      });

      act(() => {
        if (trigger === "onReconnect") {
          LocationReadScope.onReconnect();
        } else if (trigger === "mirror-refresh") {
          LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A, {
            mirrorRefreshed: true,
          });
        } else {
          LocationReadScope.onAuthChange("SIGNED_IN", USER_A);
        }
      });

      await waitFor(() => {
        expect(getBindingMock).toHaveBeenCalledTimes(2);
      });
      if (trigger === "SIGNED_IN") {
        await waitFor(() => {
          expect(dialog).toHaveTextContent(
            "5 values in the data have no target value.",
          );
        });
        expect(mocks.runQuery).toHaveBeenCalledTimes(2);
      } else {
        expect(dialog).toHaveTextContent(
          "3 values in the data have no target value.",
        );
      }
    },
  );

  it("preserves binding and count cache without refetching on bare web TOKEN_REFRESHED", async () => {
    _renderPopover();
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(dialog).toHaveTextContent(
        "3 values in the data have no target value.",
      );
    });
    act(() => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", USER_A);
    });
    expect(getBindingMock).toHaveBeenCalledTimes(1);
    expect(mocks.runQuery).toHaveBeenCalledTimes(1);
  });
});
