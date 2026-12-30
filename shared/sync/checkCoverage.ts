import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { AccessTables } from "./accessTables.ts";
import { CoverageFactories } from "./CoverageFactories.ts";
import { CoverageOperations } from "./CoverageOperations.ts";
import { CoverageSource } from "./CoverageSource.ts";
import type { CallAccess, CallSite, CoverageContext } from "./CoverageSource.ts";

export type { CallSite } from "./CoverageSource.ts";

const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const RAW_MODULE = /(?:supabase-js|\/AvaSupabase(?:\.ts)?$|\/APIClient(?:\.ts)?$|\/ServerApiClient(?:\/|$)|\/AvaDexie(?:\.ts)?$|^dexie$|^@tauri-apps\/|\/ipcSqliteTransport(?:\.ts)?$)/;
const {
  values: _values, property: _property, site: _site, name: _name,
  access: _access, importedName: _importedName, key: _key,
} = CoverageSource;

function _files(root: string, directory: string): string[] {
  const path = join(root, directory);
  if (!existsSync(path)) {
    return [];
  }
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => {
      return entry.isFile() && /\.tsx?$/.test(entry.name) &&
        !/(?:\.test\.|\.gen\.|\.d\.ts$|\.typeAssertions\.|^messages\.ts$)/.test(entry.name) &&
        !/(?:__tests__|node_modules)/.test(entry.parentPath) &&
        !relative(root, entry.parentPath).startsWith("shared/sync");
    })
    .map((entry) => { return join(entry.parentPath, entry.name); });
}

function _isNativeAdapter(file: string): boolean {
  return /^(?:src\/desktop|shared\/platform)\//.test(file);
}

function _import(context: Readonly<CoverageContext>, node: ts.Node, module: string, runtime: boolean): void {
  const file = relative(context.root, context.source.fileName);
  if (file.startsWith("packages/shared/sync/") && (/^(?:@|\$)\//.test(module) ||
    (/^react(?:-dom)?(?:\/|$)/.test(module) && !file.includes("/hooks/")))) {
    throw new Error(`Generic sync package imports ${module} at ${file}. Inject app dependencies and keep React in hooks.`);
  }
  if (runtime && RAW_MODULE.test(module)) {
    context.calls.push(_site(context, node, {
      method: "import", target: module, transport: "module",
      kind: module.startsWith("@tauri-apps/") && _isNativeAdapter(file) ? "registered" : "import",
    }));
  }
}

function _rpc(context: Readonly<CoverageContext>, node: ts.CallExpression): void {
  const names = _values(context, node.arguments[0]);
  const targets = names.length ? names : [`dynamic:${node.arguments[0]?.getText() ?? "procedure"}`];
  targets.forEach((target) => {
    context.calls.push(_site(context, node, {
      method: "rpc", target, transport: "supabase",
      kind: target === "rpc_crosswalks__count_hidden_layouts" ? "live" : "procedure",
      ...(["rpc_crosswalks__has_unreadable_datasets", "rpc_crosswalks__count_hidden_layouts"].includes(target) ? { requires: "editor" } : {}),
      ...(target === "rpc_crosswalks__save" ? { result: "visibility row: hidden_layout_count, hidden_layout_ids" } : {}),
    }));
  });
}

function _remoteCall(context: Readonly<CoverageContext>, node: ts.CallExpression, access: Readonly<CallAccess>): boolean {
  const { method, receiver, unresolved } = access;
  const routeMethod = HTTP_METHODS.has(method.toUpperCase()) || method === "invokeFunction";
  const route = routeMethod || unresolved ? CoverageSource.argumentProperty(context, node.arguments[0], "route") : undefined;
  if (unresolved && receiver && (route || CoverageOperations.nativeInvoke(context, node) ||
    CoverageOperations.isTransport(context, receiver))) {
    const file = relative(context.root, context.source.fileName);
    const line = context.source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    throw new Error(`Unknown indexed method at ${file}:${line} ${CoverageSource.symbol(node)} ${node.expression.getText()}. Use a string literal or a constant with a single literal type.`);
  }
  const api = routeMethod && receiver && (ts.isIdentifier(receiver) ? _importedName(receiver) === "APIClient"
    : /\.APIClient$/.test(CoverageSource.path(context, receiver)));
  const builder = receiver && ts.isIdentifier(receiver) &&
    (CoverageOperations.WRITES.has(method) || method === "select")
    ? CoverageOperations.from(context, receiver) : undefined;
  if (builder) {
    CoverageOperations.database(context, builder, [node]);
  } else if (routeMethod && (route || api)) {
    const verb = method === "invokeFunction"
      ? _values(context, _property(node.arguments[0], "method"))[0] ?? "POST"
      : method.toUpperCase();
    CoverageOperations.route(context, node, verb, route, "api");
  } else if (method === "streamProxy") {
    CoverageOperations.route(context, node, "POST", _property(node.arguments[2], "proxyUrl"), "stream");
  } else if (method === "fetchEdgeFunctionRoute") {
    const verb = _values(context, _property(node.arguments[0], "method"))[0] ?? "GET";
    CoverageOperations.route(context, node, verb, _property(node.arguments[0], "path"), "api");
  } else if (method === "from") {
    CoverageOperations.database(context, node);
  } else if (method === "rpc") {
    _rpc(context, node);
  } else {
    return false;
  }
  return true;
}

