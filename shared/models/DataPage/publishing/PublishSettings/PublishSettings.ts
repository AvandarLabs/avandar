/* oxlint-disable typescript/no-namespace */
import { propEq } from "@avandar/utils";
import { z } from "zod";
import type {
  PublishSettingsRead,
  PublishSettingsReadResult,
} from "$/models/DataPage/publishing/PublishSettings/PublishSettings.types.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

const RowFilterSchema = z.discriminatedUnion("kind", [
  z.looseObject({
    id: z.string().optional(),
    kind: z.literal("enum"),
    columnName: z.string().min(1),
    values: z.array(z.string()),
  }),
  z.looseObject({
    id: z.string().optional(),
    kind: z.literal("range_number"),
    columnName: z.string().min(1),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  z.looseObject({
    id: z.string().optional(),
    kind: z.literal("range_date"),
    columnName: z.string().min(1),
    start: z.string().optional(),
    end: z.string().optional(),
  }),
]);

const SliceSchema = z.discriminatedUnion("mode", [
  z.looseObject({ mode: z.literal("queried") }),
  z.looseObject({ mode: z.literal("all_columns") }),
  z.looseObject({
    mode: z.literal("custom"),
    columns: z.array(z.string()),
    rowFilters: z.array(RowFilterSchema),
  }),
]);

const VersionSchema = z.looseObject({ version: z.number() });
const CanonicalUuidSchema = z.uuid().refine((value) => {
  return value === value.toLowerCase();
});

/** What the author chose to publish from each dataset on a page. */
export namespace PublishSettings {
  /** Publish settings for one data page. */
  export type T = PublishSettingsRead;

  /** Stored settings, or why this version of the app cannot use them. */
  export type ReadResult = PublishSettingsReadResult;

  /** The version this app writes, and the newest it can publish with. */
  export const CURRENT_VERSION = 1;

  const SettingsSchema = z.looseObject({
    version: z.literal(CURRENT_VERSION),
    slices: z.record(CanonicalUuidSchema, SliceSchema),
  });

  /** Settings of a page where nothing was chosen. */
  export function makeEmpty(): T {
    return { version: CURRENT_VERSION, slices: {} };
  }

  /**
   * Reads stored settings. Fields this version does not know are kept, so
   * saving the settings again does not remove them.
   */
  export function fromJson(value: unknown): ReadResult {
    const version = VersionSchema.safeParse(value);
    if (version.success && version.data.version > CURRENT_VERSION) {
      return { status: "unreadable", reason: "newer_version" };
    }
    const settings = SettingsSchema.safeParse(value);
    return settings.success
      ? { status: "ready", settings: settings.data as T }
      : { status: "unreadable", reason: "invalid" };
  }

  /** Whether the author chose columns or rows for any dataset. */
  export function hasLimits(settings: Readonly<T>): boolean {
    return Object.values(settings.slices).some(propEq("mode", "custom"));
  }

  /** The same settings with another choice for one dataset. */
  export function withSlice(
    options: Readonly<{
      settings: T;
      datasetId: Dataset.Id;
      slice: PublishSliceConfig.T;
    }>,
  ): T {
    const { datasetId, settings, slice } = options;
    return {
      ...settings,
      slices: { ...settings.slices, [datasetId]: slice },
    };
  }
}
