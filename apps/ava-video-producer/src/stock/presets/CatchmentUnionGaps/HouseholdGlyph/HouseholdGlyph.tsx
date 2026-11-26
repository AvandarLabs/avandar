import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GapEmphasis } from "../GapEmphasis";
import { HouseholdGlyphIndexText } from "./HouseholdGlyphIndexText";
import type { Input } from "../CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = {
  householdId: string;
  index: number;
  railY: number;
  color: string;
  covered: boolean;
  progress: number;
  gapEmphasis: Input["gapEmphasis"];
};

function _formatGlyphIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/** Keyed house silhouettes use outline or hatched gap emphasis. */
export function HouseholdGlyph({
  householdId,
  index,
  railY,
  color,
  covered,
  progress,
  gapEmphasis,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(`households.${index}.index`);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatGlyphIssues(measured.issues));
  }
  return (
    <g>
      <SketchedShape
        shape={{ kind: "path", d: `M630 ${railY - 1} l8 -7 l8 7 v10 h-16 Z` }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={color}
      />
      <HouseholdGlyphIndexText
        slot={slot}
        measured={measured.value}
        index={index}
        railY={railY}
      />
      <GapEmphasis
        householdId={householdId}
        railY={railY}
        covered={covered}
        progress={progress}
        gapEmphasis={gapEmphasis}
      />
    </g>
  );
}
