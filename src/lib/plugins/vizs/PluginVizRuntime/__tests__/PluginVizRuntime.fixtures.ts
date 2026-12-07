import { useT } from "@avandar/plugin-sdk";
import { createElement } from "react";
import type {
  PluginVizComponentProps,
  PluginVizContext,
  PluginVizInput,
  PluginVizTransformResult,
} from "@avandar/plugin-sdk";
import type { ReactNode } from "react";

/** Shared sample input for PluginVizRuntime tests. */
export const SAMPLE_VIZ_INPUT: PluginVizInput = {
  rows: [
    { region: "North", cases: 3 },
    { region: "South", cases: 5 },
  ],
  columns: [
    { name: "region", dataType: "varchar" },
    { name: "cases", dataType: "bigint" },
  ],
  settings: { labelColumn: "region" },
  isTruncated: false,
};

/** Localized message bundle for PluginVizRuntime tests. */
export const SAMPLE_VIZ_MESSAGES = {
  /** En used by the plugin viz runtime test assertions. */
  en: { "series.cases": "Cases", heading: "Cases by region" },
  /** Es used by the plugin viz runtime test assertions. */
  es: { "series.cases": "Casos", heading: "Casos por región" },
};

/** Fallback text rendered when a plugin chart crashes in tests. */
export const ERROR_FALLBACK_TEXT = "Case dots couldn't render";

/** Sample bar-chart transform used across PluginVizRuntime tests. */
export function makeCaseBarsFromRows(
  input: PluginVizInput,
  context: PluginVizContext,
): PluginVizTransformResult {
  return {
    rows: input.rows.map((row) => {
      return { region: row.region, cases: row.cases, locale: context.locale };
    }),
    chart: {
      kind: "bar",
      xColumn: "region",
      series: [{ column: "cases", label: context.i18n.t("series.cases") }],
    },
  };
}

/** Sample component chart rendered by PluginVizRuntime tests. */
export function CaseDots({
  width,
  height,
  rows,
}: PluginVizComponentProps): ReactNode {
  const t = useT();
  return createElement(
    "div",
    {
      "data-testid": "case-dots",
      "data-size": `${width}x${height}`,
      "data-row-count": rows.length,
    },
    t("heading"),
  );
}

/** Sample chart component that throws during render. */
export function CrashingChart(): ReactNode {
  throw new Error("chart crashed");
}
