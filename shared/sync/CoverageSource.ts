import { dirname, join, resolve } from "node:path";
import ts from "typescript";
import { CoverageIdentity } from "$/sync/CoverageIdentity.ts";
import { CoverageSyntax } from "$/sync/CoverageSyntax.ts";
import type {
  CallAccess,
  CoverageContext,
} from "$/sync/CoverageSource.types.ts";

export type {
  CallAccess,
  CallSite,
  CoverageContext,
} from "$/sync/CoverageSource.types.ts";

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

function _importSource(options: {
  context: Readonly<CoverageContext>;
  declaration: ts.ImportSpecifier;
}): ts.SourceFile | undefined {
  const { context, declaration } = options;
  const module = declaration.parent.parent.parent.moduleSpecifier;
  if (!ts.isStringLiteral(module)) {
    return undefined;
  }
  const path = module.text.startsWith("$/")
    ? join(context.root, "shared", module.text.slice(2))
    : module.text.startsWith("@/")
      ? join(context.root, "src", module.text.slice(2))
      : resolve(dirname(declaration.getSourceFile().fileName), module.text);
  return [path, `${path}.ts`, `${path}.tsx`, join(path, "index.ts")]
    .map((candidate) => {
      return context.sources.get(candidate);
    })
    .find((source) => {
      return source !== undefined;
    });
}

function _declarations(
  context: Readonly<CoverageContext>,
  node: ts.Node,
): ts.Declaration[] {
  const declarations =
    context.checker.getSymbolAtLocation(node)?.declarations ?? [];
  return declarations.flatMap((declaration) => {
    if (!ts.isImportSpecifier(declaration)) {
      return [declaration];
    }
    const imported = (declaration.propertyName ?? declaration.name).text;
    const source = _importSource({ context, declaration });
    const result: ts.Declaration[] = [];
    source?.statements.forEach((statement) => {
      if (
        ts.isFunctionDeclaration(statement) &&
        _name(statement.name) === imported
      ) {
        result.push(statement);
      }
      if (ts.isVariableStatement(statement)) {
        result.push(
          ...statement.declarationList.declarations.filter((variable) => {
            return _name(variable.name) === imported;
          }),
        );
      }
    });
    return result;
  });
}

function _argumentProperty(
  context: Readonly<CoverageContext>,
  node: ts.Expression | undefined,
  name: string,
): ts.Expression | undefined {
  if (!node) {
    return undefined;
  }
  const value = _property(_unwrap(node), name);
  if (value || !ts.isIdentifier(node)) {
    return value;
  }
  const declaration = _declarations(context, node)[0];
  return declaration && ts.isVariableDeclaration(declaration)
    ? _property(declaration.initializer, name)
    : undefined;
}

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
      const values = _values(context, span.expression, seen);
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

function _values(
  context: Readonly<CoverageContext>,
  expression: ts.Expression | undefined,
  seen: ReadonlySet<ts.Node> = new Set(),
): string[] {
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
      ..._branch(_values(context, node.whenTrue, nextSeen)),
      ..._branch(_values(context, node.whenFalse, nextSeen)),
    ];
  }
  if (ts.isTemplateExpression(node)) {
    return _templateValues({ context, node, seen: nextSeen });
  }
  if (
    ts.isCallExpression(node) &&
    _access(context, node).method === "matchLiteral" &&
    node.arguments[1]
  ) {
    const cases = _unwrap(node.arguments[1]);
    if (ts.isObjectLiteralExpression(cases)) {
      return cases.properties.flatMap((property) => {
        return ts.isPropertyAssignment(property)
          ? _branch(_values(context, property.initializer, nextSeen))
          : UNRESOLVED;
      });
    }
  }
  const literals = _typeValues(context.checker.getTypeAtLocation(node));
  return literals.length
    ? literals
    : _declarations(context, node).flatMap((declaration) => {
        return ts.isVariableDeclaration(declaration)
          ? _values(context, declaration.initializer, nextSeen)
          : [];
      });
}

