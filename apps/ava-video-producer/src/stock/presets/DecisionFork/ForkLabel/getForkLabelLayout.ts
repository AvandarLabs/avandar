import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getDecisionTextGeometrySupport } from "../getDecisionTextGeometrySupport";
import { getForkLabelSlot, type ForkLabelOptions } from "./getForkLabelSlot";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";

const MEASURED_ROLE_FIELDS = [
  "fontId",
  "fontFamily",
  "fontWeight",
  "fontStyle",
  "letterSpacing",
  "lineHeight",
  "textTransform",
  "fontVariantNumeric",
  "strokeWidth",
] as const;
function _doesContextMatch({
  context,
  text,
  x,
  y,
  width,
  fontSize,
  role,
  lineGap,
  roleStyle,
  slotId,
}: Readonly<ForkLabelOptions>): boolean {
  return (
    !context ||
    (context.policy !== "single-line" &&
      context.item === "decision-fork" &&
      context.slotId === slotId &&
      context.fieldPath.join(".") === context.slotId &&
      context.text === text &&
      context.x === x &&
      context.y === y &&
      context.width === width &&
      context.fontSize === fontSize &&
      context.tokenPath === `text.graphic.${role}` &&
      context.preserveTokens?.lineGap === lineGap &&
      getDecisionTextGeometrySupport(context.role) ===
        getDecisionTextGeometrySupport(roleStyle) &&
      context.anchor === "middle" &&
      MEASURED_ROLE_FIELDS.every((field) => {
        return context.role[field] === roleStyle[field];
      }))
  );
}
/**
 * Gives ForkLabel checked intrinsic lines while preserving declared identity.
 */
export function getForkLabelLayout(
  options: Readonly<ForkLabelOptions>,
): StockTextLayout {
  if (!_doesContextMatch(options)) {
    throw new Error(
      `decision-fork/${options.slotId}: invalid-input slotContext`,
    );
  }
  const measured = getStockTextLayoutFromSlot(
    options.context ?? getForkLabelSlot(options),
  );
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  return measured.value;
}
