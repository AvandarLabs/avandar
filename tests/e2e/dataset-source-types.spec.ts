import { objectEntries } from "@avandar/utils";
import { expect, test } from "./fixtures/e2e.fixture";
import { DatasetTypeRegistry } from "./helpers/datasetTypes/DatasetTypeRegistry";
import { expectSavedDatasetTypes } from "./helpers/datasetTypes/expectSavedDatasetTypes";

objectEntries(DatasetTypeRegistry.BY_SOURCE_TYPE).forEach(
  ([sourceType, adapter]) => {
    test(`${sourceType} preserves typed summaries and query values`, async ({
      page,
      e2eWorkerDb,
    }) => {
      let checks = 0;
      await adapter({
        page,
        e2eWorkerDb,
        check: async (dataset, admin) => {
          await expectSavedDatasetTypes({ page, dataset, sourceType, admin });
          checks++;
        },
      });
      expect(checks).toBe(1);
    });
  },
);
