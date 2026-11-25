import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; slots: readonly TextSlot[] };

/** Original wide table retains subject, measurement and unit headings. */
export function WideSourceGuides({
  input,
  frame,
  slots,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={1 - motion.ramp(frame, 51, motion.scale(53))}>
      {input.measures.map((measure, index) => {
        return (
          <CheckedLabels
            key={measure.id}
            slots={slots}
            ids={[
              `source.measures.${index}.label`,
              `source.measures.${index}.unit`,
            ]}
          />
        );
      })}
      {input.subjects.map((subject, index) => {
        return (
          <CheckedLabels
            key={subject.id}
            slots={slots}
            ids={[`source.subjects.${index}.label`]}
          />
        );
      })}
    </g>
  );
}
