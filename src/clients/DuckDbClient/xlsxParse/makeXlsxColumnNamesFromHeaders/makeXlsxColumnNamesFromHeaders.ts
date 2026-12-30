import { isNotEmpty } from "@avandar/utils";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";

function _hasSameNames({
  names,
  expected,
}: {
  names: readonly string[];
  expected: ReadonlySet<string>;
}): boolean {
  return (
    names.length === expected.size &&
    names.every((name) => {
      return expected.has(name);
    }) &&
    new Set(
      names.map((name) => {
        return name.toLowerCase();
      }),
    ).size === names.length
  );
}

/**
 * Names every column, keeping each header as written. A blank header becomes
 * `column_<position>`, and a repeated one gets a numbered suffix no other
 * header uses. DuckDB ignores case in column names, so this does too.
 */
function _makeUniqueNames(headers: readonly string[]): string[] {
  const reserved = new Set(
    headers.filter(isNotEmpty).map((header) => {
      return header.toLowerCase();
    }),
  );
  const used = new Set<string>();
  const nextSuffixes = new Map<string, number>();
  return headers.map((header, index) => {
    const base = header || `column_${index + 1}`;
    let suffix = nextSuffixes.get(base.toLowerCase()) ?? 2;
    let name = base;
    while (
      used.has(name.toLowerCase()) ||
      ((!header || name !== base) && reserved.has(name.toLowerCase()))
    ) {
      name = `${base}_${suffix++}`;
    }
    nextSuffixes.set(base.toLowerCase(), suffix);
    used.add(name.toLowerCase());
    return name;
  });
}

/**
 * Names columns using the legacy `__EMPTY` / `_1` convention: `__EMPTY` for a
 * blank header, then `_1`, `_2` for repeats. Case is ignored, matching DuckDB
 * identifiers.
 */
function _makeLegacyNames(headers: readonly string[]): string[] {
  const used = new Set<string>();
  const nextSuffixes = new Map<string, number>();
  return headers.map((header) => {
    const base = header || "__EMPTY";
    const key = base.toLowerCase();
    let suffix = nextSuffixes.get(key) ?? 1;
    let name = base;
    while (used.has(name.toLowerCase())) {
      name = `${base}_${suffix++}`;
    }
    nextSuffixes.set(key, suffix);
    used.add(name.toLowerCase());
    return name;
  });
}

/**
 * Turns a table's header texts into its column names.
 *
 * With `expectedOriginalNames`, the names must be the ones a saved dataset
 * already has, in any order. They are checked against the default naming
 * convention first, then against the legacy `__EMPTY` / `_1` convention.
 * Called only by `sniffXlsx`.
 *
 * @throws XlsxImportError `columns-changed` when neither matches.
 */
export function makeXlsxColumnNamesFromHeaders({
  headers,
  expectedOriginalNames,
}: {
  headers: readonly string[];
  expectedOriginalNames?: readonly string[];
}): string[] {
  const names = _makeUniqueNames(headers);
  if (!expectedOriginalNames) {
    return names;
  }
  const expected = new Set(expectedOriginalNames);
  const matching = [names, _makeLegacyNames(headers)].find((candidate) => {
    return (
      expected.size === expectedOriginalNames.length &&
      _hasSameNames({ names: candidate, expected })
    );
  });
  if (!matching) {
    throw new XlsxImportError({ code: "columns-changed" });
  }
  return matching;
}
