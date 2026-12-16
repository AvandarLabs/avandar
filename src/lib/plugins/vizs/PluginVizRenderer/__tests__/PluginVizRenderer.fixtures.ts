import { definePlugin, useT } from "@avandar/plugin-sdk";
import { createElement } from "react";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type {
  PluginCodeModule,
  PluginIndexEntry,
  PluginManifestModule,
} from "@/lib/plugins/PluginIndex.types";
import type {
  PluginVizComponentProps,
  PluginVizInput,
  PluginVizTransform,
  PluginVizTransformResult,
} from "@avandar/plugin-sdk";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactNode } from "react";

/** Region ID available to plugin viz renderer tests. */
export const REGION_ID = "region-id" as QueryColumn.Id;
/** Columns available to plugin viz renderer tests. */
export const COLUMNS: readonly QueryResult.ColumnWithId[] = [
  { id: REGION_ID, name: "region", dataType: "varchar" },
  { id: "cases-id" as QueryColumn.Id, name: "cases", dataType: "bigint" },
];
/** Data available to plugin viz renderer tests. */
export const DATA: UnknownDataFrame = [
  { region: "North", cases: 3 },
  { region: "South", cases: 5 },
];
/** Messages available to plugin viz renderer tests. */
export const MESSAGES = {
  /** En used by the plugin viz renderer test assertions. */
  en: { heading: "Cases by region" },
};

/** Builds a bar chart transform output from plugin rows. */
export function makeCaseBarsFromRows(
  input: PluginVizInput,
): PluginVizTransformResult {
  const labelColumn = String(input.settings.labelColumn);
  return {
    rows: input.rows.map((row) => {
      return { label: row[labelColumn], cases: row.cases };
    }),
    chart: { kind: "bar", xColumn: "label", series: [{ column: "cases" }] },
  };
}

/** Sample component chart used in PluginVizRenderer tests. */
export function CaseDots({
  rows,
  width,
  isTruncated,
}: PluginVizComponentProps): ReactNode {
  const t = useT();
  return createElement(
    "div",
    {
      "data-testid": "case-dots",
      "data-width": width,
      "data-row-count": rows.length,
      "data-truncated": String(isTruncated),
    },
    t("heading"),
  );
}

/** Sample chart component that always crashes during render. */
export function CrashingChart(): ReactNode {
  throw new Error("chart crashed");
}

/** Sample chart component that crashes only when given exactly two rows. */
export function TwoRowCrashingChart({
  rows,
}: PluginVizComponentProps): ReactNode {
  if (rows.length === 2) {
    throw new Error("chart crashed");
  }
  return createElement("div", { "data-testid": "case-dots" });
}

/** Sample rings chart component stub. */
export function CaseRings(): ReactNode {
  return createElement("div", { "data-testid": "case-rings" });
}

/** Sample rings chart component that crashes when `labelColumn` is unset. */
export function UnlabelledCrashingRings({
  settings,
}: PluginVizComponentProps): ReactNode {
  if (settings.labelColumn === undefined) {
    throw new Error("chart crashed");
  }
  return createElement("div", { "data-testid": "case-rings" });
}

/** Default bundled test plugin definition. */
export const CASE_CHARTS = definePlugin({
  vizTypes: {
    "case-bars": { transform: makeCaseBarsFromRows },
    "case-dots": { Component: CaseDots },
  },
});

const CASE_RINGS_VIZ_TYPE = {
  id: "case-rings",
  title: "%viz.caseRings.title%",
  icon: "chart-donut",
  render: "component",
  settings: [
    {
      key: "labelColumn",
      label: "%viz.labelColumn%",
      control: { kind: "columnPicker", dataType: "text" },
    },
  ],
};

const CASE_NOTES_VIZ_TYPE = {
  id: "case-notes",
  title: "%viz.caseNotes.title%",
  icon: "chart-bar",
  render: "transform",
  settings: [
    {
      key: "toString",
      label: "%viz.labelColumn%",
      control: { kind: "text" },
    },
    {
      key: "valueOf",
      label: "%viz.labelColumn%",
      control: { kind: "columnPicker", dataType: "text" },
    },
  ],
};

