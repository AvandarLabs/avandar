import type { Model } from "@avandar/models";
import type { UUID } from "@avandar/utils";

type ModelType = "DashboardConfig";

/** Public type for dashboard config ID. */
export type DashboardConfigId = UUID<ModelType>;
/** Public type for nlp query ID. */
export type NLPQueryId = UUID<"NLPQuery">;
/** Public type for dashboard widget ID. */
export type DashboardWidgetId = UUID<"DashboardWidget">;

type NLPQuery = Model.Versioned<
  "NLPQuery",
  1,
  {
    id: NLPQueryId;
    prompt: string;
    sql: string;
  }
>;

type DashboardWidget = Model.Versioned<
  "DashboardWidget",
  1,
  {
    type: "viz";
    queryId: NLPQueryId;
    vizType: "table" | "chart";
    id: DashboardWidgetId;
  }
>;

// TODO(jpsyx): decide if we even keep this type or not since we are using
// Puck dashboard configs directly now.
/** Public type for dashboard config. */
export type DashboardConfig = Model.Versioned<
  ModelType,
  1,
  {
    id: DashboardConfigId;
    queries: Record<NLPQueryId, NLPQuery>;
    widgets: Record<DashboardWidgetId, DashboardWidget>;
  }
>;
