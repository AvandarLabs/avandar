import { StockRect } from "../../../primitives/StockRect";
import { ByteTransferGeometry } from "../ByteTransferGeometry";
import type { useByteChunkPresentation } from "./useByteChunkPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useByteChunkPresentation>,
  "chunk" | "x" | "y" | "width" | "scales" | "tokens" | "accent" | "atomic"
>;
/** Render the byte chunk body. */
export function ByteChunkBody({
  chunk,
  x,
  y,
  width,
  scales,
  tokens,
  accent,
  atomic,
}: Readonly<Props>): ReactNode {
  return (
    <StockRect
      data-received-chunk={chunk.isConfirmed ? chunk.start : undefined}
      data-moving-chunk={!chunk.isConfirmed ? chunk.start : undefined}
      x={x}
      y={y}
      width={width}
      height={ByteTransferGeometry.railHeight}
      rx={scales.corner(3)}
      fill={chunk.isInterrupted ? tokens.color.highlight : accent}
      fillOpacity={scales.wash(atomic.opacity["15"])}
      stroke={chunk.isInterrupted ? tokens.color.highlight : accent}
    />
  );
}
