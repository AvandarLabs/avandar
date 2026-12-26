import { describe, expect, it, vi } from "vitest";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { render, screen } from "@/test-utils";
import { createTestDashboard } from "../useDashboardPublishingControl/__tests__/useDashboardPublishingControl.testFixtures";
import { PublishSliceSection } from "./PublishSliceSection";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

describe("PublishSliceSection", () => {
  it("shows a limited dataset used by a map when there are no charts", () => {
    const datasetId = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
    const settings = PublishSettings.withSlice({
      settings: PublishSettings.makeEmpty(),
      datasetId,
      slice: { mode: "custom", columns: ["county"], rowFilters: [] },
    });
    const dashboard = createTestDashboard("public");
    render(
      <PublishSliceSection
        dashboard={dashboard}
        publishSettings={settings}
        sliceDatasets={[
          {
            id: datasetId,
            name: "Cases",
            columns: [],
            queriedColumns: [],
            treatAsAllColumns: true,
          },
        ]}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Data scope")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cases Custom" }),
    ).toBeInTheDocument();
  });
});
