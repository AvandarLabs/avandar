import { objectFilter } from "@avandar/utils";
import { z } from "zod";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { convertBlocks } from "./convertBlocks/convertBlocks";
import { getHiddenBlockChanges } from "./convertBlocks/convertLayoutBlock";
import { convertFilters } from "./convertFilters/convertFilters";
import { convertHeaderAndStyle } from "./convertHeaderAndStyle/convertHeaderAndStyle";
import { upgradeStoredConfig } from "./upgradeStoredConfig/upgradeStoredConfig";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "./ConversionChange.types";
import type { LegacyChartInput } from "./convertFilters/convertFilters";
import type { GenericBlock } from "./upgradeStoredConfig/upgradeStoredConfig";

const LegacyFilterFields = {
  filterId: z.string().optional(),
  label: z.string().optional(),
  columnName: z.string().optional(),
  mode: z.enum(["select_single", "select_multi", "contains"]).optional(),
  defaultValue: z.string().optional(),
  optionsRaw: z.string().optional(),
};
const LegacyPageFilterSchema = z.object(LegacyFilterFields);
const LegacyLocalFilterSchema = z.object({
  ...LegacyFilterFields,
  id: z.string().optional(),
  columnId: z.string().optional(),
});
const LegacyChartFiltersSchema = z.object({
  globalFilterSubscription: z
    .discriminatedUnion("mode", [
      z.object({ mode: z.literal("all") }),
      z.object({ mode: z.literal("none") }),
      z.object({
        mode: z.literal("selected"),
        subscribedFilterIds: z.array(z.string()),
      }),
    ])
    .nullish(),
  localFilters: z.array(LegacyLocalFilterSchema).nullish(),
});
const LegacyBoundChartFiltersSchema = LegacyChartFiltersSchema.extend({
  // The legacy reader matches these controls by their saved column IDs.
  localFilters: z
    .array(LegacyLocalFilterSchema.extend({ columnId: z.string() }))
    .nullish(),
  globalFilterTargets: z
    .record(z.string(), z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("columnId"),
        columnId: z.string(),
        authoringColumnName: z.string(),
      }),
      z.object({ kind: z.literal("columnName"), columnName: z.string() }),
      z.object({
        kind: z.literal("unresolved"),
        columnName: z.string(),
        reason: z.enum(["missing", "ambiguous"]),
      }),
    ]))
    .nullish(),
});

function _getFilterInputProblems(options: Readonly<{
  props: unknown;
  blockId: string;
  schema: z.ZodType;
}>): string[] {
  const { props, blockId, schema } = options;
  const result = schema.safeParse(props);
  return result.success ? [] : result.error.issues.map(({ path, message }) => {
    return `Block ${JSON.stringify(blockId)} has invalid filter settings at ${path.join(".")}. ${message}`;
  });
}

/**
 * Converts a saved dashboard to a storable data page for the conversion dry
 * run. Returns the differences to report or the reason conversion failed.
 */
export function convertAvaPageConfig(
  options: Readonly<{
    config: unknown;
    name: string;
    /** Column names by dataset, to identify the fields legacy filters reached. */
    fields: SourceFields;
  }>,
):
  | {
      status: "converted";
      document: DataPageDocument.T;
      changes: ConversionChange[];
    }
  | {
      status: "failed";
      reason: "unreadable_config" | "invalid_result";
      detail: string;
    } {
  const { config, name, fields } = options;
  const upgraded = upgradeStoredConfig(config);
  if (upgraded.status === "unreadable") {
    return { status: "failed", reason: "unreadable_config", detail: upgraded.detail };
  }

  const { page } = upgraded;
  const { header, style, changes: headerChanges } = convertHeaderAndStyle({
    rootProps: page.root.props ?? {},
    name,
  });
  const filterBlocks: GenericBlock[] = [];
  const charts: LegacyChartInput[] = [];
  const filterProblems: string[] = [];
  const { blocks, changes: blockChanges } = convertBlocks({
    content: page.content,
    context: { isInsideColumn: false, ids: new Set() },
    onFilterFound: (block) => {
      filterProblems.push(..._getFilterInputProblems({
        props: block.props,
        blockId: block.props.id,
        schema: LegacyPageFilterSchema,
      }));
      filterBlocks.push(block);
    },
    onChartConverted: (source, block) => {
      filterProblems.push(..._getFilterInputProblems({
        props: source.props,
        blockId: source.props.id,
        schema: source.props.columnBindingVersion === 1
          ? LegacyBoundChartFiltersSchema
          : LegacyChartFiltersSchema,
      }));
      // The block visitor identifies charts, and filter conversion reads
      // their saved properties with fallbacks for missing legacy values.
      const props = source.props as GenericBlock["props"] &
        LegacyChartInput["props"];
      charts.push({ block, props });
    },
  });
  if (filterProblems.length > 0) {
    return {
      status: "failed",
      reason: "unreadable_config",
      detail: filterProblems.join("\n"),
    };
  }
  const { filters, chartChanges, changes: filterChanges } = convertFilters({
    filterBlocks,
    charts,
    fields,
  });
  const document = DataPageDocument.mapBlocks(
    {
      version: DataPageDocument.VERSION,
      header,
      style,
      filters,
      fieldLinks: [],
      blocks:
        blocks.length > 0
          ? blocks
          : [{ type: "paragraph", id: "paragraph", content: [] }],
    },
    (block) => {
      const change =
        block.type === "gadget" ? chartChanges.get(block.id) : undefined;
      return change
        ? objectFilter({ ...block, ...change }, (_key, value) => value !== undefined)
        : block;
    },
  );
  const detachedChanges = Object.entries(page.zones ?? {}).flatMap(
    ([zone, content]) => {
      return getHiddenBlockChanges({
        content,
        detail: `The block was in a detached area (${JSON.stringify(zone)}) the page did not show.`,
      });
    },
  );
  const problems = DataPageDocument.getStorageProblems(document);
  if (problems.length > 0) {
    return { status: "failed", reason: "invalid_result", detail: problems.join("\n") };
  }
  return {
    status: "converted",
    document,
    changes: [
      ...upgraded.changes,
      ...headerChanges,
      ...blockChanges,
      ...filterChanges,
      ...detachedChanges,
    ],
  };
}
