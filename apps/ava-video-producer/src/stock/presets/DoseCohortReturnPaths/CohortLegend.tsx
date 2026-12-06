import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { VisitMark } from "./VisitMark";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
const VISIT_LEGEND = [
  { state: "recorded", field: "recorded" },
  { state: "missed", field: "missed" },
  { state: "not-due", field: "notDue" },
  { state: "unknown", field: "unknown" },
] as const;
/** Distinct visit categories and the fixed denominator remain explicit. */
export function CohortLegend({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {VISIT_LEGEND.map(({ state, field }, index) => {
        return (
          <g key={field}>
            <VisitMark
              state={state}
              x={30 + index * 230}
              y={485}
              color={tokens.color.text}
            />
            <SceneLabel
              text={input.copy[field]}
              fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
              x={22 + index * 230}
              y={510}
              width={215}
              lines={4}
            />
          </g>
        );
      })}
      {input.showFractions ? (
        <SceneLabel
          fit={{ slotId: "copy.retained", fieldPath: ["copy", "retained"] }}
          text={input.copy.retained}
          x={32}
          y={585}
          width={880}
          lines={1}
        />
      ) : undefined}
    </g>
  );
}
