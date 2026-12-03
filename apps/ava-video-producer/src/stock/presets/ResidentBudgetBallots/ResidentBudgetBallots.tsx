import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BallotBox } from "./BallotBox";
import { BallotCheckedLabel } from "./BallotCheckedLabel";
import { BallotPapers } from "./BallotPapers";
import { getResidentBudgetBallotsTextSlots } from "./getResidentBudgetBallotsTextSlots/getResidentBudgetBallotsTextSlots";
import { ProjectDisplay } from "./ProjectDisplay";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** Anonymous papers become an identity-preserving preference tally. */
export function ResidentBudgetBallots({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getResidentBudgetBallotsTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g>
          <BallotCheckedLabel
            slotId="labels.example"
            text={input.labels.example}
          />
          <BallotCheckedLabel
            slotId="labels.choices"
            text={input.labels.choices}
          />
          <BallotCheckedLabel slotId="labels.box" text={input.labels.box} />
          <BallotCheckedLabel slotId="labels.tally" text={input.labels.tally} />
          <BallotCheckedLabel slotId="labels.unit" text={input.labels.unit} />
          <BallotCheckedLabel slotId="closingNote" text={input.closingNote} />
        </g>
        <BallotPapers frame={frame} input={input} accent={accent} />
        <BallotBox frame={frame} />
        <ProjectDisplay input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
