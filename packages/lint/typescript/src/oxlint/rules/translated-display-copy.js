import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { isTranslationChoiceAttribute, isTranslationElement } from "./linguiBindings.js";
import { getValueImportFromIdentifier } from "./valueImports.js";

const RULE_ID = "avlint-ts-035";
const RULE_PAGE_PATH = "packages/lint/docs/rules/translated-display-copy.md";
const JSX_FILENAME = /\.[jt]sx$/;
const DISPLAY_PROPS = new Set(["label", "placeholder", "title", "aria-label", "aria-description", "alt"]);
const TECHNICAL_ELEMENTS = new Set(["code", "pre", "style", "script"]);
const NOTIFY_APIS = new Set(["notifySuccess", "notifyWarning", "notifyError"]);
const URL_TOKEN = /^(?:[a-z][a-z\d+.-]*:\/\/\S*|(?:https?|ftp|mailto|tel|sms|data|urn):\S*|www\.\S+)$/i;
const EMAIL_TOKEN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

// Case-sensitive XHTML names whose characters are neither letters nor spaces.
// Only these need a classification substitute. Other named references contain
// a letter, or are unknown and remain literal text in JSX.
const JSX_NONLETTER_ENTITIES = new Set([
  "Dagger", "Prime", "acute", "amp", "and", "ang", "apos", "asymp", "bdquo",
  "brvbar", "bull", "cap", "cedil", "cent", "clubs", "cong", "copy", "crarr",
  "cup", "curren", "dArr", "dagger", "darr", "deg", "diams", "divide", "empty",
  "equiv", "euro", "exist", "forall", "frac12", "frac14", "frac34", "frasl",
  "ge", "gt", "hArr", "harr", "hearts", "hellip", "iexcl", "infin", "int",
  "iquest", "isin", "lArr", "lang", "laquo", "larr", "lceil", "ldquo", "le",
  "lfloor", "lowast", "loz", "lrm", "lsaquo", "lsquo", "lt", "macr", "mdash",
  "middot", "minus", "nabla", "ndash", "ne", "ni", "not", "notin", "nsub",
  "oline", "oplus", "or", "otimes", "para", "part", "permil", "perp", "plusmn",
  "pound", "prime", "prod", "prop", "quot", "rArr", "radic", "rang", "raquo",
  "rarr", "rceil", "rdquo", "reg", "rfloor", "rlm", "rsaquo", "rsquo", "sbquo",
  "sdot", "sect", "shy", "sim", "spades", "sub", "sube", "sum", "sup", "sup1",
  "sup2", "sup3", "supe", "there4", "tilde", "times", "trade", "uArr", "uarr",
  "uml", "weierp", "yen", "zwj", "zwnj",
]);
const JSX_SPACE_ENTITIES = new Set(["emsp", "ensp", "nbsp", "thinsp"]);

function _getLiteralString(node) {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked;
  }
  return undefined;
}

function _isDisplayText(value) {
  if (typeof value !== "string") {
    return false;
  }
  const text = value.trim();
  return /\p{L}/u.test(text) && !URL_TOKEN.test(text) && !EMAIL_TOKEN.test(text);
}

function _isJsxDisplayText(value) {
  // Preserve the letter, whitespace, URL and email predicates without
  // decoding every XHTML character. A nonletter, nonspace symbol is equivalent
  // to these named characters in all four predicates. Numeric references can
  // contain ASCII URL or email delimiters and need their exact code point.
  const classified = value.replace(
    /&(?:#(?:\d+|x[\da-fA-F]+)|[a-zA-Z][\da-zA-Z]*);/g,
    (entity) => {
      if (!entity.startsWith("&#")) {
        const name = entity.slice(1, -1);
        if (JSX_SPACE_ENTITIES.has(name)) {
          return " ";
        }
        return JSX_NONLETTER_ENTITIES.has(name) ? "·" : entity;
      }
      const isHex = entity.startsWith("&#x");
      const codePoint = Number.parseInt(
        entity.slice(isHex ? 3 : 2, -1), isHex ? 16 : 10,
      );
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    },
  );
  return _isDisplayText(classified);
}

function _hasTechnicalOrTranslatedOwner({ sourceCode, node }) {
  let current = node;
  let isMacroChild = true;
  while (current.parent) {
    const parent = current.parent;
    switch (parent.type) {
      case "JSXElement": {
        const openingElement = parent.openingElement;
        if (openingElement.name.type === "JSXIdentifier" && TECHNICAL_ELEMENTS.has(openingElement.name.name)) {
          return true;
        }
        if (isMacroChild &&
          isTranslationElement({ sourceCode, openingElement })) {
          return true;
        }
        break;
      }
      case "JSXAttribute":
        // Lingui extracts choice options, but preserves formatting element
        // attributes independently of the surrounding message.
        return isMacroChild &&
          isTranslationChoiceAttribute({ sourceCode, attribute: parent });
      case "JSXExpressionContainer":
        break;
      case "ConditionalExpression":
        if (parent.test === current) {
          return false;
        }
        isMacroChild = false;
        break;
      case "LogicalExpression":
      case "ArrayExpression":
      case "JSXFragment":
      case "TSAsExpression":
      case "TSTypeAssertion":
      case "TSNonNullExpression":
      case "TSSatisfiesExpression":
      case "ParenthesizedExpression":
        isMacroChild = false;
        break;
      default:
        return false;
    }
    current = parent;
  }
  return false;
}

function _getNotificationApi({ sourceCode, call }) {
  if (call.optional) {
    return undefined;
  }
  const callee = call.callee;
  if (callee.type === "Identifier") {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: callee,
    });
    return binding?.source === "@/utils/notifications/notify" && NOTIFY_APIS.has(binding.imported) ? binding.imported : undefined;
  }
  if (callee.type === "MemberExpression" && !callee.optional && !callee.computed && callee.object.type === "Identifier" && callee.property.type === "Identifier" && ["show", "update"].includes(callee.property.name)) {
    const binding = getValueImportFromIdentifier({
      sourceCode,
      identifier: callee.object,
    });
    return binding?.source === "@mantine/notifications" && binding.imported === "notifications" ? "notifications" : undefined;
  }
  return undefined;
}

