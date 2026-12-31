import { z } from "zod";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion.ts";
import { defineGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql.ts";

const Schema = z.strictObject({
  query: z.strictObject({
    sql: z.string(),
    question: z.string().optional(),
    form: DataQuestion.Schema.optional(),
  }),
  valueColumn: z.string().optional(),
  unit: z.string().optional(),
  unitPosition: z.enum(["before", "after"]).optional(),
});

/** Saved query and display choices used by number blocks and their editor. */
export type NumberGadgetSettings = z.infer<typeof Schema>;

/**
 * Opens number blocks for page readers and publishing, including their source
 * fields and the query settings safe to share with readers.
 */
export const NumberGadgetDescriptor =
  defineGadgetDescriptor<NumberGadgetSettings>({
    kind: "number",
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
    getFilterFields: ({ query, valueColumn }, fields) => {
      const canFilterSourceRows = GadgetSql.canFilterSourceRows(query.sql);
      return GadgetSql.getSources(query.sql).datasetIds.flatMap((datasetId) => {
        return (fields.datasets[datasetId] ?? [])
          .filter((columnName) => {
            return canFilterSourceRows || columnName === valueColumn;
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
      return { ...settings, query: { sql: settings.query.sql } };
    },
  });
