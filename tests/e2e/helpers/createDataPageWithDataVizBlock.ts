import { DataPageSeedHelpers } from "./DataPageSeedHelpers";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The viz config a seeded DataViz block saves, in the version 2 data page
 * shape: keyed by `QueryResult` column name, which the data page migrations
 * upgrade when the data page loads. Use it to seed a chart of any viz type,
 * for example to check that each type draws in the data page editor. It is
 * written out here so this helper has no compile-time dependency on app code.
 */
export type SeededVizConfig =
  | { vizType: "table" }
  | {
      vizType: "plugin";
      pluginId: string;
      pluginVizId: string;
      columnSettings: Record<string, string>;
      settings: Record<string, string>;
    }
  | {
      vizType: "bar";
      xAxisKey: string;
      yAxisKey: string;
      withLegend: boolean;
    }
  | {
      vizType: "line";
      xAxisKey: string;
      yAxisKey: string;
      withLegend: boolean;
      curveType: "monotone" | "natural" | "linear" | "step";
    }
  | {
      vizType: "area";
      xAxisKey: string;
      yAxisKey: string;
      withLegend: boolean;
      curveType: "monotone" | "natural" | "linear" | "step";
    }
  | { vizType: "scatter"; xAxisKey: string; yAxisKey: string }
  | {
      vizType: "pie";
      nameKey: string;
      valueKey: string;
      isDonut: boolean;
      withLabels: boolean;
      labelsType: "value" | "percent";
    }
  | { vizType: "funnel"; nameKey: string; valueKey: string }
  | { vizType: "radar"; nameKey: string; valueKey: string }
  | {
      vizType: "bubble";
      xAxisKey: string;
      yAxisKey: string;
      sizeKey: string;
    };

type CreateDataPageWithDataVizBlockOptions = Readonly<{
  admin: SupabaseClient;
  workspaceId: string;
  ownerEmail: string;
  rawSql: string;
  vizConfig: SeededVizConfig;
  name?: string;
  additionalBlocks?: ReadonlyArray<{
    rawSql: string;
    vizConfig: Exclude<SeededVizConfig, { vizType: "plugin" }>;
  }>;
}> &
  (
    | Readonly<{ visibility?: "draft"; snapshotRevision?: undefined }>
    | Readonly<{
        visibility: Exclude<DataPage.Visibility, "draft">;
        snapshotRevision: string;
      }>
  );

function _makeDataVizContent(
  options: Readonly<{
    blockId: string;
    rawSql: string;
    vizConfig: SeededVizConfig;
  }>,
): unknown[] {
  return [
    {
      type: "DataViz",
      props: {
        id: options.blockId,
        nlQuery: {
          prompt: "Seeded by E2E test",
          rawSql: options.rawSql,
          generations: [
            { prompt: "Seeded by E2E test", rawSql: options.rawSql },
          ],
        },
        vizType: options.vizConfig.vizType,
        vizConfig: options.vizConfig,
        ...(options.vizConfig.vizType === "plugin"
          ? {
              columnBindingVersion: 0,
              globalFilterSubscription: {
                mode: "all",
                subscribedFilterIds: [],
              },
              localFilters: [],
            }
          : {}),
      },
    },
  ];
}

function _makeSeedConfig({
  options,
  dataPageName,
  blockId,
}: {
  options: CreateDataPageWithDataVizBlockOptions;
  dataPageName: string;
  blockId: string;
}): ReturnType<typeof DataPageSeedHelpers.makeDataPageConfigFromContent> {
  const { rawSql, vizConfig } = options;
  const config = DataPageSeedHelpers.makeDataPageConfigFromContent({
    title: dataPageName,
    content: [
      ..._makeDataVizContent({ blockId, rawSql, vizConfig }),
      ...(options.additionalBlocks ?? []).flatMap((block) => {
        return _makeDataVizContent({ ...block, blockId: crypto.randomUUID() });
      }),
    ],
  });
  if (vizConfig.vizType === "plugin") {
    const root = config.root as { props: Record<string, unknown> };
    root.props.schemaVersion = 5;
  }
  return config;
}

/**
 * Inserts a data page owned by the given user with a single pre-configured
 * DataViz block. Returns the new data page id so the test can navigate
 * straight to its editor.
 */
export async function createDataPageWithDataVizBlock(
  options: CreateDataPageWithDataVizBlockOptions,
): Promise<string> {
  const { admin, workspaceId, ownerEmail, vizConfig } = options;
  const dataPageName = options.name ?? `E2E DataViz ${vizConfig.vizType}`;
  const blockId = crypto.randomUUID();
  const owner = await DataPageSeedHelpers.getOwner({
    admin,
    ownerEmail,
    workspaceId,
  });
  const config = _makeSeedConfig({ options, dataPageName, blockId });
  const dataPageSeed = {
    admin,
    config,
    failureMessage: "Failed to insert dashboard",
    isRestricted: false,
    missingRowMessage: "Dashboard insert returned no row",
    name: dataPageName,
    owner,
    slug: `e2e-dataviz-${vizConfig.vizType}-${blockId.slice(0, 8)}`,
    workspaceId,
  };
  if (
    options.visibility === undefined ||
    options.visibility === "draft" ||
    options.snapshotRevision === undefined
  ) {
    return DataPageSeedHelpers.insertDataPage({
      ...dataPageSeed,
      visibility: "draft",
    });
  }
  return DataPageSeedHelpers.insertDataPage({
    ...dataPageSeed,
    snapshotRevision: options.snapshotRevision,
    visibility: options.visibility,
  });
}
