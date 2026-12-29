import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SEED_PLACES } from "../seedPlaces.constants";
import { CultivatorArm } from "./CultivatorArm";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { CultivatorPose } from "../useSeedScene/cultivatorPoseHelpers";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  mode: Input["cultivator"]["mode"];
  pose: CultivatorPose;
};

const { y, size } = SEED_PLACES.cultivator;
/** The second person of a cooperative keeps this far behind the first. */
const DISTANCE = 48;

/**
 * Who keeps and sows the seed. A cooperative is drawn as two people who go
 * together, and one of them does the work. The arm that reaches is drawn here,
 * and only while the glyph leaves its own one out.
 */
export function SeedCultivator({
  accent,
  mode,
  pose: { x, hand },
}: Readonly<Props>): ReactNode {
  return (
    <g data-cultivator={mode}>
      <PersonGlyph
        {...{ x, y, size }}
        color={accent}
        omittedArms={hand ? "right" : undefined}
      />
      {hand ? <CultivatorArm {...{ accent, hand, x }} /> : undefined}
      {mode === "cooperative" ? (
        <PersonGlyph {...{ y, size }} x={x - DISTANCE} color={accent} />
      ) : undefined}
    </g>
  );
}