function _sqlite(context: Readonly<CoverageContext>, node: ts.CallExpression): void {
  const tables = CoverageOperations.objectValues(context, node.arguments[0], "sql").flatMap((sql) => {
    return [...sql.matchAll(/\bfrom\s+"?(\w+)/gi)].map((match) => { return match[1]!; });
  });
  (tables.length ? tables : [CoverageSource.path(context, node.expression)]).forEach((target) => {
    context.calls.push(_site(context, node, {
      method: _access(context, node).method, target, kind: "query", transport: "sqlite",
    }));
  });
}

function _directCall(context: Readonly<CoverageContext>, node: ts.CallExpression, method: string): void {
  const expression = CoverageSource.path(context, node.expression);
  if (CoverageOperations.nativeInvoke(context, node, expression)) {
    context.calls.push(_site(context, node, {
      method, target: _values(context, node.arguments[0]).join(" | ") || expression,
      kind: _isNativeAdapter(relative(context.root, context.source.fileName)) ? "registered" : "live",
      transport: "tauri",
    }));
  } else if (/(?:^|\.)fetch$|^doFetch$/.test(expression)) {
    const targets = _values(context, node.arguments[0]);
    context.calls.push(_site(context, node, {
      method: _values(context, _property(node.arguments[1], "method"))[0] ?? "GET",
      target: targets.join(" | ") || `dynamic:${node.arguments[0]?.getText() ?? "url"}`,
      kind: "live", transport: "fetch",
    }));
  } else if (/AvaDexie|dexie|Dexie|localStorage|sessionStorage|indexedDB/.test(expression)) {
    context.calls.push(_site(context, node, {
      method, target: expression.replace(/\([^)]*\)/g, "()"), kind: "local", transport: "dexie",
    }));
  } else if (/sqliteTransport\.query$/.test(expression)) {
    _sqlite(context, node);
  } else if (/\.auth\.|\.channel$|\.functions\./.test(expression)) {
    context.calls.push(_site(context, node, {
      method, target: expression.replace(/\([^)]*\)/g, "()"), kind: "live", transport: "supabase",
    }));
  } else if (/CrosswalkMappingClient\.getAll$/.test(expression)) {
    context.calls.push(_site(context, node, {
      method: "getAll", target: "crosswalks__mappings", kind: "query", transport: "client",
    }));
  }
}

function _visitCall(context: Readonly<CoverageContext>, node: ts.CallExpression): void {
  const access = _access(context, node);
  if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    _values(context, node.arguments[0]).forEach((module) => {
      _import(context, node, module, true);
    });
  } else if (access.method === "createRdbCrudClient") {
    CoverageFactories.collect(context, node);
  } else if (access.method === "createDexieCrudClient") {
    context.calls.push(_site(context, node, {
      method: "crud", kind: "local", transport: "dexie",
      target: _values(context, _property(node.arguments[0], "modelName"))[0] ?? "dynamic:modelName",
    }));
  } else if (!_remoteCall(context, node, access)) {
    _directCall(context, node, access.method);
  }
}

function _visit(context: Readonly<CoverageContext>, node: ts.Node): void {
  if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
    const bindings = node.importClause?.namedBindings;
    const runtime = !node.importClause?.isTypeOnly && (!bindings || !ts.isNamedImports(bindings) ||
      bindings.elements.some((binding) => { return !binding.isTypeOnly; }));
    _import(context, node, node.moduleSpecifier.text, runtime);
  }
  if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
    _import(context, node, node.moduleSpecifier.text, !node.isTypeOnly);
  }
  if (ts.isCallExpression(node)) {
    _visitCall(context, node);
  }
  ts.forEachChild(node, (child) => { _visit(context, child); });
}

