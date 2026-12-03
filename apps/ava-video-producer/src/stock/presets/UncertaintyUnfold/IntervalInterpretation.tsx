import { UncertaintyCheckedLabel } from "./UncertaintyCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./UncertaintyUnfold.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  frame: Readonly<ParentProps>["frame"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Renders the interval interpretation in authored paint order. */
export function IntervalInterpretation(options: Readonly<Props>): ReactNode {
  return (
    <g opacity={options.motion.reveal(options.frame, 108)}>
      <UncertaintyCheckedLabel slotId="interpretation" />
    </g>
  );
}
