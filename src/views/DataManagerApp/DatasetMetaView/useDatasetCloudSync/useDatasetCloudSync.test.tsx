import { Model } from "@avandar/models";
import { modals } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SourceDatasetClient } from "@/clients/datasets/SourceDatasetClient";
import { deleteRetainedOriginalFromCloud } from "@/clients/storage/DatasetOriginalFileStorageClient/deleteRetainedOriginalFromCloud/deleteRetainedOriginalFromCloud";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { act, renderHook, TestProviders, waitFor } from "@/test-utils";
import { useDatasetCloudSync } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const {
  offlineState,
  openConfirmModalMock,
  notifySuccessMock,
  notifyErrorMock,
} = vi.hoisted(() => {
    return {
      offlineState: { isBlocked: false },
      openConfirmModalMock: vi.fn(),
      notifySuccessMock: vi.fn(),
      notifyErrorMock: vi.fn(),
    };
  });

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return {
        id: "00000000-0000-4000-8000-000000000001" as Workspace.Id,
        slug: "ws-1",
      };
    },
  };
});

vi.mock("@/lib/hooks/browser/useOfflineGate/useOfflineGate", () => {
  return {
    useOfflineGate: () => {
      return {
        isBlocked: offlineState.isBlocked,
        guard: <TArgs extends unknown[]>(fn: (...args: TArgs) => void) => {
          return (...args: TArgs) => {
            if (!offlineState.isBlocked) {
              fn(...args);
            }
          };
        },
      };
    },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: notifySuccessMock,
    notifyError: notifyErrorMock,
  };
});

vi.mock(
  "@/clients/storage/DatasetOriginalFileStorageClient/deleteRetainedOriginalFromCloud/deleteRetainedOriginalFromCloud",
  () => {
    return {
      deleteRetainedOriginalFromCloud: vi.fn().mockResolvedValue(undefined),
    };
  },
);

vi.mock("@mantine/modals", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mantine/modals")>();
  return {
    ...actual,
    modals: {
      ...actual.modals,
      openConfirmModal: openConfirmModalMock,
    },
  };
});

function _makeCsvSource(
  overrides: Readonly<Partial<CsvFileDataset.T>> = {},
): CsvFileDataset.T {
  return Model.make("CsvFileDataset", {
    id: "00000000-0000-4000-8000-000000000101" as CsvFileDataset.Id,
    datasetId: "00000000-0000-4000-8000-000000000010" as Dataset.Id,
    workspaceId: "00000000-0000-4000-8000-000000000001" as Workspace.Id,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    isInCloudStorage: true,
    sizeInBytes: 1024,
    rowsToSkip: 0,
    quoteChar: '"',
    escapeChar: undefined,
    delimiter: ",",
    newlineDelimiter: "\n",
    commentChar: undefined,
    hasHeader: true,
    dateFormat: undefined,
    timestampFormat: undefined,
    ...overrides,
  });
}

function _createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: Readonly<{ children: ReactNode }>) => {
    return (
      <TestProviders>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </TestProviders>
    );
  };
}

