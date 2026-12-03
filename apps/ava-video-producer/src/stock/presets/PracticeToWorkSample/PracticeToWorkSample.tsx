import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPracticeToWorkSampleTextSlots } from "./getPracticeToWorkSampleTextSlots/getPracticeToWorkSampleTextSlots";
import { MeasuringLearner } from "./MeasuringLearner";
import { PracticeFurniture } from "./PracticeFurniture/PracticeFurniture";
import { PracticeLabels } from "./PracticeLabels";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PracticeToWorkSample.schema";
import type { ReactNode } from "react";
/** Inputs for PracticeToWorkSample. */
type Props = GraphicProps & { input: Input };
/** One learner repeats the same measured action on a selected work material. */
export function PracticeToWorkSample({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getPracticeToWorkSampleTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <PracticeFurniture input={input} frame={frame} accent={accent} />
        <MeasuringLearner input={input} frame={frame} accent={accent} />
        <PracticeLabels input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
