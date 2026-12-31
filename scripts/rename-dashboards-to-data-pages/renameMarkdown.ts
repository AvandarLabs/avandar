// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { renameSql } from "./renameSql.ts";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { renameTypeScript } from "./renameTypeScript.ts";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { RenameWords } from "./RenameWords/RenameWords.ts";

/** A block of code with its language, or a name between backticks. */
const CODE_REGEX = /(```(\w*)\n[\s\S]*?```)|(`[^`\n]+`)/gu;

function _renameCodeBlock(
  options: Readonly<{ block: string; language: string }>,
): string {
  const { block, language } = options;
  const start = block.indexOf("\n") + 1;
  const end = block.lastIndexOf("```");
  const code = block.slice(start, end);
  const renamed = ["ts", "tsx", "typescript"].includes(language)
    ? renameTypeScript({ fileName: "example.tsx", source: code })
    : language === "sql"
      ? renameSql(code)
      : RenameWords.renameNamesInSentence(code);
  return block.slice(0, start) + renamed + block.slice(end);
}

/**
 * Renames the names in a living document. The word "dashboard" in a sentence
 * stays, because it is what people see in the app.
 */
export function renameMarkdown(source: string): string {
  let lastEnd = 0;
  const parts: string[] = [];
  Array.from(source.matchAll(CODE_REGEX)).forEach((match) => {
    const [text, block, language] = match;
    parts.push(
      RenameWords.renameNamesInSentence(source.slice(lastEnd, match.index)),
    );
    parts.push(
      block === undefined
        ? RenameWords.renameComment(text)
        : _renameCodeBlock({ block, language: language ?? "" }),
    );
    lastEnd = match.index + text.length;
  });
  parts.push(RenameWords.renameNamesInSentence(source.slice(lastEnd)));
  return parts.join("");
}
