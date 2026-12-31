import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalDatasetRecords } from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";

const mocks = vi.hoisted(() => {
  return { loadCsv: vi.fn() };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: { loadCsv: mocks.loadCsv },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: { getOne: vi.fn().mockResolvedValue(undefined) },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return {
    notifySuccess: vi.fn(),
    notifyWarning: vi.fn(),
    notifyError: vi.fn(),
  };
});

import { runBackgroundParquetTranscoding } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding";
import { useImportJobsBeforeUnloadGuard } from "@/clients/datasets/useBeforeUnloadGuard";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";

function Guard() {
  useImportJobsBeforeUnloadGuard();
  return null;
}

describe("conversion survives the workspace guard unmount", () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    sessionStorage.clear();
  });
  it("holds automatic reload and confirms manual reload until conversion settles", async () => {
    vi.useFakeTimers();
    vi.stubEnv("DEV", false);
    sessionStorage.clear();
    const reload = vi.fn();
    const deleteCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("location", { ...window.location, reload });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    vi.stubGlobal("navigator", {
      serviceWorker: { getRegistrations: vi.fn().mockResolvedValue([]) },
    });
    vi.stubGlobal("caches", {
      keys: vi.fn().mockResolvedValue(["workbox-precache-test"]),
      delete: deleteCache,
    });
    let finish = (_value: { parquetData: Blob; columns: [] }) => {};
    mocks.loadCsv.mockImplementation(() => {
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const records: Pick<LocalDatasetRecords, "update" | "read"> = {
      update: vi.fn().mockResolvedValue(undefined),
      read: vi.fn().mockResolvedValue(undefined),
    };
    const view = render(<Guard />);
    const operation = runBackgroundParquetTranscoding({
      records: records as LocalDatasetRecords,
      datasetId: "dataset" as DatasetId,
      userId: "user" as UserId,
      workspaceId: "workspace" as Workspace.Id,
      source: {
        kind: "csv",
        file: new File(["a"], "test.csv"),
        options: { type: "csv" },
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    view.unmount();
    AppUpdateWait.reportError(
      Object.assign(
        new Error(
          "Could not find the table 'public.dashboards' in the schema cache",
        ),
        { code: "PGRST205" },
      ),
    );
    await vi.advanceTimersByTimeAsync(5_000 + 9 * 60_000);
    expect(AppUpdateWait.getStatus()).toBe("held");
    expect(reload).not.toHaveBeenCalled();
    expect(deleteCache).not.toHaveBeenCalled();
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    finish({ parquetData: new Blob(["parquet"]), columns: [] });
    await operation;
    expect(UploadsInProgress.hasAny()).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
