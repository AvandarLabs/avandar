import ts from "typescript";
import { CoverageIdentity } from "$/sync/CoverageIdentity.ts";
import { CoverageSourceLookup } from "$/sync/CoverageSource/CoverageSourceLookup.ts";
import { CoverageSyntax } from "$/sync/CoverageSyntax.ts";
import type {
  CallAccess,
  CoverageContext,
} from "$/sync/CoverageSource/CoverageSource.types.ts";

export type {
  CallAccess,
  CallSite,
  CoverageContext,
} from "$/sync/CoverageSource/CoverageSource.types.ts";

const {
  name: _name,
  property: _property,
  unwrap: _unwrap,
  importedName: _importedName,
  isMember: _isMember,
} = CoverageSyntax;
const { symbol: _symbol, site: _site, key: _key } = CoverageIdentity;
const UNRESOLVED = ["dynamic:unresolved"] as const;
function _isResolved(value: string): boolean {
  return value !== UNRESOLVED[0];
}

const {
  declarations: _declarations,
  argumentProperty: _argumentProperty,
  memberName: _memberName,
} = CoverageSourceLookup;

function _typeValues(type: ts.Type): string[] {
  if (type.isStringLiteral()) {
    return [type.value];
  }
  return type.isUnion() ? type.types.flatMap(_typeValues) : [];
}

function _templateValues(options: {
  context: Readonly<CoverageContext>;
  node: ts.TemplateExpression;
  seen: ReadonlySet<ts.Node>;
}): string[] {
  const { context, node, seen } = options;
  return node.templateSpans.reduce(
    (prefixes, span) => {
      const values = _values({ context, expression: span.expression, seen });
      return prefixes.flatMap((prefix) => {
        return (values.length ? values : ["*"]).map((value) => {
          return `${prefix}${value}${span.literal.text}`;
        });
      });
    },
    [node.head.text],
  );
}

function _branch(values: readonly string[]): readonly string[] {
  return values.length ? values : UNRESOLVED;
}

function _values({
  context,
  expression,
  seen = new Set(),
}: {
  context: Readonly<CoverageContext>;
  expression: ts.Expression | undefined;
  seen?: ReadonlySet<ts.Node>;
}): string[] {
  if (!expression || seen.has(expression)) {
    return [];
  }
  const node = _unwrap(expression);
  const nextSeen = new Set(seen).add(expression);
  if (ts.isStringLiteralLike(node)) {
    return [node.text];
  }
  if (ts.isConditionalExpression(node)) {
    return [
      ..._branch(
        _values({ context, expression: node.whenTrue, seen: nextSeen }),
      ),
      ..._branch(
        _values({ context, expression: node.whenFalse, seen: nextSeen }),
      ),
    ];
  }
  if (ts.isTemplateExpression(node)) {
    return _templateValues({ context, node, seen: nextSeen });
  }
  const matched = _matchLiteralValues({ context, node, seen: nextSeen });
  if (matched) {
    return matched;
  }
  const literals = _typeValues(context.checker.getTypeAtLocation(node));
  return literals.length
    ? literals
    : _declaredValues({ context, node, seen: nextSeen });
}

function _matchLiteralValues(options: {
  context: Readonly<CoverageContext>;
  node: ts.Expression;
  seen: ReadonlySet<ts.Node>;
}): string[] | undefined {
  const { context, node, seen } = options;
  if (
    !ts.isCallExpression(node) ||
    _access({ context, node }).method !== "matchLiteral" ||
    !node.arguments[1]
  ) {
    return undefined;
  }
  const cases = _unwrap(node.arguments[1]);
  if (!ts.isObjectLiteralExpression(cases)) {
    return undefined;
  }
  return cases.properties.flatMap((property) => {
    return ts.isPropertyAssignment(property)
      ? _branch(
          _values({
            context,
            expression: property.initializer,
            seen,
          }),
        )
      : UNRESOLVED;
  });
}

