import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HandoverReceiptCopyRows } from "./HandoverReceiptCopyRows";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  x: number;
  received: readonly number[];
  paper: string;
  ink: string;
  strokeWidth: number;
};

/** Prints the master receipt's snapshot on one slip, in matching row order. */
export function HandoverReceiptCopy({
  input,
  x,
  received,
  paper,
  ink,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyRect
        x={x}
        y={502}
        width={116}
        height={78}
        rx={scales.corner(tokens.corner.cell)}
        fill={paper}
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      <HandoverReceiptCopyRows {...{ input, x, received, ink, strokeWidth }} />
    </>
  );
}
