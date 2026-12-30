import type { MapSnapshotLayer } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { MapViewerSource } from "@/views/GisApp/MapViewer/MapViewer.types";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { GadgetSources, SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

export type GadgetResult = (
  | { type: "rows"; rows: QueryResult.T }
  | { type: "map"; layers?: MapSnapshotLayer[] }
) & { hidden?: Array<{ row: number; columnName?: string; reads: "fewer" | "hidden" }> };

export type GadgetLoad =
  | { status: "ready"; result: GadgetResult }
  | { status: "empty" }
  | { status: "paused"; result?: GadgetResult; reason: "limit" | "unavailable" }
  | { status: "unavailable"; reason: "deleted" | "restricted" | "failed" };

/** Supplies gadget data and fields, for example from a live or published page. */
export type GadgetDataSource = {
  key: string;
  load: (block: DataPageDocument.GadgetBlock, filters: readonly AppliedFilter[]) => Promise<GadgetLoad>;
  getFields: (sources: GadgetSources) => Promise<SourceFields>;
  getFieldValues: (options: {
    targets: readonly DataPageDocument.FieldTarget[];
    search?: string;
    limit: number;
  }) => Promise<{ values: string[]; hasMore: boolean }>;
  getMapSource: (mapId: string) => MapViewerSource;
};
