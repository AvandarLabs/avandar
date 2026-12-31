import { z } from "zod";
import { brandedStringType } from "$/lib/zodHelpers.ts";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion.ts";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql.ts";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import { VizTypes } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs.ts";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { QueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.ts";

/**
 * Saved query and visualization choices used by chart blocks and their editor.
 * Stored registry columns are mutable JSON arrays, also accepted by the
 * readonly registry readers.
 */
export type ChartGadgetSettings = {
  query: { sql: string; question?: string; form?: DataQuestion.T };
  columns:
    | {
        keyedBy: "columnId";
        vizConfig: AvaVizConfig.T & {
          /**
           * Keep the explicitly selected drawing across compatible changes of
           * grouping.
           */
          vizTypeChosenByAuthor?: true;
        };
        registry: Omit<QueryResultColumnBindings.Registry, "columns"> & {
          columns: Array<QueryResultColumnBindings.Registry["columns"][number]>;
        };
      }
    | { keyedBy: "columnName"; vizConfig: UiVizConfig.T };
  topGroups?: number;
};

const VizConfigSchema = z.looseObject({
  vizType: z.enum([...VizTypes, "plugin"]),
});
const Schema: z.ZodType<ChartGadgetSettings> = z.strictObject({
  query: z.strictObject({
    sql: z.string(),
    question: z.string().optional(),
    form: DataQuestion.Schema.optional(),
  }),
  columns: z.discriminatedUnion("keyedBy", [
    z.strictObject({
      keyedBy: z.literal("columnId"),
      // Configs are written by the app and have no complete runtime schema.
      // Check the renderer kind while keeping its existing config type.
      vizConfig: VizConfigSchema as z.ZodType<AvaVizConfig.T>,
      registry: z.looseObject({
        version: z.literal(1),
        scopeKey: z.string(),
        sqlKey: z.string(),
        columns: z.array(
          z.looseObject({
            id: brandedStringType<QueryColumn.Id>(),
            name: z.string(),
            dataType: z.enum(AvaDataType.Types),
            isArray: z.boolean().optional(),
            bucketGrain: z.enum(ConceptAttribute.BUCKET_GRAINS).optional(),
            expressionKey: z.string().optional(),
            sqlExpressionKey: z.string().optional(),
          }),
        ),
      }),
    }),
    z.strictObject({
      keyedBy: z.literal("columnName"),
      // Name-keyed configs share the same intentionally shallow kind check.
      vizConfig: VizConfigSchema as z.ZodType<UiVizConfig.T>,
    }),
  ]),
  topGroups: z.number().optional(),
});

function _getFilterableResultColumnNames(
  columns: Readonly<ChartGadgetSettings["columns"]>,
): string[] {
  if (columns.keyedBy === "columnId") {
    return columns.registry.columns
      .filter((column) => {
        return !QueryResult.isListColumn(column);
      })
      .map((column) => {
        return column.name;
      });
  }
  try {
    return makeColumnSlotsFromAvaVizConfig(columns.vizConfig)
      .map((slot) => {
        return slot.key;
      })
      .filter((key): key is string => {
        return typeof key === "string";
      });
  } catch {
    // A partial stored config can lack the slots its renderer requires.
    return [];
  }
}

/**
 * Opens chart blocks for page readers and publishing, including their source
 * fields and the query settings safe to share with readers.
 */
export const ChartGadgetDescriptor =
  defineGadgetDescriptor<ChartGadgetSettings>({
    kind: "chart",
    settingsSchema: Schema,
    isReady: ({ query }) => {
      return query.sql.trim() !== "";
    },
    getLoadRequest: ({ query }) => {
      return { type: "rows", sql: query.sql };
    },
    getSources: ({ query }) => {
      return { ...GadgetSql.getSources(query.sql), mapIds: [] };
    },
    getFilterFields: ({ query, columns }, fields) => {
      const canFilterSourceRows = GadgetSql.canFilterSourceRows(query.sql);
      const resultNames = canFilterSourceRows
        ? undefined
        : new Set(_getFilterableResultColumnNames(columns));
      return GadgetSql.getSources(query.sql).datasetIds.flatMap((datasetId) => {
        return (fields.datasets[datasetId] ?? [])
          .filter((columnName) => {
            return resultNames === undefined || resultNames.has(columnName);
          })
          .map((columnName) => {
            return { datasetId, columnName };
          });
      });
    },
    getSelectFields: () => {
      return [];
    },
    getPublishNeeds: ({ query }, fields) => {
      if (GadgetSql.getSources(query.sql).caseTypeIds.length > 0) {
        return { type: "refused", reason: "reads_cases" };
      }
      return {
        type: "data",
        datasets: GadgetSql.getDatasetNeeds({ sql: query.sql, fields }),
        mapIds: [],
        caseTypes: [],
      };
    },
    toPublished: (settings) => {
      const { columns, query } = settings;
      const sqlKey = query.sql.trim().replace(/;$/, "").trimEnd();
      const publishedColumns =
        columns.keyedBy === "columnId" && columns.registry.sqlKey !== sqlKey
          ? {
              ...columns,
              registry: { ...columns.registry, sqlKey: "", columns: [] },
            }
          : columns;
      return {
        ...settings,
        columns: publishedColumns,
        query: { sql: query.sql },
      };
    },
  });
