import ts from "typescript";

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
