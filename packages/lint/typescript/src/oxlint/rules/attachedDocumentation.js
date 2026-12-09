const NEWLINE = /\r\n|[\n\r\u2028\u2029]/;
const BLANK_LINE =
  /(?:\r\n|[\n\r\u2028\u2029])[^\S\r\n\u2028\u2029]*?(?:\r\n|(?<!\r)\n|[\r\u2028\u2029])/;
const DIRECTIVE =
  /^\s*[*#@]?\s*(?:(?:oxlint|eslint)(?:-\w+|\s*[:{])|(?:prettier|biome)-\w+|(?:istanbul|c8|v8)\s+ignore\b|vitest-environment\b|webpack\w+\s*:|vite-ignore\b|ts-(?:ignore|expect-error|nocheck|check)\b|globals?\s+\S+|source(?:Mapping)?URL\s*=)/;
const LEGAL_NOTICE =
  /^!|^[\s*]*(?:copyright\b|SPDX-)|^\s*\*?\s*@(?:license|preserve)\b/im;
const FILE_DOC = /^[\s*]*@file(?:overview)?\b/i;

/**
 * Identifies legal notices and tool directives that do not document a local
 * declaration. Use it when classifying documentation and file headers.
 */
export function isToolOrLegalComment(comment) {
  return DIRECTIVE.test(comment.value) || LEGAL_NOTICE.test(comment.value);
}

/** Checks whether whitespace between tokens contains a blank line. */
export function hasBlankLineBetween(sourceCode, previous, following) {
  return BLANK_LINE.test(
    sourceCode.text.slice(previous.range[1], following.range[0]),
  );
}

/** Identifies a comment that starts on a line of its own. */
export function startsOnOwnLine(sourceCode, comment) {
  const previousToken = sourceCode.getTokenBefore(comment, {
    includeComments: true,
  });
  return !previousToken || previousToken.loc.end.line < comment.loc.start.line;
}

function _isDocumentation(comment) {
  if (comment.type !== "Block" || !comment.value.startsWith("*")) {
    return false;
  }
  return (
    !FILE_DOC.test(comment.value) &&
    !isToolOrLegalComment(comment) &&
    comment.value.replace(/^[\s*]+/gm, "").trim().length > 0
  );
}

/**
 * Finds a nonempty JSDoc at a declaration or member. Tool directives may
 * intervene without stealing the documentation. A blank line or a trailing
 * comment on the previous statement breaks attachment.
 */
export function getAttachedDocumentation(sourceCode, node) {
  const comments = sourceCode.getCommentsBefore(node);
  let following = node;
  // oxlint-disable-next-line avandar/collection-loops -- Needs early exit
  for (const comment of comments.toReversed()) {
    const gap = sourceCode.text.slice(comment.range[1], following.range[0]);
    if (hasBlankLineBetween(sourceCode, comment, following)) {
      return undefined;
    }
    if (_isDocumentation(comment)) {
      return !NEWLINE.test(gap) || startsOnOwnLine(sourceCode, comment)
        ? comment
        : undefined;
    }
    if (!DIRECTIVE.test(comment.value)) {
      return undefined;
    }
    following = comment;
  }
  return undefined;
}
