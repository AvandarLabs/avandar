import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { CoverageDirect } from "$/sync/CoverageDirect.ts";
import { CoverageFactories } from "$/sync/CoverageFactories.ts";
import { CoverageLocalStore } from "$/sync/CoverageLocalStore.ts";
import { CoverageOperations } from "$/sync/CoverageOperations.ts";
import { CoverageScanRoutes } from "$/sync/CoverageScanRoutes.ts";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";
import type {
  CallAccess,
  CoverageContext,
} from "$/sync/CoverageSource/CoverageSource.ts";

const HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);
const RAW_MODULE =
  /(?:supabase-js|\/AvaSupabase(?:\.ts)?$|\/APIClient(?:\.ts)?$|\/ServerApiClient(?:\/|$)|\/AvaDexie(?:\.ts)?$|^dexie$|^@tauri-apps\/|\/ipcSqliteTransport(?:\.ts)?$)/;
const {
  values: _values,
  property: _property,
  site: _site,
  access: _access,
  importedName: _importedName,
} = CoverageSource;

function _isNativeAdapter(file: string): boolean {
  return /^(?:src\/desktop|shared\/platform)\//.test(file);
}

function _files(options: { root: string; directory: string }): string[] {
  const { root, directory } = options;
  const path = join(root, directory);
  if (!existsSync(path)) {
    return [];
  }
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => {
      return (
        entry.isFile() &&
        /\.tsx?$/.test(entry.name) &&
        !/(?:\.test\.|\.gen\.|\.d\.ts$|\.typeAssertions\.|^messages\.ts$)/.test(
          entry.name,
        ) &&
        !/(?:__tests__|node_modules)/.test(entry.parentPath) &&
        !relative(root, entry.parentPath).startsWith("shared/sync")
      );
    })
    .map((entry) => {
      return join(entry.parentPath, entry.name);
    });
}

function _import(options: {
  context: Readonly<CoverageContext>;
  node: ts.Node;
  module: string;
  runtime: boolean;
}): void {
  const { context, node, module, runtime } = options;
  const file = relative(context.root, context.source.fileName);
  if (
    file.startsWith("packages/shared/sync/") &&
    (/^(?:@|\$)\//.test(module) ||
      (/^react(?:-dom)?(?:\/|$)/.test(module) && !file.includes("/hooks/")))
  ) {
    throw new Error(
      `Generic sync package imports ${module} at ${file}. Inject app dependencies and keep React in hooks.`,
    );
  }
  if (runtime && RAW_MODULE.test(module)) {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method: "import",
          target: module,
          transport: "module",
          kind:
            (module.startsWith("@tauri-apps/") && _isNativeAdapter(file)) ||
            CoverageLocalStore.isDatabaseImportForStores(node)
              ? "registered"
              : "import",
        },
      }),
    );
  }
}

function _rejectUnknownIndex(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  access: Readonly<CallAccess>;
}): void {
  const { context, node, access } = options;
  const { receiver, unresolved } = access;
  if (
    unresolved &&
    receiver &&
    (CoverageOperations.nativeInvoke({ context, node }) ||
      CoverageOperations.isTransport({ context, expression: receiver }))
  ) {
    const file = relative(context.root, context.source.fileName);
    const line =
      context.source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    throw new Error(
      `Unknown indexed method at ${file}:${line} ${CoverageSource.symbol(node)} ${node.expression.getText()}. Use a string literal or a constant with a single literal type.`,
    );
  }
}

function _recordRemoteCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  access: Readonly<CallAccess>;
}): boolean {
  const { context, node, access } = options;
  const { method, receiver } = access;
  const routeMethod =
    HTTP_METHODS.has(method.toUpperCase()) || method === "invokeFunction";
  const route = routeMethod
    ? CoverageSource.argumentProperty({
        context,
        node: node.arguments[0],
        name: "route",
      })
    : undefined;
  const api =
    routeMethod &&
    receiver &&
    (ts.isIdentifier(receiver)
      ? _importedName(receiver) === "APIClient"
      : /\.APIClient$/.test(
          CoverageSource.path({ context, expression: receiver }),
        ));
  const builder = _queryBuilder({ context, node, method, receiver });
  if (builder) {
    CoverageOperations.database({ context, node: builder, selected: [node] });
    return true;
  }
  if (
    _recordRouteCall({
      context,
      node,
      method,
      route,
      api: Boolean(api),
      routeMethod,
    })
  ) {
    return true;
  }
  return _recordDatabaseOrRpc({ context, node, method });
}

