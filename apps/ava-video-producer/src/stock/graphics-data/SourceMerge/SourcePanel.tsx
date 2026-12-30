import { Arrive } from "../../graphics-common/Arrive/Arrive";
import { MergeText } from "./MergeText";
import { SourceCard } from "./SourceCard";
import { SourceChip } from "./SourceChip";
import { SOURCE_HEIGHT, SOURCE_WIDTH } from "./SourceMerge.constants";
import { useMergeLines } from "./useMergeLines";
import { useMergePanelFit } from "./useMergePanelFit";
import type { SourceMergeInput } from "../../presets/SourceMerge/SourceMerge.schema";
import type { ReactNode } from "react";

const SOURCE_CUE = 12;

type Props = {
  source: SourceMergeInput["sources"][number];
  index: number;
  frame: number;
  color: string;
  x: number;
  y: number;
};

/** Draws the source panel, badge and name for SourceRow. */
export function SourcePanel({
  source,
  index,
  frame,
  color,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { card } = useMergeLines();
  const panelFit = useMergePanelFit({
    x,
    y,
    width: SOURCE_WIDTH,
    height: SOURCE_HEIGHT,
    strokeWidth: card,
  });
  return (
    <Arrive frame={frame} index={index} at={SOURCE_CUE}>
      <SourceCard x={x} y={y}>
        <SourceChip
          {...{ source, index, x, y, color, frame }}
          at={SOURCE_CUE}
        />
        <MergeText
          {...{ frame, index }}
          at={SOURCE_CUE}
          role="itemLabel"
          x={x + 79}
          y={y + 49}
          fit={{
            slotId: `sources.${index}.name`,
            fieldPath: ["sources", index, "name"],
            classicReference: { fontId: "arial", fontSize: 21, width: 127 },
            ...panelFit,
          }}
        >
          {source.name}
        </MergeText>
      </SourceCard>
    </Arrive>
  );
}
