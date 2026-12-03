import { UncertaintyCheckedLabel } from "./UncertaintyCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./UncertaintyUnfold.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  unfold: number;
};

/** Renders the interval axis labels in authored paint order. */
export function IntervalAxisLabels(options: Readonly<Props>): ReactNode {
  return (
    <g opacity={options.unfold}>
      <UncertaintyCheckedLabel
        slotId="axis.unit"
        color={options.tokens.color.textMuted}
      />
      <UncertaintyCheckedLabel slotId="interval.label" color={options.accent} />
    </g>
  );
}
