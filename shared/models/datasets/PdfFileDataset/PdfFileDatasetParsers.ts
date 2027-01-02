import { makeParserRegistry } from "@avandar/clients";
import { Model } from "@avandar/models";
import {
  camelCaseKeysDeep,
  camelCaseKeysIfReversible,
  nullsToUndefinedDeep,
  snakeCaseKeysDeep,
  snakeCaseKeysIfReversible,
} from "@avandar/utils";
import { z } from "zod";
import { supabaseJSONSchema } from "$/lib/zodHelpers.ts";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types.ts";
import type {
  PdfFileDatasetId,
  PdfFileDatasetModel,
} from "$/models/datasets/PdfFileDataset/PdfFileDataset.types.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { Expect } from "@avandar/utils";
import type { ZodSchemaEqualsTypes } from "@utils/zod/index.ts";

const DBReadSchema = z.object({
  created_at: z.iso.datetime({ offset: true }),
  dataset_id: z.uuid(),
  fingerprint: supabaseJSONSchema,
  has_original_file: z.boolean(),
  id: z.uuid(),
  is_in_cloud_storage: z.boolean(),
  llm_model: z.string().nullable(),
  output_mode: z.enum(["natural", "observations"]),
  page_range_end: z.number().nullable(),
  page_range_start: z.number().nullable(),
  regions: supabaseJSONSchema,
  size_in_bytes: z.number(),
  updated_at: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
});

/**
 * Validation schemas for the shapes stashed inside the `regions` and
 * `fingerprint` jsonb columns.
 *
 * `DBReadSchema` above must stay structurally equal to the generated
 * database row type (enforced by `ZodConsistencyTests` below), so it can
 * only describe those columns as opaque JSON. These schemas run *after*
 * that boundary, inside `fromDBReadToModelRead`, so a malformed value
 * fails loudly with a `ZodError` naming the bad field instead of being
 * silently accepted and breaking somewhere confusing downstream.
 */
const pdfRegionFragmentSchema = z.object({
  page: z.number().int().nonnegative(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});

const pdfRegionSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  // `shape` and `detectionMode` mirror the `datasets__pdf_region_shape` and
  // `datasets__pdf_detection_mode` enums. Those are no longer columns, so
  // Postgres cannot reject a bad value inside the jsonb for us; this is the
  // only thing standing between a typo and a `match` that throws much later,
  // at extraction time, with no clue where the value came from.
  shape: z.enum([
    "grid_table",
    "labelled_graphic",
    "repeating_blocks",
    "prose_measures",
  ]),
  // Absent on every region written before the flag existed, and on any region
  // whose shape the classifier chose, so it is optional rather than defaulted:
  // "the user never touched this" and "the user chose false" are the same
  // thing, and inventing a `false` would only make the stored row longer.
  isShapeUserChosen: z.boolean().optional(),
  detectionMode: z.enum(["tagged", "lattice", "stream", "manual"]),
  fragments: z.array(pdfRegionFragmentSchema).readonly(),
  // Deliberately unvalidated beyond "is an object": each shape's extractor
  // owns the meaning of its own options, and validating them here would put
  // every shape's settings in one place again, which is what this
  // restructure removed. Optional, and not defaulted: an invented `{}` would
  // differ from the stored region when a change names what the person saw.
  options: z.record(z.string(), z.unknown()).optional(),
});
const pdfRegionsSchema = z.array(pdfRegionSchema).readonly();

const pdfTableFingerprintSchema = z.object({
  headers: z.array(z.string()).readonly(),
  shape: z.tuple([z.number().int(), z.number().int()]),
  hash: z.string(),
});

/** Reads a JSON column that can hold names from the person's own file. */
function _readJson(value: unknown): unknown {
  return nullsToUndefinedDeep(camelCaseKeysIfReversible(value));
}

/**
 * Converts a JSON column for the database. An empty item of a list becomes
 * null, as in any JSON text, so that the items behind it keep their places.
 */
function _writeJson(value: unknown): unknown {
  return value === undefined
    ? undefined
    : JSON.parse(JSON.stringify(snakeCaseKeysIfReversible(value)));
}

/** Converts the columns, and the contents of the JSON columns apart. */
function _toDBWrite(
  model: Readonly<
    PdfFileDatasetModel["Insert"] | PdfFileDatasetModel["Update"]
  >,
): Record<string, unknown> {
  const { regions, fingerprint, ...columns } = model;
  return {
    ...snakeCaseKeysDeep(columns),
    regions: _writeJson(regions),
    fingerprint: _writeJson(fingerprint),
  };
}

/** Validates PDF file dataset data at the model boundary. */
export const PdfFileDatasetParsers =
  makeParserRegistry<PdfFileDatasetModel>().build({
    modelName: "PdfFileDataset",
    DBReadSchema,
    fromDBReadToModelRead: (row) => {
      const { regions, fingerprint, ...columns } = row;
      const obj = nullsToUndefinedDeep(camelCaseKeysDeep(columns));
      return Model.make("PdfFileDataset", {
        ...obj,
        datasetId: obj.datasetId as DatasetId,
        id: obj.id as PdfFileDatasetId,
        workspaceId: obj.workspaceId as Workspace.Id,
        regions: pdfRegionsSchema.parse(_readJson(regions)),
        fingerprint: pdfTableFingerprintSchema.parse(_readJson(fingerprint)),
        pageRangeStart: obj.pageRangeStart,
        pageRangeEnd: obj.pageRangeEnd,
      });
    },
    // The domain types (`PdfRegion[]`, `PdfTableFingerprint`, etc.) are
    // deliberately stronger than the DB's `Json` columns, so they don't
    // structurally satisfy `Json` and need a cast here. This was considered,
    // not overlooked: the write direction is guarded by the SQL `not null`
    // constraints and by whatever produced the value on the way in (the
    // detector/import pipeline), so there's no boundary-validation gap the
    // way there is on the read side.
    fromModelInsertToDBInsert: (data) => {
      return _toDBWrite(data) as PdfFileDatasetModel["DBInsert"];
    },
    fromModelUpdateToDBUpdate: (data) => {
      return _toDBWrite(data) as PdfFileDatasetModel["DBUpdate"];
    },
  });

/** Do not remove these tests! */
type CrudTypes = PdfFileDatasetModel;
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore Type tests - this variable is intentionally not used
type ZodConsistencyTests = [
  Expect<
    ZodSchemaEqualsTypes<
      typeof DBReadSchema,
      { input: CrudTypes["DBRead"]; output: CrudTypes["DBRead"] }
    >
  >,
];
