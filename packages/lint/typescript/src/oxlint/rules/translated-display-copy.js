import { buildDiagnosticMessage } from "@avandar/lint/diagnostics";
import { getRuleMetadataFromIdentity } from "@avandar/lint/metadata";
import { decodeEntity } from "html-entities";
import { isTranslationChoiceAttribute, isTranslationElement } from "./linguiBindings.js";
import { getValueImport } from "./valueImports.js";

const RULE_ID = "avlint-ts-035";
const RULE_PAGE_PATH = "packages/lint/docs/rules/translated-display-copy.md";
const JSX_FILENAME = /\.[jt]sx$/;
const DISPLAY_PROPS = new Set(["label", "placeholder", "title", "aria-label", "aria-description", "alt"]);
const TECHNICAL_ELEMENTS = new Set(["code", "pre", "style", "script"]);
const NOTIFY_APIS = new Set(["notifySuccess", "notifyWarning", "notifyError"]);
const URL_TOKEN = /^(?:[a-z][a-z\d+.-]*:\/\/\S*|(?:https?|ftp|mailto|tel|sms|data|urn):\S*|www\.\S+)$/i;
const EMAIL_TOKEN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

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
  // JSX uses semicolon-terminated XHTML names and literal numeric code points.
  // Decode once for classification while retaining the raw diagnostic range.
  const decoded = value.replace(
    /&(?:#(?:\d+|x[\da-fA-F]+)|[a-zA-Z][\da-zA-Z]*);/g,
    (entity) => {
      if (!entity.startsWith("&#")) {
        return decodeEntity(entity, { level: "html4" });
      }
      const hex = entity.startsWith("&#x");
      const codePoint = Number.parseInt(
        entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10,
      );
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
    },
  );
  return _isDisplayText(decoded);
}

function _hasTechnicalOrTranslatedOwner({ sourceCode, node }) {
  let current = node;
  let macroChild = true;
  while (current.parent) {
    const parent = current.parent;
    switch (parent.type) {
      case "JSXElement": {
        const openingElement = parent.openingElement;
        if (openingElement.name.type === "JSXIdentifier" && TECHNICAL_ELEMENTS.has(openingElement.name.name)) {
          return true;
        }
        if (macroChild &&
          isTranslationElement({ sourceCode, openingElement })) {
          return true;
        }
        break;
      }
      case "JSXAttribute":
        // Lingui extracts choice options, but preserves formatting element
        // attributes independently of the surrounding message.
        return macroChild &&
          isTranslationChoiceAttribute({ sourceCode, attribute: parent });
      case "JSXExpressionContainer":
        break;
      case "ConditionalExpression":
        if (parent.test === current) {
          return false;
        }
        macroChild = false;
        break;
      case "LogicalExpression":
      case "ArrayExpression":
      case "JSXFragment":
      case "TSAsExpression":
      case "TSTypeAssertion":
      case "TSNonNullExpression":
      case "TSSatisfiesExpression":
      case "ParenthesizedExpression":
        macroChild = false;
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
    const binding = getValueImport({ sourceCode, identifier: callee });
    return binding?.source === "@/utils/notifications/notify" && NOTIFY_APIS.has(binding.imported) ? binding.imported : undefined;
  }
  if (callee.type === "MemberExpression" && !callee.optional && !callee.computed && callee.object.type === "Identifier" && callee.property.type === "Identifier" && ["show", "update"].includes(callee.property.name)) {
    const binding = getValueImport({ sourceCode, identifier: callee.object });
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
      JSXText(node) {
        _reportJsxText({ context, node });
      },
      JSXAttribute(node) {
        if (JSX_FILENAME.test(context.filename) && node.name.type === "JSXIdentifier" && DISPLAY_PROPS.has(node.name.name)) {
          if (node.value?.type === "JSXExpressionContainer") {
            reportLiteral(node.value.expression);
          } else if (typeof node.value?.value === "string" &&
            _isJsxDisplayText(node.value.value)) {
            context.report({ node: node.value, messageId: "copy" });
          }
        }
      },
      JSXExpressionContainer(node) {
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
      CallExpression(node) {
        _reportNotification({ context, node, reportLiteral });
      },
    };
  },
};
