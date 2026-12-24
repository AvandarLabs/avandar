import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FOCUS_CUE, FOCUS_END } from "./capabilitySchedule";
import {
  CAPABILITY_FOCUS_CORNER,
  getCapabilityColumnFocusBox,
} from "./getCapabilityColumnFocusBox";
import { getFocusStrokeWidth } from "./getFocusStrokeWidth";
import { useCapabilityFade } from "./useCapabilityFade";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
};

/** The box of the focused row, or of the column in the order it is drawn. */
function useFocusBounds(input: Input): StockTextRectangle & { rx: number } {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isRow = input.focus.kind === "row";
  const focusIndex = (isRow ? input.capabilities : input.options).findIndex(
    ({ id }) => {
      return id === input.focus.id;
    },
  );
  const radius = scales.corner(CAPABILITY_FOCUS_CORNER);
  const columnWidth = 606 / input.options.length;
  return isRow
    ? { x: 54, y: 176 + focusIndex * 66, width: 854, height: 66, rx: radius }
    : getCapabilityColumnFocusBox({
        x: 302 + focusIndex * columnWidth,
        width: columnWidth,
        tableHeight: input.capabilities.length * 66,
        radius,
      });
}

/**
 * The frame around the authored row or column. It appears whole and in place
 * once every state has been shown, and changes nothing inside it.
 */
export function CapabilityFocus({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const bounds = useFocusBounds(input);
  const opacity = useCapabilityFade({
    frame,
    cue: FOCUS_CUE,
    end: FOCUS_END,
    length: "reveal",
  });
  return input.focus.kind === "none" ? null : (
    <SteadyRect
      data-focus={`${input.focus.kind}:${input.focus.id}`}
      {...bounds}
      fill="none"
      stroke={accent}
      strokeWidth={getFocusStrokeWidth({ scales, stroke })}
      opacity={opacity}
    />
  );
}
