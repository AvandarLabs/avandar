import { dirname, join, resolve } from "node:path";
import { isDefined } from "@avandar/utils";
import ts from "typescript";
import { CoverageSyntax } from "$/sync/CoverageSyntax.ts";
import type { CoverageContext } from "$/sync/CoverageSource/CoverageSource.types.ts";

const { name: _name, property: _property, unwrap: _unwrap } = CoverageSyntax;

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
    .find(isDefined);
}

function _declarations({
  context,
  node,
}: {
  context: Readonly<CoverageContext>;
  node: ts.Node;
}): ts.Declaration[] {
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

function _argumentProperty({
  context,
  node,
  name,
}: {
  context: Readonly<CoverageContext>;
  node: ts.Expression | undefined;
  name: string;
}): ts.Expression | undefined {
  if (!node) {
    return undefined;
  }
  const value = _property({ node: _unwrap(node), name });
  if (value || !ts.isIdentifier(node)) {
    return value;
  }
  const declaration = _declarations({ context, node })[0];
  return declaration && ts.isVariableDeclaration(declaration)
    ? _property({ node: declaration.initializer, name })
    : undefined;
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
    ? _declarations({ context, node: key })[0]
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

/** Resolves imports, declarations and member names for CoverageSource. */
export const CoverageSourceLookup = {
  /** Finds local or imported declarations in the source set. */
  declarations: _declarations,
  /** Reads an option from a direct object or a local variable. */
  argumentProperty: _argumentProperty,
  /** Reads a static member name from a property or index access. */
  memberName: _memberName,
};
