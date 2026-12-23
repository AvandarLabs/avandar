import { BatteryText } from "../batteryCopy/BatteryText";
import { LABEL_SIZE } from "../batteryScene/batteryScene.constants";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { decision: Input["decision"] };

const LABEL = { y: 95, fontSize: LABEL_SIZE, maxLines: 3 } as const;

/** Who takes the decision, and what they do, on either side of them. */
export function DecisionLabels({ decision }: Readonly<Props>): ReactNode {
  return (
    <>
      <BatteryText
        box={{
          ...LABEL,
          text: decision.actorLabel,
          x: 32,
          width: 360,
          bottom: 134,
        }}
        fit={{
          slotId: "decision.actorLabel",
          fieldPath: ["decision", "actorLabel"],
        }}
      />
      <BatteryText
        box={{
          ...LABEL,
          text: decision.actionLabel,
          x: 550,
          width: 378,
          bottom: 144,
        }}
        fit={{
          slotId: "decision.actionLabel",
          fieldPath: ["decision", "actionLabel"],
        }}
      />
    </>
  );
}
