import { BatteryTextGroup } from "../batteryCopy/BatteryTextGroup";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { decision: Input["decision"] };

const LINE = { y: 95, maxLines: 3, top: 82 } as const;
const PLACES = {
  actorLabel: { ...LINE, x: 32, width: 360, bottom: 134 },
  actionLabel: { ...LINE, x: 550, width: 378, bottom: 144 },
} as const;

/** Who takes the decision, and what they do, on either side of them. */
export function DecisionLabels({ decision }: Readonly<Props>): ReactNode {
  return (
    <BatteryTextGroup
      texts={(["actorLabel", "actionLabel"] as const).map((field) => {
        return {
          place: { ...PLACES[field], text: decision[field] },
          fit: { slotId: `decision.${field}`, fieldPath: ["decision", field] },
        };
      })}
    />
  );
}
