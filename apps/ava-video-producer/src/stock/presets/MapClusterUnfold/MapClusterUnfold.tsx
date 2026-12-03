import { ClusterDrawing } from "./ClusterDrawing";
import { ClusterTextSlots } from "./ClusterTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * The same supplied points contract into clusters and unfold without jitter.
 */
export function MapClusterUnfold({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <ClusterTextSlots input={input}>
      <ClusterDrawing frame={frame} input={input} accent={accent} />
    </ClusterTextSlots>
  );
}