function _queryBuilder(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
  receiver: ts.Expression | undefined;
}): ts.CallExpression | undefined {
  const { context, node, method, receiver } = options;
  return receiver &&
    (ts.isIdentifier(receiver) ||
      ts.isIdentifier(CoverageSource.unwrap(node.expression))) &&
    (CoverageOperations.WRITES.has(method) ||
      method === "select" ||
      /\.storage\.from\(\)$/.test(
        CoverageSource.path({ context, expression: receiver }),
      ))
    ? CoverageOperations.from({ context, node: receiver })
    : undefined;
}

type RecordRouteCallOptions = {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
  route: ts.Expression | undefined;
  api: boolean;
  routeMethod: boolean;
};

function _recordRouteCall(options: RecordRouteCallOptions): boolean {
  const { context, node, method, route, api, routeMethod } = options;
  if (routeMethod && (route || api)) {
    const verb =
      method === "invokeFunction"
        ? (_values({
            context,
            expression: _property({ node: node.arguments[0], name: "method" }),
          })[0] ?? "POST")
        : method.toUpperCase();
    CoverageOperations.route({
      context,
      node,
      method: verb,
      expression: route,
      transport: "api",
    });
    return true;
  }
  return _recordNamedRouteCall({ context, node, method });
}

function _recordNamedRouteCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
}): boolean {
  const { context, node, method } = options;
  if (method === "streamProxy") {
    CoverageOperations.route({
      context,
      node,
      method: "POST",
      expression: _property({ node: node.arguments[2], name: "proxyUrl" }),
      transport: "stream",
    });
    return true;
  }
  if (method === "fetchEdgeFunctionRoute") {
    const verb =
      _values({
        context,
        expression: _property({ node: node.arguments[0], name: "method" }),
      })[0] ?? "GET";
    CoverageOperations.route({
      context,
      node,
      method: verb,
      expression: _property({ node: node.arguments[0], name: "path" }),
      transport: "api",
    });
    return true;
  }
  return false;
}

function _recordDatabaseOrRpc(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
}): boolean {
  const { context, node, method } = options;
  if (method === "from") {
    CoverageOperations.database({ context, node });
  } else if (method === "rpc") {
    CoverageScanRoutes.rpc({ context, node });
  } else {
    return false;
  }
  return true;
}

function _remoteCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  access: Readonly<CallAccess>;
}): boolean {
  _rejectUnknownIndex(options);
  return _recordRemoteCall(options);
}

function _visitCall(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
}): void {
  const { context, node } = options;
  const access = _access({ context, node });
  if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    _values({ context, expression: node.arguments[0] }).forEach((module) => {
      _import({ context, node, module, runtime: true });
    });
  } else if (access.method === "createRdbCrudClient") {
    CoverageFactories.collect({ context, node });
  } else if (access.method === "createDexieCrudClient") {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method: "crud",
          kind: "local",
          transport: "dexie",
          target:
            _values({
              context,
              expression: _property({
                node: node.arguments[0],
                name: "modelName",
              }),
            })[0] ?? "dynamic:modelName",
        },
      }),
    );
  } else if (CoverageLocalStore.isClientFactoryCall(node)) {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method: "crud",
          kind: "registered",
          transport: "local",
          target:
            _values({
              context,
              expression: _property({
                node: node.arguments[0],
                name: "modelName",
              }),
            })[0] ?? "dynamic:modelName",
        },
      }),
    );
  } else if (!_remoteCall({ context, node, access })) {
    CoverageDirect.call({ context, node, method: access.method });
  }
}

function _visit(options: {
  context: Readonly<CoverageContext>;
  node: ts.Node;
}): void {
  const { context, node } = options;
  if (
    ts.isImportDeclaration(node) &&
    ts.isStringLiteral(node.moduleSpecifier)
  ) {
    const bindings = node.importClause?.namedBindings;
    const runtime =
      !node.importClause?.isTypeOnly &&
      (!bindings ||
        !ts.isNamedImports(bindings) ||
        bindings.elements.some((binding) => {
          return !binding.isTypeOnly;
        }));
    _import({
      context,
      node,
      module: node.moduleSpecifier.text,
      runtime,
    });
  }
  if (
    ts.isExportDeclaration(node) &&
    node.moduleSpecifier &&
    ts.isStringLiteral(node.moduleSpecifier)
  ) {
    _import({
      context,
      node,
      module: node.moduleSpecifier.text,
      runtime: !node.isTypeOnly,
    });
  }
  if (ts.isCallExpression(node)) {
    _visitCall({ context, node });
  }
  ts.forEachChild(node, (child) => {
    _visit({ context, node: child });
  });
}

/**
 * Walks the supplied source tree to collect routes and unmanaged
 * operations.
 */
export const CoverageScan = {
  /** Lists inventory source files under one repository directory. */
  files: _files,
  /** Records typed server routes from a source file. */
  routes: CoverageScanRoutes.routes,
  /** Records data operations from a non-server source file. */
  visit: _visit,
};
