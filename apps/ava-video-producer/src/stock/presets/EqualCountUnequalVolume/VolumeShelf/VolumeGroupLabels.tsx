import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { ByteItem } from "../ByteItem/ByteItem";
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

function _getGroupFits(groupIndex: number) {
  return [
    {
      slotId: `groups.${groupIndex}.label`,
      fieldPath: ["groups", groupIndex, "label"],
    },
    {
      slotId: `groups.${groupIndex}.count`,
      fieldPath: ["groups", groupIndex, "items"],
    },
  ];
}

/** Paints a shelf's captions, scale, and item tabs in their authored order. */
export function VolumeGroupLabels(options: Readonly<Props>): ReactNode {
  return (
    <>
      <LabelSlots
        fits={_getGroupFits(options.index)}
        labels={[
          [options.group.label, 55, options.y, 375, 14, 2],
          [`${options.group.items.length}`, 25, options.y, 25, 16, 1],
        ]}
      />
      <VolumeScale
        {...{
          input: options.input,
          group: options.group,
          groupIndex: options.index,
          y: options.y,
          accent: options.accent,
        }}
      />
      {options.group.items.map((item, itemIndex) => {
        return (
          <ByteItem
            key={item.id}
            item={item}
            itemIndex={itemIndex}
            groupIndex={options.index}
            input={options.input}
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
