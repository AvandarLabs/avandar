import ts from "typescript";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { RenameTypeScriptPredicates } from "./RenameTypeScriptPredicates.ts";
// oxlint-disable-next-line import/extensions -- Node strip-types needs .ts
import { RenameWords } from "./RenameWords/RenameWords.ts";

type Edit = { start: number; end: number; text: string };

/** Written by the database's own tool, so every name in it is a value. */
const DATABASE_TYPES_PATH = "shared/types/database.types.ts";

/** In text here, the assistant reads the name of the tool, so it stays. */
const SERVER_CHAT_PATH = "supabase/functions/chat/PostChatMessages/";
const SERVER_CHAT_TOOL_REGEX = /(?<!(?<!\\)[\w$])addDashboardBlock(?![\w$])/gu;

/** An escape such as `\n` or `\b` is not part of the name after it. */
function _renameBetweenEscapes(
  options: Readonly<{ text: string; rename: (part: string) => string }>,
): string {
  const { rename, text } = options;
  return text
    .split(/(\\[A-Za-z])/u)
    .map((part) => {
      return /^\\[A-Za-z]$/u.test(part) ? part : rename(part);
    })
    .join("");
}

/** A call of the tool written as JSON, and the key of its argument in it. */
const TOOL_CALL_REGEX = /add_dashboard_block|\\*"summary\\*"\s*:/u;
const TOOL_KEY_REGEX = /(\\*"dashboard\\*"\s*:)/u;

/**
 * Renames a string. `whole` is all of it, when `text` is one part of a
 * template.
 */
function _renameString(
  options: Readonly<{ text: string; whole?: string }>,
): string {
  const { text, whole = text } = options;
  if (TOOL_CALL_REGEX.test(whole) && TOOL_KEY_REGEX.test(text)) {
    return text
      .split(TOOL_KEY_REGEX)
      .map((part, index) => {
        return index % 2 === 1 ? part : _renameString({ text: part });
      })
      .join("");
  }
  const withTables = RenameWords.renameTables(text);
  if (/\s|\\n/u.test(text.trim())) {
    return _renameBetweenEscapes({
      text: withTables,
      rename: RenameWords.renameNamesInSentence,
    });
  }
  return /^(?:Dashboards?|DASHBOARDS)$/u.test(text)
    ? text
    : RenameWords.renameValue(withTables);
}

/** A pattern often looks for the word people type, so that word stays. */
function _renamePattern(text: string): string {
  const end = text.lastIndexOf("/");
  return (
    _renameBetweenEscapes({
      text: text.slice(0, end),
      rename: (part) => {
        return part.split("$").map(RenameWords.renameNamesInSentence).join("$");
      },
    }) + text.slice(end)
  );
}

type RenameContext = {
  file: ts.SourceFile;
  fileName: string;
  source: string;
  edits: Edit[];
};

type RecordEditOptions = {
  ctx: RenameContext;
  start: number;
  end: number;
  rename: (text: string) => string;
  isText?: boolean;
};

function _recordEdit(options: Readonly<RecordEditOptions>): void {
  const { ctx, end, isText, rename, start } = options;
  const before = ctx.source.slice(start, end);
  const text =
    isText && ctx.fileName.startsWith(SERVER_CHAT_PATH)
      ? rename(before.replace(SERVER_CHAT_TOOL_REGEX, "\u0001")).replaceAll(
          "\u0001",
          "addDashboardBlock",
        )
      : rename(before);
  if (text !== before) {
    ctx.edits.push({ start, end, text });
  }
}

type CollectCommentsOptions = {
  node: ts.Node;
  file: ts.SourceFile;
  source: string;
  comments: Map<number, number>;
  screenTexts: ts.JsxText[];
};

/**
 * Walks every token, braces and bars included, because a comment may stand
 * before any of them.
 */