function _routes(context: Readonly<CoverageContext>, node: ts.Node): void {
  if (ts.isCallExpression(node) && _access(context, node).method === "defineRoutes") {
    const prefix = _values(context, node.arguments[0])[0];
    const definitions = node.arguments[1];
    if (prefix && definitions && ts.isObjectLiteralExpression(definitions)) {
      definitions.properties.forEach((route) => {
        if (!ts.isPropertyAssignment(route) || !ts.isObjectLiteralExpression(route.initializer)) {
          return;
        }
        route.initializer.properties.forEach((operation) => {
          const method = _name(operation.name);
          const path = _name(route.name);
          if (path !== undefined && method && HTTP_METHODS.has(method)) {
            context.routes.push(_site(context, operation, { method, target: `${prefix}${path}`, kind: "route", transport: "server", ...(`${prefix}${path}` === "chat/:workspaceId/session-secret" ? { nativeOnly: true } : {}) }));
          }
        });
      });
    }
  }
  ts.forEachChild(node, (child) => { _routes(context, child); });
}

/**
 * Finds application data operations without importing or executing app modules.
 * Server definitions supply typed route targets, including dynamic path parts.
 */
export function inventory(root: string): CallSite[] {
  const files = [..._files(root, "src"), ..._files(root, "shared"), ..._files(root, "packages/shared/sync/src"), ..._files(root, "supabase/functions").filter((file) => { return /Routes(?:\/[^/]+)?\.(?:types\.)?ts$/.test(file); })].sort();
  const sources = new Map(files.map((file) => { return [file, ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true)]; }));
  const options: ts.CompilerOptions = {
    noResolve: true,
    target: ts.ScriptTarget.Latest,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    baseUrl: root,
    paths: { "$/*": ["shared/*"], "@/*": ["src/*"], "@sbfn/*": ["supabase/functions/*"], "@sync/*": ["packages/shared/sync/*"] },
  };
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile;
  host.getSourceFile = (file, languageVersion) => {
    return sources.get(file) ?? (/typescript\/lib\/lib[^/]*\.d\.ts$/.test(file) ? getSourceFile(file, languageVersion) : undefined);
  };
  const program = ts.createProgram(files, options, host);
  const checker = program.getTypeChecker();
  const routes: CallSite[] = [];
  const calls: CallSite[] = [];
  sources.forEach((source) => { _routes({ root, source, sources, checker, routes, calls }, source); });
  sources.forEach((source) => {
    if (!relative(root, source.fileName).startsWith("supabase/")) {
      _visit({ root, source, sources, checker, routes, calls }, source);
    }
  });
  const unique = new Map([...routes, ...calls].map((site) => {
    return [`${_key(site)}:${site.line}:${site.column}`, site];
  }));
  return [...unique.values()].sort((a, b) => {
    return a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.target.localeCompare(b.target);
  });
}

/**
 * Requires an exact multiset of unmanaged sites with current location evidence.
 * Neither an unlisted operation nor a stale exception can silently pass.
 */
export function checkCoverage(current: readonly CallSite[], baseline: readonly CallSite[]): void {
  const remaining = new Map<string, number>();
  baseline.forEach((site) => {
    const key = _key(site);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  });
  current.filter((site) => { return site.kind !== "registered"; }).forEach((site) => {
    if (site.kind === "mutation" && AccessTables.get(site.target) &&
      (!site.command || site.command !== AccessTables.commandFor(site))) {
      throw new Error(`Commandless access-table mutation at ${site.file}:${site.line ?? 1} ${site.symbol} ${site.method} ${site.target}. Use the table's named command; generic row writes are not allowed.`);
    }
    const key = _key(site);
    const count = remaining.get(key) ?? 0;
    if (count === 0) {
      throw new Error(`unclassified ${site.kind} at ${site.file}:${site.line ?? 1} ${site.symbol} ${site.method} ${site.target}. Register the operation with the sync layer; the exception baseline may only shrink.`);
    }
    remaining.set(key, count - 1);
  });
  const stale = baseline.find((site) => { return (remaining.get(_key(site)) ?? 0) > 0; });
  if (stale) {
    throw new Error(`Stale exception at ${stale.file} ${stale.symbol} ${stale.method} ${stale.target}. Remove the entry whose operation is no longer present.`);
  }
}
