import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { RegistrationGrid } from "./RegistrationGrid";
import type { Input } from "./CoordinateFrameRegistration.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Both coordinate frames retain their own axes and units throughout transfer.
 */
export function RegistrationGrids({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {[65, 555].map((x, index) => {
        const frameField = index ? "target" : "source";
        const unitField = index ? "targetUnit" : "sourceUnit";
        return (
          <g key={x}>
            <RegistrationGrid x={x} index={index} frame={frame} />
            <LabelSlots
              fits={[
                {
                  slotId: `frames.${frameField}`,
                  fieldPath: ["frames", frameField],
                },
                {
                  slotId: `frames.${unitField}`,
                  fieldPath: ["frames", unitField],
                },
              ]}
              labels={[
                [input.frames[frameField], x, 140, 330, 14, 2],
                [input.frames[unitField], x, 167, 330, 12, 2],
              ]}
            />
          </g>
        );
      })}
    </g>
  );
}
