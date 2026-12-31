import { relative } from "node:path";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";
import type { CoverageContext } from "$/sync/CoverageSource/CoverageSource.ts";
import type ts from "typescript";

const WRITES = new Set([
  "insert",
  "update",
  "upsert",
  "delete",
  "remove",
  "upload",
  "put",
  "add",
  "bulkAdd",
  "bulkPut",
  "bulkDelete",
  "clear",
]);
const LOCAL_STORAGE =
  /^local:(?!.*\.(?:db(?:Client)?|[Ss]upabase(?:Admin)?(?:Client)?|client)\.storage$)/;
const {
  values: _values,
  site: _site,
  access: _access,
  name: _name,
} = CoverageSource;

function _isAccessHelper(options: { file: string; target: string }): boolean {
  const { file, target } = options;
  return (
    /src\/clients\/(?:permissions\/|WorkspaceClient|WorkspaceInviteClient|SubscriptionClient)/.test(
      file,
    ) &&
    !["datasets", "dashboards", "maps", "workspaces", "user_profiles"].includes(
      target,
    )
  );
}

function _includes(options: {
  context: Readonly<CoverageContext>;
  operation: ts.CallExpression;
}): void {
  const { context, operation } = options;
  const file = relative(context.root, context.source.fileName);
  _values({ context, expression: operation.arguments[0] }).forEach(
    (projection) => {
      const tables = [
        ...projection.matchAll(/(?:\b\w+\s*:\s*)?\b(\w+)(?:!\w+)?\s*\(/g),
      ];
      tables.forEach((match) => {
        const target = match[1]!;
        context.calls.push(
          _site({
            context,
            node: operation,
            data: {
              method: "include",
              target,
              kind: "query",
              transport: "supabase",
              ...(_isAccessHelper({ file, target })
                ? { accessHelper: true }
                : {}),
            },
          }),
        );
      });
    },
  );
}

function _recordDatabaseSites(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  operations: readonly ts.CallExpression[];
  storage: boolean;
}): void {
  const { context, node, operations, storage } = options;
  const targets = CoverageSource.callTargets({
    context,
    node,
    fallback: "table",
  });
  (operations.length ? operations : [node]).forEach((operation) => {
    const { method } = _access({ context, node: operation });
    const kind = storage ? "live" : WRITES.has(method) ? "mutation" : "query";
    targets.forEach((target) => {
      const site = _site({
        context,
        node: operation,
        data: {
          method,
          target,
          kind,
          transport: storage ? "storage" : "supabase",
        },
      });
      const accessHelper =
        _isAccessHelper({ file: site.file, target }) &&
        !target.startsWith("dynamic:") &&
        _name(node.arguments[0]) !== "resourceTable";
      context.calls.push({
        ...site,
        ...(accessHelper ? { accessHelper: true } : {}),
      });
    });
    if (method === "select") {
      _includes({ context, operation });
    }
  });
}

function _databaseChain(options: {
  context: Readonly<CoverageContext>;
  chain: readonly ts.CallExpression[];
  storage: boolean;
}): ts.CallExpression[] {
  const { context, chain, storage } = options;
  return storage
    ? chain.slice(0, 1)
    : chain.filter((call) => {
        const { method } = _access({ context, node: call });
        return (
          WRITES.has(method) ||
          method === "select" ||
          (storage && method === "list") ||
          /download|createSigned|getPublicUrl/.test(method)
        );
      });
}

type DatabaseOptions = {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  selected?: readonly ts.CallExpression[];
  chain: readonly ts.CallExpression[];
  stored: boolean;
};

function _database(options: DatabaseOptions): void {
  const { context, node, selected, chain, stored } = options;
  const source = _access({ context, node }).receiver;
  const receiver = source
    ? CoverageSource.path({ context, expression: source })
    : "";
  const storage = /\.storage$/.test(receiver);
  if (
    storage &&
    (LOCAL_STORAGE.test(receiver) || (stored && !selected && !chain.length))
  ) {
    return;
  }
  const dataChain = chain.some((call) => {
    const { method } = _access({ context, node: call });
    return WRITES.has(method) || method === "select";
  });
  if (
    !selected &&
    !storage &&
    !/(?:[Dd]b|[Ss]upabase|[Cc]lient)/.test(receiver) &&
    !dataChain
  ) {
    return;
  }
  const operations = selected ?? _databaseChain({ context, chain, storage });
  const fallback = stored && !operations.length;
  const calls = fallback ? [] : context.calls;
  // A downstream operation replaces the fallback in either source order.
  if (stored && (selected || (fallback && !context.fallbacks.has(node)))) {
    context.fallbacks.set(node, fallback ? calls : []);
  }
  _recordDatabaseSites({
    context: fallback ? { ...context, calls } : context,
    node,
    operations,
    storage,
  });
}

/** Records database queries, writes, projections and access helpers. */
export const CoverageDatabase = {
  /** Methods that mutate rows, storage objects or local records. */
  WRITES,
  /** Records database queries, writes, projections and access helpers. */
  database: _database,
};
