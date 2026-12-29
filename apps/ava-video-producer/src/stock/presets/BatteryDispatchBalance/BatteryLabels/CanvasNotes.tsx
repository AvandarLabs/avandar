import { BatteryTextGroup } from "../batteryCopy/BatteryTextGroup";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"] };

const PLACES = {
  unit: { x: 32, y: 408, width: 240, maxLines: 3, top: 395, bottom: 418 },
  disclaimer: { x: 32, y: 588, width: 896, maxLines: 3, top: 574, bottom: 600 },
} as const;

/** The unit of every amount, and the note under the whole graphic. */
export function CanvasNotes({ copy }: Readonly<Props>): ReactNode {
  return (["unit", "disclaimer"] as const).map((field) => {
    return (
      <BatteryTextGroup
        key={field}
        texts={[
          {
            place: { ...PLACES[field], text: copy[field] },
            fit: { slotId: `copy.${field}`, fieldPath: ["copy", field] },
          },
        ]}
      />
    );
  });
}
