import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CHAIN_Y,
  RAISED_Y,
  type SpliceStep,
} from "./getSpliceGeometryFromInputAndFrame";
import { SpliceModuleShared } from "./SpliceModule/SpliceModuleShared/SpliceModuleShared";
import type { ReactNode } from "react";

type Props = { text: string; step: SpliceStep; opacity: number };

/** The size of the caption, the same as the cards' labels. */
const CAPTION_SIZE = 14;
/** The space between the caption and the raised card. */
const GAP = 24;
/** The left and right margin the title keeps too. */
const MARGIN = 64;
const CANVAS_WIDTH = 960;
/** The caption's first line stands level with the card's own label. */
const FIRST_BASELINE = RAISED_Y + 38;
/** The least space between the caption and the chain under it. */
const CLEARANCE = 8;
/**
 * The longest caption is 390 wide in capitals. Beside a card in the middle
 * there is room for 322, so it needs two lines there, and a third one for
 * long words that share no line.
 */
const MAX_LINES = 3;

/**
 * Names the edit beside the raised card, on the side that has more room. Drawn
 * by `PipelineStepSplice` until the card has landed.
 */
export function EditCaption({
  text,
  step,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const cardRight = step.x + SpliceModuleShared.STEP_BOX.width;
  const isRight = CANVAS_WIDTH - cardRight >= step.x;
  const x = isRight ? cardRight + GAP : step.x - GAP;
  return (
    <g data-edit-caption="" opacity={opacity}>
      <LabelInRoom
        text={text}
        fit={{ slotId: "editLabel", fieldPath: ["editLabel"] }}
        x={x}
        y={FIRST_BASELINE}
        width={isRight ? CANVAS_WIDTH - MARGIN - x : x - MARGIN}
        fontSize={CAPTION_SIZE}
        maxLines={MAX_LINES}
        anchor={isRight ? "start" : "end"}
        bottom={CHAIN_Y - CLEARANCE}
        color={tokens.color.textMuted}
      />
    </g>
  );
}