describe("useDatasetCloudSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    offlineState.isBlocked = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns undefined when the dataset has no offline-capable source", () => {
    const { result } = renderHook(
      () => {
        return useDatasetCloudSync(undefined);
      },
      { wrapper: _createWrapper() },
    );

    expect(result.current).toBeUndefined();
  });

  it("reports synced_online when the source is stored in the cloud", () => {
    const source = _makeCsvSource({ isInCloudStorage: true });
    const { result } = renderHook(
      () => {
        return useDatasetCloudSync(source);
      },
      { wrapper: _createWrapper() },
    );

    expect(result.current?.status).toBe("synced_online");
    expect(result.current?.isInCloudStorage).toBe(true);
  });

  it("reports offline_only when the source is not stored in the cloud", () => {
    const source = _makeCsvSource({ isInCloudStorage: false });
    const { result } = renderHook(
      () => {
        return useDatasetCloudSync(source);
      },
      { wrapper: _createWrapper() },
    );

    expect(result.current?.status).toBe("offline_only");
    expect(result.current?.isInCloudStorage).toBe(false);
  });

  it("removes cloud files and updates the source record when making offline-only is confirmed", async () => {
    const source = _makeCsvSource({ isInCloudStorage: true });
    const deleteDatasetSpy = vi
      .spyOn(DatasetParquetStorageClient, "deleteDataset")
      .mockResolvedValue(undefined);
    const updateSourceSpy = vi
      .spyOn(SourceDatasetClient, "update")
      .mockResolvedValue({ ...source, isInCloudStorage: false });

    const { result } = renderHook(
      () => {
        return useDatasetCloudSync(source);
      },
      { wrapper: _createWrapper() },
    );

    act(() => {
      result.current?.openToggleConfirm();
    });

    expect(modals.openConfirmModal).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Make dataset offline-only?",
        labels: { confirm: "Make offline-only", cancel: "Cancel" },
      }),
    );

    const confirmCall = openConfirmModalMock.mock.calls[0]?.[0] as {
      onConfirm?: () => Promise<unknown>;
    };
    await act(async () => {
      await confirmCall.onConfirm?.();
    });

    expect(deleteRetainedOriginalFromCloud).toHaveBeenCalledWith({
      workspaceId: source.workspaceId,
      datasetId: source.datasetId,
      sourceType: "csv_file",
    });
    expect(deleteDatasetSpy).toHaveBeenCalledWith({
      workspaceId: source.workspaceId,
      datasetId: source.datasetId,
    });
    expect(updateSourceSpy).toHaveBeenCalledWith({
      sourceType: "csv_file",
      id: source.id,
      data: { isInCloudStorage: false },
    });
    expect(notifySuccessMock).toHaveBeenCalledWith(
      "Dataset is now offline-only",
    );
  });

  it("reports syncing_online while uploading and starts cloud upload when Sync online is confirmed", async () => {
    let finishUpload: (() => void) | undefined;
    const uploadSpy = vi
      .spyOn(DatasetParquetStorageClient, "startDatasetUpload")
      .mockImplementation(() => {
        return new Promise<void>((resolve) => {
          finishUpload = resolve;
        });
      });
    const source = _makeCsvSource({ isInCloudStorage: false });

    const { result } = renderHook(
      () => {
        return useDatasetCloudSync(source);
      },
      { wrapper: _createWrapper() },
    );

    act(() => {
      result.current?.openToggleConfirm();
    });

    expect(modals.openConfirmModal).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Sync dataset online?",
        labels: { confirm: "Sync online", cancel: "Cancel" },
      }),
    );

    const confirmCall = openConfirmModalMock.mock.calls[0]?.[0] as {
      onConfirm?: () => Promise<void>;
    };
    let confirmPromise: Promise<void> | undefined;
    act(() => {
      confirmPromise = confirmCall.onConfirm?.();
    });

    expect(uploadSpy).toHaveBeenCalledWith({
      workspaceId: source.workspaceId,
      datasetId: source.datasetId,
      sourceType: "csv_file",
    });
    expect(result.current?.status).toBe("syncing_online");
    expect(result.current?.isPending).toBe(true);

    await act(async () => {
      finishUpload?.();
      await confirmPromise;
    });

    await waitFor(() => {
      expect(result.current?.isPending).toBe(false);
    });
  });

  it("does not carry a pending upload state onto a different dataset", () => {
    vi.spyOn(
      DatasetParquetStorageClient,
      "startDatasetUpload",
    ).mockReturnValue(new Promise(() => {}));
    const firstSource = _makeCsvSource({ isInCloudStorage: false });
    const secondSource = _makeCsvSource({
      id: "00000000-0000-4000-8000-000000000202" as CsvFileDataset.Id,
      datasetId: "00000000-0000-4000-8000-000000000020" as Dataset.Id,
      isInCloudStorage: false,
    });

    const { result, rerender } = renderHook(
      ({ source }: Readonly<{ source: CsvFileDataset.T }>) => {
        return useDatasetCloudSync(source);
      },
      {
        initialProps: { source: firstSource },
        wrapper: _createWrapper(),
      },
    );

    act(() => {
      result.current?.openToggleConfirm();
    });
    const confirmCall = openConfirmModalMock.mock.calls[0]?.[0] as {
      onConfirm?: () => Promise<void>;
    };
    act(() => {
      void confirmCall.onConfirm?.();
    });
    expect(result.current?.status).toBe("syncing_online");

    rerender({ source: secondSource });

    expect(result.current?.status).toBe("offline_only");
    expect(result.current?.isPending).toBe(false);
  });

  it("does not open the confirmation dialog while the browser is offline", () => {
    offlineState.isBlocked = true;
    const source = _makeCsvSource({ isInCloudStorage: true });

    const { result } = renderHook(
      () => {
        return useDatasetCloudSync(source);
      },
      { wrapper: _createWrapper() },
    );

    act(() => {
      result.current?.openToggleConfirm();
    });

    expect(result.current?.isOfflineBlocked).toBe(true);
    expect(modals.openConfirmModal).not.toHaveBeenCalled();
  });
});
