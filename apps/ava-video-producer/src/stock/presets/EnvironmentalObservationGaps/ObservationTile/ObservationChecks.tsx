import { ObservationCheckPoint } from "./ObservationCheckPoint";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

/** Inputs for ObservationTile. */
type ParentProps = {
  frame: number;
  accent: string;
  id: string;
  input: Input;
};

type Props = {
  frame: Readonly<ParentProps>["frame"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  checks: ReturnType<typeof makeObservationLayoutFromInput>["checks"];
};

/** Renders the observation checks in authored paint order. */
export function ObservationChecks(options: Readonly<Props>): ReactNode {
  return (
    <>
      {options.checks.map((check, index) => {
        return options.frame >= 70 + index * 18 ? (
          <ObservationCheckPoint
            key={check.id}
            check={check}
            tokens={options.tokens}
            scales={options.scales}
          />
        ) : undefined;
      })}
    </>
  );
}
