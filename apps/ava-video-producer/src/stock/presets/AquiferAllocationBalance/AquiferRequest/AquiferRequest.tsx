import { getDecimalSum } from "../../../numeric/getDecimalSum/getDecimalSum";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { AllocationPlanner } from "./AllocationPlanner";
import { RequestColumn } from "./RequestColumn";
import { RequestPane } from "./RequestPane";
import { RequestTerms } from "./RequestTerms";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferState } from "../useAquiferState";
import type { AquiferType } from "../useAquiferType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  input: Input;
  state: AquiferState;
  type: AquiferType;
};

const DECISION_Y = 430;
const DECISION = {
  actorLabel: { x: 48, width: 176, bottom: 480 },
  actionLabel: { x: 240, width: 672, bottom: 466 },
};

/** What is asked for, what the planner approves, and what is refused. */
export function AquiferRequest({
  frame,
  accent,
  input,
  state,
  type,
}: Readonly<Props>): ReactNode {
  const { decision, flows, showUnallocatedRequest } = input;
  const { requestedWithdrawalM3: requested, approvedWithdrawalM3: approved } =
    flows;
  const refused = getDecimalSum([requested, -approved]);
  const share = requested > 0 ? (approved / requested) * state.setting : 0;
  return (
    <>
      <RequestPane />
      {(["actorLabel", "actionLabel"] as const).map((field) => {
        return (
          <RoomyLabel
            key={field}
            {...DECISION[field]}
            text={decision[field]}
            y={DECISION_Y}
            maxLines={5}
            type={type.label}
            fit={{
              slotId: `decision.${field}`,
              fieldPath: ["decision", field],
            }}
          />
        );
      })}
      <RequestColumn {...{ frame, share, refused, showUnallocatedRequest }} />
      <AllocationPlanner {...{ accent, share }} reach={state.reach} />
      <RequestTerms {...{ frame, input, refused, type }} />
    </>
  );
}
