import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ByteChunk } from "../ByteChunk/ByteChunk";
import { ByteCounters } from "../ByteCounters";
import { ByteTransferGeometry } from "../ByteTransferGeometry";
import { getByteTransferFromFrame } from "../getByteTransferFromFrame";
import { RetryCheckpoint } from "../RetryCheckpoint/RetryCheckpoint";
import { ByteFileHeading } from "./ByteFileHeading";
import type { GraphicProps } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../ResumableByteTransfer.schema";
import type { ReactNode } from "react";

/** Inputs used by TransferContent for its parent scene. */
type Props = Pick<GraphicProps, "frame" | "accent"> & { input: Input };

/** Renders ResumableByteTransfer content inside its checked text context. */
export function TransferContent({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const transfer = getByteTransferFromFrame({ motion, input, frame });
  const checkpoint = ByteTransferGeometry.retry(input).checkpoint;
  return (
    <g data-resume-offset={input.acknowledgedBytes}>
      <ByteFileHeading label={input.file.label} />
      <RetryCheckpoint
        label={input.labels.retry}
        checkpoint={checkpoint}
        frame={frame}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M900 207 V407 l-5 -8 m5 8 l5 -8" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        fill="none"
      />
      {transfer.chunks.map((chunk) => {
        return (
          <ByteChunk
            key={chunk.start}
            chunk={chunk}
            input={input}
            frame={frame}
            accent={accent}
          />
        );
      })}
      <ByteCounters
        input={input}
        confirmed={transfer.confirmed}
        remaining={transfer.remaining}
      />
    </g>
  );
}
