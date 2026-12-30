import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { AccessTables } from "$/sync/accessTables.ts";

/** A source operation with stable identity and separate location evidence. */
export type CallSite = {
  file: string;
  symbol: string;
  method: string;
  target: string;
  kind: "query" | "mutation" | "procedure" | "live" | "local" | "import" | "route" | "registered";
  owner: string;
  transport?: "supabase" | "api" | "fetch" | "stream" | "storage" | "dexie" | "tauri" | "sqlite" | "client" | "server" | "module";
  line?: number;
  column?: number;
  command?: string;
  nativeOnly?: boolean;
  accessHelper?: boolean;
  result?: string;
  requires?: "editor";
};

type Context = {
  root: string;
  source: ts.SourceFile;
  sources: Map<string, ts.SourceFile>;
  checker: ts.TypeChecker;
  routes: CallSite[];
  calls: CallSite[];
};

const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const WRITES = new Set(["insert", "update", "upsert", "delete", "remove", "upload", "put", "add", "bulkAdd", "bulkPut", "bulkDelete", "clear"]);
const RAW_MODULE = /(?:supabase-js|\/AvaSupabase(?:\.ts)?$|\/APIClient(?:\.ts)?$|\/ServerApiClient(?:\/|$)|\/AvaDexie(?:\.ts)?$|^dexie$|^@tauri-apps\/|\/ipcSqliteTransport(?:\.ts)?$)/;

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

function _name(node: ts.Node | undefined): string | undefined {
  return node && (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) ? node.text : undefined;
}

function _property(node: ts.Node | undefined, name: string): ts.Expression | undefined {
  if (!node || !ts.isObjectLiteralExpression(node)) {
    return undefined;
  }
  const property = node.properties.find((entry) => { return _name(entry.name) === name; });
  return property && ts.isPropertyAssignment(property) ? property.initializer :
    property && ts.isShorthandPropertyAssignment(property) ? property.name : undefined;
}

function _argumentProperty(context: Context, node: ts.Expression | undefined, name: string): ts.Expression | undefined {
  if (!node) {
    return undefined;
  }
  const value = _property(_unwrap(node), name);
  if (value || !ts.isIdentifier(node)) {
    return value;
  }
  const declaration = context.checker.getSymbolAtLocation(node)?.valueDeclaration;
  return declaration && ts.isVariableDeclaration(declaration) ? _property(declaration.initializer, name) : undefined;
}

function _unwrap(node: ts.Expression): ts.Expression {
  return ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)
    ? _unwrap(node.expression) : node;
}

function _typeValues(type: ts.Type): string[] {
  if (type.isStringLiteral()) {
    return [type.value];
  }
  return type.isUnion() ? type.types.flatMap(_typeValues) : [];
}

function _values(context: Context, expression: ts.Expression | undefined, seen = new Set<ts.Node>()): string[] {
  if (!expression || seen.has(expression)) {
    return [];
  }
  const node = _unwrap(expression);
  const next = new Set(seen).add(expression);
  if (ts.isStringLiteralLike(node)) {
    return [node.text];
  }
  if (ts.isConditionalExpression(node)) {
    return [..._values(context, node.whenTrue, next), ..._values(context, node.whenFalse, next)];
  }
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.reduce((prefixes, span) => {
      const values = _values(context, span.expression, next);
      return prefixes.flatMap((prefix) => {
        return (values.length ? values : ["*"]).map((value) => { return `${prefix}${value}${span.literal.text}`; });
      });
    }, [node.head.text]);
  }
  if (ts.isCallExpression(node) && _method(node) === "matchLiteral" && node.arguments[1]) {
    const cases = _unwrap(node.arguments[1]);
    if (ts.isObjectLiteralExpression(cases)) {
      return cases.properties.flatMap((property) => {
        return ts.isPropertyAssignment(property) ? _values(context, property.initializer, next) : [];
      });
    }
  }
  const literals = _typeValues(context.checker.getTypeAtLocation(node));
  if (literals.length) {
    return literals;
  }
  const symbol = context.checker.getSymbolAtLocation(node);
  return (symbol?.declarations ?? []).flatMap((declaration) => {
    if (ts.isVariableDeclaration(declaration)) {
      return _values(context, declaration.initializer, next);
    }
    if (ts.isImportSpecifier(declaration)) {
      const module = declaration.parent.parent.parent.moduleSpecifier;
      if (!ts.isStringLiteral(module)) {
        return [];
      }
      const path = module.text.startsWith("$/") ? join(context.root, "shared", module.text.slice(2)) :
        module.text.startsWith("@/") ? join(context.root, "src", module.text.slice(2)) :
          module.text.startsWith(".") ? resolve(dirname(node.getSourceFile().fileName), module.text) : "";
      const source = context.sources.get(path) ?? context.sources.get(`${path}.ts`);
      const imported = (declaration.propertyName ?? declaration.name).text;
      const result: string[] = [];
      source?.statements.forEach((statement) => {
        if (ts.isVariableStatement(statement)) {
          statement.declarationList.declarations.forEach((variable) => {
            if (_name(variable.name) === imported) {
              result.push(..._values(context, variable.initializer, next));
            }
          });
        }
      });
      return result;
    }
    return [];
  });
}

