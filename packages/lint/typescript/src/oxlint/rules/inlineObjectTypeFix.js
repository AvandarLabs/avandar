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
 * Builds the text to insert before `anchor`. On a line of its own the alias
 * takes the anchor's indentation and a blank line separates them.
 */
function _buildInsertion({ sourceCode, anchor, declaration, indent }) {
  const text = sourceCode.text;
  const isLineStart = /^[ \t]*$/.test(
    text.slice(
      _getLineStart({ text, offset: anchor.range[0] }),
      anchor.range[0],
    ),
  );
  const newline = LINE_BREAK.exec(text)?.[0] ?? "\n";
  return isLineStart
    ? `${declaration}${newline}${newline}${indent}`
    : `${declaration} `;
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
    hasAmbiguousDirective({ sourceCode, node }) ||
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
  const declaration = `type ${site.alias}${declared} = ${literal};`;
  const insertion = _buildInsertion({
    sourceCode,
    anchor,
    declaration,
    indent,
  });
  return {
    alias: site.alias,
    fix: (fixer) => {
      return [
        fixer.insertTextBefore(anchor, insertion),
        fixer.replaceText(node, `${site.alias}${passed}`),
      ];
    },
  };
}

/**
 * Builds the `--fix` edit for each reported literal that can be extracted
 * safely. An edit moves the literal into a type alias named by the
 * convention and puts the alias directly above the declaration, in the same
 * scope. When two literals would get the same alias name, neither gets an
 * edit, since telling them apart takes a naming choice. A literal without
 * an edit keeps only the diagnostic's guidance.
 */
export function getInlineObjectTypeFixes(context, nodes) {
  const plans = nodes.map((node) => {
    return { node, plan: _createPlan({ context, node }) };
  });
  const aliasCounts = plans.reduce((counts, { plan }) => {
    return plan
      ? counts.set(plan.alias, (counts.get(plan.alias) ?? 0) + 1)
      : counts;
  }, new Map());
  return new Map(
    plans
      .filter(({ plan }) => {
        return plan && aliasCounts.get(plan.alias) === 1;
      })
      .map(({ node, plan }) => {
        return [node, plan.fix];
      }),
  );
}
