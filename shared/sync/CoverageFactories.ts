import ts from "typescript";
import { CoverageSource } from "./CoverageSource.ts";
import type { CoverageContext } from "./CoverageSource.ts";

function _returns(body: ts.ConciseBody): ts.Expression[] {
  if (!ts.isBlock(body)) {
    return [body];
  }
  const expressions: ts.Expression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isReturnStatement(node) && node.expression) {
      expressions.push(node.expression);
    } else if (!ts.isFunctionLike(node)) {
      ts.forEachChild(node, visit);
    }
  };
  visit(body);
  return expressions;
}

function _returnedMethods(
  context: Readonly<CoverageContext>,
  expression: ts.Node,
  seen: ReadonlySet<ts.Node> = new Set(),
): ts.ObjectLiteralElementLike[] {
  if (seen.has(expression)) {
    return [];
  }
  const next = new Set(seen).add(expression);
  if (ts.isFunctionDeclaration(expression) || ts.isFunctionExpression(expression) || ts.isArrowFunction(expression)) {
    return expression.body ? _returns(expression.body).flatMap((value) => {
      return _returnedMethods(context, value, next);
    }) : [];
  }
  if (ts.isVariableDeclaration(expression)) {
    return expression.initializer ? _returnedMethods(context, expression.initializer, next) : [];
  }
  if (ts.isObjectLiteralExpression(expression)) {
    return expression.properties.flatMap((property) => {
      return ts.isSpreadAssignment(property) ? _returnedMethods(context, property.expression, next) : [property];
    });
  }
  if (ts.isConditionalExpression(expression)) {
    return [expression.whenTrue, expression.whenFalse].flatMap((value) => {
      return _returnedMethods(context, value, next);
    });
  }
  if (ts.isCallExpression(expression)) {
    return _returnedMethods(context, expression.expression, next);
  }
  if (ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression)) {
    return CoverageSource.declarations(context, expression).flatMap((declaration) => {
      return _returnedMethods(context, declaration, next);
    });
  }
  if (ts.isAsExpression(expression) || ts.isSatisfiesExpression(expression) ||
    ts.isParenthesizedExpression(expression) || ts.isNonNullExpression(expression)) {
    return _returnedMethods(context, expression.expression, next);
  }
  return [];
}

function _collect(context: Readonly<CoverageContext>, node: ts.CallExpression): void {
  const table = CoverageSource.values(context, CoverageSource.property(node.arguments[0], "tableName"))[0];
  if (!table) {
    return;
  }
  context.calls.push(CoverageSource.site(context, node, {
    method: "crud", target: table, kind: "registered", transport: "client",
  }));
  (["queries", "mutations"] as const).forEach((section) => {
    const factory = CoverageSource.property(node.arguments[0], section);
    const methods = factory ? _returnedMethods(context, factory) : [];
    methods.forEach((property) => {
      const method = CoverageSource.name(property.name);
      if (!method) {
        return;
      }
      context.calls.push(CoverageSource.site(context, property, {
        symbol: method,
        method: section === "queries" ? "custom-query" : "custom-write",
        target: table,
        kind: method === "countHiddenLayouts" ? "live" : section === "queries" ? "query" : "mutation",
        transport: "client",
        ...(["hasUnreadableDatasets", "countHiddenLayouts"].includes(method) ? { requires: "editor" } : {}),
      }));
    });
  });
}

/** Finds custom operation maps returned by inline, named and delegated factories. */
export const CoverageFactories = {
  /** Records the CRUD registration and each returned custom method definition. */
  collect: _collect,
};
