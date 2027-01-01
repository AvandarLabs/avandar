import { SyncBindError } from "@avandar/sync";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uninstallPluginAndDeleteDatasets } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/uninstallPluginAndDeleteDatasets";
import { UninstallPluginError } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/UninstallPluginError";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { UninstallOutcome } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/uninstallPluginAndDeleteDatasets/uninstallPluginAndDeleteDatasets";

const mocks = vi.hoisted(() => {
  return {
    deleteInstallation: vi.fn(),
    getInstallationById: vi.fn(),
    fullDelete: vi.fn(),
    getDatasetById: vi.fn(),
    loggerError: vi.fn(),
    calls: [] as string[],
  };
});

vi.mock(
  "@/clients/plugins/PluginInstallationClient/PluginInstallationClient",
  () => {
    return {
      PluginInstallationClient: {
        delete: mocks.deleteInstallation,
        getById: mocks.getInstallationById,
      },
    };
  },
);
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      fullDelete: mocks.fullDelete,
      getById: mocks.getDatasetById,
    },
  };
});
vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.loggerError } };
});

type DeleteParams = { from: { id: string } };

const INSTALLATION_ID = "installation-1" as PluginInstallation.Id;
const INSTALLATION = { id: INSTALLATION_ID, pluginId: "avandar.maps" };
const PROVINCES_DATASET_ID = "dataset-provinces" as Dataset.Id;
const DISTRICTS_DATASET_ID = "dataset-districts" as Dataset.Id;

function _run(datasetIds: readonly Dataset.Id[]): Promise<UninstallOutcome> {
  return uninstallPluginAndDeleteDatasets({
    installationId: INSTALLATION_ID,
    datasetIds,
  });
}

/** Runs an uninstall that is expected to throw and returns what it threw. */
async function _runAndCatch(
  datasetIds: readonly Dataset.Id[],
): Promise<unknown> {
  return await _run(datasetIds).catch((caught: unknown) => {
    return caught;
  });
}

