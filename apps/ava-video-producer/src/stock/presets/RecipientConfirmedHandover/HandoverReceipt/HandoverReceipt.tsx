import {
  getClearColor,
  LEAST_CONTRAST,
} from "../../../primitives/getClearColor";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverMasterReceipt } from "../HandoverMasterReceipt/HandoverMasterReceipt";
import { HandoverReceiptCopies } from "./HandoverReceiptCopies";
import type { HandoverReceiptLook } from "../handoverLook/handoverReceiptLook.types";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  received: readonly number[];
  confirmedAt: number;
};

/** First frame with the two copies. */
const COPIES_CUE = 128;

/** The copies read clearly from here on. */
const COPIES_CLEAR = 132;

function useReceiptLook(accent: string): HandoverReceiptLook {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const paper = getOpaqueColor({
    color: tokens.color.surface,
    behind: tokens.color.ground,
  });
  const ink = getClearColor({
    candidates: [tokens.color.text, mantine.black, mantine.white],
    grounds: [paper],
    least: LEAST_CONTRAST.text,
  });
  const countInk = getClearColor({
    candidates: [accent, ink],
    grounds: [paper],
    least: LEAST_CONTRAST.text,
  });
  const strokeWidth = Math.min(6, scales.stroke(tokens.stroke.default));
  const container = {
    left: 690,
    top: 72,
    width: 240,
    height: 367,
    radius: scales.corner(tokens.corner.cell),
    stroke: strokeWidth / 2,
  };
  return {
    paper,
    ink,
    countInk,
    strokeWidth,
    container,
    line: tokens.color.line,
  };
}

/** Shows one live receipt and, after confirmation, its two identical copies. */
export function HandoverReceipt({
  input,
  frame,
  accent,
  received,
  confirmedAt,
}: Readonly<Props>): ReactNode {
  const look = useReceiptLook(accent);
  const { paper, countInk, strokeWidth, container } = look;
  const motion = GraphicThemeHooks.useGraphicMotion();
  // The fade is under way on the cue frame, so the copies show at once.
  const copiesOpacity = getSteadyProgress({
    frame,
    from: COPIES_CUE - 2,
    to: COPIES_CLEAR,
    easing: getLandingEasingFromCurve(motion.reveal.easing),
  });
  return (
    <g>
      <HandoverMasterReceipt
        look={look}
        {...{ input, frame, received, confirmedAt }}
      />
      {frame >= COPIES_CUE ? (
        <g opacity={copiesOpacity} data-receipt-copies>
          <HandoverReceiptCopies
            {...{
              input,
              received,
              paper,
              ink: countInk,
              strokeWidth,
              left: container.left,
            }}
          />
        </g>
      ) : null}
    </g>
  );
}
