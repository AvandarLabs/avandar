import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD, getCardPlace } from "../draftLayout";
import { getTransfer } from "../draftSchedule";
import { CardWords } from "./CardWords";
import type { DraftItem } from "../getDraftItems";
import type { useDraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  item: DraftItem;
  type: ReturnType<typeof useDraftType>;
};

/** What a phrase has become. It takes the phrase's place when that is down. */
export function DraftCard({
  frame,
  input,
  accent,
  item,
  type,
}: Readonly<Props>): ReactNode {
  const { corner, color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  if (frame < getTransfer({ input, item }).land) {
    return null;
  }
  const place = getCardPlace({ input, item });
  const radius = scales.corner(corner.cell);
  const container = {
    ...{ left: place.x, top: place.y, ...CARD, radius },
    stroke: strokeWidth / 2,
  };
  return (
    <g
      data-model-item={item.id}
      data-source-part={item.partId}
      transform={`translate(${place.x} ${place.y})`}
    >
      <g>
        <SteadyRect
          {...{ x: 0, y: 0, ...CARD, strokeWidth }}
          rx={radius}
          fill={color.surface}
          stroke={accent}
        />
        <CardWords {...{ input, item, type, place, container }} />
      </g>
    </g>
  );
}
