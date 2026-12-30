// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import {
  renameComment,
  renameNamesInSentence,
  renameTables,
  renameValue,
  renameWords,
} from "./renameWords.ts";

/** Comments, quoted names and quoted values, in the order they appear. */
const SQL_PARTS_REGEX =
  /(\/\*[\s\S]*?\*\/|--[^\n]*)|("(?:[^"]|"")*")|('(?:[^']|'')*')/gu;

/**
 * Renames one SQL file. A function body between `$$` is code like the rest.
 * A quoted name with spaces is the name of a rule. A quoted value with spaces
 * is a message people may read, so the word "dashboard" in it stays.
 */
export function renameSql(source: string): string {
  let lastEnd = 0;
  const parts: string[] = [];
  Array.from(source.matchAll(SQL_PARTS_REGEX)).forEach((match) => {
    const [text, comment, quotedName] = match;
    parts.push(renameWords(source.slice(lastEnd, match.index), "value"));
    if (
      comment !== undefined ||
      (quotedName !== undefined && /\s/u.test(text))
    ) {
      parts.push(renameComment(text));
    } else if (/\s/u.test(text) && !/[{"]/u.test(text)) {
      parts.push(renameNamesInSentence(renameTables(text)));
    } else {
      parts.push(renameValue(text));
    }
    lastEnd = match.index + text.length;
  });
  parts.push(renameWords(source.slice(lastEnd), "value"));
  return parts.join("");
}
