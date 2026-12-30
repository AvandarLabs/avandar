import { relative } from "node:path";
import ts from "typescript";
import { CoverageDatabase } from "$/sync/CoverageDatabase.ts";
import { CoverageSource } from "$/sync/CoverageSource.ts";
import type { CoverageContext } from "$/sync/CoverageSource.ts";

const { WRITES } = CoverageDatabase;
const {
  values: _values,
  property: _property,
  site: _site,
  symbol: _symbol,
  access: _access,
  name: _name,
  unwrap: _unwrap,
} = CoverageSource;

function _routeMatch(options: { pattern: string; target: string }): boolean {
  const { pattern, target } = options;
  const left = pattern.replace(/^\//, "").split("/");
  const right = target.replace(/^\*\//, "").replace(/^\//, "").split("/");
  return (
    left.length === right.length &&
    left.every((part, index) => {
      return part.startsWith(":") || part === right[index];
    })
  );
}

function _recordDynamicRoute(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
  transport: "api" | "stream";
}): void {
  const { context, node, method, transport } = options;
  const requestedMethod = _property(node.arguments[0], "method");
  context.calls.push(
    _site(context, node, {
      method:
        requestedMethod && !_values(context, requestedMethod).length
          ? "request.method"
          : method,
      target: "request.route",
      kind: "live",
      transport,
    }),
  );
}

type RecordRouteMatchesOptions = {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  method: string;
  target: string;
  transport: "api" | "stream";
  file: string;
};

function _recordRouteMatches(options: RecordRouteMatchesOptions): void {
  const { context, node, method, target, transport, file } = options;
  const matches = context.routes.filter((route) => {
    return (
      route.method === method && _routeMatch({ pattern: route.target, target })
    );
  });
  if (!matches.length) {
    throw new Error(
      `Unknown route ${method} ${target} at ${file} ${_symbol(node)}. Declare the server route and use its typed path.`,
    );
  }
  matches.forEach((match) => {
    context.calls.push(
      _site(context, node, {
        method,
        target: match.target,
        kind: "live",
        transport,
        ...(match.target === "chat/:workspaceId/session-secret"
          ? { nativeOnly: true }
          : {}),
      }),
    );
  });
}

function _routeValues(
  context: Readonly<CoverageContext>,
  expression: ts.Expression | undefined,
  seen = new Set<ts.Expression>(),
): string[] {
  if (!expression || seen.has(expression)) {
    return [];
  }
  const node = _unwrap(expression);
  const seenWithCurrent = new Set(seen).add(expression);
  const alternatives = (arms: ReadonlyArray<ts.Expression | undefined>) => {
    const values = arms.map((arm) => {
      return _routeValues(context, arm, seenWithCurrent);
    });
    return values.every((arm) => {
      return arm.length;
    })
      ? values.flat()
      : [];
  };
  if (ts.isConditionalExpression(node)) {
    return alternatives([node.whenTrue, node.whenFalse]);
  }
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
  ) {
    return alternatives([node.left, node.right]);
  }
  if (
    ts.isCallExpression(node) &&
    _access(context, node).method === "matchLiteral"
  ) {
    const cases = node.arguments[1] && _unwrap(node.arguments[1]);
    return cases && ts.isObjectLiteralExpression(cases)
      ? alternatives(
          cases.properties.map((entry) => {
            return ts.isPropertyAssignment(entry)
              ? entry.initializer
              : undefined;
          }),
        )
      : [];
  }
  const source = ts.isShorthandPropertyAssignment(node.parent)
    ? context.checker.getShorthandAssignmentValueSymbol(node.parent)
        ?.valueDeclaration
    : CoverageSource.declarations(context, node)[0];
  return source &&
    ts.isVariableDeclaration(source) &&
    source.initializer &&
    source.parent.flags & ts.NodeFlags.Const
    ? _routeValues(context, source.initializer, seenWithCurrent)
    : _values(context, node);
}

function _route(
  context: Readonly<CoverageContext>,
  node: ts.CallExpression,
  method: string,
  expression: ts.Expression | undefined,
  transport: "api" | "stream",
): void {
  const targets = _routeValues(context, expression).map((value) => {
    return transport === "stream" ? `${value}/api/stream` : value;
  });
  const file = relative(context.root, context.source.fileName);
  if (
    !targets.length &&
    /^(?:shared\/ServerApiClient\/|src\/clients\/(?:APIClient|fetchEdgeFunctionRoute))/.test(
      file,
    )
  ) {
    _recordDynamicRoute({ context, node, method, transport });
    return;
  }
  if (!targets.length) {
    throw new Error(
      `Unknown route at ${file}:${context.source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${_symbol(node)}. Use a declared route or a typed literal union.`,
    );
  }
  targets.forEach((target) => {
    _recordRouteMatches({ context, node, method, target, transport, file });
  });
}

function _outerExpression(node: ts.Expression): ts.Expression {
  const parent = node.parent;
  return ts.isExpression(parent) && _unwrap(parent) === _unwrap(node)
    ? _outerExpression(parent)
    : node;
}

function _chain(node: ts.CallExpression): ts.CallExpression[] {
  const source = _outerExpression(node);
  const member = source.parent;
  if (!CoverageSource.isMember(member) || member.expression !== source) {
    return [node];
  }
  const callee = _outerExpression(member);
  const call = callee.parent;
  return ts.isCallExpression(call) && call.expression === callee
    ? [node, ..._chain(call)]
    : [node];
}

