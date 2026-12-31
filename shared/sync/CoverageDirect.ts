import { relative } from "node:path";
import ts from "typescript";
import { CoverageLocalStore } from "$/sync/CoverageLocalStore.ts";
import { CoverageOperations } from "$/sync/CoverageOperations.ts";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";
import type { CoverageContext } from "$/sync/CoverageSource/CoverageSource.ts";

const {
  values: _values,
  property: _property,
  site: _site,
  access: _access,
} = CoverageSource;

function _isNativeAdapter(file: string): boolean {
  return /^(?:src\/desktop|shared\/platform)\//.test(file);
}

function _sqlite(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
}): void {
  const { context, node } = options;
  const tables = CoverageOperations.objectValues({
    context,
    node: node.arguments[0],
    property: "sql",
  }).flatMap((sql) => {
    return [...sql.matchAll(/\bfrom\s+"?(\w+)/gi)].map((match) => {
      return match[1]!;
    });
  });
  (tables.length
    ? tables
    : [CoverageSource.path({ context, expression: node.expression })]
  ).forEach((target) => {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method: _access({ context, node }).method,
          target,
          kind: "query",
          transport: "sqlite",
        },
      }),
    );
  });
}

function _recordCrosswalk(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
}): void {
  const { context, node } = options;
  context.calls.push(
    _site({
      context,
      node,
      data: {
        method: "getAll",
        target: "crosswalks__mappings",
        kind: "query",
        transport: "client",
      },
    }),
  );
}

function _recordLocalOrClientCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
  expression: string;
}): void {
  const { context, node, method, expression } = options;
  if (_recordDexieCall({ context, node, method, expression })) {
    return;
  }
  if (/sqliteTransport\.query$/.test(expression)) {
    _sqlite({ context, node });
  } else if (
    /^(?:createClient|[\w$.()]+\.client|(?:[\w$.()]+\.)?(?:AvaSupabase(?:DBClient)?|[Ss]upabase(?:Admin)?(?:Client)?|db(?:Client)?))(?=[.(]).*(?:\.auth\.|\.channel$|\.functions\.)/.test(
      expression,
    )
  ) {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method,
          target: expression,
          kind: "live",
          transport: "supabase",
        },
      }),
    );
  } else if (/CrosswalkMappingClient\.getAll$/.test(expression)) {
    _recordCrosswalk({ context, node });
  }
}

function _recordDexieCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
  expression: string;
}): boolean {
  const { context, node, method, expression } = options;
  if (
    /^(?:(?:AvaDexie|Dexie|AvaDexieVersionManager|DexieDBVersionManager|(?:(?:window|globalThis|self)\.)?(?:localStorage|sessionStorage|indexedDB))\.|getFilteredDexieCollection\(\)\.)/.test(
      expression,
    ) &&
    method !== "some" &&
    method !== "syncDBVersion"
  ) {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method,
          target: expression,
          // A version declares the tables of the browser database, and its
          // upgrade can change or clear their rows. Server calls inside an
          // upgrade are recorded separately, each with its own kind. The
          // inventory does not record calls to the browser's file system.
          kind:
            method === "defineVersion" || CoverageLocalStore.isInsideStore(node)
              ? "registered"
              : "local",
          transport: "dexie",
        },
      }),
    );
    return true;
  }
  return false;
}

function _isNativeFetchShadow(options: {
  context: Readonly<CoverageContext>;
  expression: string;
}): boolean {
  const { context, expression } = options;
  return (
    expression === "local:fetch" &&
    context.source.statements.some((statement) => {
      if (
        !ts.isImportDeclaration(statement) ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        !statement.moduleSpecifier.text.startsWith("@tauri-apps/")
      ) {
        return false;
      }
      const bindings = statement.importClause?.namedBindings;
      return (
        bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.some((binding) => {
          return binding.name.text === "fetch";
        })
      );
    })
  );
}

function _directCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
}): void {
  const { context, node, method } = options;
  const expression = CoverageSource.path({
    context,
    expression: node.expression,
  });
  if (CoverageOperations.nativeInvoke({ context, node, expression })) {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method,
          target:
            _values({ context, expression: node.arguments[0] }).join(" | ") ||
            expression,
          kind: _isNativeAdapter(
            relative(context.root, context.source.fileName),
          )
            ? "registered"
            : "live",
          transport: "tauri",
        },
      }),
    );
    return;
  }
  if (_recordFetchCall({ context, node, expression })) {
    return;
  }
  _recordLocalOrClientCall({ context, node, method, expression });
}

function _recordFetchCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  expression: string;
}): boolean {
  const { context, node, expression } = options;
  const nativeFetchShadow = _isNativeFetchShadow({ context, expression });
  if (
    /(?:^|\.)fetch$|^(?:local:)?doFetch$/.test(expression) ||
    nativeFetchShadow
  ) {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method:
            _values({
              context,
              expression: _property({
                node: node.arguments[1],
                name: "method",
              }),
            })[0] ?? "GET",
          target: CoverageSource.callTargets({
            context,
            node,
            fallback: "url",
          }).join(" | "),
          kind: "live",
          transport: "fetch",
        },
      }),
    );
    return true;
  }
  return false;
}

/** Records direct fetch, native, local and client operations. */
export const CoverageDirect = {
  /**
   * Records direct fetch, native, local-store, or client calls after the
   * specialized transport checks.
   */
  call: _directCall,
};