/** Builds a test plugin manifest module declaring sample chart types. */
export function makeTestManifestModule(pluginId: string): PluginManifestModule {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The fixture carries only the manifest fields these tests read. The manifest
     type also requires fields such as license and engines, which the fixture
     leaves out, so TypeScript cannot relate the two. */
  return {
    manifest: {
      id: pluginId,
      name: "%name%",
      contributes: {
        vizTypes: [
          {
            id: "case-bars",
            title: "%viz.caseBars.title%",
            icon: "chart-bar",
            render: "transform",
            settings: [
              {
                key: "labelColumn",
                label: "%viz.labelColumn%",
                control: { kind: "columnPicker", dataType: "text" },
                required: true,
              },
            ],
          },
          {
            id: "case-dots",
            title: "%viz.caseDots.title%",
            icon: "chart-dots",
            render: "component",
            settings: [],
          },
          CASE_RINGS_VIZ_TYPE,
          CASE_NOTES_VIZ_TYPE,
        ],
      },
    },
    strings: {
      en: {
        name: "Case charts",
        "viz.caseBars.title": "Case bars",
        "viz.caseDots.title": "Case dots",
        "viz.caseRings.title": "Case rings",
        "viz.labelColumn": "Label column",
      },
    },
    icons: {},
  } as unknown as PluginManifestModule;
}

/** Builds a plugin visualization config for tests. */
export function makePluginVizConfig(options: {
  pluginId: string;
  pluginVizId?: string;
  columnSettings?: AvaVizConfig.Plugin["columnSettings"];
}): AvaVizConfig.Plugin {
  return {
    vizType: "plugin",
    pluginId: options.pluginId,
    pluginVizId: options.pluginVizId ?? "case-bars",
    columnSettings: options.columnSettings ?? { labelColumn: REGION_ID },
    settings: {},
  };
}

/** Builds a plugin viz config targeting `case-dots`. */
export function makeDotsConfig(pluginId: string): AvaVizConfig.Plugin {
  return makePluginVizConfig({
    pluginId,
    pluginVizId: "case-dots",
    columnSettings: {},
  });
}

/** Builds a plugin viz config targeting `case-rings`. */
export function makeRingsConfig(
  pluginId: string,
  columnSettings: AvaVizConfig.Plugin["columnSettings"] = {},
): AvaVizConfig.Plugin {
  return makePluginVizConfig({
    pluginId,
    pluginVizId: "case-rings",
    columnSettings,
  });
}

/** Builds N sample region/cases rows. */
export function makeSampleRows(rowCount: number): UnknownDataFrame {
  return Array.from({ length: rowCount }, (_row, index) => {
    return { region: `Region ${index}`, cases: index };
  });
}

let nextPluginNumber = 0;

/** Registers a bundled test plugin entry into `entries` and returns its id. */
export function addBundledTestPlugin(
  entries: unknown[],
  options: {
    definition?: unknown;
    loadCode?: () => Promise<PluginCodeModule>;
  } = {},
): string {
  nextPluginNumber += 1;
  const id = `avandar.case-charts-${nextPluginNumber}`;
  const codeModule: PluginCodeModule = {
    definition: options.definition ?? CASE_CHARTS,
    messages: MESSAGES,
  };
  (entries as PluginIndexEntry[]).push({
    id,
    loadManifest: () => {
      return Promise.resolve(makeTestManifestModule(id));
    },
    loadCode:
      options.loadCode ??
      (() => {
        return Promise.resolve(codeModule);
      }),
  });
  return id;
}

/** Registers a bundled test plugin with a custom `case-bars` transform. */
export function addTestPluginWithBars(
  entries: unknown[],
  transform: PluginVizTransform,
): string {
  return addBundledTestPlugin(entries, {
    definition: definePlugin({ vizTypes: { "case-bars": { transform } } }),
  });
}
