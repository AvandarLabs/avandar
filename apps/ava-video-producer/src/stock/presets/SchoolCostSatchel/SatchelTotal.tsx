import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneText } from "./SceneText";
import type { useSchoolCostSatchelPresentation } from "./useSchoolCostSatchelPresentation";
import type { ReactNode } from "react";

type Presentation = ReturnType<typeof useSchoolCostSatchelPresentation>;

type Props = {
  presentation: Presentation;
};

function _getBracePath({
  brace,
  braceY,
}: Readonly<{
  brace: Presentation["brace"];
  braceY: number;
}>): string {
  const mid = (brace.left + brace.right) / 2;
  return [
    `M${brace.left} ${braceY}`,
    `V${braceY + 10}`,
    `H${brace.right}`,
    `V${braceY}`,
    `M${mid} ${braceY + 10}`,
    `V${braceY + 23}`,
  ].join(" ");
}

function _renderBrace({
  presentation,
  tokens,
  motion,
}: Readonly<{
  presentation: Presentation;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): ReactNode {
  const { brace, braceAt, braceEndAt, layout, accent } = presentation;
  if (presentation.frame < braceAt) {
    return undefined;
  }
  const braceProgress = motion.ramp(
    presentation.frame,
    braceAt,
    braceEndAt - braceAt,
    motion.travel.easing,
  );
  return (
    <g opacity={braceProgress} data-total-bracket="true">
      <SketchedShape
        shape={{
          kind: "path",
          d: _getBracePath({ brace, braceY: layout.braceY }),
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
      />
    </g>
  );
}

function _renderTotalLine(presentation: Presentation): ReactNode {
  const { brace, totalAt, layout, input, total } = presentation;
  if (presentation.frame < totalAt) {
    return undefined;
  }
  const mid = (brace.left + brace.right) / 2;
  return (
    <g>
      <SceneText
        fit={{
          slotId: "sceneLabels.total",
          fieldPath: ["sceneLabels", "total"],
        }}
        text={input.sceneLabels.total}
        anchor="end"
        slot={[mid - 36, layout.totalY, 280, 16, 3]}
      />
      <SceneText
        fit={{ slotId: "total.amount", fieldPath: ["expenses"] }}
        text={String(total)}
        anchor="middle"
        slot={[mid, layout.totalY, 80, 28, 1]}
      />
      <SceneText
        fit={{ slotId: "total.unit", fieldPath: ["unitLabel"] }}
        text={input.unitLabel}
        anchor="start"
        slot={[mid + 36, layout.totalY, 240, 16, 3]}
      />
    </g>
  );
}

/** Draws the sum brace and listed total from the presentation schedule. */
export function SatchelTotal({ presentation }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      {_renderBrace({ presentation, tokens, motion })}
      {_renderTotalLine(presentation)}
    </>
  );
}
