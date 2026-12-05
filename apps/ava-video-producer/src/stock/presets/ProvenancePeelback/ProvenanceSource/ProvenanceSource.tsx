import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSourceSheetGeometryFromSelectionAndFrame } from "../getSourceSheetGeometryFromSelectionAndFrame";
import { SourcePassageCopy } from "../SourcePassageCopy/SourcePassageCopy";
import { getSourceCopyBounds } from "./getSourceCopyBounds";
import { SourceSheet } from "./SourceSheet";
import type { Input } from "../ProvenancePeelback.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number];
  index: number;
  otherIndex: number;
  input: Input;
  frame: number;
  accent: string;
};
/** A source sheet opens physically while its passage remains upright. */
export function ProvenanceSource({
  source,
  index,
  otherIndex,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const selected = source.id === input.selectedSourceId;
  const { x, y, height, angle } = getSourceSheetGeometryFromSelectionAndFrame({
    motion,
    index,
    otherIndex,
    selected,
    frame,
    arrangement: input.sourceArrangement,
  });
  const width = 400;
  const radius = scales.corner(3);
  const bounds = getSourceCopyBounds({ x, y, width, height, angle, radius });
  return (
    <g
      data-source-sheet={source.id}
      transform={`translate(${x} ${y})`}
      opacity={motion.reveal(frame, 14 + index * motion.stagger.list)}
    >
      <SourceSheet
        width={width}
        height={height}
        angle={angle}
        radius={radius}
        stroke={selected ? accent : tokens.color.line}
      />
      <SourcePassageCopy
        {...{ source, selected, index, frame, bounds, height, accent }}
        showLocators={input.showLocators}
      />
    </g>
  );
}
