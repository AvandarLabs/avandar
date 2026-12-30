import { propEq } from "@avandar/utils";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DecisionBranches } from "./DecisionBranches";
import {
  CANVAS_LEFT,
  CONTACT_FRAME,
  CONTENT_WIDTH,
  HOLD_FROM,
  SELECTION_LABEL_Y,
  getCueFadeProgress,
} from "./DecisionFork.constants";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { ReactNode } from "react";

/** Frame-controlled authored choice preserves the established input type. */
export type Props = GraphicProps & {
  input: DecisionForkInput;
};

function _getSelectionLabelX({
  selectedX,
  label,
  fontSize,
  margin,
}: Readonly<{
  selectedX: number;
  label: string;
  fontSize: number;
  margin: number;
}>): number {
  const halfWidth = getConservativeWidthFromText({ text: label, fontSize }) / 2;
  if (halfWidth > GRAPHIC_WIDTH / 2 - margin) {
    return GRAPHIC_WIDTH / 2;
  }
  return Math.min(
    GRAPHIC_WIDTH - margin - halfWidth,
    Math.max(margin + halfWidth, selectedX),
  );
}

/**
 * A bounded authored decision shows conditions, closed gates and one outcome.
 */
export function DecisionFork({ frame, accent, input }: Props): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const branchSpacing = CONTENT_WIDTH / input.branches.length;
  const selectedIndex = input.branches.findIndex(
    propEq("id", input.selectedBranchId),
  );
  const selectedX = CANVAS_LEFT + branchSpacing * (selectedIndex + 0.5);
  return (
    <g>
      <DecisionBranches
        frame={frame}
        accent={accent}
        input={input}
        branchSpacing={branchSpacing}
      />
      <g
        opacity={getCueFadeProgress({
          frame,
          from: CONTACT_FRAME,
          duration: motion.chip,
          finishBy: HOLD_FROM,
          easing: motion.reveal.easing,
        })}
      >
        <Text
          role="secondary"
          x={_getSelectionLabelX({
            selectedX,
            label: input.selectionLabel,
            fontSize: tokens.text.graphic.secondary.fontSize,
            margin: tokens.layout.graphic.margin,
          })}
          y={SELECTION_LABEL_Y}
          anchor="middle"
          fit={{ slotId: "selectionLabel", fieldPath: ["selectionLabel"] }}
        >
          {input.selectionLabel}
        </Text>
      </g>
    </g>
  );
}