function _symbol(node: ts.Node): string {
  if (ts.isFunctionDeclaration(node) && node.name) {
    return node.name.text;
  }
  if (ts.isMethodDeclaration(node)) {
    return _name(node.name) ?? "method";
  }
  if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
    (ts.isPropertyAssignment(node.parent) || ts.isVariableDeclaration(node.parent))) {
    return _name(node.parent.name) ?? "callback";
  }
  return node.parent ? _symbol(node.parent) : "module";
}

function _owner(file: string): string {
  if (/Chat|\/chat\/|privacy/.test(file)) {
    return "chat";
  }
  return file.split("/").at(-2) ?? "application";
}

function _site(context: Context, node: ts.Node, data: Omit<CallSite, "file" | "symbol" | "owner"> & Partial<Pick<CallSite, "symbol" | "owner">>): CallSite {
  const file = relative(context.root, context.source.fileName);
  const position = context.source.getLineAndCharacterOfPosition(node.getStart(context.source));
  const site: CallSite = { file, symbol: _symbol(node), owner: _owner(file), line: position.line + 1, column: position.character + 1, ...data };
  const command = site.kind === "mutation" ? AccessTables.commandFor(site) : undefined;
  return command ? { ...site, command } : site;
}

function _routeMatch(pattern: string, target: string): boolean {
  const left = pattern.replace(/^\//, "").split("/");
  const right = target.replace(/^\*\//, "").replace(/^\//, "").split("/");
  return left.length === right.length && left.every((part, index) => {
    return part.startsWith(":") || part === right[index];
  });
}

function _route(context: Context, node: ts.CallExpression, method: string, expression: ts.Expression | undefined, transport: "api" | "stream"): void {
  const targets = _values(context, expression).map((value) => { return transport === "stream" ? `${value}/api/stream` : value; });
  const file = relative(context.root, context.source.fileName);
  if (!targets.length && /^(?:shared\/ServerApiClient\/|src\/clients\/(?:APIClient|fetchEdgeFunctionRoute))/.test(file)) {
    const requestedMethod = _property(node.arguments[0], "method");
    context.calls.push(_site(context, node, {
      method: requestedMethod && !_values(context, requestedMethod).length ? "request.method" : method,
      target: "request.route", kind: "live", transport,
    }));
    return;
  }
  if (!targets.length) {
    throw new Error(`Unknown route at ${file}:${context.source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${_symbol(node)}. Use a declared route or a typed literal union.`);
  }
  targets.forEach((target) => {
    const matches = context.routes.filter((route) => { return route.method === method && _routeMatch(route.target, target); });
    if (!matches.length) {
      throw new Error(`Unknown route ${method} ${target} at ${file} ${_symbol(node)}. Declare the server route and use its typed path.`);
    }
    matches.forEach((match) => {
      context.calls.push(_site(context, node, {
        method, target: match.target, kind: "live", transport,
        ...(match.target === "chat/:workspaceId/session-secret" ? { nativeOnly: true } : {}),
      }));
    });
  });
}

function _chain(node: ts.CallExpression): ts.CallExpression[] {
  const result = [node];
  let parent = node.parent;
  while (parent && ts.isPropertyAccessExpression(parent) && ts.isCallExpression(parent.parent)) {
    result.push(parent.parent);
    parent = parent.parent.parent;
  }
  return result;
}

function _importedName(node: ts.Identifier): string {
  const imports = node.getSourceFile().statements.filter(ts.isImportDeclaration);
  return imports.flatMap((entry) => {
    const bindings = entry.importClause?.namedBindings;
    return bindings && ts.isNamedImports(bindings) ? bindings.elements.filter((binding) => {
      return binding.name.text === node.text;
    }).map((binding) => { return (binding.propertyName ?? binding.name).text; }) : [];
  })[0] ?? node.text;
}

function _method(node: ts.CallExpression): string {
  return ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text :
    ts.isIdentifier(node.expression) ? _importedName(node.expression) : "call";
}

function _from(context: Context, node: ts.Expression, seen = new Set<ts.Node>()): ts.CallExpression | undefined {
  if (seen.has(node)) {
    return undefined;
  }
  const next = new Set(seen).add(node);
  if (ts.isCallExpression(node) && _method(node) === "from") {
    return node;
  }
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
    return _from(context, node.expression.expression, next);
  }
  const declaration = context.checker.getSymbolAtLocation(node)?.valueDeclaration;
  return declaration && ts.isVariableDeclaration(declaration) && declaration.initializer
    ? _from(context, declaration.initializer, next) : undefined;
}

function _objectValues(context: Context, node: ts.Expression | undefined, property: string): string[] {
  if (!node) {
    return [];
  }
  const expression = _unwrap(node);
  if (ts.isConditionalExpression(expression)) {
    return [..._objectValues(context, expression.whenTrue, property), ..._objectValues(context, expression.whenFalse, property)];
  }
  if (ts.isIdentifier(expression)) {
    const declaration = context.checker.getSymbolAtLocation(expression)?.valueDeclaration;
    return declaration && ts.isVariableDeclaration(declaration) && declaration.initializer !== node ? _objectValues(context, declaration.initializer, property) : [];
  }
  return _values(context, _property(expression, property));
}

function _nativeInvoke(node: ts.CallExpression): boolean {
  let receiver = node.expression;
  if (/\b__TAURI__\b/.test(receiver.getText())) {
    return true;
  }
  if (ts.isPropertyAccessExpression(receiver)) {
    receiver = receiver.expression;
  }
  if (!ts.isIdentifier(receiver)) {
    return false;
  }
  const name = receiver.text;
  return node.getSourceFile().statements.some((statement) => {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || !statement.moduleSpecifier.text.startsWith("@tauri-apps/")) {
      return false;
    }
    const bindings = statement.importClause?.namedBindings;
    return bindings && (ts.isNamespaceImport(bindings) ? bindings.name.text === name : bindings.elements.some((binding) => { return binding.name.text === name; }));
  });
}

