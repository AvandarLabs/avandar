import { describe, expect, it } from "vitest";
import { ImportJobsManager } from "./ImportJobsManager";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

describe("ImportJobsManager cancellation", () => {
  it("leaves a cancelled waiter with no completion value", async () => {
    const datasetId = "cancelled" as Dataset.Id;
    const first = ImportJobsManager.startJob({ datasetId, sourceFileSize: 1 });
    const waiter = ImportJobsManager.waitForCompletion(datasetId);
    ImportJobsManager.clearJob({ datasetId, generation: first });
    expect(await waiter).toBeUndefined();
  });

  it("keeps the newer generation running after an obsolete completion", () => {
    const datasetId = "cancelled" as Dataset.Id;
    const first = ImportJobsManager.startJob({ datasetId, sourceFileSize: 1 });
    ImportJobsManager.clearJob({ datasetId, generation: first });
    const second = ImportJobsManager.startJob({ datasetId, sourceFileSize: 1 });
    ImportJobsManager.markSucceeded({ datasetId, generation: first });
    expect(ImportJobsManager.getJob(datasetId)?.status).toBe("running");
    ImportJobsManager.clearJob({ datasetId, generation: first });
    expect(ImportJobsManager.getJob(datasetId)?.status).toBe("running");
    ImportJobsManager.clearJob({ datasetId, generation: second });
  });
});
