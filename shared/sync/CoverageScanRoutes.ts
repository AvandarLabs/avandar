import ts from "typescript";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";
import { CoverageWebSave } from "$/sync/CoverageWebSave.ts";
import type {
  CallSite,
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
const {
  values: _values,
  site: _site,
  name: _name,
  access: _access,
} = CoverageSource;

function _getProcedureKind(
  options: Readonly<{ node: ts.CallExpression; procedure: string }>,
): CallSite["kind"] {
  if (options.procedure === "rpc_crosswalks__count_hidden_layouts") {
    return "live";
  }
  return CoverageWebSave.isDeclaredSave(options.node)
    ? "registered"
    : "procedure";
}

function _rpc(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
}): void {
  const { context, node } = options;
  const targets = CoverageSource.callTargets({
    context,
    node,
    fallback: "procedure",
  });
  targets.forEach((target) => {
    context.calls.push(
      _site({
        context,
        node,
        data: {
          method: "rpc",
          target,
          transport: "supabase",
          kind: _getProcedureKind({ node, procedure: target }),
          ...([
            "rpc_crosswalks__has_unreadable_datasets",
            "rpc_crosswalks__count_hidden_layouts",
          ].includes(target)
            ? { requires: "editor" }
            : {}),
          ...(target === "rpc_crosswalks__save"
            ? {
                result:
                  "visibility row: hidden_layout_count, hidden_layout_ids",
              }
            : {}),
        },
      }),
    );
  });
}

function _recordRoute(options: {
  context: Readonly<CoverageContext>;
  prefix: string;
  route: ts.ObjectLiteralElementLike;
}): void {
  const { context, prefix, route } = options;
  if (
    !ts.isPropertyAssignment(route) ||
    !ts.isObjectLiteralExpression(route.initializer)
  ) {
    return;
  }
  route.initializer.properties.forEach((operation) => {
    const method = _name(operation.name);
    const path = _name(route.name);
    if (path !== undefined && method && HTTP_METHODS.has(method)) {
      context.routes.push(
        _site({
          context,
          node: operation,
          data: {
            method,
            target: `${prefix}${path}`,
            kind: "route",
            transport: "server",
            ...(`${prefix}${path}` === "chat/:workspaceId/session-secret"
              ? { nativeOnly: true }
              : {}),
          },
        }),
      );
    }
  });
}

function _routes(options: {
  context: Readonly<CoverageContext>;
  node: ts.Node;
}): void {
  const { context, node } = options;
  if (
    ts.isCallExpression(node) &&
    _access({ context, node }).method === "defineRoutes"
  ) {
    const prefix = _values({ context, expression: node.arguments[0] })[0];
    const definitions = node.arguments[1];
    if (prefix && definitions && ts.isObjectLiteralExpression(definitions)) {
      definitions.properties.forEach((route) => {
        _recordRoute({ context, prefix, route });
      });
    }
  }
  ts.forEachChild(node, (child) => {
    _routes({ context, node: child });
  });
}

/** Records typed server routes and RPC inventory sites. */
export const CoverageScanRoutes = {
  /** Records typed server routes from a source file. */
  routes: _routes,
  /**
   * Records one RPC call as a procedure, a live site, or a registered save
   * of a declared sender.
   */
  rpc: _rpc,
};
