import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { AccessTables } from "./accessTables.ts";

/** A discovered operation; source positions are diagnostic, not its identity. */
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

/** Source-only compiler state shared by the inventory visitors. */
export type CoverageContext = {
  root: string;
  source: ts.SourceFile;
  sources: Map<string, ts.SourceFile>;
  checker: ts.TypeChecker;
  routes: CallSite[];
  calls: CallSite[];
};

function _name(node: ts.Node | undefined): string | undefined {
  return node && (ts.isIdentifier(node) || ts.isStringLiteralLike(node))
    ? node.text : undefined;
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
    ? property.name : undefined;
}

function _unwrap(node: ts.Expression): ts.Expression {
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)) {
    return _unwrap(node.expression);
  }
  return node;
}

function _importSource(
  context: Readonly<CoverageContext>,
  declaration: ts.ImportSpecifier,
): ts.SourceFile | undefined {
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
    .map((candidate) => { return context.sources.get(candidate); })
    .find((source) => { return source !== undefined; });
}

function _declarations(
  context: Readonly<CoverageContext>,
  node: ts.Node,
): ts.Declaration[] {
  const declarations = context.checker.getSymbolAtLocation(node)?.declarations ?? [];
  return declarations.flatMap((declaration) => {
    if (!ts.isImportSpecifier(declaration)) {
      return [declaration];
    }
    const imported = (declaration.propertyName ?? declaration.name).text;
    const source = _importSource(context, declaration);
    const result: ts.Declaration[] = [];
    source?.statements.forEach((statement) => {
      if (ts.isFunctionDeclaration(statement) && _name(statement.name) === imported) {
        result.push(statement);
      }
      if (ts.isVariableStatement(statement)) {
        result.push(...statement.declarationList.declarations.filter((variable) => {
          return _name(variable.name) === imported;
        }));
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
    ? _property(declaration.initializer, name) : undefined;
}

function _typeValues(type: ts.Type): string[] {
  if (type.isStringLiteral()) {
    return [type.value];
  }
  return type.isUnion() ? type.types.flatMap(_typeValues) : [];
}

function _templateValues(
  context: Readonly<CoverageContext>,
  node: ts.TemplateExpression,
  seen: ReadonlySet<ts.Node>,
): string[] {
  return node.templateSpans.reduce((prefixes, span) => {
    const values = _values(context, span.expression, seen);
    return prefixes.flatMap((prefix) => {
      return (values.length ? values : ["*"]).map((value) => {
        return `${prefix}${value}${span.literal.text}`;
      });
    });
  }, [node.head.text]);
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
  const next = new Set(seen).add(expression);
  if (ts.isStringLiteralLike(node)) {
    return [node.text];
  }
  if (ts.isConditionalExpression(node)) {
    return [..._values(context, node.whenTrue, next), ..._values(context, node.whenFalse, next)];
  }
  if (ts.isTemplateExpression(node)) {
    return _templateValues(context, node, next);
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
  return literals.length ? literals : _declarations(context, node).flatMap((declaration) => {
    return ts.isVariableDeclaration(declaration) ? _values(context, declaration.initializer, next) : [];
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
  return /Chat|\/chat\/|privacy/.test(file) ? "chat" : file.split("/").at(-2) ?? "application";
}

function _site(
  context: Readonly<CoverageContext>,
  node: ts.Node,
  data: Readonly<Omit<CallSite, "file" | "symbol" | "owner"> & Partial<Pick<CallSite, "symbol" | "owner">>>,
): CallSite {
  const source = node.getSourceFile();
  const file = relative(context.root, source.fileName);
  const position = source.getLineAndCharacterOfPosition(node.getStart(source));
  const site: CallSite = {
    file, symbol: _symbol(node), owner: _owner(file),
    line: position.line + 1, column: position.character + 1, ...data,
  };
  const command = site.kind === "mutation" ? AccessTables.commandFor(site) : undefined;
  return command ? { ...site, command } : site;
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
  return ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text
    : ts.isIdentifier(node.expression) ? _importedName(node.expression) : "call";
}

function _key(site: Readonly<CallSite>): string {
  return JSON.stringify([
    site.file, site.symbol, site.method, site.target, site.kind, site.owner,
    site.transport, site.command, site.nativeOnly, site.accessHelper, site.result, site.requires,
  ]);
}

/** AST accessors that resolve only checked-in sources, never application imports. */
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
  /** Finds possible string values from literals, types and local declarations. */
  values: _values,
  /** Finds the enclosing named operation for diagnostic evidence. */
  symbol: _symbol,
  /** Builds a classified site using the defining source's real position. */
  site: _site,
  /** Finds a call's method, including a named import alias. */
  method: _method,
  /** Finds the exported name of a named import. */
  importedName: _importedName,
  /** Stable site identity, excluding source line and column. */
  key: _key,
};
