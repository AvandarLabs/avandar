import { canonicalBlockComments } from "./rules/canonical-block-comments.js";
import { noCommentEmDash } from "./rules/no-comment-em-dash.js";
import { noTailwindDirectives } from "./rules/no-tailwind-directives.js";
import { requireDisableReason } from "./rules/require-disable-reason.js";

/**
 * Stylelint plugins for Avandar CSS conventions.
 * For example, register these plugins and enable
 * `avandar/canonical-block-comments` to normalize eligible standalone CSS
 * block comments, or `avandar/require-disable-reason` to require a reason on
 * every `avandar/*` disable.
 */
const plugins = [
  canonicalBlockComments,
  noCommentEmDash,
  noTailwindDirectives,
  requireDisableReason,
];
export default plugins;
