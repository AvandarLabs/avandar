import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { VisitMark } from "./VisitMark";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const LEGEND_ITEMS = [
  { state: "recorded", slotId: "copy.recorded" },
  { state: "missed", slotId: "copy.missed" },
  { state: "not-due", slotId: "copy.notDue" },
  { state: "unknown", slotId: "copy.unknown" },
] as const;

/** Distinct visit categories and the fixed denominator remain explicit. */
export function CohortLegend({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {LEGEND_ITEMS.map(({ state, slotId }, index) => {
        return (
          <g key={index}>
            <VisitMark
              state={state}
              x={30 + index * 230}
              y={485}
              color={tokens.color.text}
            />
            <SceneLabel slotId={slotId} />
          </g>
        );
      })}
      {input.showFractions ? <SceneLabel slotId="copy.retained" /> : undefined}
    </g>
  );
}
