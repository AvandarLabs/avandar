import { describe, expect, it } from "vitest";
import { ImportJobsManager } from "./ImportJobsManager";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";

describe("ImportJobsManager cancellation", () => {
  it("settles cancelled waiters and ignores obsolete generation completion", async () => {
    const datasetId = "cancelled" as DatasetId;
    const first = ImportJobsManager.startJob({ datasetId, sourceFileSize: 1 });
    const waiter = ImportJobsManager.waitForCompletion(datasetId);
    ImportJobsManager.clearJob(datasetId, first);
    const second = ImportJobsManager.startJob({ datasetId, sourceFileSize: 1 });
    ImportJobsManager.markSucceeded(datasetId, first);
    expect(ImportJobsManager.getJob(datasetId)?.status).toBe("running");
    expect(await waiter).toBeUndefined();
    ImportJobsManager.clearJob(datasetId, first);
    expect(ImportJobsManager.getJob(datasetId)?.status).toBe("running");
    ImportJobsManager.clearJob(datasetId, second);
  });
});
