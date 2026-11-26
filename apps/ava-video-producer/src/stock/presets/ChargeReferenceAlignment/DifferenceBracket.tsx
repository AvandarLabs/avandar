import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChargeCheckedLabel } from "./ChargeCheckedLabel";
import type { getComparisonFromInput } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = {
  comparison: ReturnType<typeof getComparisonFromInput>;
  progress: number;
  accent: string;
};

/** Signed eligible difference with a bracket between the total endpoints. */
export function DifferenceBracket({
  comparison,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const referenceX =
    290 + (comparison.reference / comparison.domain) * 600 * progress;
  const billedX =
    290 + (comparison.billed / comparison.domain) * 600 * progress;
  return (
    <g opacity={progress} data-difference-minor={comparison.difference}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${referenceX} 490 v8 H${billedX} v-8`,
        }}
        profile={tokens.sketch.shape}
        data-difference-bracket=""
        stroke={accent}
        fill="none"
      />
      <g>
        <ChargeCheckedLabel slotId="copy.difference" />
        <ChargeCheckedLabel slotId="comparison.difference" />
      </g>
    </g>
  );
}