function _declaredValues(options: {
  context: Readonly<CoverageContext>;
  node: ts.Expression;
  seen: ReadonlySet<ts.Node>;
}): string[] {
  const { context, node, seen } = options;
  return _declarations({ context, node }).flatMap((declaration) => {
    return ts.isVariableDeclaration(declaration)
      ? _values({
          context,
          expression: declaration.initializer,
          seen,
        })
      : [];
  });
}

function _access({
  context,
  node,
}: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
}): CallAccess {
  const bound = _binding({ context, expression: node.expression });
  const callee = ts.isCallExpression(bound) ? _unwrap(node.expression) : bound;
  if (!_isMember(callee)) {
    return { method: ts.isIdentifier(callee) ? _importedName(callee) : "call" };
  }
  const method = _memberName({ context, node: callee });
  return {
    method: method ?? "call",
    receiver: _unwrap(callee.expression),
    unresolved: method === undefined,
  };
}

function _bindingParents(entry: ts.Node | undefined): ts.Node[] {
  return entry &&
    ts.isBindingElement(entry) &&
    ts.isObjectBindingPattern(entry.parent)
    ? [..._bindingParents(entry.parent.parent), entry]
    : entry
      ? [entry]
      : [];
}

function _binding({
  context,
  expression,
  bindings = new Map<ts.Expression, ts.Expression>(),
}: {
  context: Readonly<CoverageContext>;
  expression: ts.Expression;
  bindings?: Map<ts.Expression, ts.Expression>;
}): ts.Expression {
  const node = _unwrap(expression);
  const binding =
    ts.isIdentifier(node) && !bindings.has(node)
      ? context.checker.getSymbolAtLocation(node)?.valueDeclaration
      : undefined;
  const declarations = _bindingParents(binding);
  const declaration = declarations[0];
  if (
    !declaration ||
    !ts.isVariableDeclaration(declaration) ||
    !declaration.initializer ||
    !(declaration.parent.flags & ts.NodeFlags.Const) ||
    declaration.getSourceFile() !== context.source ||
    declarations.some((entry) => {
      return ts.isBindingElement(entry) && entry.dotDotDotToken;
    })
  ) {
    return bindings.get(node) ?? node;
  }
  const value = declarations.slice(1).reduce<ts.Expression>((built, entry) => {
    return ts.isBindingElement(entry)
      ? ts.factory.createPropertyAccessExpression(
          built,
          _name(entry.propertyName ?? entry.name) ?? "",
        )
      : built;
  }, declaration.initializer);
  return _followBinding({ context, node, value, bindings });
}