function _memberName(
  options: Readonly<{ context: CoverageContext; node: ts.AccessExpression }>,
): string | undefined {
  const { context, node } = options;
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text;
  }
  const key = _unwrap(node.argumentExpression);
  if (ts.isStringLiteralLike(key)) {
    return key.text;
  }
  const type = context.checker.getTypeAtLocation(node.argumentExpression);
  if (type.isStringLiteral()) {
    return type.value;
  }
  const declaration = ts.isIdentifier(key)
    ? _declarations(context, key)[0]
    : undefined;
  if (
    declaration &&
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer &&
    declaration.parent.flags & ts.NodeFlags.Const
  ) {
    const value = _unwrap(declaration.initializer);
    return ts.isStringLiteralLike(value) ? value.text : undefined;
  }
  return undefined;
}

function _access(
  context: Readonly<CoverageContext>,
  node: ts.CallExpression,
): CallAccess {
  const bound = _binding(context, node.expression);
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

function _binding(
  context: Readonly<CoverageContext>,
  expression: ts.Expression,
  bindings = new Map<ts.Expression, ts.Expression>(),
): ts.Expression {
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
  // Break cycles before following the initializer, then cache its origin.
  bindings.set(node, node);
  const bound =
    /^(?:(?:APIClient|createClient|[\w$.()]+\.client|(?:[\w$.()]+\.)?(?:AvaSupabase(?:DBClient)?|[Ss]upabase(?:Admin)?(?:Client)?|db(?:Client)?)|AvaDexie|Dexie|AvaDexieVersionManager|DexieDBVersionManager|localStorage|sessionStorage|indexedDB|fetch)(?:[.(]|$)|window\.(?:localStorage|sessionStorage|indexedDB|fetch)(?:[.(]|$))/.test(
      _path(context, value, bindings),
    )
      ? _binding(context, value, bindings)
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

function _path(
  context: Readonly<CoverageContext>,
  expression: ts.Expression,
  bindings = new Map<ts.Expression, ts.Expression>(),
  target?: ReadonlySet<ts.CallExpression>,
): string {
  const node = _binding(context, expression, bindings);
  if (_isMember(node)) {
    const name = _memberName({ context, node });
    return name === undefined && target
      ? _expressionTokens({ context, node })
      : `${_path(context, node.expression, bindings, target)}${name === undefined ? "[?]" : `.${name}`}`;
  }
  if (ts.isCallExpression(node)) {
    const args =
      target && !target.has(node)
        ? node.arguments.map((argument) => {
            const values = _values(context, argument);
            return values.some(_isResolved)
              ? JSON.stringify(values)
              : _path(context, argument, bindings, new Set(target).add(node));
          })
        : [];
    return `${_path(context, node.expression, bindings, target)}(${args.join(",")})`;
  }
  if (ts.isBinaryExpression(node)) {
    const path = `${_path(context, node.left, bindings, target)} ${ts.tokenToString(node.operatorToken.kind)} ${_path(context, node.right, bindings, target)}`;
    return target ? `(${path})` : path;
  }
  if (ts.isIdentifier(node)) {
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
  return _expressionTokens({ context, node });
}

/** AST accessors that resolve only checked-in sources, never app imports. */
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
  /** Gives non-route calls a canonical target when none of the alternatives resolve. */
  callTargets: (
    context: Readonly<CoverageContext>,
    { arguments: [expression] }: ts.CallExpression,
    fallback: string,
  ): string[] => {
    const values = _values(context, expression);
    return values.some(_isResolved)
      ? values
      : [
          `dynamic:${expression ? _path(context, expression, new Map(), new Set()) : fallback}`,
        ];
  },
  /** Finds the exported name of a named import. */
  importedName: _importedName,
  /** Stable site identity, excluding source line and column. */
  key: _key,
};
