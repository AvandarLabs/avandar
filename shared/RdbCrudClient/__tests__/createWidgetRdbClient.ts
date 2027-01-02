import { makeParserRegistry } from "@avandar/clients";
import { z } from "zod";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { Intention } from "@avandar/utils";

/** A row of the `widgets` test table. */
export type Widget = { id: string; name: string };

/** The client operations that the tests call. */
export type WidgetClient = {
  getById: (params: { id: string }) => Promise<Widget | undefined>;
  getCount: (params: object) => Promise<number | null>;
  getPage: (params: { pageSize: number; pageNum: number }) => Promise<unknown>;
  insert: (params: { data: Widget; intention?: Intention }) => Promise<Widget>;
  bulkInsert: (params: { data: Widget[] }) => Promise<Widget[]>;
  update: (params: {
    from: Widget;
    data: { name: string };
    onlyIfUnchanged?: boolean;
  }) => Promise<Widget>;
  delete: (params: {
    from: Widget;
    onlyIfUnchanged?: boolean;
  }) => Promise<void>;
  bulkDelete: (params: { from: Widget[] }) => Promise<void>;
  getNamesFromRest: () => Promise<string[]>;
};

/**
 * A client over a `widgets` table for the `createRdbCrudClient` tests. Each
 * test file mocks `AvaSupabase` before it calls this.
 */
export function createWidgetRdbClient(): WidgetClient {
  const WidgetSchema = z.object({ id: z.string(), name: z.string() });
  // `widgets` is not a registered Supabase table, so the spec cannot satisfy
  // the factory's table-name constraint.
  const client: object = createRdbCrudClient({
    modelName: "Widget",
    tableName: "widgets",
    dbTablePrimaryKey: "id",
    parsers: makeParserRegistry<never>().build({
      modelName: "Widget",
      DBReadSchema: WidgetSchema,
      fromDBReadToModelRead: (row: Widget) => {
        return row;
      },
      fromModelInsertToDBInsert: (model: Widget) => {
        return model;
      },
      fromModelUpdateToDBUpdate: (model: Partial<Widget>) => {
        return model;
      },
    } as never),
    queries: ({
      dbClient,
    }: {
      dbClient: {
        from: (table: string) => {
          select: (column: string) => Promise<{ data: unknown }>;
        };
      };
    }) => {
      return {
        getNamesFromRest: async () => {
          const { data } = await dbClient.from("widgets").select("name");
          return data;
        },
      };
    },
  } as never);
  return client as WidgetClient;
}
