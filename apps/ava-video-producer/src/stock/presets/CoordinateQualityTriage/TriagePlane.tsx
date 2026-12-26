import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinateGraticule } from "./CoordinateGraticule";
import { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import { TriageOutcome } from "./TriageOutcome";
import { TriageTotal } from "./TriageTotal";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Numeric graticule, diagnostic trays and reconciled outcome counts. */
export function TriagePlane({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { counts, rows } = makeCoordinateTriageFromInputAndFrame({
    input,
    frame,
    motion,
  });
  return (
    <g>
      <CoordinateGraticule />
      <LabelSlots
        fits={[
          { slotId: "labels.plotted", fieldPath: ["labels", "plotted"] },
          { slotId: "labels.total", fieldPath: ["labels", "total"] },
        ]}
        labels={[
          [input.labels.plotted, 40, 132, 290, 14, 3],
          [input.labels.total, 480, 553, 350, 12, 3],
        ]}
      />
      <TriageTotal count={input.rows.length} />
      {counts.map((outcome, index) => {
        return (
          <TriageOutcome
            key={outcome.reason}
            outcome={outcome}
            index={index}
            labels={input.labels}
            maximum={
              rows.filter((row) => {
                return row.reason === outcome.reason;
              }).length
            }
          />
        );
      })}
    </g>
  );
}
