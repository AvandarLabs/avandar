import { LiteralSourceHelpers } from "./LiteralSourceHelpers";
import { type LiteralCountReporter } from "./ThemeLiteralCounter.types";
import type ts from "typescript";

const SVG_TEXT_TAGS = new Set(["text", "tspan"]);
const LITERAL_FONT_ATTRIBUTES = new Set([
  "fontFamily",
  "fontFeatureSettings",
  "fontOpticalSizing",
  "fontSynthesis",
]);
/**
 * Reports literal text styling on graphic Text and native SVG text elements.
 */
export function reportTextLiteralsFromElement({
  tag,
  attributes,
  count: onLiteralCount,
}: Readonly<{
  tag: string;
  attributes: readonly ts.JsxAttribute[];
  count: LiteralCountReporter;
}>): void {
  attributes.forEach((attribute) => {
    const name = LiteralSourceHelpers.attributeName(attribute);
    const value = LiteralSourceHelpers.attributeValue(attribute);
    if (
      LITERAL_FONT_ATTRIBUTES.has(name) &&
      LiteralSourceHelpers.stringText(value) !== undefined
    ) {
      onLiteralCount("type");
    }
    if (
      tag === "Text" &&
      name === "size" &&
      LiteralSourceHelpers.isNumericLiteral(value)
    ) {
      onLiteralCount("type");
    }
    if (
      SVG_TEXT_TAGS.has(tag) &&
      ["fontSize", "fontWeight", "letterSpacing"].includes(name)
    ) {
      onLiteralCount(
        "type",
        LiteralSourceHelpers.valueBranches(value).filter((branch) => {
          return (
            LiteralSourceHelpers.isNumericLiteral(branch) ||
            /^\d/.test(LiteralSourceHelpers.stringText(branch) ?? "")
          );
        }).length,
      );
    }
  });
}
