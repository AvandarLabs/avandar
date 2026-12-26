import { basename } from "node:path";

const IDENTIFIER_PATTERN: RegExp = /^[A-Za-z_$][\w$]*$/;
const RESERVED_WORDS: ReadonlySet<string> = new Set(
  (
    "arguments await break case catch class const continue debugger default " +
    "delete do else enum eval export extends false finally for function if " +
    "implements import in instanceof interface let new null package private " +
    "protected public return static super switch this throw true try typeof " +
    "var void while with yield"
  ).split(" "),
);

/**
 * Makes the helper-order witness that `createNativeSeedFromSource` appends to
 * a coverage seed: a helper declared below an export that uses it. When the
 * source leaves the file's name free, that name becomes an export, so
 * `avandar/helper-declaration-order` always runs in the file: the file header
 * witness exports a name that is the whole file name, and this witness
 * exports one cut at the first dot, as in `reviewed.test.ts`. Otherwise the
 * witness adds a second export, so the rule reports it only when the source
 * exports its own name. A file name that is not an identifier gets a
 * recovery instead.
 */
export function makeHelperOrderWitnessFromSource({
  path,
  source,
}: Readonly<{ path: string; source: string }>): {
  seed?: string;
  recovery?: string;
} {
  const stem = basename(path).split(".")[0] ?? "";
  if (!IDENTIFIER_PATTERN.test(stem) || RESERVED_WORDS.has(stem)) {
    return {
      recovery:
        "Run fallback review for helper order. This file's name is not a usable identifier, so no helper-order witness can export it.",
    };
  }
  const stemPattern = new RegExp(
    `(?<![\\w$])${stem.replaceAll("$", "\\$")}(?![\\w$])`,
  );
  // The seed's marker substitution renames every `avandar` and `Avandar`, so
  // a stem holding either would no longer match the file name.
  const isStemFree = !stemPattern.test(source) && !/[aA]vandar/.test(stem);
  // The file header witness already exports a free name that is the whole
  // file name, so exporting it again here would be a duplicate export.
  const isHeaderExport =
    basename(path).replace(/(?:\.d)?\.[cm]?[jt]sx?$/, "") === stem;
  const witnessExportName =
    isStemFree && !isHeaderExport ? stem : "_avandarOrderUserSeed";
  return {
    seed: `\nexport function ${witnessExportName}() { return _avandarOrderHelperSeed(); }\nfunction _avandarOrderHelperSeed() { return 1; }\n`,
  };
}