function _collectComments(options: Readonly<CollectCommentsOptions>): void {
  const { comments, file, node, screenTexts, source } = options;
  // Text on the screen holds no comments, whatever it looks like.
  if (ts.isJsxText(node)) {
    screenTexts.push(node);
    return;
  }
  [
    ...(ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []),
    ...(ts.getTrailingCommentRanges(source, node.getEnd()) ?? []),
  ].forEach(({ pos, end }) => {
    comments.set(pos, end);
  });
  node.getChildren(file).forEach((child) => {
    // What looks like a comment inside a doc comment is a part of it.
    if (!ts.isJSDoc(child)) {
      _collectComments({ node: child, file, source, comments, screenTexts });
    }
  });
}

function _visitStringLiteralNode(
  options: Readonly<{
    ctx: RenameContext;
    node: ts.StringLiteral | ts.NoSubstitutionTemplateLiteral;
  }>,
): void {
  const { ctx, node } = options;
  const isPath = RenameTypeScriptPredicates.isImportPath(node);
  _recordEdit({
    ctx,
    start: node.getStart(ctx.file) + 1,
    end: node.getEnd() - 1,
    isText: true,
    rename: (text) => {
      return isPath
        ? RenameWords.renamePath(text)
        : text === "Dashboard" && RenameTypeScriptPredicates.isModelName(node)
          ? "DataPage"
          : _renameString({ text });
    },
  });
}

function _visitLeafNode(
  options: Readonly<{
    ctx: RenameContext;
    node: ts.Node;
    isTranslated: boolean;
  }>,
): void {
  const { ctx, isTranslated, node } = options;
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
    const context =
      ctx.fileName === DATABASE_TYPES_PATH ||
      (ts.isIdentifier(node) &&
        RenameTypeScriptPredicates.isValueKey({
          node,
          fileName: ctx.fileName,
        }))
        ? "value"
        : "code";
    _recordEdit({
      ctx,
      start: node.getStart(ctx.file),
      end: node.getEnd(),
      rename: (text) => {
        return RenameWords.renameWords({ text, context });
      },
    });
  } else if (
    (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
    !isTranslated &&
    !RenameTypeScriptPredicates.isShownWord(node)
  ) {
    _visitStringLiteralNode({ ctx, node });
  }
}

function _visitNode(
  options: Readonly<{
    ctx: RenameContext;
    node: ts.Node;
    isTranslated: boolean;
  }>,
): void {
  const { ctx, isTranslated, node } = options;
  if (RenameTypeScriptPredicates.isToolParameter(node)) {
    return;
  }
  _visitLeafNode({ ctx, node, isTranslated });
  if (
    !isTranslated &&
    (ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node))
  ) {
    const template = ts.isTemplateHead(node) ? node.parent : node.parent.parent;
    _recordEdit({
      ctx,
      start: node.getStart(ctx.file),
      end: node.getEnd(),
      isText: true,
      rename: (text) => {
        return _renameString({ text, whole: template.getText(ctx.file) });
      },
    });
  } else if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
    _recordEdit({
      ctx,
      start: node.getStart(ctx.file),
      end: node.getEnd(),
      rename: _renamePattern,
    });
  }
  const isChildTranslated =
    isTranslated || RenameTypeScriptPredicates.isLinguiNode(node);
  ts.forEachChild(node, (child) => {
    _visitNode({ ctx, node: child, isTranslated: isChildTranslated });
  });
}

/** Renames the code, stored values and comments of one TypeScript file. */
export function renameTypeScript(
  options: Readonly<{ fileName: string; source: string }>,
): string {
  const { fileName, source } = options;
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const ctx: RenameContext = { file, fileName, source, edits: [] };
  const comments = new Map<number, number>();
  const screenTexts: ts.JsxText[] = [];

  _visitNode({ ctx, node: file, isTranslated: false });
  _collectComments({ node: file, file, source, comments, screenTexts });
  comments.forEach((end, start) => {
    const isOnScreen = screenTexts.some((node) => {
      return start >= node.pos && start < node.end;
    });
    if (!isOnScreen) {
      _recordEdit({
        ctx,
        start,
        end,
        isText: true,
        rename: RenameWords.renameComment,
      });
    }
  });
  return ctx.edits
    .toSorted((a, b) => {
      return b.start - a.start;
    })
    .reduce((text, edit) => {
      return text.slice(0, edit.start) + edit.text + text.slice(edit.end);
    }, source);
}
