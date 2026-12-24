import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getClearColor,
  LEAST_CONTRAST,
} from "../AidCargoModeHandoff/cargoLook/getClearColor";
import { getOpaqueColor } from "../AidCargoModeHandoff/cargoLook/getOpaqueColor";
import {
  getHandoverSchedule,
  HANDOVER_COMPARE,
  HANDOVER_OPEN,
} from "./getHandoverSchedule";
import { HandoverFurniture } from "./HandoverFurniture";
import { HandoverGoodsRow } from "./HandoverGoodsRow/HandoverGoodsRow";
import { HandoverLabels } from "./HandoverLabels";
import { HandoverReceipt } from "./HandoverReceipt";
import { HandoverRecipient } from "./HandoverRecipient";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

function useStageAccent(requestedAccent: string): string {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  return getClearColor({
    candidates: [
      requestedAccent,
      tokens.color.text,
      mantine.black,
      mantine.white,
    ],
    grounds: [
      tokens.color.ground,
      getOpaqueColor({
        color: tokens.color.surface,
        behind: tokens.color.ground,
      }),
    ],
    least: LEAST_CONTRAST.shape,
  });
}

function _getReceived({
  input,
  frame,
  selections,
}: Readonly<{
  input: Input;
  frame: number;
  selections: ReturnType<typeof getHandoverSchedule>;
}>): number[] {
  return input.contents.map((_, index) => {
    return selections.filter(({ contentIndex, dock }) => {
      return contentIndex === index && frame >= dock;
    }).length;
  });
}

/** Complete authored handover and shared frame controls. */
export type Props = GraphicProps & { input: Input };
/** Physical recipient selection precedes the quantity acknowledgement. */
export function RecipientConfirmedHandover({
  input,
  frame,
  accent: requestedAccent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const accent = useStageAccent(requestedAccent);
  const motion = GraphicThemeHooks.useGraphicMotion();
  const selections = getHandoverSchedule(input);
  const received = _getReceived({ input, frame, selections });
  const confirmedAt = Math.max(112, selections.at(-1)!.dock + 20);
  const opening = getSteadyProgress({
    frame,
    from: HANDOVER_OPEN,
    to: Math.min(28, HANDOVER_OPEN + motion.reveal.duration),
    easing: motion.reveal.easing,
  });
  return (
    <g opacity={opening}>
      <HandoverLabels input={input} comparing={frame >= HANDOVER_COMPARE} />
      <PersonGlyph
        x={345}
        y={116}
        size={30}
        role="worker"
        color={tokens.color.accentAlt}
      />
      <HandoverFurniture accent={accent} />
      {input.contents.map((content, index) => {
        return (
          <HandoverGoodsRow
            key={content.id}
            {...{ input, index, selections, frame, accent }}
            received={received[index]}
          />
        );
      })}
      <HandoverRecipient {...{ selections, frame, accent }} />
      <HandoverReceipt {...{ input, frame, accent, received, confirmedAt }} />
    </g>
  );
}
