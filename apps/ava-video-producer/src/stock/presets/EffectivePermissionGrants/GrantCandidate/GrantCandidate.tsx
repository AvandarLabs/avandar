import { PickerFadeIn } from "../../GroupedValuePicker/PickerFadeIn";
import { PERMISSION_CUES } from "../permissionCues.constants";
import { GrantName } from "./GrantName";
import { GrantReasons } from "./GrantReasons";
import { GrantSign } from "./GrantSign";
import { GrantStem } from "./GrantStem";
import { GrantToken } from "./GrantToken";
import { useGrantSteps } from "./useGrantSteps";
import type {
  PermissionGrant,
  PermissionPlan,
} from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  candidate: PermissionGrant;
  plan: PermissionPlan;
  frame: number;
  accent: string;
};

/** A grant that rises to its role and then shows whether it counts. */
export function GrantCandidate({
  candidate,
  plan,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { grant, reasons } = candidate;
  const steps = useGrantSteps({ candidate, plan, frame });
  const { enter, judge, isReplaced, y, hiding } = steps;
  const isJudged = frame >= judge;
  return (
    <g data-grant-id={grant.id} data-grant-excluded={reasons.length > 0}>
      <PickerFadeIn
        frame={frame}
        cue={enter}
        last={PERMISSION_CUES.enterEnd}
        step="entrance"
      >
        {hiding === 1 ? undefined : (
          <g opacity={hiding === 0 ? undefined : 1 - hiding}>
            <GrantStem {...{ candidate, y, isJudged }} />
            {isReplaced ? undefined : (
              <GrantToken {...{ grant, x: candidate.x, y, accent }} />
            )}
            <GrantName {...{ candidate, plan }} />
            <PickerFadeIn
              data-grant-gate={reasons.length > 0 ? grant.id : undefined}
              frame={frame}
              cue={judge}
              last={PERMISSION_CUES.judgeEnd}
              step="press"
            >
              <GrantSign {...{ candidate, y, accent }} />
              <GrantReasons {...{ candidate, plan }} />
            </PickerFadeIn>
          </g>
        )}
      </PickerFadeIn>
    </g>
  );
}
