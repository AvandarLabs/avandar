/** Comparisons for page filters sharing a saved ID. */
import { assert, expect, it } from "vitest";
import { compareWithOldReaders } from "../compareWithOldReaders";
import { makeConversionResultFromAvaPageConfig } from "../makeConversionResultFromAvaPageConfig";
import {
  DATASET_ID,
  makeChart,
  makeConfig,
  makeFilter,
} from "./makeAvaPageConfigs";

it("honors a superseded filter removal while checking the surviving same-ID filter", () => {
  const fields = {
    datasets: { [DATASET_ID]: ["county", "month"] },
    caseTypes: {},
  };
  const config = makeConfig({
    version: 5,
    content: [
      makeFilter({
        id: "county-block",
        filterId: "shared",
        columnName: "county",
      }),
      makeFilter({
        id: "month-block",
        filterId: "shared",
        columnName: "month",
      }),
      makeChart({
        id: "chart",
        version: 0,
        rawSql: `SELECT county, month FROM "${DATASET_ID}"`,
      }),
    ],
  });
  const result = makeConversionResultFromAvaPageConfig({
    config,
    name: "Page",
    fields,
  });
  assert(result.status === "converted");
  expect(compareWithOldReaders({ config, fields, ...result })).toEqual([]);
  expect(
    compareWithOldReaders({
      config,
      fields,
      document: { ...result.document, filters: [] },
      changes: result.changes,
    }),
  ).toEqual(["Missing filter field month (page shared on month-block)"]);
});
