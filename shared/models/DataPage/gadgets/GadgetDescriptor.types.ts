import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type { ZodType } from "zod";

/** Fields available to a gadget, indexed by dataset and case type. */
export type SourceFields = Readonly<{
  datasets: Readonly<Record<string, readonly string[]>>;
  caseTypes: Readonly<Record<string, readonly string[]>>;
}>;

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
    fields: SourceFields,
  ) => DataPageDocument.FieldTarget[];
  getSelectFields: (settings: Settings) => DataPageDocument.FieldTarget[];
  getPublishNeeds: (settings: Settings, fields: SourceFields) => PublishNeeds;
  toPublished: (settings: Settings) => Settings;
};
