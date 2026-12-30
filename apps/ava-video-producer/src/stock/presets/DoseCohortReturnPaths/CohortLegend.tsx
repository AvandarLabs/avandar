import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VisitMark } from "./VisitMark";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const KEY = [
  { state: "recorded", field: "recorded" },
  { state: "missed", field: "missed" },
  { state: "not-due", field: "notDue" },
  { state: "unknown", field: "unknown" },
] as const;
const MARK = { x: 38, y: 496, step: 230 };
const TEXT = {
  y: 500,
  bottom: 566,
  width: 195,
  fontSize: 12,
  maxLines: 5,
} as const;
const TEXT_X = 52;
const RETAINED = {
  x: 32,
  y: 585,
  bottom: 590,
  width: 880,
  fontSize: 12,
  maxLines: 1,
} as const;

/** What each shape means, and what the fractions count. */
export function CohortLegend({
  input: { copy, showFractions },
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      {KEY.map(({ state, field }, index) => {
        const shift = index * MARK.step;
        return (
          <g key={field}>
            <VisitMark
              state={state}
              x={MARK.x + shift}
              y={MARK.y}
              color={color.text}
            />
            <LabelInRoom
              text={copy[field]}
              fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
              x={TEXT_X + shift}
              {...TEXT}
            />
          </g>
        );
      })}
      {showFractions ? (
        <LabelInRoom
          text={copy.retained}
          fit={{ slotId: "copy.retained", fieldPath: ["copy", "retained"] }}
          {...RETAINED}
        />
      ) : undefined}
    </>
  );
}
