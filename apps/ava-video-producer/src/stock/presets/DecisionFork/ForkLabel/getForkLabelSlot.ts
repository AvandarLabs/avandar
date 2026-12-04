import { getDecisionTextGeometrySupport } from "../getDecisionTextGeometrySupport";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../../textFit/textFit.types";

/** What a fork label is drawn from, with an optional declared slot. */
export type ForkLabelOptions = {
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
};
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
}: Readonly<ForkLabelOptions>): WrappedTextSlot {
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
