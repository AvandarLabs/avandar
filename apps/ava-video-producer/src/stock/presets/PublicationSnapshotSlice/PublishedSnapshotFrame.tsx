import { StockRect } from "../../primitives/StockRect";
import { usePublishedSnapshotBox } from "./usePublishedSnapshotBox";
import type { usePublicationSnapshotSlicePresentation } from "./usePublicationSnapshotSlicePresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof usePublicationSnapshotSlicePresentation>,
  "accent" | "motion" | "frame"
>;

/** Render the published snapshot frame. */
export function PublishedSnapshotFrame(props: Readonly<Props>): ReactNode {
  const { left, top, width, height, radius } = usePublishedSnapshotBox();
  return (
    <StockRect
      x={left}
      y={top}
      width={width}
      height={height}
      rx={radius}
      fill="none"
      stroke={props.accent}
      opacity={props.motion.ramp(props.frame, 56, props.motion.scale(39))}
    />
  );
}