function _database(context: Context, node: ts.CallExpression, selected?: readonly ts.CallExpression[]): void {
  const chain = _chain(node);
  const receiver = ts.isPropertyAccessExpression(node.expression) ? node.expression.expression.getText(context.source) : "";
  const storage = /\.storage$/.test(receiver);
  if (!selected && !storage && !/(?:[Dd]b|[Ss]upabase|[Cc]lient)/.test(receiver) && !chain.slice(1).some((call) => { return WRITES.has(_method(call)) || _method(call) === "select"; })) {
    return;
  }
  const operations = selected ?? chain.slice(1).filter((call) => { return WRITES.has(_method(call)) || _method(call) === "select" || (storage && _method(call) === "list") || /download|createSigned|getPublicUrl/.test(_method(call)); });
  const targets = _values(context, node.arguments[0]);
  (operations.length ? operations : [node]).forEach((operation) => {
    const method = _method(operation);
    const kind = storage ? "live" : WRITES.has(method) ? "mutation" : "query";
    (targets.length ? targets : [`dynamic:${node.arguments[0]?.getText(context.source) ?? "table"}`]).forEach((target) => {
      const site = _site(context, operation, { method, target, kind, transport: storage ? "storage" : "supabase" });
      if (/src\/clients\/(?:permissions\/|WorkspaceClient|WorkspaceInviteClient|SubscriptionClient)/.test(site.file) &&
        !["datasets", "dashboards", "maps", "workspaces", "user_profiles"].includes(target) && !target.startsWith("dynamic:") && _name(node.arguments[0]) !== "resourceTable") {
        site.accessHelper = true;
      }
      context.calls.push(site);
    });
    if (method === "select") {
      _values(context, operation.arguments[0]).forEach((projection) => {
        [...projection.matchAll(/(?:\b\w+\s*:\s*)?\b(\w+)(?:!\w+)?\s*\(/g)].forEach((match) => {
          context.calls.push(_site(context, operation, { method: "include", target: match[1]!, kind: "query", transport: "supabase", ...(/src\/clients\/(?:permissions\/|WorkspaceClient|WorkspaceInviteClient|SubscriptionClient)/.test(relative(context.root, context.source.fileName)) && !["datasets", "dashboards", "maps", "workspaces", "user_profiles"].includes(match[1]!) ? { accessHelper: true } : {}) }));
        });
      });
    }
  });
}

function _factory(context: Context, node: ts.CallExpression): void {
  const table = _values(context, _property(node.arguments[0], "tableName"))[0];
  if (!table) {
    return;
  }
  context.calls.push(_site(context, node, { method: "crud", target: table, kind: "registered", transport: "client" }));
  (["queries", "mutations"] as const).forEach((section) => {
    const factory = _property(node.arguments[0], section);
    if (!factory || !(ts.isArrowFunction(factory) || ts.isFunctionExpression(factory))) {
      return;
    }
    const inspect = (child: ts.Node): void => {
      const object = ts.isReturnStatement(child) ? child.expression : child;
      if (object && ts.isObjectLiteralExpression(object)) {
        object.properties.forEach((property) => {
          const method = _name(property.name);
          if (method) {
            context.calls.push(_site(context, property, { symbol: method, method: section === "queries" ? "custom-query" : "custom-write", target: table, kind: method === "countHiddenLayouts" ? "live" : section === "queries" ? "query" : "mutation", transport: "client", ...(["hasUnreadableDatasets", "countHiddenLayouts"].includes(method) ? { requires: "editor" } : {}) }));
          }
        });
        return;
      }
      if (!ts.isFunctionLike(child)) {
        ts.forEachChild(child, inspect);
      }
    };
    inspect(factory.body);
  });
}

function _import(context: Context, node: ts.Node, module: string, runtime: boolean): void {
  const file = relative(context.root, context.source.fileName);
  if (file.startsWith("packages/shared/sync/") && (/^(?:@|\$)\//.test(module) || (/^react(?:-dom)?(?:\/|$)/.test(module) && !file.includes("/hooks/")))) {
    throw new Error(`Generic sync package imports ${module} at ${file}. Inject app dependencies and keep React in hooks.`);
  }
  if (runtime && RAW_MODULE.test(module)) {
    context.calls.push(_site(context, node, { method: "import", target: module, kind: "import", transport: "module" }));
  }
}

function _visit(context: Context, node: ts.Node): void {
  if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
    const bindings = node.importClause?.namedBindings;
    const runtime = !node.importClause?.isTypeOnly && (!bindings || !ts.isNamedImports(bindings) || bindings.elements.some((binding) => { return !binding.isTypeOnly; }));
    _import(context, node, node.moduleSpecifier.text, runtime);
  }
  if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
    _import(context, node, node.moduleSpecifier.text, !node.isTypeOnly);
  }
  if (ts.isCallExpression(node)) {
    const method = _method(node);
    const expression = node.expression.getText(context.source);
    const route = _argumentProperty(context, node.arguments[0], "route");
    const receiver = ts.isPropertyAccessExpression(node.expression) ? node.expression.expression : undefined;
    const builder = receiver && ts.isIdentifier(receiver) && (WRITES.has(method) || method === "select") ? _from(context, receiver) : undefined;
    const api = receiver && ts.isIdentifier(receiver) && _importedName(receiver) === "APIClient";
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      _values(context, node.arguments[0]).forEach((module) => { _import(context, node, module, true); });
    } else if (builder) {
      _database(context, builder, [node]);
    } else if (method === "createRdbCrudClient") {
      _factory(context, node);
    } else if (method === "createDexieCrudClient") {
      context.calls.push(_site(context, node, { method: "crud", target: _values(context, _property(node.arguments[0], "modelName"))[0] ?? "dynamic:modelName", kind: "local", transport: "dexie" }));
    } else if ((route || api) && (HTTP_METHODS.has(method.toUpperCase()) || method === "invokeFunction")) {
      _route(context, node, method === "invokeFunction" ? _values(context, _property(node.arguments[0], "method"))[0] ?? "POST" : method.toUpperCase(), route, "api");
    } else if (method === "streamProxy") {
      _route(context, node, "POST", _property(node.arguments[2], "proxyUrl"), "stream");
    } else if (method === "fetchEdgeFunctionRoute") {
      _route(context, node, _values(context, _property(node.arguments[0], "method"))[0] ?? "GET", _property(node.arguments[0], "path"), "api");
    } else if (method === "from") {
      _database(context, node);
    } else if (method === "rpc") {
      const names = _values(context, node.arguments[0]);
      (names.length ? names : [`dynamic:${node.arguments[0]?.getText(context.source) ?? "procedure"}`]).forEach((target) => {
        context.calls.push(_site(context, node, {
          method: "rpc", target, kind: target === "rpc_crosswalks__count_hidden_layouts" ? "live" : "procedure", transport: "supabase",
          ...(["rpc_crosswalks__has_unreadable_datasets", "rpc_crosswalks__count_hidden_layouts"].includes(target) ? { requires: "editor" } : {}),
          ...(target === "rpc_crosswalks__save" ? { result: "visibility row: hidden_layout_count, hidden_layout_ids" } : {}),
        }));
      });
    } else if (/(?:^|\.)fetch$|^doFetch$/.test(expression)) {
      const targets = _values(context, node.arguments[0]);
      context.calls.push(_site(context, node, { method: _values(context, _property(node.arguments[1], "method"))[0] ?? "GET", target: targets.join(" | ") || `dynamic:${node.arguments[0]?.getText(context.source) ?? "url"}`, kind: "live", transport: "fetch" }));
    } else if (/AvaDexie|dexie|Dexie|localStorage|sessionStorage|indexedDB/.test(expression)) {
      context.calls.push(_site(context, node, { method, target: expression.replace(/\([^)]*\)/g, "()"), kind: "local", transport: "dexie" }));
    } else if (method === "invoke" && _nativeInvoke(node)) {
      context.calls.push(_site(context, node, { method, target: _values(context, node.arguments[0]).join(" | ") || expression, kind: "live", transport: "tauri" }));
    } else if (/sqliteTransport\.query$/.test(expression)) {
      const tables = _objectValues(context, node.arguments[0], "sql").flatMap((sql) => {
        return [...sql.matchAll(/\bfrom\s+"?(\w+)/gi)].map((match) => { return match[1]!; });
      });
      (tables.length ? tables : [expression]).forEach((target) => {
        context.calls.push(_site(context, node, { method, target, kind: "query", transport: "sqlite" }));
      });
    } else if (/\.auth\.|\.channel$|\.functions\./.test(expression)) {
      context.calls.push(_site(context, node, { method, target: expression.replace(/\([^)]*\)/g, "()"), kind: "live", transport: "supabase" }));
    } else if (/CrosswalkMappingClient\.getAll$/.test(expression)) {
      context.calls.push(_site(context, node, { method: "getAll", target: "crosswalks__mappings", kind: "query", transport: "client" }));
    }
  }
  ts.forEachChild(node, (child) => { _visit(context, child); });
}

