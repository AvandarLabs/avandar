import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRulerXFromValue } from "./getRulerXFromValue";
import { RehearsalHeading, type RowRule } from "./RehearsalHeading";
import { RehearsalPointer } from "./RehearsalPointer";
import {
  RehearsalReadout,
  type LanePath,
  type LaneValue,
} from "./RehearsalReadout";
import { RehearsalRuler } from "./RehearsalRuler";
import { RehearsalUnit } from "./RehearsalUnit";
import type { RestingValues } from "./getReadoutTextsFromValue";
import type { RehearsalState } from "./getRehearsalStateFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  /** The output it stands for, or undefined for the source. */
  outputId: string | undefined;
  lane: LanePath;
  y: number;
  content: { label: string; unit: string; min: number; max: number };
  value: number;
  resting: RestingValues;
  /** Every value it shows on the way. */
  witnesses: readonly LaneValue[];
  state: RehearsalState;
  /** Whether its value never follows the source. */
  isFixed: boolean;
  accent: string;
  showsBaseline: boolean;
  rule: RowRule | undefined;
};

/** One quantity: heading and rule, ruler with its pointer, and readout. */
export function RehearsalRow({
  outputId,
  lane,
  y,
  content: { label, unit, min, max },
  value,
  resting,
  witnesses,
  state,
  isFixed,
  accent,
  showsBaseline,
  rule,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const isAway = state.isAway && !isFixed;
  return (
    <>
      <RehearsalRuler {...{ min, max, y, lane }} />
      <RehearsalPointer
        {...{ outputId, value, y, showsBaseline }}
        x={getRulerXFromValue({ value, min, max })}
        baselineX={getRulerXFromValue({ value: resting.baseline, min, max })}
        color={isFixed ? color.inactive : accent}
        stress={isFixed ? 0 : state.stress}
      />
      <RehearsalReadout
        {...{ value, y, lane, resting, witnesses }}
        isMoving={state.isMoving && !isFixed}
        color={isAway ? accent : undefined}
      />
      <RehearsalUnit {...{ unit, y, lane }} />
      <RehearsalHeading {...{ label, y, lane, rule }} />
    </>
  );
}
