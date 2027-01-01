import { makeParserRegistry } from "@avandar/clients";
import { identity, objectEntries } from "@avandar/utils";
import { readSchemaFacts } from "@desktop/scripts/gen-sqlite-migrations/readSchemaFacts/readSchemaFacts.ts";
import { collect, resetRegistrations } from "@sync/src/register/register.ts";
import { z } from "zod";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type { Catalog } from "@sync/src/register/register.types.ts";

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
  `create table public.chart_labels (id uuid primary key default gen_random_uuid(), workspace_id uuid not null, folder_id uuid not null references public.chart_folders(id) on delete cascade, text text not null, slug text, author_id uuid not null default auth.uid(), created_at timestamptz not null default now()); grant select, insert, update, delete on public.chart_labels to authenticated;`,
];

/** The columns of the app's table of kept versions that the cases use. */
const keptVersionsSchema = `create table public.sync_replaced_versions (id uuid primary key default gen_random_uuid(), workspace_id uuid, table_id text not null, row_id uuid not null, field_name text not null, value jsonb not null, deletion_id uuid, reviewed_at timestamptz); grant select, update (reviewed_at) on public.sync_replaced_versions to authenticated;`;

/** The columns that a client of each synthetic table reads. */
const SCHEMAS = {
  chart_folders: z.object({
    id: z.uuid(),
    workspace_id: z.uuid(),
    author_id: z.uuid(),
    created_at: z.string(),
    title: z.string(),
  }),
  chart_labels: z.object({
    id: z.uuid(),
    workspace_id: z.uuid(),
    author_id: z.uuid(),
    created_at: z.string(),
    folder_id: z.uuid(),
    text: z.string(),
    slug: z.string().nullable(),
  }),
  sync_replaced_versions: z.object({
    id: z.uuid(),
    workspace_id: z.uuid().nullable(),
    table_id: z.string(),
    row_id: z.uuid(),
    field_name: z.string(),
    value: z.json(),
    deletion_id: z.uuid().nullable(),
    reviewed_at: z.string().nullable(),
  }),
};

/**
 * Returns a synthetic catalog so tests can compare discovery with and
 * without the label client.
 */
export function discoverStandardClients(includeLabel: boolean = true): Catalog {
  resetRegistrations();
  objectEntries(SCHEMAS).forEach(([tableName, schema]) => {
    if (tableName === "chart_labels" && !includeLabel) {
      return;
    }
    const parsers = makeParserRegistry<StandardModel>().build({
      modelName: tableName,
      DBReadSchema: schema,
      fromDBReadToModelRead: identity,
      fromModelInsertToDBInsert: identity,
      fromModelUpdateToDBUpdate: identity,
    });
    createRdbCrudClient({
      modelName: tableName,
      tableName,
      dbTablePrimaryKey: "id",
      ...(tableName === "sync_replaced_versions"
        ? { syncScope: "workspace" }
        : {}),
      parsers,
    } as never);
  });
  const catalog = collect(
    readSchemaFacts([...standardSchema, keptVersionsSchema]),
  );
  resetRegistrations();
  return catalog;
}