function _routes(context: Context, node: ts.Node): void {
  if (ts.isCallExpression(node) && _method(node) === "defineRoutes") {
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

function _key(site: Readonly<CallSite>): string {
  return JSON.stringify([site.file, site.symbol, site.method, site.target, site.kind, site.owner, site.transport, site.command, site.nativeOnly, site.accessHelper, site.result, site.requires]);
}

/**
 * Rejects new or reclassified exceptions; line movement is only diagnostic.
 * Counts repeated sites so a second identical cloud call still fails the gate.
 */
export function checkCoverage(current: readonly CallSite[], baseline: readonly CallSite[]): void {
  const remaining = new Map<string, number>();
  baseline.forEach((site) => { const key = _key(site); remaining.set(key, (remaining.get(key) ?? 0) + 1); });
  current.filter((site) => { return site.kind !== "registered"; }).forEach((site) => {
    if (site.kind === "mutation" && AccessTables.get(site.target) && (!site.command || site.command !== AccessTables.commandFor(site))) {
      throw new Error(`Commandless access-table mutation at ${site.file}:${site.line ?? 1} ${site.symbol} ${site.method} ${site.target}. Use the table's named command; generic row writes are not allowed.`);
    }
    const key = _key(site);
    const count = remaining.get(key) ?? 0;
    if (count === 0) {
      throw new Error(`unclassified ${site.kind} at ${site.file}:${site.line ?? 1} ${site.symbol} ${site.method} ${site.target}. Register the operation with the sync layer; the exception baseline may only shrink.`);
    }
    remaining.set(key, count - 1);
  });
}

/** Checks the working exception list and each committed revision for growth. */
export function checkBaselineHistory(root: string, baseline: readonly CallSite[]): void {
  const path = "shared/sync/exceptions.json";
  if (execFileSync("git", ["rev-parse", "--is-shallow-repository"], { cwd: root, encoding: "utf8" }).trim() === "true") {
    throw new Error("Cannot verify exception growth in a shallow checkout. Fetch complete Git history before running sync coverage.");
  }
  const revisions = execFileSync("git", ["log", "--first-parent", "--reverse", "--format=%H", "--", path], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(Boolean);
  let previous: CallSite[] | undefined;
  revisions.forEach((revision) => {
    const current = JSON.parse(execFileSync("git", ["show", `${revision}:${path}`], { cwd: root, encoding: "utf8" })) as CallSite[];
    if (previous) {
      checkCoverage(current, previous);
    }
    previous = current;
  });
  if (previous) {
    checkCoverage(baseline, previous);
  }
}
