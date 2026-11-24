import { useContext } from "react";
import { LiteralDataText } from "../../../primitives/LiteralDataText/LiteralDataText";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { getStockRawTextSlot } from "../../../primitives/stockTextSlots";
import { StockTextSlotsContext } from "../../../primitives/StockTextSlotsContext";
import { ByteIntervalRails } from "../ByteIntervalRails";
import { ByteTransferGeometry } from "../ByteTransferGeometry";
import { ByteChunkBody } from "./ByteChunkBody";
import { useByteChunkPresentation } from "./useByteChunkPresentation";
import type { TransferChunk } from "../getByteTransferFromFrame";
import type { Input } from "../ResumableByteTransfer.schema.ts";
import type { ReactNode } from "react";

type Props = {
  chunk: TransferChunk;
  input: Input;
  frame: number;
  accent: string;
};
/** An intact exact-width chunk travels between retained byte interval rails. */
export function ByteChunk(props: Readonly<Props>): ReactNode {
  const presentation = useByteChunkPresentation(props);
  const slots = useContext(StockTextSlotsContext);
  const offset = props.input.showOffsets
    ? getStockRawTextSlot(
        slots ?? [],
        `chunks.${props.chunk.start / props.input.file.chunkBytes}.offset`,
      )
    : undefined;

  return (
    <g
      data-chunk-start={props.chunk.start}
      data-chunk-end={props.chunk.end}
      data-chunk-bytes={props.chunk.end - props.chunk.start}
    >
      <ByteIntervalRails x={presentation.x} width={presentation.width} />
      <ByteChunkBody {...presentation} />
      {props.input.showOffsets ? (
        <g data-offset-label={props.chunk.start}>
          <LiteralDataText
            slotContext={offset}
            value={String(props.chunk.start)}
            x={presentation.x + 4}
            y={ByteTransferGeometry.offsetY}
          />
        </g>
      ) : undefined}
      {props.chunk.isInterrupted ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${presentation.x + presentation.width / 2 - 6} ${presentation.y + 21} l12 12 m0 -12 l-12 12`,
          }}
          profile={presentation.tokens.sketch.shape}
          data-interrupted-byte={props.chunk.start}
          stroke={presentation.tokens.color.highlight}
          strokeWidth={presentation.scales.stroke(
            presentation.tokens.stroke.default,
          )}
        />
      ) : undefined}
    </g>
  );
}