function _staticKey(property) {
  if (property.type !== "Property" || property.computed) {
    return undefined;
  }
  if (property.key.type === "Identifier") {
    return property.key.name;
  }
  if (property.key.type === "Literal") {
    return String(property.key.value);
  }
  return undefined;
}

function _getObjectDisplayValues(object) {
  const keys = object.properties.map(_staticKey);
  if (keys.includes(undefined)) {
    return [];
  }
  return object.properties.flatMap((property, index) => {
    const key = keys[index];
    return (key === "title" || key === "message") && keys.indexOf(key) === keys.lastIndexOf(key) && property.kind === "init" && !property.method && !property.shorthand ? [property.value] : [];
  });
}

function _reportJsxText({ context, node }) {
  const { sourceCode } = context;
  if (
    !JSX_FILENAME.test(context.filename) || !_isJsxDisplayText(node.value) ||
    _hasTechnicalOrTranslatedOwner({ sourceCode, node })
  ) {
    return;
  }
  const text = sourceCode.getText(node);
  const start = node.range[0] + text.length - text.trimStart().length;
  const end = node.range[0] + text.trimEnd().length;
  context.report({
    loc: {
      start: sourceCode.getLocFromIndex(start),
      end: sourceCode.getLocFromIndex(end),
    },
    messageId: "copy",
  });
}

function _reportNotification({ context, node, reportLiteral }) {
  const [first, second] = node.arguments;
  if (first?.type !== "ObjectExpression" &&
    typeof _getLiteralString(first) !== "string") {
    return;
  }
  const api = _getNotificationApi({
    sourceCode: context.sourceCode,
    call: node,
  });
  if (!api) {
    return;
  }
  if (first?.type === "ObjectExpression") {
    _getObjectDisplayValues(first).forEach(reportLiteral);
  } else if (api !== "notifications") {
    reportLiteral(first);
    if (api === "notifyError" && typeof _getLiteralString(first) === "string") {
      reportLiteral(second);
    }
  }
}

/** Reports literal display text that needs Lingui translation. */
export const translatedDisplayCopy = {
  meta: {
    ...getRuleMetadataFromIdentity({ ruleId: RULE_ID, documentationPath: `https://github.com/AvandarLabs/avandar/blob/develop/${RULE_PAGE_PATH}` }),
    type: "suggestion",
    schema: [],
    messages: {
      copy: buildDiagnosticMessage({ ruleId: RULE_ID, requirement: "Translate display copy", fact: "This display position contains literal text", objective: "Use Trans or an extractable Lingui message", rulePagePath: RULE_PAGE_PATH }),
    },
  },
  /** Creates the visitors for display copy diagnostics. */
  createOnce: (context) => {
    const reportLiteral = (node) => {
      if (_isDisplayText(_getLiteralString(node))) {
        context.report({ node, messageId: "copy" });
      }
    };
    return {
      JSXText: (node) => {
        _reportJsxText({ context, node });
      },
      JSXAttribute: (node) => {
        if (JSX_FILENAME.test(context.filename) && node.name.type === "JSXIdentifier" && DISPLAY_PROPS.has(node.name.name)) {
          if (node.value?.type === "JSXExpressionContainer") {
            reportLiteral(node.value.expression);
          } else if (typeof node.value?.value === "string" &&
            _isJsxDisplayText(node.value.value)) {
            context.report({ node: node.value, messageId: "copy" });
          }
        }
      },
      JSXExpressionContainer: (node) => {
        if (JSX_FILENAME.test(context.filename) &&
          (node.parent.type === "JSXElement" ||
            node.parent.type === "JSXFragment") &&
          _isDisplayText(_getLiteralString(node.expression)) &&
          !_hasTechnicalOrTranslatedOwner({
            sourceCode: context.sourceCode, node,
          })) {
          context.report({ node: node.expression, messageId: "copy" });
        }
      },
      CallExpression: (node) => {
        _reportNotification({ context, node, reportLiteral });
      },
    };
  },
};
