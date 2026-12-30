import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPeelbackScheduleFromMotion } from "../getPeelbackScheduleFromMotion";
import { SourcePassageCopy } from "../SourcePassageCopy/SourcePassageCopy";
import { usePeelbackOpacity } from "../usePeelbackOpacity";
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
/**
 * One source: a sheet that comes out from under the claim, and its words,
 * which stay upright and only show once it stands clear.
 */
export function ProvenanceSource({
  source,
  index,
  otherIndex,
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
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
  const { getOpacity } = usePeelbackOpacity(frame);
  const schedule = getPeelbackScheduleFromMotion(motion);
  const { sheets, others, sheetStagger } = schedule;
  const wait = index * sheetStagger;
  const { x, y, angle } = pose;
  const { width, height, radius } = sheet;
  return (
    <g
      data-source-sheet={source.id}
      transform={`translate(${x} ${y})`}
      opacity={getOpacity({ from: sheets.from + wait, to: sheets.to + wait })}
    >
      <SourceSheet
        width={width}
        height={height}
        angle={angle}
        radius={radius}
        accent={accent}
        accentOpacity={selected ? getOpacity(others) : 0}
      />
      <SourcePassageCopy
        {...{ source, selected, index, frame, sheet, accent, schedule }}
        showLocators={input.showLocators}
      />
    </g>
  );
}
