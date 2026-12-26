import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  heading: string;
  index: number;
  x: number;
  y: number;
  opacity: number;
  width: number;
  showBlockNumbers: boolean;
  accent: string;
};
/** A readable block heading and optional ordinal stay keyed by their color. */
export function BlockCaption(props: Readonly<Props>): ReactNode {
  const { heading, index, x, y, opacity, width, showBlockNumbers, accent } =
    props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g opacity={opacity}>
      <SketchedShape
        shape={{ kind: "path", d: `M${x} ${y + 37} h${width}` }}
        profile={tokens.sketch.shape}
        stroke={accent}
      />
      <LabelSlots
        fits={[
          {
            slotId: `blocks.${index}.heading`,
            fieldPath: ["blocks", index, "heading"],
          },
        ]}
        labels={[[heading, x + 30, y, 190, 12, 3]]}
      />
      {showBlockNumbers ? (
        <MeasuredSvgText
          role="smallCaption"
          fit={{
            slotId: `blocks.${index}.number`,
            fieldPath: ["blocks", index],
          }}
        >
          <text
            data-block-number={index + 1}
            x={x + 4}
            y={y}
            fill={tokens.text.graphic.smallCaption.color}
            fontFamily={tokens.text.graphic.smallCaption.fontFamily}
            fontWeight={tokens.text.graphic.smallCaption.fontWeight}
            fontSize={tokens.text.graphic.smallCaption.fontSize}
          >
            {index + 1}
          </text>
        </MeasuredSvgText>
      ) : undefined}
    </g>
  );
}
