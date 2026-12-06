import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { VolumeShelf } from "./VolumeShelf/VolumeShelf";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

/** Two equal-cardinality collections and one byte measurement scale. */
export type Props = GraphicProps & { input: Input };

/**
 * Retained count marks reveal unequal byte quantities without changing grain.
 */
export function EqualCountUnequalVolume({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const grain = input.itemKind;
  return (
    <g>
      <LabelSlots
        fits={[
          { slotId: "copy.count", fieldPath: ["copy", "count"] },
          { slotId: "copy.size", fieldPath: ["copy", "size"] },
          { slotId: "itemKind", fieldPath: ["itemKind"] },
          {
            slotId: "measure.basisLabel",
            fieldPath: ["measure", "basisLabel"],
          },
          { slotId: "copy.proxyNote", fieldPath: ["copy", "proxyNote"] },
          { slotId: "copy.example", fieldPath: ["copy", "example"] },
        ]}
        labels={[
          [input.copy.count, 55, 45, 375, 14, 2],
          [input.copy.size, 440, 45, 460, 14, 1],
          [grain, 55, 80, 375, 12, 1],
          [input.measure.basisLabel, 55, 106, 840, 14, 1],
          [input.copy.proxyNote, 55, 548, 840, 14, 1],
          [input.copy.example, 55, 578, 840, 12, 1],
        ]}
      />
      {input.groups.map((group, index) => {
        return (
          <VolumeShelf
            key={group.id}
            group={group}
            input={input}
            index={index}
            frame={frame}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
