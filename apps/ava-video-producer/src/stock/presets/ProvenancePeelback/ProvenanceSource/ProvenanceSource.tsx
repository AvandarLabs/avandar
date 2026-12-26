import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SourcePassageCopy } from "../SourcePassageCopy/SourcePassageCopy";
import { SourceSheet } from "./SourceSheet";
import { useSourceCopySheet } from "./useSourceCopySheet";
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
  const selected = source.id === input.selectedSourceId;
  const { pose, sheet } = useSourceCopySheet({
    motion,
    index,
    otherIndex,
    selected,
    frame,
    arrangement: input.sourceArrangement,
  });
  const { x, y, angle } = pose;
  const { width, height, radius } = sheet;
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
        {...{ source, selected, index, frame, sheet, accent }}
        showLocators={input.showLocators}
      />
    </g>
  );
}
