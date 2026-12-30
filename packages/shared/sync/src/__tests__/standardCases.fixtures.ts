import { makeParserRegistry } from "@avandar/clients";
import { readSchemaFacts } from "@desktop/scripts/gen-sqlite-migrations/readSchemaFacts/readSchemaFacts.ts";
import { collect, resetRegistrations } from "@sync/src/register.ts";
import { z } from "zod";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type { Catalog } from "@sync/src/register.types.ts";

/** Structural synthetic model whose own columns exercise the CRUD binding. */
export type StandardModel = {
  modelName: string;
  tableName: string;
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: string;
  DBRead: SyncRow;
  DBInsert: SyncRow;
  DBUpdate: SyncRow;
  Read: SyncRow;
  Insert: SyncRow;
  Update: SyncRow;
};
/** SQL inputs for related clients with scoped identity and time defaults. */
export const standardSchema = [
  `create table public.chart_folders (id uuid primary key default gen_random_uuid(), workspace_id uuid not null, title text not null, author_id uuid not null default auth.uid(), created_at timestamptz not null default now()); grant select, insert, update, delete on public.chart_folders to authenticated;`,
  `create table public.chart_labels (id uuid primary key default gen_random_uuid(), workspace_id uuid not null, folder_id uuid not null references public.chart_folders(id) on delete cascade, text text not null, author_id uuid not null default auth.uid(), created_at timestamptz not null default now()); grant select, insert, update, delete on public.chart_labels to authenticated;`,
];

/** Discovers factories with or without the additional label client. */
export function discoverStandardClients(includeLabel: boolean = true): Catalog {
  resetRegistrations();
  ["chart_folders", ...(includeLabel ? ["chart_labels"] : [])].forEach(
    (tableName) => {
      const schema = z.object({
        id: z.uuid(),
        workspace_id: z.uuid(),
        author_id: z.uuid(),
        created_at: z.string(),
        ...(tableName === "chart_labels"
          ? { folder_id: z.uuid(), text: z.string() }
          : { title: z.string() }),
      });
      const parsers = makeParserRegistry<StandardModel>().build({
        modelName: tableName,
        DBReadSchema: schema,
        fromDBReadToModelRead: (row) => {
          return row;
        },
        fromModelInsertToDBInsert: (row) => {
          return row;
        },
        fromModelUpdateToDBUpdate: (row) => {
          return row;
        },
      });
      createRdbCrudClient<StandardModel>({
        modelName: tableName,
        tableName,
        dbTablePrimaryKey: "id",
        parsers,
      });
    },
  );
  const catalog = collect(readSchemaFacts(standardSchema));
  resetRegistrations();
  return catalog;
}
