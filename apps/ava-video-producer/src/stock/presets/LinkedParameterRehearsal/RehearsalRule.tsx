import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RULE } from "./getRulePlaceFromOutput";
import { HEADINGS } from "./rehearsalLayout.constants";
import type { RowRule } from "./RehearsalHeading";
import type { ReactNode } from "react";

type Props = RowRule & {
  /** Its baseline. */
  y: number;
};

/** The rule an output follows. */
export function RehearsalRule({
  outputId,
  index,
  text,
  y,
  place,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const layout = useLabelInRoom({
    text,
    fit: {
      slotId: `outputs.${index}.rule`,
      fieldPath: ["outputs", index, "multiplier"],
    },
    x: HEADINGS.x,
    y,
    bottom: y,
    width: place.columnWidth,
    ...RULE,
  });
  return (
    <g data-rule={outputId}>
      <PaintedFitText fitted={layout} color={color.textMuted} />
    </g>
  );
}
