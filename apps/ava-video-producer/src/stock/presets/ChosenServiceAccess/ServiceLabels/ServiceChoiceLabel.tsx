import { ServiceLabels } from "./ServiceLabels";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ReactNode } from "react";

type Props = { input: Input; x: number };

/** What the choice is called, over the name of the chosen service. */
export function ServiceChoiceLabel({ input, x }: Readonly<Props>): ReactNode {
  return (
    <g data-choice-label>
      <ServiceLabels
        step="xs"
        labels={[
          {
            text: input.labels.choice,
            x,
            y: 50,
            bottom: 100,
            width: 260,
            maxLines: 3,
            anchor: "middle",
            fit: { slotId: "labels.choice", fieldPath: ["labels", "choice"] },
          },
        ]}
      />
    </g>
  );
}
