import { relative } from "node:path";
import ts from "typescript";
import { AccessTables } from "$/sync/AccessTables.ts";
import { CoverageSyntax } from "$/sync/CoverageSyntax.ts";
import type {
  CallSite,
  CoverageContext,
} from "$/sync/CoverageSource/CoverageSource.types.ts";

const { name: _name } = CoverageSyntax;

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

function _site({
  context,
  node,
  data,
}: {
  context: Readonly<CoverageContext>;
  node: ts.Node;
  data: Readonly<
    Omit<CallSite, "file" | "symbol" | "owner"> &
      Partial<Pick<CallSite, "symbol" | "owner">>
  >;
}): CallSite {
  const source = node.getSourceFile();
  const file = relative(context.root, source.fileName);
  const position = source.getLineAndCharacterOfPosition(node.getStart(source));
  const site: CallSite = {
    file,
    symbol: _symbol(node),
    owner: /Chat|\/chat\/|privacy/.test(file)
      ? "chat"
      : (file.split("/").at(-2) ?? "application"),
    line: position.line + 1,
    column: position.character + 1,
    ...data,
  };
  const command =
    site.kind === "mutation"
      ? AccessTables.getCommandFromCallSite(site)
      : undefined;
  return command ? { ...site, command } : site;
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

/** Builds site evidence and its stable comparison key. */
export const CoverageIdentity = {
  /** Finds the enclosing named operation for diagnostic evidence. */
  symbol: _symbol,
  /** Builds a classified site using the defining source's real position. */
  site: _site,
  /** Stable site identity, excluding source line and column. */
  key: _key,
};
