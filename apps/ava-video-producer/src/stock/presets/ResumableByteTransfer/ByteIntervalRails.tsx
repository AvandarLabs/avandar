import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ByteTransferGeometry } from "./ByteTransferGeometry";
import type { ReactNode } from "react";

type Props = { x: number; width: number };
/** Exact byte-width sender and receiver rails remain after each transfer. */
export function ByteIntervalRails({ x, width }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {" "}
      <StockRect
        x={x}
        y={ByteTransferGeometry.senderY}
        width={width}
        height={ByteTransferGeometry.railHeight}
        fill="none"
        stroke={tokens.color.line}
      />
      <StockRect
        x={x}
        y={ByteTransferGeometry.receiverY}
        width={width}
        height={ByteTransferGeometry.railHeight}
        fill="none"
        stroke={tokens.color.line}
      />
    </g>
  );
}
