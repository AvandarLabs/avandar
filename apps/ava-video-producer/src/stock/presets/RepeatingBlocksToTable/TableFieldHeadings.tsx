import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";
/** Inputs for TableFieldHeadings. */
type Props = { input: Input; frame: number };
/**
 * Field ordering owns output columns without changing keyed cell membership.
 */
export function TableFieldHeadings({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.reveal(frame, 106)}>
      <LabelSlots
        fits={[{ slotId: "copy.result", fieldPath: ["copy", "result"] }]}
        labels={[[input.copy.result, 300, 145, 608, 14, 2]]}
      />
      {input.fields.map((field, index) => {
        return (
          <g key={field.id}>
            <rect
              data-output-field={field.id}
              x={300 + index * 208}
              y={185}
              width={192}
              height={48}
              fill="none"
            />
            <LabelSlots
              fits={[
                {
                  slotId: `fields.${index}.label`,
                  fieldPath: ["fields", index, "label"],
                  bounds: {
                    x: 300 + index * 208,
                    y: 185,
                    width: 192,
                    height: 48,
                  },
                },
              ]}
              labels={[[field.label, 310 + index * 208, 199, 172, 12, 3]]}
            />
          </g>
        );
      })}
    </g>
  );
}
