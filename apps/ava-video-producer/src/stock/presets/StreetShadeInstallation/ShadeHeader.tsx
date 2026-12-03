import { SceneLabel } from "./SceneLabel";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/**
 * Context, author and declared installation stage occupy reserved top rails.
 */
export function ShadeHeader({ input }: Readonly<Props>): ReactNode {
  const slotIds = [
    "copy.map",
    "referenceCondition",
    "decision.actorLabel",
    "decision.actionLabel",
    "copy.existing",
    "copy.added",
    `copy.${input.decision.stage}`,
  ];
  return (
    <g>
      {slotIds.map((slotId) => {
        return <SceneLabel key={slotId} slotId={slotId} />;
      })}
    </g>
  );
}
