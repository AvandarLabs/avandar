import ts from "typescript";
import { CoverageSource } from "$/sync/CoverageSource/CoverageSource.ts";
import type { CoverageContext } from "$/sync/CoverageSource/CoverageSource.ts";

type ReturnedMethodsOptions = {
  context: Readonly<CoverageContext>;
  expression: ts.Node;
  seen?: ReadonlySet<ts.Node>;
};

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

function _fromFunction(
  options: ReturnedMethodsOptions & {
    expression: ts.FunctionLikeDeclaration;
    nextSeen: ReadonlySet<ts.Node>;
  },
): ts.ObjectLiteralElementLike[] {
  const { context, expression, nextSeen } = options;
  return expression.body
    ? _returns(expression.body).flatMap((value) => {
        return _returnedMethods({
          context,
          expression: value,
          seen: nextSeen,
        });
      })
    : [];
}

function _fromDeclarations(
  options: ReturnedMethodsOptions & { nextSeen: ReadonlySet<ts.Node> },
): ts.ObjectLiteralElementLike[] {
  const { context, expression, nextSeen } = options;
  return CoverageSource.declarations({ context, node: expression }).flatMap(
    (declaration) => {
      return _returnedMethods({
        context,
        expression: declaration,
        seen: nextSeen,
      });
    },
  );
}

function _returnedMethods(
  options: ReturnedMethodsOptions,
): ts.ObjectLiteralElementLike[] {
  const { context, expression, seen = new Set() } = options;
  if (seen.has(expression)) {
    return [];
  }
  const nextSeen = new Set(seen).add(expression);
  if (
    ts.isFunctionDeclaration(expression) ||
    ts.isFunctionExpression(expression) ||
    ts.isArrowFunction(expression)
  ) {
    return _fromFunction({ context, expression, nextSeen });
  }
  if (ts.isVariableDeclaration(expression)) {
    return expression.initializer
      ? _returnedMethods({
          context,
          expression: expression.initializer,
          seen: nextSeen,
        })
      : [];
  }
  return _fromValue({ context, expression, nextSeen });
}

function _fromValue(
  options: ReturnedMethodsOptions & { nextSeen: ReadonlySet<ts.Node> },
): ts.ObjectLiteralElementLike[] {
  const { context, expression, nextSeen } = options;
  if (ts.isObjectLiteralExpression(expression)) {
    return expression.properties.flatMap((property) => {
      return ts.isSpreadAssignment(property)
        ? _returnedMethods({
            context,
            expression: property.expression,
            seen: nextSeen,
          })
        : [property];
    });
  }
  if (ts.isConditionalExpression(expression)) {
    return [expression.whenTrue, expression.whenFalse].flatMap((value) => {
      return _returnedMethods({
        context,
        expression: value,
        seen: nextSeen,
      });
    });
  }
  return _fromReference({ context, expression, nextSeen });
}

function _fromReference(
  options: ReturnedMethodsOptions & { nextSeen: ReadonlySet<ts.Node> },
): ts.ObjectLiteralElementLike[] {
  const { context, expression, nextSeen } = options;
  if (ts.isCallExpression(expression)) {
    return _returnedMethods({
      context,
      expression: expression.expression,
      seen: nextSeen,
    });
  }
  if (
    ts.isIdentifier(expression) ||
    ts.isPropertyAccessExpression(expression)
  ) {
    return _fromDeclarations({ context, expression, nextSeen });
  }
  if (
    ts.isAsExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isParenthesizedExpression(expression) ||
    ts.isNonNullExpression(expression)
  ) {
    return _returnedMethods({
      context,
      expression: expression.expression,
      seen: nextSeen,
    });
  }
  return [];
}

function _recordCustomMethods(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  table: string;
}): void {
  const { context, node, table } = options;
  (["queries", "mutations"] as const).forEach((section) => {
    const factory = CoverageSource.property({
      node: node.arguments[0],
      name: section,
    });
    const methods = factory
      ? _returnedMethods({ context, expression: factory })
      : [];
    if (factory && !methods.length) {
      throw new Error(
        `Unsupported ${section} at ${context.source.fileName}:${context.source.getLineAndCharacterOfPosition(factory.getStart()).line + 1}. Supply a factory that returns named operations.`,
      );
    }
    methods.forEach((property) => {
      _recordCustomMethod({ context, property, section, table });
    });
  });
}

function _recordCustomMethod(options: {
  context: Readonly<CoverageContext>;
  property: ts.ObjectLiteralElementLike;
  section: "queries" | "mutations";
  table: string;
}): void {
  const { context, property, section, table } = options;
  const method = CoverageSource.name(property.name);
  if (!method) {
    return;
  }
  context.calls.push(
    CoverageSource.site({
      context,
      node: property,
      data: {
        symbol: method,
        method: section === "queries" ? "custom-query" : "custom-write",
        target: table,
        kind:
          method === "countHiddenLayouts"
            ? "live"
            : section === "queries"
              ? "query"
              : "mutation",
        transport: "client",
        ...(["hasUnreadableDatasets", "countHiddenLayouts"].includes(method)
          ? { requires: "editor" }
          : {}),
      },
    }),
  );
}

function _collect({
  context,
  node,
}: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
}): void {
  const table = CoverageSource.values({
    context,
    expression: CoverageSource.property({
      node: node.arguments[0],
      name: "tableName",
    }),
  })[0];
  if (
    !table ||
    node.arguments[0]?.forEachChild(ts.isSpreadAssignment) ||
    node.arguments[0]?.forEachChild(ts.isFunctionLike)
  ) {
    throw new Error(
      `Unsupported client at ${context.source.fileName}:${context.source.getLineAndCharacterOfPosition(node.getStart()).line + 1}. Use an inline spec with tableName: TABLE or a literal, named properties and no spread.`,
    );
  }
  context.calls.push(
    CoverageSource.site({
      context,
      node,
      data: {
        method: "crud",
        target: table,
        kind: "registered",
        transport: "client",
      },
    }),
  );
  _recordCustomMethods({ context, node, table });
}

/** Finds custom operation maps from inline, named and delegated factories. */
export const CoverageFactories = {
  /** Records the CRUD registration and each returned custom method. */
  collect: _collect,
};
