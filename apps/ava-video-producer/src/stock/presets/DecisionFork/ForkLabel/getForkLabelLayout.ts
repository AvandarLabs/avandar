import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getDecisionTextGeometrySupport } from "../getDecisionTextGeometrySupport";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextLayout,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../../textFit/textFit.types";

type Options = Readonly<{
  text: string;
  x: number;
  y: number;
  role: "choice" | "question";
  fontSize: number;
  width: number;
  lineGap: number;
  roleStyle: ResolvedTypeStyle;
  slotId?: string;
  context?: TextSlot;
  fit?: TextFitHint;
}>;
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
}: Options): boolean {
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
/** The wrapped slot ForkLabel draws, with the call site's collector hint. */
export function getForkLabelSlot({
  text,
  x,
  y,
  width,
  fontSize,
  role,
  lineGap,
  roleStyle,
  slotId,
  fit,
}: Options): WrappedTextSlot {
  return {
    item: "decision-fork",
    slotId: slotId ?? "label",
    fieldPath: fit?.fieldPath ?? [],
    tokenPath: `text.graphic.${role}`,
    text,
    role: roleStyle,
    fontSize,
    x,
    y,
    width,
    maxLines: 256,
    anchor: "middle",
    preserveTokens: { lineGap },
    availableBounds: fit?.bounds,
    unsupportedGeometry:
      fit?.unsupportedGeometry ?? getDecisionTextGeometrySupport(roleStyle),
  };
}
/**
 * Gives ForkLabel checked intrinsic lines while preserving declared identity.
 */
export function getForkLabelLayout(options: Options): StockTextLayout {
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
