import type { Model } from "@avandar/models";
import type { UUID } from "@avandar/utils";

type ModelType = "DataPageConfig";

/** Public type for data page config ID. */
export type DataPageConfigId = UUID<ModelType>;
/** Public type for nlp query ID. */
export type NLPQueryId = UUID<"NLPQuery">;
/** Public type for data page widget ID. */
export type DataPageWidgetId = UUID<"DataPageWidget">;

type NLPQuery = Model.Versioned<
  "NLPQuery",
  1,
  {
    id: NLPQueryId;
    prompt: string;
    sql: string;
  }
>;

type DataPageWidget = Model.Versioned<
  "DataPageWidget",
  1,
  {
    type: "viz";
    queryId: NLPQueryId;
    vizType: "table" | "chart";
    id: DataPageWidgetId;
  }
>;

// TODO(jpsyx): decide if we even keep this type or not since we are using
// Puck data page configs directly now.
/** Public type for data page config. */
export type DataPageConfig = Model.Versioned<
  ModelType,
  1,
  {
    id: DataPageConfigId;
    queries: Record<NLPQueryId, NLPQuery>;
    widgets: Record<DataPageWidgetId, DataPageWidget>;
  }
>;