function _followBinding(options: {
  context: Readonly<CoverageContext>;
  node: ts.Expression;
  value: ts.Expression;
  bindings: Map<ts.Expression, ts.Expression>;
}): ts.Expression {
  const { context, node, value, bindings } = options;
  // Break cycles before following the initializer, then cache its origin.
  bindings.set(node, node);
  const bound =
    /^(?:(?:APIClient|createClient|[\w$.()]+\.client|(?:[\w$.()]+\.)?(?:AvaSupabase(?:DBClient)?|[Ss]upabase(?:Admin)?(?:Client)?|db(?:Client)?)|AvaDexie|Dexie|AvaDexieVersionManager|DexieDBVersionManager|localStorage|sessionStorage|indexedDB|fetch)(?:[.(]|$)|window\.(?:localStorage|sessionStorage|indexedDB|fetch)(?:[.(]|$))/.test(
      _path({ context, expression: value, bindings }),
    )
      ? _binding({ context, expression: value, bindings })
      : node;
  bindings.set(node, bound);
  return bound;
}

function _expressionTokens(options: {
  context: Readonly<CoverageContext>;
  node: ts.Expression;
}): string {
  const { context, node } = options;
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    ts.LanguageVariant.Standard,
    ts
      .createPrinter({ removeComments: true })
      .printNode(ts.EmitHint.Expression, node, context.source),
  );
  const tokens = (): string[] => {
    return scanner.scan() === ts.SyntaxKind.EndOfFileToken
      ? []
      : [scanner.getTokenText(), ...tokens()];
  };
  return tokens().join(" ");
}

function _path({
  context,
  expression,
  bindings = new Map<ts.Expression, ts.Expression>(),
  target,
}: {
  context: Readonly<CoverageContext>;
  expression: ts.Expression;
  bindings?: Map<ts.Expression, ts.Expression>;
  target?: ReadonlySet<ts.CallExpression>;
}): string {
  const node = _binding({ context, expression, bindings });
  if (_isMember(node)) {
    const name = _memberName({ context, node });
    return name === undefined && target
      ? _expressionTokens({ context, node })
      : `${_path({ context, expression: node.expression, bindings, target })}${name === undefined ? "[?]" : `.${name}`}`;
  }
  if (ts.isCallExpression(node)) {
    return _callPath({ context, node, bindings, target });
  }
  if (ts.isBinaryExpression(node)) {
    const path = `${_path({ context, expression: node.left, bindings, target })} ${ts.tokenToString(node.operatorToken.kind)} ${_path({ context, expression: node.right, bindings, target })}`;
    return target ? `(${path})` : path;
  }
  if (ts.isIdentifier(node)) {
    return _identifierPath({ context, node });
  }
  return _expressionTokens({ context, node });
}

function _callPath(options: {
  context: Readonly<CoverageContext>;
  node: ts.CallExpression;
  bindings: Map<ts.Expression, ts.Expression>;
  target?: ReadonlySet<ts.CallExpression>;
}): string {
  const { context, node, bindings, target } = options;
  const args =
    target && !target.has(node)
      ? node.arguments.map((argument) => {
          const values = _values({ context, expression: argument });
          return values.some(_isResolved)
            ? JSON.stringify(values)
            : _path({
                context,
                expression: argument,
                bindings,
                target: new Set(target).add(node),
              });
        })
      : [];
  return `${_path({ context, expression: node.expression, bindings, target })}(${args.join(",")})`;
}

function _identifierPath(options: {
  context: Readonly<CoverageContext>;
  node: ts.Identifier;
}): string {
  const { context, node } = options;
  const declaration =
    context.checker.getSymbolAtLocation(node)?.declarations?.[0];
  if (
    declaration &&
    ((ts.isBindingElement(declaration) && declaration.dotDotDotToken) ||
      (ts.isVariableDeclaration(declaration) && declaration.initializer))
  ) {
    return `local:${node.text}`;
  }
  return declaration && ts.isImportSpecifier(declaration)
    ? (declaration.propertyName ?? declaration.name).text
    : node.text;
}

/**
 * Reads ASTs and resolves named imports within the supplied sources
 * without evaluating modules.
 */
export const CoverageSource = {
  /** Reads a literal property name. */
  name: _name,
  /** Reads a direct object's property initializer. */
  property: _property,
  /** Reads an option from a direct object or a local variable. */
  argumentProperty: _argumentProperty,
  /** Removes expression wrappers without changing the expression's value. */
  unwrap: _unwrap,
  /** Finds local or imported declarations in the source set. */
  declarations: _declarations,
  /** Finds possible string values from literals, types and declarations. */
  values: _values,
  /** Finds the enclosing named operation for diagnostic evidence. */
  symbol: _symbol,
  /** Builds a classified site using the defining source's real position. */
  site: _site,
  /** Matches both dotted and indexed member expressions in a call chain. */
  isMember: _isMember,
  /** Finds the invoked method and receiver, including named import aliases. */
  access: _access,
  /** Follows same-file const transport receivers and method references. */
  binding: _binding,
  /** Gives equivalent dotted and statically indexed paths the same identity. */
  path: _path,
  /**
   * Returns resolved target alternatives, or a canonical dynamic target
   * when none resolves.
   */
  callTargets: ({
    context,
    node: {
      arguments: [expression],
    },
    fallback,
  }: {
    context: Readonly<CoverageContext>;
    node: ts.CallExpression;
    fallback: string;
  }): string[] => {
    const values = _values({ context, expression });
    return values.some(_isResolved)
      ? values
      : [
          `dynamic:${expression ? _path({ context, expression, bindings: new Map(), target: new Set() }) : fallback}`,
        ];
  },
  /** Finds the exported name of a named import. */
  importedName: _importedName,
  /** Stable site identity, excluding source line and column. */
  key: _key,
};
