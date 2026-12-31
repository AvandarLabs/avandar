import { describe, expect, it } from "vitest";
import { getDatasetIdsBuiltFrom } from "@/lib/datasets/getDatasetIdsBuiltFrom/getDatasetIdsBuiltFrom";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const SOURCE = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
const FIRST = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const SECOND = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const UNRELATED = "44444444-4444-4444-8444-444444444444" as Dataset.Id;
const OTHER_FILE = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const CONCEPT = "66666666-6666-4666-8666-666666666666";

function _virtual({
  datasetId,
  reads,
}: Readonly<{ datasetId: Dataset.Id; reads: Dataset.Id }>) {
  return { datasetId, rawSql: `SELECT * FROM "${reads}"` };
}

describe("getDatasetIdsBuiltFrom", () => {
  it("lists every level, in any order, and leaves out the dataset itself", () => {
    expect(
      getDatasetIdsBuiltFrom({
        datasetId: SOURCE,
        virtualDatasets: [
          _virtual({ datasetId: SECOND, reads: FIRST }),
          _virtual({ datasetId: FIRST, reads: SOURCE }),
          _virtual({ datasetId: SOURCE, reads: OTHER_FILE }),
          _virtual({ datasetId: UNRELATED, reads: OTHER_FILE }),
        ],
      }).sort(),
    ).toEqual([FIRST, SECOND]);
  });

  it("ends when two datasets read each other", () => {
    expect(
      getDatasetIdsBuiltFrom({
        datasetId: SOURCE,
        virtualDatasets: [
          _virtual({ datasetId: SOURCE, reads: FIRST }),
          _virtual({ datasetId: FIRST, reads: SOURCE }),
        ],
      }),
    ).toEqual([FIRST]);
  });

  it.each([
    ["names a concept", `SELECT * FROM "concept_${CONCEPT}"`],
    ["cannot be analyzed", "SELECT * FROM ("],
  ])("lists a dataset whose SQL %s, and what is built from it", (_, rawSql) => {
    expect(
      getDatasetIdsBuiltFrom({
        datasetId: SOURCE,
        virtualDatasets: [
          { datasetId: FIRST, rawSql },
          _virtual({ datasetId: SECOND, reads: FIRST }),
          _virtual({ datasetId: UNRELATED, reads: OTHER_FILE }),
        ],
      }).sort(),
    ).toEqual([FIRST, SECOND]);
  });
});
