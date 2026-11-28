import ts from "typescript";
import { LiteralSourceHelpers } from "./LiteralSourceHelpers";
import type { LiteralCountReporter } from "./ThemeLiteralCounter.types";

const LITERAL_FONT_FEATURE_KEYS = new Set([
  "fontFeatureSettings",
  "fontOpticalSizing",
  "fontSynthesis",
]);

const UNREGISTERED_FONT_IMPORT =
  /^(?:@fontsource(?:-variable)?\/|@remotion\/google-fonts(?:\/|$))|\.(?:woff2?|ttf|otf)$/i;

const DUPLICATE_WIDTH_HELPER_NAME =
  /^(?:(?:approx|estimate|guess|rough)[A-Z]\w*Width|charWidth|measureApproxWidth)$/;

const SLOT_DESCRIPTOR_KEYS = new Set([
  "slotId",
  "maxLines",
  "maxWidth",
  "availableBounds",
  "classicReference",
  "tokenPath",
  "fontId",
  "fieldPath",
  "role",
]);

function _isCourierWidthFactor(node: ts.Expression): boolean {
  return ts.isNumericLiteral(node) && Number(node.text) === 0.601;
}

/**
 * Whether a `fontSize` property sits inside an authored fixed-size slot or
 * compatibility-reference descriptor rather than a CSS/style object.
 */
export function isAuthoredFixedSlotSizeProperty(
  node: ts.PropertyAssignment,
): boolean {
  const key = node.name.getText().replace(/^["']|["']$/g, "");
  if (key !== "fontSize" || !ts.isObjectLiteralExpression(node.parent)) {
    return false;
  }
  const hasSlotKey = node.parent.properties.some((property) => {
    const isNamedProperty =
      ts.isPropertyAssignment(property) ||
      ts.isShorthandPropertyAssignment(property);
    if (!isNamedProperty) {
      return false;
    }
    const siblingKey = property.name.getText().replace(/^["']|["']$/g, "");
    return SLOT_DESCRIPTOR_KEYS.has(siblingKey);
  });
  if (hasSlotKey) {
    return true;
  }
  const grandParent = node.parent.parent;
  return (
    ts.isPropertyAssignment(grandParent) &&
    grandParent.name.getText().replace(/^["']|["']$/g, "") ===
      "classicReference"
  );
}

/**
 * Reports unregistered font imports, hard-coded font feature literals, and
 * duplicated width-estimate formulas inside renderer syntax trees.
 */
export function reportFontGuardLiteralsFromNode({
  node,
  count: onLiteralCount,
}: Readonly<{
  node: ts.Node;
  count: LiteralCountReporter;
}>): void {
  if (
    ts.isImportDeclaration(node) &&
    ts.isStringLiteral(node.moduleSpecifier) &&
    UNREGISTERED_FONT_IMPORT.test(node.moduleSpecifier.text)
  ) {
    onLiteralCount("type");
  }
  if (ts.isPropertyAssignment(node)) {
    const key = node.name.getText().replace(/^["']|["']$/g, "");
    if (
      LITERAL_FONT_FEATURE_KEYS.has(key) &&
      LiteralSourceHelpers.stringText(node.initializer) !== undefined
    ) {
      onLiteralCount("type");
    }
  }
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.AsteriskToken &&
    (_isCourierWidthFactor(node.left) || _isCourierWidthFactor(node.right))
  ) {
    onLiteralCount("type");
  }
  if (
    (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
    node.name &&
    ts.isIdentifier(node.name) &&
    DUPLICATE_WIDTH_HELPER_NAME.test(node.name.text)
  ) {
    onLiteralCount("type");
  }
}
