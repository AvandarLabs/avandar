import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HouseholdAnchor } from "./HouseholdAnchor";
import { HouseholdGlyph } from "./HouseholdGlyph/HouseholdGlyph";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  household: Input["households"][number];
  index: number;
  progress: number;
  accent: string;
  gapEmphasis: Input["gapEmphasis"];
  covered: boolean;
  slots: readonly TextSlot[];
};
/**
 * One fixed anchor and one clear keyed glyph belong to each supplied household.
 */
export function HouseholdRecord({
  household,
  index,
  progress,
  accent,
  gapEmphasis,
  covered,
  slots,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const x = 70 + household.x * 4.8;
  const y = 160 + household.y * 2.8;
  const railY = 154 + index * 26;
  const color = covered ? accent : tokens.color.highlight;
  return (
    <g data-household={household.id} data-covered-home={covered}>
      <SketchedShape
        shape={{ kind: "path", d: `M${x} ${y} L610 ${railY} L628 ${railY}` }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={color}
        strokeOpacity={atomic.opacity["22"]}
      />
      <HouseholdAnchor
        householdId={household.id}
        x={x}
        y={y}
        color={color}
        covered={covered}
        progress={progress}
      />
      <HouseholdGlyph
        householdId={household.id}
        index={index}
        railY={railY}
        color={color}
        covered={covered}
        progress={progress}
        gapEmphasis={gapEmphasis}
      />
      <CheckedLabels slots={slots} ids={[`households.${index}.label`]} />
    </g>
  );
}
