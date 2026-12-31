import { prop, propNotEq } from "@avandar/utils";
import type {
  Catalog,
  CatalogTable,
} from "@sync/src/register/register.types.ts";

const CASE_NAMES = [
  "create",
  "edit",
  "delete",
  "restart",
  "repeat",
  "refuse",
  "conflict",
  "lostAccess",
] as const;

/** Contract scenarios generated for discovered CRUD clients. */
export type ClientCaseName = (typeof CASE_NAMES)[number];
/** Adapter boundary that runs a case against a real client and host. */
export type ClientCaseAdapter = {
  runCase: (test: {
    table: CatalogTable;
    name: ClientCaseName;
  }) => Promise<void>;
};
/** A runnable client check or an explicitly unavailable core capability. */
export type ClientCase = {
  table: string;
  name: ClientCaseName;
} & (
  | { pending: string; run?: never }
  | { pending?: never; run: (adapter?: ClientCaseAdapter) => Promise<void> }
);

const PENDING: Partial<Record<ClientCaseName, string>> = {
  delete: "Local delete operations are not available.",
  conflict: "Retaining both changed versions is not available.",
  lostAccess: "Verified access-loss purging is not available.",
};

function _applicableCases(table: Readonly<CatalogTable>): ClientCaseName[] {
  const insert =
    table.writable && table.columns.some(propNotEq("writePolicy", "read_only"));
  const update =
    table.writable &&
    table.columns.some(({ writePolicy }) => {
      return writePolicy.endsWith("_updatable");
    });
  const applicable: Record<ClientCaseName, boolean> = {
    create: insert,
    edit: update,
    delete: table.deletable,
    restart: true,
    repeat: insert,
    refuse: update,
    conflict: update,
    lostAccess: true,
  };
  return CASE_NAMES.filter((name) => {
    return applicable[name];
  });
}
function _case(options: {
  table: CatalogTable;
  name: ClientCaseName;
}): ClientCase {
  const { table, name } = options;
  const pending = PENDING[name];
  if (pending) {
    return { table: table.name, name, pending };
  }
  return {
    table: table.name,
    name,
    run: async (adapter) => {
      if (!adapter) {
        throw new Error(
          `Adapter unavailable for ${table.name}. Connect its actual client and host before running this case.`,
        );
      }
      await adapter.runCase({ table, name });
    },
  };
}

/**
 * Returns applicable standard-client checks for a catalog, for example for
 * host-backed testing. Each case runs through an adapter or carries a
 * pending reason.
 */
export function standardCases(
  catalog: Readonly<Catalog>,
): readonly ClientCase[] {
  return [...catalog.tables]
    .filter(prop("standard"))
    .sort((a, b) => {
      return a.name.localeCompare(b.name);
    })
    .flatMap((table) => {
      return _applicableCases(table).map((name) => {
        return _case({ table, name });
      });
    });
}