describe("uninstallPluginAndDeleteDatasets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.calls = [];
    mocks.deleteInstallation.mockImplementation(async () => {
      mocks.calls.push("uninstall");
    });
    mocks.getInstallationById.mockImplementation(async () => {
      return mocks.calls.includes("uninstall") ? undefined : INSTALLATION;
    });
    mocks.getDatasetById.mockImplementation(async ({ id }: { id: string }) => {
      return { id };
    });
    mocks.fullDelete.mockImplementation(async ({ from }: DeleteParams) => {
      const { id } = from;
      mocks.calls.push(`delete ${id}`);
      return { wasDeleted: true };
    });
  });

  it("uninstalls before it deletes any dataset", async () => {
    const outcome = await _run([PROVINCES_DATASET_ID, DISTRICTS_DATASET_ID]);

    expect(mocks.calls).toEqual([
      "uninstall",
      `delete ${PROVINCES_DATASET_ID}`,
      `delete ${DISTRICTS_DATASET_ID}`,
    ]);
    expect(outcome).toEqual({
      deletedDatasetIds: [PROVINCES_DATASET_ID, DISTRICTS_DATASET_ID],
      refusedDatasetIds: [],
      incompleteDatasetIds: [],
      unreadDatasetIds: [],
    });
  });

  it("deletes the install as it was read", async () => {
    await _run([]);

    expect(mocks.deleteInstallation).toHaveBeenCalledWith({
      from: INSTALLATION,
    });
  });

  it("deletes a dataset as it was read", async () => {
    const dataset = { id: PROVINCES_DATASET_ID, name: "Provinces" };
    mocks.getDatasetById.mockResolvedValueOnce(dataset);

    await _run([PROVINCES_DATASET_ID]);

    expect(mocks.fullDelete).toHaveBeenCalledWith({ from: dataset });
  });

  it("does not count a dataset that could no longer be read at its delete", async () => {
    mocks.fullDelete.mockResolvedValue({ wasDeleted: false });

    const outcome = await _run([PROVINCES_DATASET_ID]);

    expect(outcome).toEqual({
      deletedDatasetIds: [],
      refusedDatasetIds: [],
      incompleteDatasetIds: [],
      unreadDatasetIds: [],
    });
  });

  it("goes on to the datasets when the install is already gone", async () => {
    mocks.getInstallationById.mockResolvedValue(undefined);

    const outcome = await _run([PROVINCES_DATASET_ID]);

    expect(mocks.deleteInstallation).not.toHaveBeenCalled();
    expect(outcome.deletedDatasetIds).toEqual([PROVINCES_DATASET_ID]);
  });

  it("touches nothing when the install cannot be read first", async () => {
    mocks.getInstallationById.mockRejectedValue(new Error("network down"));

    await expect(_run([PROVINCES_DATASET_ID])).rejects.toThrow("network down");
    expect(mocks.deleteInstallation).not.toHaveBeenCalled();
    expect(mocks.fullDelete).not.toHaveBeenCalled();
  });

  it("deletes nothing when the uninstall throws", async () => {
    mocks.deleteInstallation.mockRejectedValue(new Error("network down"));

    await expect(_run([PROVINCES_DATASET_ID])).rejects.toThrow("network down");
    expect(mocks.fullDelete).not.toHaveBeenCalled();
  });

  it("says that the plugin is still installed when the server refuses the uninstall", async () => {
    const refusal = new SyncBindError({
      code: "operation_refused",
      message: "No longer available",
    });
    mocks.deleteInstallation.mockRejectedValue(refusal);

    const error = await _runAndCatch([PROVINCES_DATASET_ID]);

    expect(error).toBeInstanceOf(UninstallPluginError);
    expect(error).toMatchObject({ reason: "still_installed", cause: refusal });
    expect(mocks.fullDelete).not.toHaveBeenCalled();
  });

  it("deletes nothing when the install is still there after a delete that did not throw", async () => {
    mocks.getInstallationById.mockResolvedValue(INSTALLATION);

    const error = await _runAndCatch([PROVINCES_DATASET_ID]);

    expect(error).toBeInstanceOf(UninstallPluginError);
    expect(error).toMatchObject({
      reason: "still_installed",
      installationId: INSTALLATION_ID,
    });
    expect(mocks.fullDelete).not.toHaveBeenCalled();
  });

  it("throws a not_confirmed error and deletes nothing when reading the install back fails", async () => {
    const readError = new Error("network down");
    mocks.getInstallationById
      .mockResolvedValueOnce(INSTALLATION)
      .mockRejectedValue(readError);

    const error = await _runAndCatch([PROVINCES_DATASET_ID]);

    expect(error).toBeInstanceOf(UninstallPluginError);
    expect(error).toMatchObject({
      reason: "not_confirmed",
      installationId: INSTALLATION_ID,
    });
    expect(mocks.fullDelete).not.toHaveBeenCalled();
  });

  it("keeps the read error as the cause of a not_confirmed error", async () => {
    const readError = new Error("network down");
    mocks.getInstallationById
      .mockResolvedValueOnce(INSTALLATION)
      .mockRejectedValue(readError);

    const error = await _runAndCatch([PROVINCES_DATASET_ID]);

    expect(error).toHaveProperty("cause", readError);
  });

  it("does not start the next delete until the one before it settles", async () => {
    let finishFirstDelete: () => void = () => {};
    mocks.fullDelete.mockImplementation(async ({ from }: DeleteParams) => {
      const { id } = from;
      mocks.calls.push(`delete ${id}`);
      if (id === PROVINCES_DATASET_ID) {
        await new Promise<void>((resolve) => {
          finishFirstDelete = resolve;
        });
      }
      return { wasDeleted: true };
    });

    const running = _run([PROVINCES_DATASET_ID, DISTRICTS_DATASET_ID]);
    await vi.waitFor(() => {
      expect(mocks.fullDelete).toHaveBeenCalledTimes(1);
    });
    // Give a delete that wrongly started early time to show up.
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(mocks.fullDelete).toHaveBeenCalledTimes(1);

    finishFirstDelete();
    await running;

    expect(mocks.calls).toEqual([
      "uninstall",
      `delete ${PROVINCES_DATASET_ID}`,
      `delete ${DISTRICTS_DATASET_ID}`,
    ]);
  });

  it("deletes a dataset listed twice once, keeping the order of first appearance", async () => {
    const outcome = await _run([
      PROVINCES_DATASET_ID,
      DISTRICTS_DATASET_ID,
      PROVINCES_DATASET_ID,
    ]);

    expect(mocks.calls).toEqual([
      "uninstall",
      `delete ${PROVINCES_DATASET_ID}`,
      `delete ${DISTRICTS_DATASET_ID}`,
    ]);
    expect(outcome.deletedDatasetIds).toEqual([
      PROVINCES_DATASET_ID,
      DISTRICTS_DATASET_ID,
    ]);
  });

  it("returns a dataset as unread, not incomplete, without deleting it when reading it first throws", async () => {
    mocks.getDatasetById.mockRejectedValueOnce(new Error("network down"));

    const outcome = await _run([PROVINCES_DATASET_ID]);

    expect(mocks.fullDelete).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      deletedDatasetIds: [],
      refusedDatasetIds: [],
      incompleteDatasetIds: [],
      unreadDatasetIds: [PROVINCES_DATASET_ID],
    });
    expect(mocks.loggerError).toHaveBeenCalledTimes(1);
  });

  it("deletes the other datasets when one cannot be read first", async () => {
    mocks.getDatasetById.mockRejectedValueOnce(new Error("network down"));

    const outcome = await _run([PROVINCES_DATASET_ID, DISTRICTS_DATASET_ID]);

    expect(mocks.fullDelete).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({
      deletedDatasetIds: [DISTRICTS_DATASET_ID],
      refusedDatasetIds: [],
      incompleteDatasetIds: [],
      unreadDatasetIds: [PROVINCES_DATASET_ID],
    });
  });
});
