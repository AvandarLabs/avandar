import type { GraphicProps } from "../../../graphics-common/graphicCommon.types";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../CellNormalization.schema";
/** Complete cleanup props. The shared renderer owns the loop envelope. */
export type Props = GraphicProps & { input: Input };

/** Authored row enclosure and pose shared by the labels painted inside it. */
export type RowTextPlacement = {
  index: number;
  container: TextFitContainer;
  offset: { x: number; y: number };
};
