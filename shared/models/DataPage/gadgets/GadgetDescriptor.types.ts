import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { ZodType } from "zod";

/** Fields available to a gadget, indexed by dataset and case type. */
export type SourceFields = {
  datasets: Record<string, string[]>;
  caseTypes: Record<string, string[]>;
};

/** Read-only view of the source fields passed to gadget descriptors. */
export type ReadonlySourceFields = {
  readonly [Source in keyof SourceFields]: Readonly<
    Record<string, readonly string[]>
  >;
};

/** Identifies the data sources a gadget needs. */
export type GadgetSources = {
  datasetIds: string[];
  caseTypeIds: string[];
  mapIds: string[];
};

/** Identifies the data fields needed to publish a gadget. */
export type PublishNeeds =
  | {
      type: "data";
      datasets: Array<{ datasetId: string; columns: string[] | "all" }>;
      mapIds: string[];
      caseTypes: Array<{ caseTypeId: string; fieldIds: string[] }>;
    }
  | { type: "refused"; reason: "reads_cases" };

/** The data requested by a gadget when it is ready to load. */
export type GadgetLoadRequest =
  | { type: "rows"; sql: string }
  | { type: "map"; mapId: string }
  /** The gadget draws its settings without loading a data source. */
  | { type: "none" }
  | { type: "unsupported" };

/**
 * Describes how a gadget interprets its settings for reading and publishing.
 */
export type GadgetDescriptor<Settings> = {
  kind: string;
  settingsSchema: ZodType<Settings>;
  isReady: (settings: Settings) => boolean;
  getSources: (settings: Settings) => GadgetSources;
  getLoadRequest: (settings: Settings) => GadgetLoadRequest;
  getFilterFields: (
    settings: Settings,
    fields: ReadonlySourceFields,
  ) => DataPageDocument.FieldTarget[];
  getSelectFields: (settings: Settings) => DataPageDocument.FieldTarget[];
  getPublishNeeds: (
    settings: Settings,
    fields: ReadonlySourceFields,
  ) => PublishNeeds;
  toPublished: (settings: Settings) => Settings;
};
