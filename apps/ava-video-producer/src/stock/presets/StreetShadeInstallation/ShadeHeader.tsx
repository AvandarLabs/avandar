import { SceneLabel } from "./SceneLabel";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/**
 * Context, author and declared installation stage occupy reserved top rails.
 */
export function ShadeHeader({ input }: Readonly<Props>): ReactNode {
  const labels = [
    [input.copy.map, ["copy", "map"], 45, 28, 410],
    [input.referenceCondition, ["referenceCondition"], 500, 28, 410],
    [input.decision.actorLabel, ["decision", "actorLabel"], 45, 69, 410],
    [input.decision.actionLabel, ["decision", "actionLabel"], 500, 69, 410],
    [input.copy.existing, ["copy", "existing"], 45, 116, 220],
    [input.copy.added, ["copy", "added"], 300, 116, 250],
    [
      input.copy[input.decision.stage],
      ["copy", input.decision.stage],
      650,
      116,
      260,
    ],
  ] as const;
  return (
    <g>
      {labels.map(([text, fieldPath, x, y, width]) => {
        const slotId = fieldPath.join(".");
        return (
          <SceneLabel
            key={slotId}
            {...{ text, x, y, width, fit: { slotId, fieldPath } }}
          />
        );
      })}
    </g>
  );
}
