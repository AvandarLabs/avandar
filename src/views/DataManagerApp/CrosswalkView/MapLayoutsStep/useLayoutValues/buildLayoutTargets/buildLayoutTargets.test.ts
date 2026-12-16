import { describe, expect, it } from "vitest";
import {
  BRONX,
  makeProfile,
} from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalk.fixtures";
import { CASE_COLUMN } from "@/views/DataManagerApp/CrosswalkView/__tests__/crosswalkSteps.fixtures";
import { buildLayoutTargets } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/useLayoutValues/buildLayoutTargets/buildLayoutTargets";

describe("buildLayoutTargets", () => {
  it("finds the reference profile ignoring case and spaces", () => {
    const targets = buildLayoutTargets({
      columns: [{ ...CASE_COLUMN, name: " CASE_ID " }],
      referenceProfiles: [
        {
          ...makeProfile({
            dataset: BRONX,
            columnName: "case_id",
            dataType: "varchar",
            values: ["x"],
          }),
          dateShare: 0,
        },
      ],
      dataset: BRONX,
    });

    expect(targets[0]?.profile.columnName).toBe("case_id");
  });
});
