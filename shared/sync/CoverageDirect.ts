import { relative } from "node:path";
import ts from "typescript";
import { CoverageOperations } from "$/sync/CoverageOperations.ts";
import { CoverageSource } from "$/sync/CoverageSource.ts";
import type { CoverageContext } from "$/sync/CoverageSource.ts";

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
  const tables = CoverageOperations.objectValues(
    context,
    node.arguments[0],
    "sql",
  ).flatMap((sql) => {
    return [...sql.matchAll(/\bfrom\s+"?(\w+)/gi)].map((match) => {
      return match[1]!;
    });
  });
  (tables.length
    ? tables
    : [CoverageSource.path(context, node.expression)]
  ).forEach((target) => {
    context.calls.push(
      _site(context, node, {
        method: _access(context, node).method,
        target,
        kind: "query",
        transport: "sqlite",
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
    _site(context, node, {
      method: "getAll",
      target: "crosswalks__mappings",
      kind: "query",
      transport: "client",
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
  if (
    /^(?:(?:AvaDexie|Dexie|AvaDexieVersionManager|DexieDBVersionManager|(?:(?:window|globalThis|self)\.)?(?:localStorage|sessionStorage|indexedDB))\.|getFilteredDexieCollection\(\)\.)/.test(
      expression,
    ) &&
    method !== "some" &&
    method !== "syncDBVersion"
  ) {
    context.calls.push(
      _site(context, node, {
        method,
        target: expression,
        kind: "local",
        transport: "dexie",
      }),
    );
  } else if (/sqliteTransport\.query$/.test(expression)) {
    _sqlite({ context, node });
  } else if (
    /^(?:createClient|[\w$.()]+\.client|(?:[\w$.()]+\.)?(?:AvaSupabase(?:DBClient)?|[Ss]upabase(?:Admin)?(?:Client)?|db(?:Client)?))(?=[.(]).*(?:\.auth\.|\.channel$|\.functions\.)/.test(
      expression,
    )
  ) {
    context.calls.push(
      _site(context, node, {
        method,
        target: expression,
        kind: "live",
        transport: "supabase",
      }),
    );
  } else if (/CrosswalkMappingClient\.getAll$/.test(expression)) {
    _recordCrosswalk({ context, node });
  }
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
  const expression = CoverageSource.path(context, node.expression);
  if (CoverageOperations.nativeInvoke(context, node, expression)) {
    context.calls.push(
      _site(context, node, {
        method,
        target: _values(context, node.arguments[0]).join(" | ") || expression,
        kind: _isNativeAdapter(relative(context.root, context.source.fileName))
          ? "registered"
          : "live",
        transport: "tauri",
      }),
    );
    return;
  }
  const nativeFetchShadow = _isNativeFetchShadow({ context, expression });
  if (
    /(?:^|\.)fetch$|^(?:local:)?doFetch$/.test(expression) ||
    nativeFetchShadow
  ) {
    const targets = _values(context, node.arguments[0]);
    context.calls.push(
      _site(context, node, {
        method:
          _values(context, _property(node.arguments[1], "method"))[0] ?? "GET",
        target:
          targets.join(" | ") ||
          `dynamic:${node.arguments[0] ? CoverageSource.target(context, node.arguments[0]) : "url"}`,
        kind: "live",
        transport: "fetch",
      }),
    );
    return;
  }
  _recordLocalOrClientCall({ context, node, method, expression });
}

/** Records direct fetch, native, local and client operations. */
export const CoverageDirect = {
  /** Classifies a call that is not a remote transport operation. */
  call: _directCall,
};
