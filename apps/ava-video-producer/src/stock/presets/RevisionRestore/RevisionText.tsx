import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getRevisionTextSlot,
  type RevisionTextBox,
} from "./getRevisionTextSlot";
import type { ReactNode } from "react";

type Props = { box: RevisionTextBox; color?: string };

/** One authored label or line, set so that it ends above what follows it. */
export function RevisionText({ box, color }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const slot = getRevisionTextSlot({ box, role });
  return (
    <PaintedFitText
      fitted={measureSlotForPaint({ collector, slot })}
      color={color}
    />
  );
}
