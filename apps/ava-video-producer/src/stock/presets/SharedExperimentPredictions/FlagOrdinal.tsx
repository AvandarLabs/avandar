import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  canvasOffset: { x: number; y: number };
  index: number;
};

function _getFlagFit(index: number, canvasOffset: Props["canvasOffset"]) {
  return {
    slotId: `learners.${index}.flag`,
    fieldPath: ["learners", index, "predictionDistance"],
    bounds: {
      x: canvasOffset.x + 0.5,
      y: canvasOffset.y - 23.5,
      width: 25,
      height: 20,
    },
  };
}

/** Checks the pennant ordinal at the translated pose and paints locally. */
export function FlagOrdinal(props: Readonly<Props>): ReactNode {
  const { canvasOffset, index } = props;
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const localX = 13;
  const localY = -9;
  const slot = getWrappedSlotFromHint({
    item: "shared-experiment-predictions",
    tokenPath: "text.graphic.data",
    role,
    text: String(index + 1),
    x: canvasOffset.x + localX,
    y: canvasOffset.y + localY,
    width: 18,
    fontSize: 12,
    maxLines: 1,
    anchor: "middle",
    normalizeWhitespace: true,
    breakLongWords: false,
    hint: _getFlagFit(index, canvasOffset),
  });
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured) {
    return null;
  }
  const positionedSlot = { ...slot, x: localX, y: localY };
  return measured.profile === "classic" ? (
    <ClassicFitText
      fitted={{ ...measured, slot: positionedSlot }}
      color={role.color}
    />
  ) : (
    <GenericFitText
      fitted={{ ...measured, slot: positionedSlot }}
      color={role.color}
      slotId={slot.slotId}
    />
  );
}
