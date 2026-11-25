import { Motion } from "../../../../motion";
import { ByteItem } from "../ByteItem/ByteItem";
import { VolumeCheckedText } from "../VolumeCheckedText";
import { VolumeScale } from "../VolumeScale/VolumeScale";
import type { Input } from "../EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  group: Input["groups"][number];
  input: Input;
  index: number;
  frame: number;
  accent: string;
  y: number;
  alignment: number;
};

/** Renders the volume group labels in authored paint order. */
export function VolumeGroupLabels(options: Readonly<Props>): ReactNode {
  return (
    <>
      <g>
        <VolumeCheckedText slotId={`groups.${options.index}.label`} />
        <VolumeCheckedText slotId={`groups.${options.index}.count`} />
      </g>
      <VolumeScale
        input={options.input}
        group={options.group}
        groupIndex={options.index}
        y={options.y}
        accent={options.accent}
      />
      {options.group.items.map((item, itemIndex) => {
        return (
          <ByteItem
            key={item.id}
            item={item}
            input={options.input}
            groupIndex={options.index}
            itemIndex={itemIndex}
            x={Motion.mix({
              t: options.alignment,
              from: 55 + options.index * 18,
              to: 55,
            })}
            y={options.y + 62 + itemIndex * 39}
            frame={options.frame}
            accent={options.accent}
          />
        );
      })}
    </>
  );
}
