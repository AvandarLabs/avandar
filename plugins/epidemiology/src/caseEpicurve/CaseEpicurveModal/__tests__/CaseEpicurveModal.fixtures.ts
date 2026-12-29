import { makePluginTranslator, PluginError } from "@avandar/plugin-sdk";
import englishMessages from "../../../../locales/en.json";
import type {
  AvandarApi,
  FetchRowsResult,
  QueryHandle,
  QuerySlotResult,
} from "@avandar/plugin-sdk";

/** Bound case-dataset slot handle shared across `CaseEpicurveModal` tests. */
export const SLOT_HANDLE = "slot-handle-1" as QueryHandle;

/** Default case rows with onset dates and districts for epicurve tests. */
export const CASE_ROWS: FetchRowsResult["rows"] = [
  { onsetDate: "2026-01-05", district: "Ilala" },
  { onsetDate: "2026-01-07", district: "Kinondoni" },
  { onsetDate: "2026-01-07", district: "Ilala" },
];

/** Options accepted by {@link buildCaseEpicurveApi} to customize mock APIs. */
export type CaseEpicurveModalApiOptions = Readonly<{
  querySlot?: AvandarApi["data"]["querySlot"] | null;
  rows?: FetchRowsResult["rows"];
  openDataSlotBinding?: AvandarApi["ui"]["openDataSlotBinding"] | null;
  fetchRows?: AvandarApi["data"]["fetchRows"];
  defaultQuerySlot?: AvandarApi["data"]["querySlot"];
  defaultOpenDataSlotBinding?: AvandarApi["ui"]["openDataSlotBinding"];
  uiStub?: () => void;
}>;

/** Builds a default bound slot query result fixture. */
export function makeSlotResult(
  overrides: Partial<QuerySlotResult> = {},
): QuerySlotResult {
  return {
    queryHandle: SLOT_HANDLE,
    columns: [
      { name: "onsetDate", dataType: "date" },
      { name: "district", dataType: "varchar" },
    ],
    rowCount: CASE_ROWS.length,
    isTruncated: false,
    ...overrides,
  };
}

function _buildDataApi(
  options: CaseEpicurveModalApiOptions,
): AvandarApi["data"] {
  const rows = options.rows ?? CASE_ROWS;
  const defaultFetch: AvandarApi["data"]["fetchRows"] = () => {
    return Promise.resolve({ rows, isTruncated: false });
  };
  const defaultQuerySlot: AvandarApi["data"]["querySlot"] =
    options.defaultQuerySlot ??
    (() => {
      return Promise.resolve(makeSlotResult());
    });
  return {
    fetchRows: options.fetchRows ?? defaultFetch,
    querySlot:
      options.querySlot === null
        ? undefined
        : (options.querySlot ?? defaultQuerySlot),
  };
}

/** Builds a mock `AvandarApi` for `CaseEpicurveModal` tests. */
export function buildCaseEpicurveApi(
  options: CaseEpicurveModalApiOptions,
): AvandarApi {
  const noop = options.uiStub ?? (() => {});
  const defaultOpenBinding: AvandarApi["ui"]["openDataSlotBinding"] =
    options.defaultOpenDataSlotBinding ??
    (() => {
      return Promise.resolve();
    });

  return {
    context: {
      slotId: "dataExplorer.toolbar",
      queryHandle: "query-handle-1" as QueryHandle,
      columns: [],
      rowCount: 0,
    },
    workspace: { id: "workspace-1", slug: "workspace", locale: "en-US" },
    data: _buildDataApi(options),
    ui: {
      openModal: noop,
      closeModal: noop,
      openDrawer: noop,
      notify: noop,
      openDataSlotBinding:
        options.openDataSlotBinding === null
          ? undefined
          : (options.openDataSlotBinding ?? defaultOpenBinding),
    },
    i18n: {
      t: makePluginTranslator({
        locale: "en-US",
        messages: { en: englishMessages },
      }),
    },
  };
}

/** Creates a `querySlot` implementation that rejects with a `PluginError`. */
export function makeRejectedQuerySlot(
  code: "SlotNotBound" | "SlotBroken" | "PermissionDenied",
): NonNullable<AvandarApi["data"]["querySlot"]> {
  return () => {
    return Promise.reject(new PluginError(code, `The slot failed: ${code}.`));
  };
}

/** Reads rendered X-axis tick labels from the chart DOM. */
export function getTickTexts(): string[] {
  return Array.from(
    document.querySelectorAll(
      ".recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value",
    ),
  ).map((tick) => {
    return tick.textContent ?? "";
  });
}

/** Reads rendered chart legend labels from the DOM. */
export function getLegendTexts(): string[] {
  return Array.from(
    document.querySelectorAll(".recharts-legend-item-text"),
  ).map((item) => {
    return item.textContent ?? "";
  });
}

/** One case per day, from 2025-01-01, each with a district. */
export function makeDailyRows(dayCount: number): FetchRowsResult["rows"] {
  const firstDay = Date.UTC(2025, 0, 1);
  return Array.from({ length: dayCount }, (_value, index) => {
    const onsetDate = new Date(firstDay + index * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return { onsetDate, district: "Ilala" };
  });
}

/** Reads the rendered Recharts SVG width attribute as a number. */
export function getChartWidth(): number {
  const surface = document.querySelector("svg.recharts-surface");
  return Number(surface?.getAttribute("width"));
}
