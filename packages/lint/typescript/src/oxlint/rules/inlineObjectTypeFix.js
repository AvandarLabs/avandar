import {
  getInsertionAnchor,
  hasAmbiguousDirective,
} from "./inlineObjectTypeComments.js";
import {
  getAliasTypeParameters,
  getInsertionScope,
} from "./inlineObjectTypeScope.js";
import { getInlineObjectTypeSite } from "./inlineObjectTypeSites.js";

const LINE_BREAK = /\r\n|[\n\r\u2028\u2029]/;

function _hasAliasCollision({ sourceCode, name }) {
  return sourceCode.scopeManager.scopes.some((scope) => {
    return (
      scope.set.has(name) ||
      scope.through.some((reference) => {
        return reference.identifier.name === name;
      })
    );
  });
}

function _getLineStart({ text, offset }) {
  const lineStarts = ["\n", "\r", "\u2028", "\u2029"].map((lineBreak) => {
    return text.lastIndexOf(lineBreak, offset - 1) + 1;
  });
  return Math.max(...lineStarts);
}

function _getLineIndent({ text, offset }) {
  const lineStart = _getLineStart({ text, offset });
  return /^[ \t]*/.exec(text.slice(lineStart))[0];
}

/**
 * Returns the literal's text with each continuation line moved from the
 * indentation of the line the literal starts on to `indent`. When a string
 * or template spans lines, reindenting would change its text, so the
 * literal keeps its text as written.
 */
function _getReindentedText({ sourceCode, node, indent }) {
  const text = sourceCode.getText(node);
  const hasMultilineToken = sourceCode.getTokens(node).some((token) => {
    return token.loc.start.line !== token.loc.end.line;
  });
  const baseIndent = _getLineIndent({
    text: sourceCode.text,
    offset: node.range[0],
  });
  if (hasMultilineToken || baseIndent === indent) {
    return text;
  }
  const [firstLine, ...rest] = text.split(new RegExp(`(${LINE_BREAK.source})`));
  return [
    firstLine,
    ...rest.map((part, index) => {
      return index % 2 === 1 && part.startsWith(baseIndent)
        ? `${indent}${part.slice(baseIndent.length)}`
        : part;
    }),
  ].join("");
}

function _buildTypeParameterList({ sourceCode, typeParameters }) {
  if (!typeParameters.length) {
    return { declared: "", passed: "" };
  }
  // A type alias cannot take `const`, and every use passes each argument, so
  // only the name and constraint carry over.
  const declared = typeParameters.map((typeParameter) => {
    const name = typeParameter.name.name;
    return typeParameter.constraint
      ? `${name} extends ${sourceCode.getText(typeParameter.constraint)}`
      : name;
  });
  const passed = typeParameters.map((typeParameter) => {
    return typeParameter.name.name;
  });
  return {
    declared: `<${declared.join(", ")}>`,
    passed: `<${passed.join(", ")}>`,
  };
}

/**
 * Builds the text to insert before `anchor`. On a line of their own the
 * aliases take the anchor's indentation, and blank lines separate them.
 */
function _buildInsertion({ sourceCode, anchor, declarations, indent }) {
  const text = sourceCode.text;
  const isLineStart = /^[ \t]*$/.test(
    text.slice(
      _getLineStart({ text, offset: anchor.range[0] }),
      anchor.range[0],
    ),
  );
  const newline = LINE_BREAK.exec(text)?.[0] ?? "\n";
  const separator = isLineStart ? `${newline}${newline}${indent}` : " ";
  return `${declarations.join(separator)}${separator}`;
}

/** Plans one literal's extraction, or returns `undefined` when unsafe. */
function _createPlan({ context, node }) {
  const sourceCode = context.sourceCode;
  const site = getInlineObjectTypeSite(context, node);
  const insertionScope =
    site && getInsertionScope({ sourceCode, node, statement: site.statement });
  const typeParameters =
    insertionScope &&
    getAliasTypeParameters({ sourceCode, node, insertionScope });
  const anchor =
    typeParameters &&
    getInsertionAnchor({ sourceCode, statement: site.statement });
  if (
    !anchor ||
    hasAmbiguousDirective({ sourceCode, node, anchor }) ||
    _hasAliasCollision({ sourceCode, name: site.alias })
  ) {
    return undefined;
  }
  const indent = _getLineIndent({
    text: sourceCode.text,
    offset: anchor.range[0],
  });
  const { declared, passed } = _buildTypeParameterList({
    sourceCode,
    typeParameters,
  });
  const literal = _getReindentedText({ sourceCode, node, indent });
  return {
    node,
    anchor,
    indent,
    alias: site.alias,
    declaration: `type ${site.alias}${declared} = ${literal};`,
    replacement: `${site.alias}${passed}`,
  };
}

/**
 * Builds one edit for every plan that inserts at the same anchor. Oxlint
 * skips an edit that overlaps one it has applied, so separate edits would
 * take one `--fix` pass per alias.
 */
function _createGroupFix({ sourceCode, group }) {
  const [{ anchor, indent }] = group;
  const insertion = _buildInsertion({
    sourceCode,
    anchor,
    declarations: group.map(({ declaration }) => {
      return declaration;
    }),
    indent,
  });
  return (fixer) => {
    return [
      fixer.insertTextBefore(anchor, insertion),
      ...group.map(({ node, replacement }) => {
        return fixer.replaceText(node, replacement);
      }),
    ];
  };
}

/**
 * Builds the `--fix` edit for each reported literal that can be extracted
 * safely. An edit moves the literal into a type alias named by the
 * convention and puts the alias directly above the declaration, in the same
 * scope. Literals whose aliases go above the same declaration share one
 * edit, so each of their reports carries all of them. When two literals
 * would get the same alias name, neither gets an edit, since telling them
 * apart takes a naming choice. A literal without an edit keeps only the
 * diagnostic's guidance.
 */
export function getInlineObjectTypeFixes(context, nodes) {
  const plans = nodes
    .map((node) => {
      return _createPlan({ context, node });
    })
    .filter(Boolean);
  const aliasCounts = plans.reduce((counts, { alias }) => {
    return counts.set(alias, (counts.get(alias) ?? 0) + 1);
  }, new Map());
  const groups = plans
    .filter(({ alias }) => {
      return aliasCounts.get(alias) === 1;
    })
    .reduce((byAnchor, plan) => {
      const offset = plan.anchor.range[0];
      return byAnchor.set(offset, [...(byAnchor.get(offset) ?? []), plan]);
    }, new Map());
  return new Map(
    [...groups.values()].flatMap((group) => {
      const fix = _createGroupFix({ sourceCode: context.sourceCode, group });
      return group.map(({ node }) => {
        return [node, fix];
      });
    }),
  );
}
