import { makeParserRegistry } from "@avandar/clients";
import { identity } from "@avandar/utils";
import { z } from "zod";
import type { SchemaFacts, SchemaRelation } from "@avandar/sync";

/** Synthetic factory model used by register tests. */
export type ChartLabel = {
  modelName: "ChartLabel";
  tableName: "chart_labels";
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: string;
  DBRead: { id: string; workspace_id: string; label: string };
  DBInsert: { id: string; workspace_id: string; label: string };
  DBUpdate: { label?: string };
  Read: { id: string; workspace_id: string; label: string };
  Insert: { id: string; workspace_id: string; label: string };
  Update: { label?: string };
};
const schema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  label: z.string(),
});
/** Identity parser registry for the synthetic chart-label model. */
export const parsers = makeParserRegistry<ChartLabel>().build({
  modelName: "ChartLabel",
  DBReadSchema: schema,
  fromDBReadToModelRead: identity,
  fromModelInsertToDBInsert: identity,
  fromModelUpdateToDBUpdate: identity,
});
/** Synthetic SQL facts joined to the chart-label client in tests. */
export const facts: SchemaFacts = {
  tables: [
    {
      name: "chart_labels",
      primaryKey: ["id"],
      uniqueKeys: [],
      foreignKeys: [],
      columns: [
        { name: "id", type: "uuid", nullable: false },
        { name: "workspace_id", type: "uuid", nullable: false },
        { name: "label", type: "text", nullable: false },
      ],
      grants: {
        select: ["id", "workspace_id", "label"],
        insert: ["id", "workspace_id", "label"],
        update: ["id", "workspace_id", "label"],
        delete: true,
      },
      changeTimeColumn: null,
    },
  ],
  views: [],
  enums: {},
};

/** Builds an indirect-scope fixture for register scope validation. */
export function makeChildFacts(): SchemaFacts {
  const parent = structuredClone(facts.tables[0]!);
  const child: SchemaRelation = {
    ...parent,
    name: "child",
    columns: [
      { name: "id", type: "uuid", nullable: false },
      { name: "parent_id", type: "uuid", nullable: false },
    ],
    foreignKeys: [
      {
        columns: ["parent_id"],
        schema: "public",
        table: parent.name,
        references: ["id"],
        onDelete: "cascade",
        onUpdate: "no action",
      },
    ],
    grants: {
      select: ["id", "parent_id"],
      insert: [],
      update: [],
      delete: false,
    },
  };
  return { ...facts, tables: [parent, child] };
}
