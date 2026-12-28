import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getCueOpacity } from "../../primitives/getCueOpacity";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X } from "./conflictLayout.constants";
import { QUALIFIER_CUE, QUALIFIER_READ_BY } from "./conflictSchedule";
import type { ConflictLayout } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = { frame: number; text: string; layout: ConflictLayout };

/** The first baseline a qualifier is admitted at. */
const ADMITTED_Y = 502;

/**
 * Refuses a qualifier that the theme's own line height would run off the
 * canvas. Its lines are painted closer than that where there is less room.
 */
function useQualifierAdmission(text: string): void {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  measureSlotForPaint({
    collector,
    slot: getWrappedSlotFromHint({
      item: "qualify-apparent-conflict",
      tokenPath: "text.graphic.data",
      text,
      role,
      x: CENTER_X,
      y: ADMITTED_Y,
      width: 840,
      fontSize: 20,
      maxLines: 3,
      anchor: "middle",
      breakLongWords: true,
      normalizeWhitespace: true,
      hint: {
        slotId: "qualifier",
        fieldPath: ["qualifier"],
        bounds: STOCK_TEXT_CANVAS,
      },
    }),
  });
}

/** The words under the joined brace that say how both claims hold. */
export function ContextQualifier({
  frame,
  text,
  layout: { connector, qualifier },
}: Readonly<Props>): ReactNode {
  const { positive } = GraphicThemeHooks.useGraphicTokens().color;
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const opacity = getCueOpacity({
    frame,
    cue: QUALIFIER_CUE,
    fullBy: QUALIFIER_READ_BY,
    step: reveal,
  });
  useQualifierAdmission(text);
  return (
    <>
      <g opacity={opacity}>
        <PaintedFitText
          fitted={connector.fitted}
          position={{ x: CENTER_X, y: connector.y }}
          color={positive}
        />
      </g>
      <g data-qualifier="true" opacity={opacity}>
        <PaintedFitText
          fitted={qualifier.fitted}
          position={{ x: CENTER_X, y: qualifier.y }}
        />
      </g>
    </>
  );
}
