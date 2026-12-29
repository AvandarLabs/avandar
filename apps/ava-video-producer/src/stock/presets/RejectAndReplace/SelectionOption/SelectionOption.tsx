import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { useBorderedBox } from "../../../primitives/useBorderedBox";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SelectionCopy } from "../SelectionCopy";
import { CARD, SEATED_CARD, SET_ASIDE_CARD } from "../selectionLayout";
import { SelectionMarker } from "../SelectionMarker/SelectionMarker";
import { CONTACT_CUE, SELECTION_READ_BY } from "../selectionSchedule";
import { OptionPanel } from "./OptionPanel";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../RejectAndReplace.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  pose: Readonly<{ x: number; width: number; opacity: number }>;
  isReplacement: boolean;
};

/** How far a replacement is shown as selected: only once it is seated. */
function useSelectedOpacity({
  frame,
  isReplacement,
}: Readonly<Pick<Props, "frame" | "isReplacement">>): number {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  return isReplacement
    ? getCueOpacity({
        frame,
        cue: CONTACT_CUE,
        fullBy: SELECTION_READ_BY,
        step: reveal,
      })
    : 0;
}

/**
 * A card where it comes to rest. Its words stay in their place on it, so they
 * are measured in the width it has there.
 */
function _getRestingCard({
  isReplacement,
  radius,
  border,
}: Readonly<{
  isReplacement: boolean;
  radius: number;
  border: number;
}>): TextFitContainer {
  const { x, width } = isReplacement ? SEATED_CARD : SET_ASIDE_CARD;
  return {
    left: x - width / 2,
    top: CARD.y,
    width,
    height: CARD.height,
    radius,
    // The border grows inward from half a unit outside the card.
    stroke: border - 0.5,
  };
}

/**
 * One option as a card that moves whole. The replacement looks like the
 * original until it is seated, and is shown as selected from then on.
 */
export function SelectionOption({
  frame,
  input,
  accent,
  pose,
  isReplacement,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const selectedOpacity = useSelectedOpacity({ frame, isReplacement });
  const radius = scales.corner(corner.panel);
  const panel = useBorderedBox({
    ...CARD,
    x: -pose.width / 2,
    width: pose.width,
    rx: radius,
  });
  return (
    <g
      data-option={isReplacement ? "replacement" : "rejected"}
      opacity={pose.opacity}
      transform={`translate(${pose.x} 0)`}
    >
      <OptionPanel {...{ panel, accent, selectedOpacity }} />
      <SelectionMarker
        frame={frame}
        accent={accent}
        rejectionMark={input.rejectionMark}
        isReplacement={isReplacement}
        selectedOpacity={selectedOpacity}
      />
      <SelectionCopy
        frame={frame}
        input={input}
        isReplacement={isReplacement}
        container={_getRestingCard({
          isReplacement,
          radius,
          border: panel.strokeWidth,
        })}
      />
    </g>
  );
}
