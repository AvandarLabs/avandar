import {
  hasBlankLineBetween,
  isToolOrLegalComment,
  startsOnOwnLine,
} from "./attachedDocumentation.js";

const SAME_LINE_DIRECTIVE = /^[\s*]*(?:oxlint|eslint)-disable-line\b/;
const NEXT_LINE_DIRECTIVE = new RegExp(
  [
    String.raw`^[\s*/]*(?:(?:oxlint|eslint)-disable-next-line\b`,
    String.raw`|@ts-(?:expect-error|ignore)\b)`,
  ].join(""),
);
const REGION_DIRECTIVE = new RegExp(
  [
    String.raw`^[\s*]*(?:(?:oxlint|eslint)-(?:disable|enable)(?![\w-])`,
    String.raw`|(?:istanbul|c8|v8)\s+ignore\s+(?:start|stop)\b`,
    String.raw`|biome-ignore-(?:start|end)\b)`,
  ].join(""),
);
const NEXT_NODE_DIRECTIVE = new RegExp(
  [
    String.raw`^[\s*]*(?:prettier-ignore|oxfmt-ignore|biome-ignore(?!-)`,
    String.raw`|(?:istanbul|c8|v8)\s+ignore\s+(?:next|if|else))\b`,
  ].join(""),
);
const FILE_PRAGMA = new RegExp(
  [
    String.raw`^[\s*]*@(?:file(?:overview)?|jsx\w*|format|prettier|flow`,
    String.raw`|noflow|module|packageDocumentation)\b`,
  ].join(""),
  "i",
);
const TRIPLE_SLASH = /^\/\s*<(?:reference|amd-)/;

/** Returns the line a line-scoped directive applies to, if it is one. */
function _getTargetLine(comment) {
  if (SAME_LINE_DIRECTIVE.test(comment.value)) {
    return comment.loc.start.line;
  }
  return NEXT_LINE_DIRECTIVE.test(comment.value)
    ? comment.loc.end.line + 1
    : undefined;
}

/**
 * Tells whether a comment belongs where it is rather than to the statement
 * below it: a legal notice, a file pragma or overview, or a directive that
 * covers a region or the whole file. Directives for the next line or node
 * belong to the statement.
 */
function _isPinnedComment(comment) {
  return (
    comment.type === "Shebang" ||
    (comment.type === "Line" && TRIPLE_SLASH.test(comment.value)) ||
    FILE_PRAGMA.test(comment.value) ||
    (isToolOrLegalComment(comment) &&
      _getTargetLine(comment) === undefined &&
      !NEXT_NODE_DIRECTIVE.test(comment.value))
  );
}

/**
 * Returns where an alias for `statement` goes: above the comments attached
 * to it, so JSDoc and line directives stay with the statement. Attachment
 * stops at a blank line, a trailing comment and a pinned comment. Returns
 * `undefined` when a line directive on the line above targets that spot,
 * since the alias would take its place.
 */
export function getInsertionAnchor({ sourceCode, statement }) {
  const comments = sourceCode.getCommentsBefore(statement);
  const candidates = [...comments, statement];
  const breakIndex = comments.findLastIndex((comment, index) => {
    return (
      hasBlankLineBetween(sourceCode, comment, candidates[index + 1]) ||
      !startsOnOwnLine(sourceCode, comment) ||
      _isPinnedComment(comment)
    );
  });
  const anchor = candidates[breakIndex + 1];
  const previous = sourceCode.getTokenBefore(anchor, { includeComments: true });
  return previous &&
    ["Line", "Block"].includes(previous.type) &&
    _getTargetLine(previous) === anchor.loc.start.line
    ? undefined
    : anchor;
}

/**
 * Tells whether moving `node` up to `anchor` would change what a directive
 * covers. A directive outside `node` that targets one of its lines may mean
 * `node` or the code beside it. A region directive inside `node`, or between
 * `anchor` and `node`, would cover different code after the move. Inside
 * `node`, a line directive that targets its last line or a later one may
 * mean the code after it.
 * A next-node directive immediately before `node` may target it.
 */
export function hasAmbiguousDirective({ sourceCode, node, anchor }) {
  const hasLeadingNodeDirective = sourceCode
    .getCommentsBefore(node)
    .some((comment) => {
      return NEXT_NODE_DIRECTIVE.test(comment.value);
    });
  return (
    hasLeadingNodeDirective ||
    sourceCode.getAllComments().some((comment) => {
      const isInside =
        comment.range[0] >= node.range[0] && comment.range[1] <= node.range[1];
      const isPassed =
        comment.range[0] >= anchor.range[0] &&
        comment.range[1] <= node.range[0];
      if ((isInside || isPassed) && REGION_DIRECTIVE.test(comment.value)) {
        return true;
      }
      const line = _getTargetLine(comment);
      if (line === undefined) {
        return false;
      }
      return isInside
        ? line >= node.loc.end.line
        : line >= node.loc.start.line && line <= node.loc.end.line;
    })
  );
}
