import { makeObjectFromEntries } from "@avandar/utils";
import type { SyncRow } from "@sync/src/bindCrud/bindCrud.ts";
import type {
  Catalog,
  CatalogTable,
} from "@sync/src/register/register.types.ts";

/** The store a pull fills: one for the account, one for the workspace. */
export type PullScope = "account" | "workspace";

/** Answers the pulls of the standard cases from the rows a test names. */
export type ScriptedServer = {
  /** The stores that hold at least one table of the catalog. */
  scopes: PullScope[];
  /** Builds the replies that make one store hold exactly `rows`. */
  replies: (
    scope: PullScope,
    rows: Readonly<Record<string, readonly SyncRow[]>>,
  ) => unknown[];
};

/** Remembers the rows each store holds and the last version it handed out. */
function _makeHeldRows() {
  const heldKeys = new Map<string, readonly string[]>();
  let version = 0;
  return {
    toEntries: (rows: readonly SyncRow[]) => {
      return rows.map((row) => {
        version += 1;
        return { key: String(row.id), version: String(version), row };
      });
    },
    takeGone: (options: {
      name: string;
      entries: ReadonlyArray<{ key: string }>;
    }): string[] => {
      const current = options.entries.map(({ key }) => {
        return key;
      });
      const missing = (heldKeys.get(options.name) ?? []).filter((key) => {
        return !current.includes(key);
      });
      heldKeys.set(options.name, current);
      return missing;
    },
  };
}

/**
 * Remembers which rows each store holds, so that it can answer a pull with
 * the differences from the rows a test wants the person to see.
 */
export function makeScriptedServer(catalog: Catalog): ScriptedServer {
  const serverId = crypto.randomUUID();
  const knownScopes = new Set<PullScope>();
  const held = _makeHeldRows();
  const tablesByScope = {
    account: catalog.tables.filter((table) => {
      return "account" in table.scope;
    }),
    workspace: catalog.tables.filter((table) => {
      return !("account" in table.scope);
    }),
  } satisfies Record<PullScope, CatalogTable[]>;
  const identity = {
    serverId,
    changes: {},
    gone: {},
    more: {},
    complete: false,
  };
  return {
    scopes: (["account", "workspace"] as const).filter((scope) => {
      return tablesByScope[scope].length > 0;
    }),
    replies: (scope, rows) => {
      const names = tablesByScope[scope].map(({ name }) => {
        return name;
      });
      const changes = makeObjectFromEntries(
        names.map((name) => {
          return [name, held.toEntries(rows[name] ?? [])];
        }),
      );
      const gone = makeObjectFromEntries(
        names.map((name) => {
          return [name, held.takeGone({ name, entries: changes[name]! })];
        }),
      );
      const page = { serverId, changes, gone, more: {}, complete: true };
      // The first reply to a new store only tells it which server answers.
      const replies = knownScopes.has(scope) ? [page] : [identity, page];
      knownScopes.add(scope);
      return replies;
    },
  };
}
