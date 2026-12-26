import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REGISTER_COLUMNS, REGISTER_RIGHT } from "../releaseLayout.constants";
import type { ReactNode } from "react";

type Props = { issueId: string; y: number; accent: string };

/** The heaviest rule that leaves the words of both rows free. */
const HEAVIEST = 2;

/** The thin line that ties a point to its owner and its date. */
export function RowRule({ issueId, y, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${REGISTER_COLUMNS.label.x} ${y} H${REGISTER_RIGHT}`,
      }}
      profile={sketch.shape}
      data-register-line={issueId}
      stroke={useQuietLineColor({ accent, on: "ground" })}
      strokeWidth={Math.min(HEAVIEST, useCappedStroke("hairline"))}
    />
  );
}