function _from(
  context: Readonly<CoverageContext>,
  node: ts.Expression,
  seen = new Set<ts.Node>(),
): ts.CallExpression | undefined {
  node = CoverageSource.binding(context, node);
  if (seen.has(node)) {
    return undefined;
  }
  const nextSeen = new Set(seen).add(node);
  if (ts.isCallExpression(node)) {
    const { method, receiver } = _access(context, node);
    if (method === "from") {
      return node;
    }
    return receiver ? _from(context, receiver, nextSeen) : undefined;
  }
  const declaration =
    context.checker.getSymbolAtLocation(node)?.valueDeclaration;
  return declaration &&
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer
    ? _from(context, _unwrap(declaration.initializer), nextSeen)
    : undefined;
}

function _objectValues(
  context: Readonly<CoverageContext>,
  node: ts.Expression | undefined,
  property: string,
): string[] {
  if (!node) {
    return [];
  }
  const expression = _unwrap(node);
  if (ts.isConditionalExpression(expression)) {
    return [
      ..._objectValues(context, expression.whenTrue, property),
      ..._objectValues(context, expression.whenFalse, property),
    ];
  }
  if (ts.isIdentifier(expression)) {
    const declaration =
      context.checker.getSymbolAtLocation(expression)?.valueDeclaration;
    return declaration &&
      ts.isVariableDeclaration(declaration) &&
      declaration.initializer !== node
      ? _objectValues(context, declaration.initializer, property)
      : [];
  }
  return _values(context, _property(expression, property));
}

function _isNativeModuleImport(node: ts.Node): boolean {
  return (
    ts.isImportDeclaration(node) &&
    ts.isStringLiteral(node.moduleSpecifier) &&
    node.moduleSpecifier.text.startsWith("@tauri-apps/")
  );
}

function _isNativeImport(declaration: ts.Declaration): boolean {
  const statement = ts.isImportSpecifier(declaration)
    ? declaration.parent.parent.parent
    : ts.isNamespaceImport(declaration)
      ? declaration.parent.parent
      : undefined;
  return statement !== undefined && _isNativeModuleImport(statement);
}

function _nativeInvoke(
  context: Readonly<CoverageContext>,
  node: ts.CallExpression,
  expression = CoverageSource.path(context, node.expression),
): boolean {
  const explicitGlobal = /\b__TAURI__\b/.test(expression);
  if (
    !explicitGlobal &&
    !node.getSourceFile().statements.some(_isNativeModuleImport)
  ) {
    return false;
  }
  const receiver = _access(context, node).receiver ?? _unwrap(node.expression);
  if (ts.isIdentifier(receiver)) {
    const symbol = context.checker.getSymbolAtLocation(receiver);
    if (symbol) {
      return (symbol.declarations ?? []).some(_isNativeImport);
    }
  }
  return explicitGlobal;
}

function _isTransport(
  context: Readonly<CoverageContext>,
  expression: ts.Expression,
  seen = new Set<ts.Node>(),
): boolean {
  const node = _unwrap(expression);
  if (seen.has(node)) {
    return false;
  }
  seen.add(node);
  if (ts.isCallExpression(node)) {
    const { method, receiver } = _access(context, node);
    return (
      method === "createClient" ||
      (!!receiver && _isTransport(context, receiver, seen))
    );
  }
  const declaration = ts.isIdentifier(node)
    ? context.checker.getSymbolAtLocation(node)?.declarations?.[0]
    : undefined;
  const name =
    declaration && ts.isImportSpecifier(declaration)
      ? (declaration.propertyName ?? declaration.name).text
      : CoverageSource.path(context, node);
  if (
    /(?:^|\.)(?:APIClient|[Ss]erverApiClient|AvaSupabase(?:DBClient)?|[Ss]upabase(?:Admin)?(?:Client)?|db(?:Client)?|CrosswalkMappingClient|sqliteTransport)$|\.(?:auth|functions|storage)$/.test(
      name,
    )
  ) {
    return true;
  }
  return _declarationIsTransport({ context, declaration, seen });
}

function _declarationIsTransport(options: {
  context: Readonly<CoverageContext>;
  declaration: ts.Declaration | undefined;
  seen: Set<ts.Node>;
}): boolean {
  const { context, declaration, seen } = options;
  if (
    !declaration ||
    !(ts.isVariableDeclaration(declaration) || ts.isParameter(declaration))
  ) {
    return false;
  }
  const type = declaration.type;
  const reference =
    type && ts.isTypeReferenceNode(type)
      ? type.typeName
      : type && ts.isTypeQueryNode(type)
        ? type.exprName
        : undefined;
  return (
    (!!reference &&
      ts.isIdentifier(reference) &&
      _isTransport(context, reference, seen)) ||
    (!!declaration.initializer &&
      _isTransport(context, declaration.initializer, seen))
  );
}

function _database(
  context: Readonly<CoverageContext>,
  node: ts.CallExpression,
  selected?: readonly ts.CallExpression[],
): void {
  CoverageDatabase.database({
    context,
    node,
    selected,
    chain: _chain(node).slice(1),
  });
}

/** Collects transport operations and keeps route and database evidence. */
export const CoverageOperations = {
  /** Methods that mutate rows, storage objects or local records. */
  WRITES,
  /** Records calls to a declared typed route, rejecting unknown targets. */
  route: _route,
  /** Finds the table builder behind a local query variable. */
  from: _from,
  /** Reads SQL text from literal or conditional query options. */
  objectValues: _objectValues,
  /** Recognizes native SDK calls from their resolved import bindings. */
  nativeInvoke: _nativeInvoke,
  /** Identifies transport receivers whose indexed methods must be known. */
  isTransport: _isTransport,
  /** Records database queries, writes, projections and access helpers. */
  database: _database,
};
