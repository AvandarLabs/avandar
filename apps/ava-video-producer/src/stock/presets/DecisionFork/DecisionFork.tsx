import { propEq } from "@avandar/utils";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { Text } from "../../graphics-common/Text";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DecisionBranches } from "./DecisionBranches";
import { getForwardProgress } from "./DecisionRoute/getForwardProgress";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { ReactNode } from "react";

/** Frame-controlled authored choice preserves the established input type. */
export type Props = GraphicProps & {
  input: DecisionForkInput;
};

const SELECTION_LABEL_Y = 557;
const CONTACT_FRAME = 112;
const LABEL_TO = 119;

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
  const branchSpacing = 880 / input.branches.length;
  const selectedIndex = input.branches.findIndex(
    propEq("id", input.selectedBranchId),
  );
  const selectedX = 40 + branchSpacing * (selectedIndex + 0.5);
  return (
    <g>
      <DecisionBranches
        frame={frame}
        accent={accent}
        input={input}
        branchSpacing={branchSpacing}
        selectedX={selectedX}
      />
      <g
        opacity={getForwardProgress({
          frame,
          from: CONTACT_FRAME,
          to: LABEL_TO,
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
