import type { ZodType } from "zod";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";

/** Fields available to a gadget, indexed by dataset and case type. */
export type SourceFields = Readonly<{
  datasets: Readonly<Record<string, readonly string[]>>;
  caseTypes: Readonly<Record<string, readonly string[]>>;
}>;

export type GadgetSources = {
  datasetIds: string[];
  caseTypeIds: string[];
  mapIds: string[];
};

export type PublishNeeds =
  | {
      type: "data";
      datasets: Array<{ datasetId: string; columns: string[] | "all" }>;
      mapIds: string[];
      caseTypes: Array<{ caseTypeId: string; fieldIds: string[] }>;
    }
  | { type: "refused"; reason: "reads_cases" };

/** Describes how a gadget interprets its settings for reading and publishing. */
export type GadgetDescriptor<Settings> = {
  kind: string;
  settingsSchema: ZodType<Settings>;
  isReady: (settings: Settings) => boolean;
  getSources: (settings: Settings) => GadgetSources;
  getFilterFields: (
    settings: Settings,
    fields: SourceFields,
  ) => DataPageDocument.FieldTarget[];
  getSelectFields: (settings: Settings) => DataPageDocument.FieldTarget[];
  getPublishNeeds: (settings: Settings, fields: SourceFields) => PublishNeeds;
  toPublished: (settings: Settings) => Settings;
};
