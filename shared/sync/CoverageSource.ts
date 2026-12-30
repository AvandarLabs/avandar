import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { AccessTables } from "$/sync/accessTables.ts";
import type {
  CallAccess,
  CallSite,
  CoverageContext,
} from "$/sync/CoverageSource.types.ts";

export type {
  CallAccess,
  CallSite,
  CoverageContext,
} from "$/sync/CoverageSource.types.ts";

const UNRESOLVED = ["dynamic:unresolved"] as const;

function _name(node: ts.Node | undefined): string | undefined {
  return node && (ts.isIdentifier(node) || ts.isStringLiteralLike(node))
    ? node.text
    : undefined;
}

function _property(
  node: ts.Node | undefined,
  name: string,
): ts.Expression | undefined {
  if (!node || !ts.isObjectLiteralExpression(node)) {
    return undefined;
  }
  const property = node.properties.find((entry) => {
    return _name(entry.name) === name;
  });
  if (property && ts.isPropertyAssignment(property)) {
    return property.initializer;
  }
  return property && ts.isShorthandPropertyAssignment(property)
    ? property.name
    : undefined;
}

function _unwrap(node: ts.Expression): ts.Expression {
  if (
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node) ||
    ts.isNonNullExpression(node)
  ) {
    return _unwrap(node.expression);
  }
  return node;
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

function _symbol(node: ts.Node): string {
  if (ts.isFunctionDeclaration(node) && node.name) {
    return node.name.text;
  }
  if (ts.isMethodDeclaration(node)) {
    return _name(node.name) ?? "method";
  }
  if (
    (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) &&
    (ts.isPropertyAssignment(node.parent) ||
      ts.isVariableDeclaration(node.parent))
  ) {
    return _name(node.parent.name) ?? "callback";
  }
  return node.parent ? _symbol(node.parent) : "module";
}

function _owner(file: string): string {
  return /Chat|\/chat\/|privacy/.test(file)
    ? "chat"
    : (file.split("/").at(-2) ?? "application");
}

function _site(
  context: Readonly<CoverageContext>,
  node: ts.Node,
  data: Readonly<
    Omit<CallSite, "file" | "symbol" | "owner"> &
      Partial<Pick<CallSite, "symbol" | "owner">>
  >,
): CallSite {
  const source = node.getSourceFile();
  const file = relative(context.root, source.fileName);
  const position = source.getLineAndCharacterOfPosition(node.getStart(source));
  const site: CallSite = {
    file,
    symbol: _symbol(node),
    owner: _owner(file),
    line: position.line + 1,
    column: position.character + 1,
    ...data,
  };
  const command =
    site.kind === "mutation" ? AccessTables.commandFor(site) : undefined;
  return command ? { ...site, command } : site;
}

function _importedName(node: ts.Identifier): string {
  const imports = node
    .getSourceFile()
    .statements.filter(ts.isImportDeclaration);
  return (
    imports.flatMap((entry) => {
      const bindings = entry.importClause?.namedBindings;
      return bindings && ts.isNamedImports(bindings)
        ? bindings.elements
            .filter((binding) => {
              return binding.name.text === node.text;
            })
            .map((binding) => {
              return (binding.propertyName ?? binding.name).text;
            })
        : [];
    })[0] ?? node.text
  );
}

function _isMember(node: ts.Node): node is ts.AccessExpression {
  return (
    ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)
  );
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
  const parents = (entry: ts.Node | undefined): ts.Node[] => {
    return entry &&
      ts.isBindingElement(entry) &&
      ts.isObjectBindingPattern(entry.parent)
      ? [...parents(entry.parent.parent), entry]
      : entry
        ? [entry]
        : [];
  };
  const declarations = parents(binding);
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
    /^(?:(?:APIClient|AvaSupabase(?:DBClient)?|[Ss]upabase(?:Admin)?(?:Client)?|db(?:Client)?|AvaDexie|Dexie|AvaDexieVersionManager|DexieDBVersionManager|localStorage|sessionStorage|indexedDB|fetch)(?:[.(]|$)|window\.(?:localStorage|sessionStorage|indexedDB|fetch)(?:[.(]|$))/.test(
      _path(context, value, bindings),
    )
      ? _binding(context, value, bindings)
      : node;
  bindings.set(node, bound);
  return bound;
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
    return name === undefined
      ? `${_path(context, node.expression, bindings, target)}[?]`
      : `${_path(context, node.expression, bindings, target)}.${name}`;
  }
  if (ts.isCallExpression(node)) {
    const args =
      target && !target.has(node)
        ? node.arguments.map((argument) => {
            const values = _values(context, argument);
            return values.length
              ? JSON.stringify(values)
              : _path(context, argument, bindings, new Set(target).add(node));
          })
        : [];
    return `${_path(context, node.expression, bindings, target)}(${args.join(",")})`;
  }
  if (ts.isBinaryExpression(node)) {
    return `${_path(context, node.left, bindings, target)} ${ts.tokenToString(node.operatorToken.kind)} ${_path(context, node.right, bindings, target)}`;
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

function _key(site: Readonly<CallSite>): string {
  return JSON.stringify([
    site.file,
    site.symbol,
    site.method,
    site.target,
    site.kind,
    site.owner,
    site.transport,
    site.command,
    site.nativeOnly,
    site.accessHelper,
    site.result,
    site.requires,
  ]);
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
  /** Keeps literal target segments when identifying dynamic URLs or buckets. */
  target: (context: Readonly<CoverageContext>, node: ts.Expression): string => {
    return _path(context, node, new Map(), new Set());
  },
  /** Finds the exported name of a named import. */
  importedName: _importedName,
  /** Stable site identity, excluding source line and column. */
  key: _key,
};
