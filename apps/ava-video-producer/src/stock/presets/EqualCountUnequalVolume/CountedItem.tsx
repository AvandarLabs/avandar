import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CountedItemWords } from "./CountedItemWords";
import {
  BARS,
  getByteLength,
  getTabTop,
  SCALE,
  TABS,
  WORDS,
} from "./volumePlaces";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { CountedItemTypes } from "./useCountedItemTypes";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  groupIndex: number;
  index: number;
  shelfY: number;
  /** How much of its length it has. */
  measured: number;
  types: CountedItemTypes;
};

/** A counted item. Its tab is as large as any other, whatever it holds. */
export function CountedItem({
  input,
  frame,
  accent,
  groupIndex,
  index,
  shelfY,
  measured,
  types,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { id, bytes } = input.groups[groupIndex].items[index];
  const y = getTabTop({ shelfY, index });
  const maximum = input.measure.scaleMaximumBytes;
  return (
    <g data-item-id={id} data-item-bytes={bytes}>
      <SteadyRect
        data-count-tab={id}
        {...{ x: WORDS.x, y, width: WORDS.width, height: TABS.height }}
        rx={scales.corner(corner.chip)}
        fill={color.surface}
        {...{ stroke, strokeWidth }}
      />
      <CountedItemWords {...{ input, frame, groupIndex, index, y, types }} />
      <rect
        data-byte-strip={id}
        x={SCALE.x}
        y={y + (TABS.height - BARS.height) / 2}
        width={getByteLength({ bytes, maximum }) * measured}
        height={BARS.height}
        fill={accent}
      />
    </g>
  );
}
