import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GapEmphasis } from "./GapEmphasis";
import type { Input } from "./CatchmentUnionGaps.schema";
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
      {measured.value.profile === "generic" ? (
        <GenericText
          x={638}
          y={railY + 6}
          anchor="middle"
          fill={tokens.color.text}
          role={slot.role}
          style={measured.value.style}
          run={measured.value.layout.lines[0]?.run}
          slotId={slot.slotId}
        >
          {slot.text}
        </GenericText>
      ) : (
        <text
          x={638}
          y={railY + 6}
          fontFamily={tokens.text.graphic.data.fontFamily}
          fontWeight={tokens.text.graphic.data.fontWeight}
          fontSize={tokens.text.graphic.data.fontSize}
          textAnchor="middle"
          fill={tokens.color.text}
        >
          {index + 1}
        </text>
      )}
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
