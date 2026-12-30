import { describe, expect, it } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { render, screen } from "@/test-utils";
import { PublishPlanMessages } from "./PublishPlanMessages";
import type {
  PublishBlocker,
  PublishWarning,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const DATASET = { datasetId: DATASET_ID, datasetName: "Cases" };
const MAP = {
  ...DATASET,
  kind: "map_shows_held_back_data",
  mapName: "Coverage",
} as const;
const MAP_ACTION =
  'Let the map use a dataset that holds only what may be public, take it off this dashboard, or change what you publish from "Cases".';

const BLOCKERS: ReadonlyArray<[PublishBlocker, string]> = [
  [
    { ...DATASET, kind: "missing_columns", columnNames: ["county", "onset"] },
    '"Cases" no longer has county and onset. Under "Advanced options", choose again what to publish.',
  ],
  [
    { ...DATASET, kind: "no_columns_selected" },
    'Choose at least one column to publish from "Cases".',
  ],
  [
    { ...DATASET, kind: "incomplete_row_filter", columnName: "county" },
    'Finish or remove the filter on "county" in "Cases".',
  ],
  [
    {
      ...DATASET,
      kind: "missing_chart_columns",
      chartNames: ["Cases by county"],
    },
    '"Cases by county" reads columns that "Cases" no longer has. Fix the chart or remove it.',
  ],
  [
    { ...MAP, reason: "rows" },
    'The map "Coverage" reads "Cases", and maps don\'t use the filters you added to it.',
  ],
  [
    { ...MAP, reason: "columns", columnNames: ["county"] },
    'The map "Coverage" shows county from "Cases", which you chose not to publish.',
  ],
  [
    { ...MAP, reason: "unknown" },
    'We couldn\'t check what the map "Coverage" shows from "Cases".',
  ],
];

const WARNINGS: ReadonlyArray<[PublishWarning, string]> = [
  [
    {
      ...DATASET,
      kind: "held_back_columns",
      blockId: "chart",
      chartName: "Cases by county",
      columnNames: "unknown",
    },
    'We couldn\'t check which columns "Cases by county" uses from "Cases". Look at the published dashboard to make sure it works.',
  ],
  [
    { ...DATASET, kind: "publishes_every_column" },
    'Every column of "Cases" will be published, not only those the charts show. To publish fewer, choose them under "Advanced options".',
  ],
];

describe("PublishPlanMessages", () => {
  it.each(BLOCKERS)(
    "explains a publication blocker (%j)",
    (blocker, sentence) => {
      render(
        <PublishPlanMessages
          plan={{ datasets: [], blockers: [blocker], warnings: [] }}
        />,
      );

      expect(
        screen.getByText("This dashboard can't be published yet"),
      ).toBeInTheDocument();
      expect(screen.getByText(sentence)).toBeInTheDocument();
      if (blocker.kind === "map_shows_held_back_data") {
        expect(screen.getByText(MAP_ACTION)).toBeInTheDocument();
      }
    },
  );

  it.each(WARNINGS)(
    "explains a publication warning (%j)",
    (warning, sentence) => {
      render(
        <PublishPlanMessages
          plan={{ datasets: [], blockers: [], warnings: [warning] }}
        />,
      );

      expect(screen.getByText(sentence)).toBeInTheDocument();
      const title =
        warning.kind === "held_back_columns"
          ? "Some charts use data you are not publishing"
          : "Every column will be published";
      expect(screen.getByText(title)).toBeInTheDocument();
    },
  );

  it("names each untitled chart that reads a column the dataset no longer has", () => {
    const blocker: PublishBlocker = {
      ...DATASET,
      kind: "missing_chart_columns",
      chartNames: [undefined, "A named chart", undefined],
    };
    render(
      <PublishPlanMessages
        plan={{ datasets: [], blockers: [blocker], warnings: [] }}
      />,
    );

    expect(
      screen.getAllByText(
        '"Untitled chart" reads columns that "Cases" no longer has. Fix the chart or remove it.',
      ),
    ).toHaveLength(2);
    expect(
      screen.getByText(
        '"A named chart" reads columns that "Cases" no longer has. Fix the chart or remove it.',
      ),
    ).toBeInTheDocument();
  });

  it("names the chart, dataset and column for a chart with an authored page filter", () => {
    const dashboardConfig = {
      content: [
        {
          type: "Filter",
          props: {
            id: "filter",
            filterId: "county-filter",
            columnName: "county",
            defaultValue: "Alpine",
          },
        },
        {
          type: "DataViz",
          props: {
            id: "cases-chart",
            globalFilterSubscription: { mode: "all", subscribedFilterIds: [] },
            nlQuery: {
              rawSql: `SELECT county, cases FROM "${DATASET_ID}"`,
              prompt: "Cases by county",
            },
          },
        },
      ],
    };
    const plan = planPublishDatasets({
      settings: {
        version: 1,
        slices: {
          [DATASET_ID]: { mode: "custom", columns: ["cases"], rowFilters: [] },
        },
      },
      datasets: [
        {
          id: DATASET_ID,
          name: "Cases",
          availableColumns: ["county", "cases"],
        },
      ],
      charts: DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig,
        allDatasetIds: [DATASET_ID],
      }),
      pageFilterColumns:
        DashboardSliceBuilder.getPageFilterColumnsFromDashboardConfig(
          dashboardConfig,
        ),
      maps: [],
    });
    render(<PublishPlanMessages plan={plan} />);

    expect(
      screen.getByText(
        '"Cases by county" uses county from "Cases". People who open the published dashboard won\'t see that data.',
      ),
    ).toBeInTheDocument();
  });
});
