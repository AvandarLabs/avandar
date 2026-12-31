import { Accordion } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { render, screen } from "@/test-utils";
import { PublishSliceDatasetAccordionItem } from "./PublishSliceDatasetAccordionItem";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

describe("PublishSliceDatasetAccordionItem", () => {
  it.each([
    [true, [], "Cases All columns"],
    [false, ["cases", "county"], "Cases All columns"],
    [false, ["cases"], "Cases Narrowest"],
  ] as const)(
    "labels the default data scope (%s, %j)",
    (treatAsAllColumns, queriedColumns, label) => {
      render(
        <Accordion>
          <PublishSliceDatasetAccordionItem
            dataset={{
              id: "00000000-0000-4000-8000-000000000001" as Dataset.Id,
              name: "Cases",
              columns: ["cases", "county"].map((name) => {
                return createPartialDoubleForTest<DatasetColumn.T>({
                  id: name,
                  name,
                  dataType: "varchar",
                });
              }),
              queriedColumns,
              treatAsAllColumns,
            }}
            slice={{ mode: "queried" }}
            onChange={vi.fn()}
          />
        </Accordion>,
      );

      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    },
  );
});
