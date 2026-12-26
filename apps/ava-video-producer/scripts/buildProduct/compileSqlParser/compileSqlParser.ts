import fs from "node:fs/promises";
import path from "node:path";
import { type NodePath, transformAsync, types } from "@babel/core";
import type { OnLoadArgs, OnLoadResult } from "esbuild";

/** The keyword an object property names, for identifier or string keys. */
function _getPropertyKeyName(
  property: types.ObjectExpression["properties"][number],
): string | undefined {
  if (!types.isObjectProperty(property)) {
    return undefined;
  }
  return types.isIdentifier(property.key)
    ? property.key.name
    : types.isStringLiteral(property.key)
      ? property.key.value
      : undefined;
}

function _isTrueKeywordProperty(
  property: types.ObjectExpression["properties"][number],
): boolean {
  const name = _getPropertyKeyName(property);
  return (
    types.isObjectProperty(property) &&
    !property.computed &&
    name !== undefined &&
    /^[A-Z][A-Z0-9_-]*$/.test(name) &&
    (types.isBooleanLiteral(property.value, { value: true }) ||
      (types.isUnaryExpression(property.value, { operator: "!" }) &&
        types.isNumericLiteral(property.value.argument, { value: 0 })))
  );
}

function _normalizeSqlKeywordSet(
  objectPath: NodePath<types.ObjectExpression>,
): void {
  const properties = objectPath.node.properties;
  // The parser's reserved-word sets contain repeated true entries.
  // Normalize only these pure sets, preserving other object semantics.
  if (!properties.every(_isTrueKeywordProperty)) {
    return;
  }
  const keywords = new Set<string | undefined>();
  objectPath.node.properties = properties.filter((property) => {
    const keyword = _getPropertyKeyName(property);
    if (keywords.has(keyword)) {
      return false;
    }
    keywords.add(keyword);
    return true;
  });
}

/** One version of the parser's source and the bytes it compiled to. */
type CompiledParser = { source: string; contents: Promise<Uint8Array> };

/** The last parser this process compiled, reused by every later rebuild. */
let latestParser: CompiledParser | undefined;

async function _compileParserSource({
  file,
  source,
}: Readonly<{ file: string; source: string }>): Promise<Uint8Array> {
  const compiled = await transformAsync(source, {
    filename: file,
    configFile: false,
    babelrc: false,
    compact: true,
    plugins: [
      () => {
        return { visitor: { ObjectExpression: _normalizeSqlKeywordSet } };
      },
    ],
  });
  return new TextEncoder().encode(compiled?.code ?? "");
}

/**
 * Loads the `node-sql-parser` entry file with its repeated reserved-word
 * entries removed, so the bundle carries each keyword once. A watched build
 * gets the same compiled bytes again until the file changes.
 *
 * Used by the product build's load hook for that one dependency file.
 */
export async function compileSqlParser(
  args: Readonly<OnLoadArgs>,
): Promise<OnLoadResult> {
  const source = await fs.readFile(args.path, "utf8");
  // Babel needs about 1 GB of heap for this one multi-megabyte file, on top
  // of everything a watching process already holds. Do not repeat that on
  // every product edit.
  if (latestParser?.source !== source) {
    latestParser = {
      source,
      contents: _compileParserSource({ file: args.path, source }),
    };
  }
  return {
    contents: await latestParser.contents,
    loader: "js",
    resolveDir: path.dirname(args.path),
  };
}
