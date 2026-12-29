import { getPermissionPlanFromInput } from "./getPermissionPlanFromInput";
import { GrantCandidate } from "./GrantCandidate/GrantCandidate";
import { PermissionRanks } from "./PermissionLadder/PermissionRanks";
import { RequiredMark } from "./PermissionLadder/RequiredMark";
import { EffectiveRing } from "./PermissionResult/EffectiveRing";
import { EffectiveTrace } from "./PermissionResult/EffectiveTrace";
import { EffectiveWords } from "./PermissionResult/EffectiveWords";
import { PermissionVerdict } from "./PermissionResult/PermissionVerdict";
import { RoleComparison } from "./PermissionResult/RoleComparison";
import { PermissionSceneHeadings } from "./PermissionSceneHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/** Grants that count combine to the highest role, which must be enough. */
export function EffectivePermissionGrants({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const plan = getPermissionPlanFromInput(input);
  const { effective, required, verdict } = plan;
  return (
    <g
      data-effective-role={effective}
      data-allowed={verdict === "allowed"}
      data-restricted={input.restricted}
    >
      <PermissionSceneHeadings input={input} />
      <PermissionRanks input={input} />
      <EffectiveTrace {...{ plan, frame, accent }} />
      {plan.grants.map((candidate) => {
        return (
          <GrantCandidate
            key={candidate.grant.id}
            {...{ candidate, plan, frame, accent }}
          />
        );
      })}
      <RequiredMark {...{ required }} />
      <RoleComparison {...{ effective, required, frame }} />
      <EffectiveRing {...{ effective, frame, accent }} />
      <EffectiveWords {...{ effective, frame, labels: input.labels }} />
      <PermissionVerdict
        {...{ verdict, required, frame, labels: input.labels }}
      />
    </g>
  );
}
